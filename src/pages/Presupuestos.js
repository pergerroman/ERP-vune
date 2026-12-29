import { localizeError } from '../utils/errors.js';
import { DEFAULT_TIMEZONE, bindCuitInput, formatCuit, formatMoney, isValidCuit, localDateKey, toArs } from '../utils/formatters.js';
import { escapeHtml, formatDate } from '../utils/html.js';

const statuses = {
  draft: ['Borrador', ''],
  sent: ['Enviado', 'status-warn'],
  approved: ['Aprobado', 'status-ok'],
  rejected: ['Rechazado', 'status-danger'],
};

const safe = (value) => escapeHtml(value ?? '');
const isUsdCurrency = (currency) => {
  const upper = String(currency ?? 'ARS').trim().toUpperCase();
  return upper === 'USD' || upper === 'U$D';
};
const normalizeCurrency = (currency) => (isUsdCurrency(currency) ? 'USD' : 'ARS');
const formatQuoteDate = (value, timezone = DEFAULT_TIMEZONE) => (value
  ? formatDate(value, { day: '2-digit', month: 'short', year: 'numeric', timeZone: timezone }, timezone)
  : '—');
const total = (items) => (items ?? []).reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_price || 0), 0);

const recipientName = (quote, clients, prospects) => (
  quote.client_id
    ? clients.find((item) => item.id === quote.client_id)?.name || quote.client_name || 'Cliente'
    : prospects.find((item) => item.id === quote.prospect_id)?.company_name
      || prospects.find((item) => item.id === quote.prospect_id)?.contact_name
      || quote.prospect_name
      || 'Prospecto'
);

const badge = (status) => `<span class="inline-flex rounded-full px-2.5 py-1 text-[11px] ${statuses[status]?.[1] || 'status-warn'}">${statuses[status]?.[0] || 'Borrador'}</span>`;

function attachLightDismiss(dialog) {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (event) => {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (event) => {
    pressedOutside = isOutside(event);
  });
  dialog.addEventListener('pointerup', (event) => {
    if (pressedOutside && isOutside(event)) dialog.close();
    pressedOutside = false;
  });
}

