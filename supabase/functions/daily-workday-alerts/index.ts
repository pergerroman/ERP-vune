import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface AlertPayload {
  mode?: "morning_todo" | "eod_report";
  send_email?: boolean;
}

function localDateISO(timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone || "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function escapeHtml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const cronSecret = Deno.env.get("CRON_SHARED_SECRET") ?? "";
    const resendApiKey = Deno.env.get("RESEND_API_KEY") ?? "";
    const resendFrom = Deno.env.get("RESEND_FROM_EMAIL") ?? "ERP Estudio Vuné <onboarding@resend.dev>";

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    let targetUserIds: string[] = [];
    const incomingCronSecret = req.headers.get("x-cron-secret") ?? "";
    const isCronAuthorized = Boolean(cronSecret && incomingCronSecret && incomingCronSecret === cronSecret);

    if (!isCronAuthorized) {
      const authHeader = req.headers.get("Authorization") ?? "";
      if (!authHeader.startsWith("Bearer ")) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
        auth: { persistSession: false },
      });
      const { data: userData, error: userErr } = await userClient.auth.getUser();
      if (userErr || !userData?.user) {
        return new Response(JSON.stringify({ error: "Invalid token" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: callerProfile } = await adminClient
        .from("profiles")
        .select("id, role")
        .eq("id", userData.user.id)
        .maybeSingle();
      if (!callerProfile || !["admin", "designer"].includes(callerProfile.role)) {
        return new Response(JSON.stringify({ error: "Forbidden: internal team only" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      targetUserIds = [callerProfile.id];
    }

    const body: AlertPayload = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const mode = body.mode === "morning_todo" ? "morning_todo" : "eod_report";
    const shouldSendEmail = body.send_email !== false && mode === "eod_report";

    let profilesQuery = adminClient
      .from("profiles")
      .select("id, full_name, role, timezone, email_eod_enabled")
      .in("role", ["admin", "designer"]);
    if (targetUserIds.length > 0) {
      profilesQuery = profilesQuery.in("id", targetUserIds);
    }

    const { data: profiles, error: profilesError } = await profilesQuery;
    if (profilesError) throw profilesError;

    const results = [];

    for (const profile of profiles ?? []) {
      const tz = profile.timezone || "America/Argentina/Buenos_Aires";
      const today = localDateISO(tz);

      const { data: tasks } = await adminClient
        .from("tasks")
        .select("id, name, project_id, start_date, due_date, status, dependency_type, dependency_note")
        .eq("assignee_id", profile.id)
        .neq("status", "done");

      const openTasks = tasks ?? [];
      const todayTasks = openTasks.filter((t) => t.due_date === today || t.start_date === today);
      const overdueTasks = openTasks.filter((t) => t.due_date && t.due_date < today);
      const blockedTasks = openTasks.filter((t) => t.dependency_type && t.dependency_type !== "none");

      let payload: Record<string, unknown>;
      let title: string;
      let displayMode: "bell" | "both";

      if (mode === "morning_todo") {
        title = `Resumen de jornada · ${today}`;
        displayMode = "bell";
        payload = {
          date: today,
          today_tasks: todayTasks,
          overdue_tasks: overdueTasks,
          blocked_tasks: blockedTasks,
        };
      } else {
        const { data: entries } = await adminClient
          .from("time_entries")
          .select("id, task_id, project_id, description, started_at, ended_at, is_billable")
          .eq("user_id", profile.id)
          .gte("started_at", `${today}T00:00:00Z`);

        const todayEntries = entries ?? [];
        let totalSeconds = 0;
        let billableSeconds = 0;
        let hasRunningTimer = false;
        const loggedTaskIds = new Set<string>();

        for (const entry of todayEntries) {
          if (entry.task_id) loggedTaskIds.add(entry.task_id);
          if (!entry.ended_at) hasRunningTimer = true;
          const startMs = new Date(entry.started_at).getTime();
          const endMs = entry.ended_at ? new Date(entry.ended_at).getTime() : Date.now();
          const sec = Math.max(0, Math.floor((endMs - startMs) / 1000));
          totalSeconds += sec;
          if (entry.is_billable) billableSeconds += sec;
        }

        const openWithoutTime = openTasks.filter(
          (t) => (t.status === "in_progress" || t.status === "review") && !loggedTaskIds.has(t.id)
        );

        title = `Cierre del día · ${today}`;
        displayMode = "both";
        payload = {
          date: today,
          hours_logged_today: Number((totalSeconds / 3600).toFixed(2)),
          billable_hours_today: Number((billableSeconds / 3600).toFixed(2)),
          entries_count: todayEntries.length,
          has_running_timer: hasRunningTimer,
          overdue_tasks: overdueTasks,
          open_without_time_today: openWithoutTime,
        };
      }

      const { data: notif, error: notifErr } = await adminClient
        .from("notifications")
        .insert({
          user_id: profile.id,
          type: mode,
          title,
          payload_json: payload,
          display_mode: displayMode,
        })
        .select("id")
        .single();

      if (notifErr) throw notifErr;

      let emailStatus = "not_requested";
      if (shouldSendEmail && profile.email_eod_enabled) {
        if (!resendApiKey) {
          emailStatus = "skipped_missing_resend_api_key";
        } else {
          const { data: authUser } = await adminClient.auth.admin.getUserById(profile.id);
          const toEmail = authUser?.user?.email;
          if (toEmail) {
            const html = `
              <div style="font-family: Inter, sans-serif; background: #F6F3EC; padding: 24px; color: #1E1E1E;">
                <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid rgba(91,51,33,0.12); border-radius: 16px; padding: 24px;">
                  <h1 style="margin: 0 0 8px; font-size: 22px;">${escapeHtml(title)}</h1>
                  <p style="margin: 0 0 16px; color: rgba(30,30,30,0.72);">Hola ${escapeHtml(profile.full_name || "equipo")}, este es tu resumen automático del ERP Estudio Vuné.</p>
                  <p><strong>Horas registradas hoy:</strong> ${payload.hours_logged_today} h (${payload.billable_hours_today} h facturables)</p>
                  <p><strong>Cronómetro activo:</strong> ${payload.has_running_timer ? "Sí — recordá detenerlo" : "No"}</p>
                  <p><strong>Tareas vencidas abiertas:</strong> ${overdueTasks.length}</p>
                </div>
              </div>`;
            const res = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${resendApiKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: resendFrom,
                to: [toEmail],
                subject: `ERP Vuné · ${title}`,
                html,
              }),
            });
            emailStatus = res.ok ? "sent" : `resend_error_${res.status}`;
          } else {
            emailStatus = "skipped_no_user_email";
          }
        }
      }

      results.push({
        user_id: profile.id,
        notification_id: notif.id,
        mode,
        email_status: emailStatus,
      });
    }

    return new Response(JSON.stringify({ ok: true, mode, processed: results.length, results }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
