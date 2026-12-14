import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function escapeHtml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function resolvePrimaryEmailForVerifiedAddress(
  adminClient: ReturnType<typeof createClient>,
  normalizedEmail: string
): Promise<string> {
  const { data: emailRow } = await adminClient
    .from("user_emails")
    .select("user_id, is_primary, is_verified")
    .eq("email", normalizedEmail)
    .eq("is_verified", true)
    .maybeSingle();

  if (!emailRow?.user_id || emailRow.is_primary) {
    return normalizedEmail;
  }

  const { data: authUser } = await adminClient.auth.admin.getUserById(emailRow.user_id);
  return authUser?.user?.email?.toLowerCase().trim() || normalizedEmail;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY") ?? "";
    const resendFrom = Deno.env.get("RESEND_FROM_EMAIL") ?? "Estudio Vuné ERP <no_reply@estudiovune.com>";
    const appOrigin = Deno.env.get("ERP_APP_URL") ?? "https://erp-vune.vercel.app";

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const body = await req.json().catch(() => ({}));
    const action = body.action as string;

    if (action === "sign_in") {
      const normalizedEmail = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      if (!normalizedEmail || !password) {
        return new Response(JSON.stringify({ ok: false, error: "Ingresá tu correo y contraseña." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const authEmail = await resolvePrimaryEmailForVerifiedAddress(adminClient, normalizedEmail);
      const anonClient = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false },
      });
      const { data: signInData, error: signInErr } = await anonClient.auth.signInWithPassword({
        email: authEmail,
        password,
      });

      if (signInErr || !signInData?.session) {
        return new Response(JSON.stringify({ ok: false, error: "Correo o contraseña incorrectos." }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(
        JSON.stringify({
          ok: true,
          session: {
            access_token: signInData.session.access_token,
            refresh_token: signInData.session.refresh_token,
          },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "reset_password") {
      const normalizedEmail = String(body.email ?? "").trim().toLowerCase();
      const redirectTo = String(body.redirectTo ?? appOrigin);
      if (!normalizedEmail) {
        return new Response(JSON.stringify({ ok: false, error: "Ingresá tu correo electrónico." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const authEmail = await resolvePrimaryEmailForVerifiedAddress(adminClient, normalizedEmail);
      const anonClient = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false },
      });
      await anonClient.auth.resetPasswordForEmail(authEmail, { redirectTo });

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "verify_token") {
      const rawToken = String(body.token ?? "").trim();
      if (!rawToken) {
        return new Response(JSON.stringify({ ok: false, error: "Token requerido." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const tokenHash = await sha256Hex(rawToken);
      const { data: row, error: findErr } = await adminClient
        .from("user_emails")
        .select("id, email, is_verified, verification_expires_at")
        .eq("verification_token_hash", tokenHash)
        .maybeSingle();

      if (findErr || !row) {
        return new Response(JSON.stringify({ ok: false, error: "El enlace de verificación no es válido o ya fue utilizado." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (row.verification_expires_at && new Date(row.verification_expires_at).getTime() < Date.now()) {
        return new Response(JSON.stringify({ ok: false, error: "El enlace de verificación venció. Solicitá uno nuevo desde tu Perfil." }), {
          status: 410,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error: updErr } = await adminClient
        .from("user_emails")
        .update({
          is_verified: true,
          verified_at: new Date().toISOString(),
          verification_token_hash: null,
          verification_expires_at: null,
        })
        .eq("id", row.id);

      if (updErr) throw updErr;

      return new Response(JSON.stringify({ ok: true, email: row.email, verified: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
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
      return new Response(JSON.stringify({ ok: false, error: "Invalid token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;
    const { data: profile } = await adminClient
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", userId)
      .maybeSingle();

    if (!profile || !["admin", "designer"].includes(profile.role)) {
      return new Response(JSON.stringify({ ok: false, error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "add_email" || action === "resend_verification") {
      const normalizedEmail = String(body.email ?? "").trim().toLowerCase();
      if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return new Response(JSON.stringify({ ok: false, error: "Ingresá un correo electrónico válido." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const rawToken = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
      const tokenHash = await sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      let targetRowId = "";
      if (action === "add_email") {
        const { count } = await adminClient
          .from("user_emails")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId);

        if ((count ?? 0) >= 3) {
          return new Response(JSON.stringify({ ok: false, error: "Máximo 3 correos permitidos por usuario." }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const { data: inserted, error: insertErr } = await adminClient
          .from("user_emails")
          .insert({
            user_id: userId,
            email: normalizedEmail,
            is_primary: false,
            is_verified: false,
            verification_token_hash: tokenHash,
            verification_expires_at: expiresAt,
          })
          .select("id, email, is_primary, is_verified, created_at")
          .single();

        if (insertErr) {
          const msg = insertErr.message.includes("uq_user_emails_email_lower")
            ? "Ese correo ya está registrado en el sistema."
            : insertErr.message;
          return new Response(JSON.stringify({ ok: false, error: msg }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        targetRowId = inserted.id;
      } else {
        const { data: existing, error: exErr } = await adminClient
          .from("user_emails")
          .select("id, is_verified")
          .eq("user_id", userId)
          .eq("email", normalizedEmail)
          .maybeSingle();

        if (exErr || !existing) {
          return new Response(JSON.stringify({ ok: false, error: "Correo no encontrado en tu perfil." }), {
            status: 404,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (existing.is_verified) {
          return new Response(JSON.stringify({ ok: true, already_verified: true }), {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const { error: updErr } = await adminClient
          .from("user_emails")
          .update({ verification_token_hash: tokenHash, verification_expires_at: expiresAt })
          .eq("id", existing.id);
        if (updErr) throw updErr;
        targetRowId = existing.id;
      }

      const verifyUrl = `${appOrigin}/#verify-email?token=${encodeURIComponent(rawToken)}`;
      let emailStatus = "skipped_missing_resend_api_key";

      if (resendApiKey) {
        const html = `
          <div style="font-family: Inter, -apple-system, sans-serif; background: #F6F3EC; padding: 32px; color: #1E1E1E;">
            <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid rgba(91,51,33,0.12); border-radius: 16px; padding: 28px;">
              <p style="margin: 0 0 6px; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: rgba(30,30,30,0.55);">ERP Estudio Vuné · Validación de correo</p>
              <h1 style="margin: 0 0 12px; font-size: 22px;">Confirmá tu correo alternativo</h1>
              <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: rgba(30,30,30,0.78);">Hola ${escapeHtml(profile.full_name || "")}, solicitaste vincular <strong>${escapeHtml(normalizedEmail)}</strong> a tu cuenta del ERP de Estudio Vuné. Hacé clic en el botón para validarlo (válido por 24 horas):</p>
              <p style="margin: 0 0 22px;"><a href="${escapeHtml(verifyUrl)}" style="display: inline-block; background: #1E1E1E; color: #F6F3EC; text-decoration: none; padding: 12px 22px; border-radius: 999px; font-size: 13px; font-weight: 500;">Validar correo electrónico</a></p>
              <p style="margin: 0; font-size: 12px; color: rgba(30,30,30,0.55);">Si no solicitaste esto, podés ignorar este mensaje.</p>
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
            to: [normalizedEmail],
            subject: "Validá tu correo alternativo — ERP Estudio Vuné",
            html,
            text: `Hola ${profile.full_name || ""}, confirmá tu correo alternativo (${normalizedEmail}) abriendo este enlace (válido por 24 h): ${verifyUrl}`,
          }),
        });
        emailStatus = res.ok ? "sent" : `resend_error_${res.status}`;
      }

      return new Response(JSON.stringify({ ok: true, id: targetRowId, email: normalizedEmail, email_status: emailStatus }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: false, error: "Unsupported action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
