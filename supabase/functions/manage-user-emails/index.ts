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
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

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
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY") ?? "";
    const resendFrom = Deno.env.get("RESEND_FROM_EMAIL") ?? "Estudio Vuné ERP <no_reply@estudiovune.com>";
    const appOrigin = getAppOrigin();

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

      if (!signInData.user?.email_confirmed_at) {
        return new Response(JSON.stringify({ ok: false, error: "Tu correo electrónico todavía no está verificado." }), {
          status: 403,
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
      await anonClient.auth.resetPasswordForEmail(authEmail, { redirectTo: appOrigin });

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
      return new Response(JSON.stringify({ ok: false, error: "Tu sesión venció o no estás autenticado. Volvé a iniciar sesión." }), {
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
      return new Response(JSON.stringify({ ok: false, error: "Sesión inválida o vencida. Volvé a iniciar sesión." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!userData.user.email_confirmed_at) {
      return new Response(
        JSON.stringify({ ok: false, error: "Tu correo electrónico todavía no está verificado." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userId = userData.user.id;
    const { data: profile } = await adminClient
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", userId)
      .maybeSingle();

    if (!profile || !["admin", "designer"].includes(profile.role)) {
      return new Response(JSON.stringify({ ok: false, error: "No tenés permisos para realizar esta acción." }), {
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

        if ((count ?? 0) >= 2) {
          return new Response(JSON.stringify({ ok: false, error: "Máximo 2 correos permitidos por usuario." }), {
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
            : "No se pudo registrar el correo alternativo.";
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
        const safeName = escapeHtml(profile.full_name || "equipo");
        const safeEmail = escapeHtml(normalizedEmail);
        const safeVerifyUrl = escapeHtml(verifyUrl);
        const html = `<!doctype html>
<html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Validá tu correo alternativo</title></head><body style="margin:0;padding:0;background-color:#F6F3EC;color:#1E1E1E;font-family:Arial,Helvetica,sans-serif;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${safeName}, confirmá que podés recibir mensajes en ${safeEmail}.</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F6F3EC;width:100%;"><tr><td align="center" style="padding:32px 12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:580px;"><tr><td style="padding:0 0 20px 20px;"><img src="${escapeHtml(appOrigin)}/assets/vune-logo-email.png" width="96" height="40" alt="Estudio Vuné" style="display:block;border:0;outline:none;text-decoration:none;height:auto;"></td></tr><tr><td style="background-color:#FFFFFF;border:1px solid #E6DED2;border-radius:20px;padding:36px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="font-size:12px;line-height:18px;font-weight:bold;letter-spacing:1.4px;text-transform:uppercase;color:#4A502D;padding-bottom:14px;">Correo alternativo</td></tr><tr><td style="font-size:30px;line-height:36px;font-weight:bold;padding-bottom:12px;">Hola, ${safeName}</td></tr><tr><td style="font-size:16px;line-height:25px;color:#454545;padding-bottom:24px;">Agregaste <strong>${safeEmail}</strong> como correo alternativo. Validalo dentro de las próximas 24 horas para confirmar que tenés acceso a esta dirección.</td></tr><tr><td align="left" style="padding-bottom:18px;"><a href="${safeVerifyUrl}" style="display:inline-block;background-color:#1E1E1E;color:#F6F3EC;text-decoration:none;font-size:15px;line-height:20px;font-weight:bold;padding:15px 24px;border-radius:999px;">Validar correo</a></td></tr><tr><td style="font-size:13px;line-height:20px;color:#555;">Si el botón no funciona, copiá este enlace en tu navegador:<br><a href="${safeVerifyUrl}" style="color:#4A502D;word-break:break-all;">${safeVerifyUrl}</a></td></tr></table></td></tr><tr><td style="padding:20px 20px 0;font-size:12px;line-height:19px;color:#555;">Estudio Vuné · ERP interno · Cipolletti, Río Negro<br><a href="${escapeHtml(appOrigin)}" style="color:#1E1E1E;">Abrir ERP de Estudio Vuné</a><br>Este mensaje fue enviado desde no_reply@estudiovune.com.</td></tr></table></td></tr></table></body></html>`;

        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resendFrom,
            to: [normalizedEmail],
            subject: "Validá tu correo alternativo · ERP Estudio Vuné",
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

    return new Response(JSON.stringify({ ok: false, error: "Acción no soportada." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[manage-user-emails]", err);
    return new Response(JSON.stringify({ ok: false, error: "Ocurrió un error inesperado al procesar la solicitud." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
