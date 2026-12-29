import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

function normalizeOrigin(value: string | null | undefined): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function getAppOrigin(): string {
  return normalizeOrigin(Deno.env.get("ERP_APP_URL")) ?? "https://erp-vune.vercel.app";
}

function buildCorsHeaders(req: Request): Record<string, string> {
  const appOrigin = getAppOrigin();
  const allowedOrigins = new Set<string>([
    appOrigin,
    "https://sistema.estudiovune.com",
    "https://erp-vune.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
  ]);
  const extraOrigins = (Deno.env.get("ERP_ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((origin) => normalizeOrigin(origin))
    .filter((origin): origin is string => Boolean(origin));
  for (const origin of extraOrigins) {
    allowedOrigins.add(origin);
  }

  const requestOrigin = normalizeOrigin(req.headers.get("Origin"));
  const allowOrigin = requestOrigin && allowedOrigins.has(requestOrigin) ? requestOrigin : appOrigin;

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

interface AlertPayload {
  mode?: "morning_todo" | "eod_report" | "eod_email_only";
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
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const cronSecret = Deno.env.get("CRON_SHARED_SECRET") ?? "";
    const resendApiKey = Deno.env.get("RESEND_API_KEY") ?? "";
    const resendFrom = Deno.env.get("RESEND_FROM_EMAIL") ?? "Estudio Vuné ERP <no_reply@estudiovune.com>";
    const appOrigin = getAppOrigin();

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    let targetUserIds: string[] = [];
    const incomingCronSecret = req.headers.get("x-cron-secret") ?? "";
    const isCronAuthorized = Boolean(cronSecret && incomingCronSecret && incomingCronSecret === cronSecret);

    if (!isCronAuthorized) {
      const authHeader = req.headers.get("Authorization") ?? "";
      if (!authHeader.startsWith("Bearer ")) {
        return new Response(JSON.stringify({ error: "No estás autenticado. Volvé a iniciar sesión." }), {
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
        return new Response(JSON.stringify({ error: "Sesión inválida o vencida. Volvé a iniciar sesión." }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!userData.user.email_confirmed_at) {
        return new Response(JSON.stringify({ error: "Tu correo electrónico todavía no está verificado." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: callerProfile } = await adminClient
        .from("profiles")
        .select("id, role")
        .eq("id", userData.user.id)
        .maybeSingle();
      if (!callerProfile || !["admin", "designer"].includes(callerProfile.role)) {
        return new Response(JSON.stringify({ error: "Acceso restringido al equipo interno de Estudio Vuné." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      targetUserIds = [callerProfile.id];
    }

    const body: AlertPayload = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const mode: "morning_todo" | "eod_report" | "eod_email_only" =
      body.mode === "morning_todo"
        ? "morning_todo"
        : body.mode === "eod_email_only"
          ? "eod_email_only"
          : "eod_report";
    const shouldInsertNotification = mode !== "eod_email_only";
    const shouldSendEmail = body.send_email !== false && (mode === "eod_report" || mode === "eod_email_only");

    let profilesQuery = adminClient
      .from("profiles")
      .select("id, user_code, full_name, role, timezone, email_eod_enabled")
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
        .select("id, task_code, name, project_id, start_date, due_date, status, dependency_type, dependency_note, project:projects!inner(deleted_at)")
        .eq("assignee_id", profile.id)
        .neq("status", "done")
        .is("project.deleted_at", null);

      const openTasks = (tasks ?? []).map(({ project: _project, ...task }) => task);
      const todayTasks = openTasks.filter((t) => t.due_date === today || t.start_date === today);
      const overdueTasks = openTasks.filter((t) => t.due_date && t.due_date < today);
      const blockedTasks = openTasks.filter((t) => t.dependency_type && t.dependency_type !== "none");

      let payload: Record<string, unknown>;
      let title: string;
      let displayMode: "bell" | "both";
      let openWithoutTime: typeof openTasks = [];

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
          .select("id, task_id, project_id, description, started_at, ended_at, is_billable, project:projects!inner(deleted_at)")
          .eq("user_id", profile.id)
          .gte("started_at", `${today}T00:00:00Z`)
          .is("project.deleted_at", null);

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

        openWithoutTime = openTasks.filter(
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

      let notificationId: string | null = null;
      if (shouldInsertNotification) {
        const { data: notif, error: notifErr } = await adminClient
          .from("notifications")
          .insert({
            user_id: profile.id,
            type: mode === "morning_todo" ? "morning_todo" : "eod_report",
            title,
            payload_json: payload,
            display_mode: displayMode,
          })
          .select("id")
          .single();
        if (notifErr) throw notifErr;
        notificationId = notif.id;
      }

      let emailStatus = "not_requested";
      if (shouldSendEmail) {
        if (!profile.email_eod_enabled) {
          emailStatus = "disabled_by_user";
        } else if (!resendApiKey) {
          emailStatus = "skipped_missing_resend_api_key";
        } else {
          const { data: authUser } = await adminClient.auth.admin.getUserById(profile.id);
          const toEmail = authUser?.user?.email;
          if (toEmail) {
            const unloggedList = openWithoutTime.length
              ? `<ul style="margin:0;padding-left:18px;">${openWithoutTime.map((t) => `<li style="margin-bottom:6px;"><code style="font-family:monospace;font-size:12px;color:#5B3321;">${escapeHtml(t.task_code || "")}</code> ${escapeHtml(t.name)}</li>`).join("")}</ul>`
              : `<p style="margin:0;color:#4A502D;">No quedaron tareas en curso sin tiempo registrado hoy.</p>`;
            const timerBg = payload.has_running_timer ? "#FBEAE2" : "#EAEDE1";
            const timerFg = payload.has_running_timer ? "#BC5727" : "#4A502D";
            const timerLabel = payload.has_running_timer ? "Activo · recordá detenerlo" : "Detenido";
            const safeAppUrl = escapeHtml(appOrigin);
            const html = `<!doctype html>
<html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head><body style="margin:0;padding:0;background-color:#F6F3EC;color:#1E1E1E;font-family:Arial,Helvetica,sans-serif;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">Resumen de tu jornada del ${escapeHtml(today)}: horas registradas, tareas pendientes y estado del cronómetro.</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F6F3EC;width:100%;"><tr><td align="center" style="padding:32px 12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:580px;"><tr><td style="padding:0 0 20px 20px;"><img src="${safeAppUrl}/assets/vune-logo-email.png" width="96" height="40" alt="Estudio Vuné" style="display:block;border:0;outline:none;text-decoration:none;height:auto;"></td></tr><tr><td style="background-color:#FFFFFF;border:1px solid #E6DED2;border-radius:20px;padding:36px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="font-size:12px;line-height:18px;font-weight:bold;letter-spacing:1.4px;text-transform:uppercase;color:#5B3321;padding-bottom:14px;">Cierre de jornada · ${escapeHtml(today)}</td></tr><tr><td style="font-size:30px;line-height:36px;font-weight:bold;padding-bottom:8px;">${escapeHtml(title)}</td></tr><tr><td style="font-size:16px;line-height:25px;color:#454545;padding-bottom:20px;">Hola, ${escapeHtml(profile.full_name || "equipo")} <span style="color:#777;">(${escapeHtml(profile.user_code || "")})</span>. Acá tenés el resumen de hoy.</td></tr><tr><td style="padding-bottom:20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F7F4;border-radius:14px;"><tr><td width="50%" style="padding:18px 16px;border-bottom:1px solid #E6DED2;"><div style="font-size:12px;line-height:18px;color:#666;">Horas registradas</div><strong style="font-size:23px;line-height:30px;">${payload.hours_logged_today} h</strong></td><td width="50%" style="padding:18px 16px;border-bottom:1px solid #E6DED2;"><div style="font-size:12px;line-height:18px;color:#666;">Horas facturables</div><strong style="font-size:23px;line-height:30px;">${payload.billable_hours_today} h</strong></td></tr><tr><td width="50%" style="padding:16px;"><div style="font-size:12px;line-height:18px;color:#666;">Tareas vencidas</div><strong style="font-size:23px;line-height:30px;">${overdueTasks.length}</strong></td><td width="50%" style="padding:16px;"><div style="font-size:12px;line-height:18px;color:#666;">Cronómetro</div><span style="display:inline-block;background-color:${timerBg};color:${timerFg};font-size:13px;line-height:19px;font-weight:bold;padding:5px 10px;border-radius:999px;">${timerLabel}</span></td></tr></table></td></tr><tr><td style="font-size:17px;line-height:24px;font-weight:bold;padding-bottom:10px;">Tareas en curso sin tiempo registrado hoy</td></tr><tr><td style="font-size:14px;line-height:22px;color:#454545;padding:16px;background-color:#F7F7F4;border-radius:12px;">${unloggedList}</td></tr><tr><td align="left" style="padding-top:24px;padding-bottom:18px;"><a href="${safeAppUrl}" style="display:inline-block;background-color:#1E1E1E;color:#F6F3EC;text-decoration:none;font-size:15px;line-height:20px;font-weight:bold;padding:15px 24px;border-radius:999px;">Abrir el ERP</a></td></tr><tr><td style="font-size:13px;line-height:20px;color:#555;">Podés administrar o desactivar este reporte diario desde tu Perfil en el ERP.</td></tr></table></td></tr><tr><td style="padding:20px 20px 0;font-size:12px;line-height:19px;color:#555;">Estudio Vuné · ERP interno · Cipolletti, Río Negro<br><a href="${safeAppUrl}" style="color:#1E1E1E;">Abrir ERP de Estudio Vuné</a><br>Este mensaje fue enviado desde no_reply@estudiovune.com.</td></tr></table></td></tr></table></body></html>`;
            const res = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${resendApiKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: resendFrom,
                to: [toEmail],
                subject: `Tu cierre de jornada · ${today} · ERP Estudio Vuné`,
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
        notification_id: notificationId,
        mode,
        email_status: emailStatus,
      });
    }

    return new Response(JSON.stringify({ ok: true, mode, processed: results.length, results }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[daily-workday-alerts]", err);
    return new Response(JSON.stringify({ ok: false, error: "No se pudieron procesar las alertas de jornada." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
