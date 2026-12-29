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

interface QuoteItem {
  concept?: string;
  description?: string;
  quantity?: number;
  unit_price?: number;
  subtotal?: number;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatCurrency(amount: number, currency = "ARS"): string {
  const formatted = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
  const normalized = String(currency || "ARS").toUpperCase();
  return normalized === "USD" || normalized === "U$D"
    ? `U$D ${formatted}`
    : `$ ${formatted}`;
}

function renderQuoteHtml(params: {
  quoteNumber: string;
  createdAt: string;
  status: string;
  currency: string;
  recipientName: string;
  recipientMeta: string;
  items: QuoteItem[];
  totalAmount: number;
  terms: string;
}): string {
  const rows = params.items.length
    ? params.items
        .map((item) => {
          const qty = Number(item.quantity ?? 1);
          const unit = Number(item.unit_price ?? 0);
          const sub = Number(item.subtotal ?? qty * unit);
          return `<tr>
            <td><strong>${escapeHtml(item.concept || "Ítem")}</strong>${item.description ? `<div class="desc">${escapeHtml(item.description)}</div>` : ""}</td>
            <td class="mono right">${qty}</td>
            <td class="mono right">${escapeHtml(formatCurrency(unit, params.currency))}</td>
            <td class="mono right">${escapeHtml(formatCurrency(sub, params.currency))}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="4" class="muted">Sin ítems detallados en el snapshot.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Presupuesto ${escapeHtml(params.quoteNumber)} — Estudio Vuné</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Averia+Gruesa+Libre&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root { --cream: #F6F3EC; --ink: #1E1E1E; --border: rgba(91,51,33,0.16); }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 36px; background: var(--cream); color: var(--ink); font-family: 'Inter', sans-serif; font-size: 13px; line-height: 1.5; }
    .sheet { max-width: 820px; margin: 0 auto; background: #FFFFFF; border: 1px solid var(--border); border-radius: 16px; padding: 40px; }
    header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid var(--border); padding-bottom: 20px; margin-bottom: 24px; }
    h1 { font-family: 'Averia Gruesa Libre', cursive; font-size: 32px; font-weight: 400; margin: 0; }
    .mono { font-family: 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
    .muted { color: rgba(30,30,30,0.68); }
    .right { text-align: right; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 28px; }
    .card { background: #F7F7F4; border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: rgba(30,30,30,0.65); border-bottom: 1px solid var(--border); padding: 10px 8px; }
    td { padding: 12px 8px; border-bottom: 1px solid var(--border); vertical-align: top; }
    .desc { font-size: 12px; color: rgba(30,30,30,0.68); margin-top: 2px; }
    .total-box { display: flex; justify-content: flex-end; margin-bottom: 28px; }
    .total-inner { min-width: 260px; background: #1E1E1E; color: #F6F3EC; border-radius: 12px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; }
    .terms { border-top: 1px solid var(--border); padding-top: 20px; font-size: 12px; color: rgba(30,30,30,0.78); white-space: pre-wrap; }
    @media print { body { background: #FFFFFF; padding: 0; } .sheet { border: none; border-radius: 0; padding: 0; } }
  </style>
</head>
<body>
  <article class="sheet">
    <header>
      <div>
        <h1>Estudio Vuné</h1>
        <div class="muted">Presupuesto comercial y anexo contractual</div>
      </div>
      <div class="right">
        <div class="mono" style="font-size: 16px; font-weight: 500;">${escapeHtml(params.quoteNumber)}</div>
        <div class="muted">Emitido: ${escapeHtml(params.createdAt)}</div>
        <div class="muted">Estado: ${escapeHtml(params.status.toUpperCase())}</div>
      </div>
    </header>
    <section class="meta-grid">
      <div class="card">
        <div class="muted" style="font-size: 11px; text-transform: uppercase;">Destinatario</div>
        <div style="font-weight: 600; margin-top: 4px;">${escapeHtml(params.recipientName)}</div>
        <div class="muted" style="font-size: 12px;">${escapeHtml(params.recipientMeta)}</div>
      </div>
      <div class="card">
        <div class="muted" style="font-size: 11px; text-transform: uppercase;">Emisor</div>
        <div style="font-weight: 600; margin-top: 4px;">Estudio Vuné</div>
        <div class="muted" style="font-size: 12px;">Moneda: ${escapeHtml(params.currency)}</div>
      </div>
    </section>
    <table>
      <thead>
        <tr>
          <th>Concepto / Detalle</th>
          <th class="right">Cant.</th>
          <th class="right">Unitario</th>
          <th class="right">Subtotal</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="total-box">
      <div class="total-inner">
        <span>Total presupuesto</span>
        <strong class="mono" style="font-size: 16px;">${escapeHtml(formatCurrency(params.totalAmount, params.currency))}</strong>
      </div>
    </div>
    <section class="terms">
      <strong>Términos y Condiciones</strong>
      <p>${escapeHtml(params.terms || "Validez de la propuesta: 15 días corridos. Forma de pago y alcances sujetos a confirmación por escrito con Estudio Vuné.")}</p>
    </section>
  </article>
</body>
</html>`;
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

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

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

    const { quote_id } = await req.json().catch(() => ({}));
    if (!quote_id) {
      return new Response(JSON.stringify({ error: "Falta indicar el presupuesto a generar." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: quote, error: quoteErr } = await adminClient
      .from("quotes")
      .select("*, client:clients(name, abbreviation, tax_id_cuit, industry), prospect:prospects(contact_name, company_name, email, phone)")
      .eq("id", quote_id)
      .single();

    if (quoteErr || !quote) {
      return new Response(JSON.stringify({ error: "No encontramos ese presupuesto." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (quote.status === "approved" && callerProfile.role !== "admin") {
      return new Response(
        JSON.stringify({ error: "Solo un administrador puede regenerar un presupuesto aprobado." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const recipientName = quote.client
      ? quote.client.name
      : (quote.prospect?.company_name || quote.prospect?.contact_name || "Destinatario");
    const recipientMeta = quote.client
      ? [quote.client.abbreviation, quote.client.tax_id_cuit, quote.client.industry].filter(Boolean).join(" · ")
      : [quote.prospect?.contact_name, quote.prospect?.email, quote.prospect?.phone].filter(Boolean).join(" · ");

    const html = renderQuoteHtml({
      quoteNumber: quote.quote_number,
      createdAt: new Date(quote.created_at).toLocaleDateString("es-AR"),
      status: quote.status,
      currency: quote.currency || "ARS",
      recipientName,
      recipientMeta,
      items: Array.isArray(quote.items_snapshot) ? quote.items_snapshot : [],
      totalAmount: Number(quote.total_amount ?? 0),
      terms: quote.terms_snapshot || "",
    });

    const storagePath = `quotes/${quote.quote_number}.html`;
    const { error: uploadErr } = await adminClient.storage
      .from("erp-documents")
      .upload(storagePath, new Blob([html], { type: "text/html; charset=utf-8" }), {
        contentType: "text/html; charset=utf-8",
        upsert: true,
      });

    if (uploadErr) throw uploadErr;

    await adminClient.from("quotes").update({ pdf_url: storagePath }).eq("id", quote.id);

    const { data: existingDoc } = await adminClient
      .from("documents")
      .select("id")
      .eq("quote_id", quote.id)
      .eq("doc_type", "quote_pdf")
      .maybeSingle();

    if (existingDoc) {
      await adminClient.from("documents").update({ file_url: storagePath, title: `Presupuesto ${quote.quote_number}` }).eq("id", existingDoc.id);
    } else {
      await adminClient.from("documents").insert({
        title: `Presupuesto ${quote.quote_number}`,
        file_url: storagePath,
        doc_type: "quote_pdf",
        client_id: quote.client_id,
        quote_id: quote.id,
        uploaded_by: callerProfile.id,
      });
    }

    const { data: signed, error: signedErr } = await adminClient.storage
      .from("erp-documents")
      .createSignedUrl(storagePath, 3600);

    if (signedErr) throw signedErr;

    return new Response(
      JSON.stringify({
        ok: true,
        quote_id: quote.id,
        quote_number: quote.quote_number,
        storage_path: storagePath,
        signed_url: signed.signedUrl,
        html,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[generate-quote-pdf]", err);
    return new Response(JSON.stringify({ ok: false, error: "No se pudo generar el documento del presupuesto." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