function quoteDialog(clients, prospects) {
  return `<dialog id="quote-dialog" closedby="closerequest" aria-labelledby="quote-dialog-title" class="manual-dialog w-[min(760px,calc(100vw-28px))] rounded-2xl border border-[var(--border-default)] bg-white p-0">
    <form id="quote-form" class="space-y-5 p-6 sm:p-8">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-[11px] muted">Flujo 5 · Nueva propuesta</p>
          <h2 id="quote-dialog-title" class="page-title text-[28px]">Nuevo presupuesto</h2>
        </div>
        <button class="quote-close rounded-full px-2 text-xl" type="button" aria-label="Cerrar">×</button>
      </div>
      <fieldset class="space-y-3">
        <legend class="mb-2 text-[13px] font-semibold">Destinatario</legend>
        <div class="grid gap-2 sm:grid-cols-3">
          <label class="rounded-xl border border-[var(--border-default)] p-3 text-[12px]"><input type="radio" name="recipient_type" value="client" checked> Cliente existente</label>
          <label class="rounded-xl border border-[var(--border-default)] p-3 text-[12px]"><input type="radio" name="recipient_type" value="new"> Nuevo cliente completo</label>
          <label class="rounded-xl border border-[var(--border-default)] p-3 text-[12px]"><input type="radio" name="recipient_type" value="prospect"> Cliente rápido</label>
        </div>
      </fieldset>
      <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-end">
        <div class="recipient-fields" data-fields="client">
          <label class="block text-[12px]">Cliente *
            <select class="form-control mt-1 block w-full" name="client_id" required>
              <option value="">Elegir cliente</option>
              ${clients.map((c) => `<option value="${safe(c.id)}">${safe(c.name)}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="recipient-fields hidden space-y-3 sm:col-span-2" data-fields="new">
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="text-[12px]">Nombre *<input class="form-control mt-1 w-full" name="new_name" maxlength="160" disabled></label>
            <label class="text-[12px]">Abreviatura *<input class="form-control mt-1 w-full" name="new_abbreviation" maxlength="8" disabled></label>
            <label class="text-[12px]">CUIT<input class="form-control tabular-nums mt-1 w-full" name="new_tax_id_cuit" maxlength="13" inputmode="numeric" placeholder="00-00000000-0" disabled></label>
            <label class="text-[12px]">Rubro<input class="form-control mt-1 w-full" name="new_industry" disabled></label>
          </div>
        </div>
        <div class="recipient-fields hidden space-y-3 sm:col-span-2" data-fields="prospect">
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="text-[12px]">Nombre de contacto *<input class="form-control mt-1 w-full" name="contact_name" maxlength="160" disabled></label>
            <label class="text-[12px]">Empresa<input class="form-control mt-1 w-full" name="company_name" disabled></label>
            <label class="text-[12px]">Email<input class="form-control mt-1 w-full" type="email" name="email" disabled></label>
            <label class="text-[12px]">Teléfono<input class="form-control mt-1 w-full" name="phone" disabled></label>
          </div>
        </div>
        <label class="block text-[12px]">Moneda *
          <select id="quote-currency" class="form-control mt-1 block w-full" name="currency" required>
            <option value="ARS" selected>ARS ($)</option>
            <option value="USD">U$D (USD)</option>
          </select>
        </label>
      </div>
      <div>
        <div class="mb-2 flex items-center justify-between">
          <h3 class="text-[13px] font-semibold">Ítems</h3>
          <button id="add-quote-item" class="rounded-full border border-[var(--border-default)] px-3 py-1 text-[12px]" type="button">+ Agregar ítem</button>
        </div>
        <div id="quote-items" class="space-y-2"></div>
        <div class="mt-3 text-right text-[13px]">Total <output id="quote-total" class="tabular-nums ml-2 font-semibold">${formatMoney(0, 'ARS')}</output></div>
      </div>
      <label class="block text-[12px]">Términos y condiciones
        <textarea class="form-control mt-1 block min-h-20 w-full" name="terms_snapshot" placeholder="Validez, forma de pago y condiciones…"></textarea>
      </label>
      <p id="quote-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
      <div class="flex flex-wrap justify-end gap-2">
        <button class="quote-close rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button>
        <button class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] text-[var(--action-primary-fg)]" type="submit">Guardar borrador</button>
      </div>
    </form>
  </dialog>`;
}

function convertProspectDialog() {
  return `<dialog id="quote-convert-dialog" closedby="closerequest" aria-labelledby="quote-convert-title" class="manual-dialog w-[min(460px,calc(100vw-28px))] rounded-2xl border border-[var(--border-default)] bg-white p-0">
    <form id="quote-convert-form" class="space-y-4 p-6">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-[11px] muted">Conversión de cliente rápido</p>
          <h2 id="quote-convert-title" class="page-title text-[24px]">Convertir a cliente</h2>
        </div>
        <button class="quote-convert-close rounded-full px-2 text-xl" type="button" aria-label="Cerrar">×</button>
      </div>
      <input type="hidden" name="quote_id" />
      <input type="hidden" name="prospect_id" />
      <label class="block text-[12px]">Abreviatura *
        <input class="form-control mt-1 block w-full uppercase" name="abbreviation" maxlength="8" required placeholder="Ej. VUNE" />
      </label>
      <label class="block text-[12px]">CUIT
        <input id="quote-convert-cuit" class="form-control tabular-nums mt-1 block w-full" name="tax_id_cuit" maxlength="13" inputmode="numeric" placeholder="00-00000000-0" />
      </label>
      <label class="block text-[12px]">Rubro
        <input class="form-control mt-1 block w-full" name="industry" maxlength="120" placeholder="Ej. Diseño / Gastronomía" />
      </label>
      <p id="quote-convert-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
      <div class="flex flex-wrap justify-end gap-2">
        <button class="quote-convert-close rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px]" type="button">Cancelar</button>
        <button id="quote-convert-submit" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] text-[var(--action-primary-fg)]" type="submit">Convertir cliente</button>
      </div>
    </form>
  </dialog>`;
}

export function renderPresupuestos({ quotes = [], clients = [], prospects = [], role = '', exchangeRate = null, timezone = DEFAULT_TIMEZONE } = {}) {
  const nowPrefix = localDateKey(new Date(), timezone).slice(0, 7);
  const hasValidRate = Number.isFinite(Number(exchangeRate)) && Number(exchangeRate) > 0;
  const hasUsdQuotes = quotes.some((q) => isUsdCurrency(q.currency));
  const monthQuotes = quotes.filter((q) => q.created_at && localDateKey(q.created_at, timezone).slice(0, 7) === nowPrefix);
  let monthTotalArs = 0;
  let unconvertedMonthCount = 0;
  for (const q of monthQuotes) {
    const converted = toArs(q.total_amount, q.currency || 'ARS', exchangeRate);
    if (converted === null) unconvertedMonthCount += 1;
    else monthTotalArs += converted;
  }

  const convertedCount = quotes.filter((q) => ['approved', 'rejected'].includes(q.status)).length;
  const rate = convertedCount ? Math.round((quotes.filter((q) => q.status === 'approved').length / convertedCount) * 100) : 0;
  const pending = quotes.filter((q) => q.status === 'sent').length;

  const rows = quotes.map((q) => {
    const name = recipientName(q, clients, prospects);
    const isProspect = !q.client_id && q.prospect_id;
    const prospect = prospects.find((p) => p.id === q.prospect_id);
    const locked = q.status === 'approved' && role !== 'admin';
    const pdfDisabled = q.status === 'approved' && role !== 'admin' && !q.pdf_url;
    const currency = normalizeCurrency(q.currency);
    const isUsd = currency === 'USD';
    const arsEquivalent = isUsd ? toArs(q.total_amount, currency, exchangeRate) : null;

    return `<tr class="border-t border-[var(--border-default)] hover:bg-[var(--surface-subtle)]" data-id="${safe(q.id)}">
      <td class="px-4 py-4 tabular-nums text-[12px]">${safe(q.quote_number)}</td>
      <td class="px-4 py-4">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[13px] font-medium">${safe(name)}</span>
          <span class="rounded-full border border-[var(--border-default)] px-2 py-0.5 text-[10px]">${isProspect ? 'Cliente rápido' : 'Cliente'}</span>
        </div>
      </td>
      <td class="px-4 py-4 text-[12px] muted">${formatQuoteDate(q.created_at, timezone)}</td>
      <td class="px-4 py-4 text-right tabular-nums text-[12px]">
        <span class="block font-medium">${safe(formatMoney(q.total_amount, currency))}</span>
        ${isUsd ? `<span class="block text-[10px] muted">${arsEquivalent != null ? `≈ ${safe(formatMoney(arsEquivalent, 'ARS'))}` : 'Sin tipo de cambio'}</span>` : ''}
      </td>
      <td class="px-4 py-4">${locked ? '<span class="status-ok rounded-full px-2.5 py-1 text-[11px]">Aprobado · bloqueado (solo admin)</span>' : badge(q.status)}</td>
      <td class="px-4 py-4">
        <div class="flex flex-wrap justify-end gap-1">
          <button class="quote-pdf rounded-full px-3 py-1 text-[11px] hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-45" data-id="${safe(q.id)}" type="button" ${pdfDisabled ? 'disabled title="Solo un administrador puede generar el PDF de un presupuesto aprobado"' : ''}>${q.pdf_url ? 'Ver PDF' : 'Generar PDF'}</button>
          <select aria-label="Cambiar estado ${safe(q.quote_number)}" class="form-control quote-status !min-h-8 !py-1 !text-[11px]" data-id="${safe(q.id)}" ${locked ? 'disabled' : ''}>
            <option value="draft" ${q.status === 'draft' ? 'selected' : ''}>Borrador</option>
            <option value="sent" ${q.status === 'sent' ? 'selected' : ''}>Enviado</option>
            <option value="approved" ${q.status === 'approved' ? 'selected' : ''} ${role !== 'admin' && q.status !== 'approved' ? 'disabled' : ''}>Aprobado</option>
            <option value="rejected" ${q.status === 'rejected' ? 'selected' : ''}>Rechazado</option>
          </select>
          ${isProspect && !prospect?.converted_client_id ? `<button class="quote-convert rounded-full px-2 py-1 text-[11px] status-info" data-id="${safe(q.id)}" data-prospect="${safe(q.prospect_id)}" type="button">Convertir</button>` : ''}
          <button class="quote-duplicate rounded-full px-2 py-1 text-[11px] hover:bg-[var(--surface-hover)]" data-id="${safe(q.id)}" type="button" ${locked ? 'disabled' : ''}>Duplicar</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  const warningBanner = hasUsdQuotes && !hasValidRate
    ? `<div class="status-warn flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--status-warn-fg)]/25 px-4 py-3 text-[12px]" role="status">
        <span>Hay presupuestos en <strong>U$D</strong> sin tipo de cambio configurado. Configuralo en <a href="#configuracion" class="underline font-medium">Configuración</a> para incluirlos en los totales en ARS.</span>
      </div>`
    : '';

  return `<section class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="text-[11px] uppercase tracking-wide muted">Comercial</p>
        <h1 class="page-title text-[36px] leading-tight">Presupuestos</h1>
        <p class="mt-1 text-[13px] muted">Cotizaciones, propuestas comerciales y seguimiento.</p>
      </div>
      <button id="new-quote" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] text-[var(--action-primary-fg)]">+ Nuevo presupuesto</button>
    </div>
    ${warningBanner}
    <p id="quotes-feedback" class="hidden rounded-xl border border-[var(--status-danger-fg)]/30 bg-[var(--status-danger-bg)] px-4 py-3 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
    <section aria-label="Indicadores de presupuestos" class="grid gap-4 md:grid-cols-3">
      <article class="panel !p-5"><p class="text-[12px] muted">Tasa de conversión</p><p class="tabular-nums mt-3 text-3xl">${rate}%</p></article>
      <article class="panel !p-5">
        <p class="text-[12px] muted">Cotizado en el mes (ARS)</p>
        <p class="tabular-nums mt-3 text-xl">${safe(formatMoney(monthTotalArs, 'ARS'))}</p>
        ${unconvertedMonthCount ? `<p class="mt-1 text-[11px] text-[var(--status-warn-fg)]">+ ${unconvertedMonthCount} en U$D sin convertir</p>` : ''}
      </article>
      <article class="panel !p-5"><p class="text-[12px] muted">Pendientes de aprobación</p><p class="mt-3 text-2xl">${pending} <span class="text-[13px] muted">presupuestos</span></p></article>
    </section>
    <section class="panel !p-4">
      <div class="flex flex-wrap gap-3">
        <label class="min-w-56 flex-1"><span class="sr-only">Buscar presupuesto o destinatario</span><input id="quote-search" class="form-control w-full" placeholder="Buscar presupuesto o destinatario…"></label>
        <label><span class="sr-only">Filtrar por estado</span><select id="quote-filter-status" class="form-control"><option value="all">Todos los estados</option><option value="draft">Borrador</option><option value="sent">Enviado</option><option value="approved">Aprobado</option><option value="rejected">Rechazado</option></select></label>
        <label><span class="sr-only">Tipo de destinatario</span><select id="quote-filter-recipient" class="form-control"><option value="all">Todos</option><option value="client">Clientes</option><option value="prospect">Prospectos</option></select></label>
      </div>
    </section>
    <section class="panel !p-0 overflow-hidden" aria-label="Listado de presupuestos">
      <div tabindex="0" role="region" aria-label="Tabla de presupuestos" data-preserve-scroll="quotes-table" class="overflow-x-auto">
        <table class="w-full min-w-[980px] border-collapse text-left">
          <thead class="bg-[var(--table-head)]">
            <tr class="text-[10px] uppercase tracking-wide muted">
              <th class="px-4 py-3">N° Presupuesto</th>
              <th class="px-4 py-3">Destinatario</th>
              <th class="px-4 py-3">Fecha</th>
              <th class="px-4 py-3 text-right">Total</th>
              <th class="px-4 py-3">Estado</th>
              <th class="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody id="quotes-body">${rows || '<tr><td colspan="6" class="px-5 py-14 text-center text-[13px] muted">Todavía no hay presupuestos. Creá el primero con “Nuevo presupuesto”.</td></tr>'}</tbody>
        </table>
      </div>
    </section>
    ${quoteDialog(clients, prospects)}
    ${convertProspectDialog()}
  </section>`;
}

export function bindPresupuestos({
  quotes = [],
  clients = [],
  prospects = [],
  exchangeRate = null,
  timezone = DEFAULT_TIMEZONE,
  onCreate = async () => {},
  onStatus = async () => {},
  onDuplicate = async () => {},
  onConvert = async () => {},
  onPdf = async () => {},
  onRefresh = () => {},
} = {}) {
  const dialog = document.querySelector('#quote-dialog');
  const form = document.querySelector('#quote-form');
  const items = document.querySelector('#quote-items');
  const currencySelect = document.querySelector('#quote-currency');
  const convertDialog = document.querySelector('#quote-convert-dialog');
  const convertForm = document.querySelector('#quote-convert-form');
  const feedback = document.querySelector('#quotes-feedback');

  const showFeedback = (message) => {
    if (!feedback) return;
    feedback.textContent = message;
    feedback.classList.toggle('hidden', !message);
  };

  const activeCurrency = () => normalizeCurrency(currencySelect?.value || 'ARS');

  const addItem = (entry = {}) => {
    const curLabel = activeCurrency() === 'USD' ? 'U$D' : 'ARS';
    const row = document.createElement('div');
    row.className = 'quote-item grid gap-2 sm:grid-cols-[1fr_1.4fr_90px_130px_36px]';
    row.innerHTML = `<input class="form-control" name="concept" placeholder="Concepto" aria-label="Concepto" required value="${safe(entry.concept)}"><input class="form-control" name="description" placeholder="Descripción" aria-label="Descripción" value="${safe(entry.description)}"><input class="form-control tabular-nums" name="quantity" type="number" min="0.01" step="0.01" aria-label="Cantidad" value="${entry.quantity || 1}" required><input class="form-control tabular-nums" name="unit_price" type="number" min="0" step="0.01" aria-label="Precio unitario ${curLabel}" placeholder="Precio ${curLabel}" value="${entry.unit_price || ''}" required><button type="button" class="remove-quote-item rounded-full border border-[var(--border-default)]" aria-label="Quitar ítem">×</button>`;
    items?.append(row);
  };

  const recalc = () => {
    const value = [...(items?.querySelectorAll('.quote-item') || [])].reduce(
      (sum, row) => sum + Number(row.querySelector('[name=quantity]').value || 0) * Number(row.querySelector('[name=unit_price]').value || 0),
      0
    );
    const totalNode = document.querySelector('#quote-total');
    if (totalNode) totalNode.textContent = formatMoney(value, activeCurrency());
  };

  const updateCurrencyPlaceholders = () => {
    const curLabel = activeCurrency() === 'USD' ? 'U$D' : 'ARS';
    items?.querySelectorAll('[name="unit_price"]').forEach((input) => {
      input.setAttribute('aria-label', `Precio unitario ${curLabel}`);
      input.placeholder = `Precio ${curLabel}`;
    });
    recalc();
  };

  const syncRecipientFields = (kind = 'client') => {
    form?.querySelectorAll('[name="recipient_type"]').forEach((radio) => {
      radio.checked = radio.value === kind;
    });
    document.querySelectorAll('.recipient-fields').forEach((el) => {
      const active = el.dataset.fields === kind;
      el.classList.toggle('hidden', !active);
      el.querySelectorAll('input,select').forEach((control) => {
        control.disabled = !active;
        control.required = active && ['client_id', 'new_name', 'new_abbreviation', 'contact_name'].includes(control.name);
      });
    });
  };

  addItem();
  // Diálogos de edición con cierre explícito para evitar pérdida de datos al tipear

  bindCuitInput(form?.querySelector('[name="new_tax_id_cuit"]'));
  bindCuitInput(convertForm?.querySelector('[name="tax_id_cuit"]'));

  document.querySelector('#new-quote')?.addEventListener('click', () => {
    const errorNode = document.querySelector('#quote-error');
    if (errorNode) errorNode.textContent = '';
    form?.reset();
    syncRecipientFields('client');
    if (items) items.innerHTML = '';
    addItem();
    recalc();
    dialog?.showModal();
  });
  document.querySelectorAll('.quote-close').forEach((b) => b.addEventListener('click', () => dialog?.close()));
  document.querySelectorAll('.quote-convert-close').forEach((b) => b.addEventListener('click', () => convertDialog?.close()));

  document.querySelectorAll('[name=recipient_type]').forEach((radio) => radio.addEventListener('change', () => {
    syncRecipientFields(radio.value);
  }));

  currencySelect?.addEventListener('change', updateCurrencyPlaceholders);
  items?.addEventListener('input', recalc);
  items?.addEventListener('click', (event) => {
    if (event.target.closest('.remove-quote-item')) {
      if (items.children.length > 1) event.target.closest('.quote-item').remove();
      recalc();
    }
  });
  document.querySelector('#add-quote-item')?.addEventListener('click', () => addItem());

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorNode = document.querySelector('#quote-error');
    if (errorNode) errorNode.textContent = '';
    const data = new FormData(form);
    const kind = data.get('recipient_type');
    const currency = normalizeCurrency(data.get('currency'));
    if (kind === 'new') {
      const rawCuit = String(data.get('new_tax_id_cuit') || '').trim();
      if (rawCuit && !isValidCuit(rawCuit)) {
        if (errorNode) errorNode.textContent = 'Ingresá un CUIT válido (00-00000000-0).';
        return;
      }
      if (rawCuit) data.set('new_tax_id_cuit', formatCuit(rawCuit));
    }
    const itemSnapshot = [...(items?.querySelectorAll('.quote-item') || [])].map((row) => Object.fromEntries(
      ['concept', 'description', 'quantity', 'unit_price'].map((name) => [
        name,
        name === 'quantity' || name === 'unit_price'
          ? Number(row.querySelector(`[name=${name}]`).value)
          : row.querySelector(`[name=${name}]`).value.trim(),
      ])
    ));
    try {
      await onCreate({
        kind,
        data,
        items_snapshot: itemSnapshot,
        terms_snapshot: String(data.get('terms_snapshot') || ''),
        total_amount: total(itemSnapshot),
        currency,
      });
      dialog?.close();
      await onRefresh();
    } catch (error) {
      if (errorNode) errorNode.textContent = localizeError(error, 'No se pudo guardar el presupuesto.');
    }
  });

  function filterRows() {
    const query = document.querySelector('#quote-search')?.value.trim().toLowerCase() || '';
    const status = document.querySelector('#quote-filter-status')?.value || 'all';
    const recipient = document.querySelector('#quote-filter-recipient')?.value || 'all';
    document.querySelectorAll('#quotes-body tr[data-id]').forEach((row) => {
      const q = quotes.find((item) => item.id === row.dataset.id);
      if (!q) return;
      const name = recipientName(q, clients, prospects).toLowerCase();
      const matchQuery = !query || String(q.quote_number || '').toLowerCase().includes(query) || name.includes(query);
      const matchStatus = status === 'all' || q.status === status;
      const matchRecipient = recipient === 'all'
        || (recipient === 'client' && Boolean(q.client_id))
        || (recipient === 'prospect' && !q.client_id);
      row.hidden = !(matchQuery && matchStatus && matchRecipient);
    });
  }

  document.querySelector('#quote-search')?.addEventListener('input', filterRows);
  document.querySelector('#quote-filter-status')?.addEventListener('change', filterRows);
  document.querySelector('#quote-filter-recipient')?.addEventListener('change', filterRows);

  document.querySelectorAll('.quote-status').forEach((select) => select.addEventListener('change', async () => {
    showFeedback('');
    try {
      await onStatus(select.dataset.id, select.value);
      await onRefresh();
    } catch (error) {
      select.value = quotes.find((q) => q.id === select.dataset.id)?.status || 'draft';
      showFeedback(localizeError(error, 'No se pudo cambiar el estado del presupuesto.'));
    }
  }));

  document.querySelectorAll('.quote-duplicate').forEach((button) => button.addEventListener('click', async () => {
    showFeedback('');
    try {
      await onDuplicate(button.dataset.id);
      await onRefresh();
    } catch (error) {
      showFeedback(localizeError(error, 'No se pudo duplicar el presupuesto.'));
    }
  }));

  document.querySelectorAll('.quote-convert').forEach((button) => button.addEventListener('click', () => {
    if (!convertForm || !convertDialog) return;
    convertForm.reset();
    convertForm.elements.quote_id.value = button.dataset.id || '';
    convertForm.elements.prospect_id.value = button.dataset.prospect || '';
    const errNode = document.querySelector('#quote-convert-error');
    if (errNode) errNode.textContent = '';
    convertDialog.showModal();
  }));

  convertForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errNode = document.querySelector('#quote-convert-error');
    if (errNode) errNode.textContent = '';
    const submitBtn = document.querySelector('#quote-convert-submit');
    const data = new FormData(convertForm);
    const abbreviation = String(data.get('abbreviation') || '').trim().toUpperCase();
    const rawCuit = String(data.get('tax_id_cuit') || '').trim();
    const industry = String(data.get('industry') || '').trim();

    if (!abbreviation) {
      if (errNode) errNode.textContent = 'Ingresá una abreviatura para el cliente.';
      return;
    }
    if (rawCuit && !isValidCuit(rawCuit)) {
      if (errNode) errNode.textContent = 'Ingresá un CUIT válido (00-00000000-0).';
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    try {
      await onConvert(data.get('quote_id'), data.get('prospect_id'), {
        abbreviation,
        tax_id_cuit: rawCuit ? formatCuit(rawCuit) : '',
        industry,
      });
      convertDialog?.close();
      await onRefresh();
    } catch (error) {
      if (errNode) errNode.textContent = localizeError(error, 'No se pudo convertir el prospecto.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  document.querySelectorAll('.quote-pdf').forEach((button) => button.addEventListener('click', async () => {
    showFeedback('');
    try {
      const quote = quotes.find((item) => item.id === button.dataset.id);
      const result = await onPdf(quote);
      if (result?.signed_url) {
        window.open(result.signed_url, '_blank', 'noopener,noreferrer');
      } else {
        const html = result?.html || printableQuote(quote, recipientName(quote, clients, prospects), exchangeRate, timezone);
        const win = window.open('', '_blank');
        if (win) {
          win.opener = null;
          win.document.write(html);
          win.document.close();
          win.focus();
          win.print();
        }
      }
    } catch (error) {
      showFeedback(localizeError(error, 'No se pudo generar el PDF del presupuesto.'));
    }
  }));
}

function printableQuote(quote, name, exchangeRate = null, timezone = DEFAULT_TIMEZONE) {
  const currency = normalizeCurrency(quote?.currency);
  const arsTotal = currency === 'USD' ? toArs(quote?.total_amount, currency, exchangeRate) : null;
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>${safe(quote.quote_number)}</title><style>body{font:14px Arial;max-width:760px;margin:48px auto;color:#1e1e1e}h1{font-size:26px}table{width:100%;border-collapse:collapse;margin-top:24px}td,th{padding:10px;border-bottom:1px solid #ddd;text-align:left}.num{text-align:right}footer{margin-top:32px;white-space:pre-wrap}</style><h1>Presupuesto ${safe(quote.quote_number)}</h1><p>${safe(name)} · ${formatQuoteDate(quote.created_at, timezone)} · Moneda: ${safe(currency)}</p><table><thead><tr><th>Concepto</th><th>Descripción</th><th class="num">Cant.</th><th class="num">Precio</th></tr></thead><tbody>${(quote.items_snapshot || []).map((item) => `<tr><td>${safe(item.concept)}</td><td>${safe(item.description)}</td><td class="num">${safe(item.quantity)}</td><td class="num">${safe(formatMoney(item.unit_price, currency))}</td></tr>`).join('')}</tbody></table><h2 class="num">Total ${safe(formatMoney(quote.total_amount, currency))}</h2>${arsTotal != null ? `<p class="num">Equivalente estimado: ${safe(formatMoney(arsTotal, 'ARS'))}</p>` : ''}<footer>${safe(quote.terms_snapshot)}</footer></html>`;
}
