import { localizeError } from '../utils/errors.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { listDocuments, createDocument, uploadDocument, createDocumentSignedUrl } from '../services/documents.js';
import { escapeHtml } from '../utils/html.js';

const money = (value) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(Number(value) || 0);
const TYPES = { invoice: 'Factura', receipt: 'Recibo', contract: 'Contrato', quote_pdf: 'Presupuesto', brief: 'Brief', other: 'Otro' };
const TYPE_STYLES = { invoice: 'status-ok', receipt: 'status-info', contract: 'status-warn', quote_pdf: '', brief: 'status-info', other: '' };
const safe = (value) => escapeHtml(value ?? '');
const hourText = (hours) => `${Number(hours || 0).toFixed(2)} h`;
const duration = (entry) => entry.ended_at ? Math.max(0, (new Date(entry.ended_at) - new Date(entry.started_at)) / 3600000) : 0;
const projectId = (project) => project.id;
const clientId = (project) => project.client_id ?? project.clientId ?? project.client?.id;
const projectName = (project) => project.name ?? project.title ?? 'Proyecto';
const clientName = (project, clients) => project.client?.name ?? clients.find((client) => client.id === clientId(project))?.name ?? '—';
const localMonth = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const monthBounds = (month) => { const [year, value] = month.split('-').map(Number); return { from: new Date(year, value - 1, 1), to: new Date(year, value, 1) }; };

function dateLabel(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
}

function summaryRows({ projects, clients, entries, month, grouping, profitabilities }) {
  const bounds = monthBounds(month);
  const inMonth = entries.filter((entry) => { const date = new Date(entry.started_at); return date >= bounds.from && date < bounds.to; });
  const projectSummaries = projects.map((project) => {
    const projectEntries = inMonth.filter((entry) => entry.project_id === project.id);
    const hours = projectEntries.reduce((sum, entry) => sum + duration(entry), 0);
    const billableHours = projectEntries.filter((entry) => entry.is_billable).reduce((sum, entry) => sum + duration(entry), 0);
    const billableAmount = project.billing_type === 'fixed' ? Number(project.fixed_amount || 0) : billableHours * Number(project.hourly_rate || 0);
    const profit = profitabilities[project.id];
    const allHours = projectEntries.reduce((sum, entry) => sum + duration(entry), 0);
    const actualRate = profit?.effective_hourly_rate ?? (project.billing_type === 'fixed' ? (allHours ? Number(project.fixed_amount || 0) / allHours : 0) : Number(project.hourly_rate || 0));
    const totalBillable = profit?.estimated_billable_amount ?? billableAmount;
    return { project, client: clientName(project, clients), hours, billableHours, actualRate, billableAmount: totalBillable };
  });
  if (grouping === 'cliente') {
    const grouped = new Map();
    for (const row of projectSummaries) {
      const key = clientId(row.project) || 'none';
      if (!grouped.has(key)) grouped.set(key, { project: { id: key, name: row.client, billing_type: 'mixed' }, client: row.client, hours: 0, billableHours: 0, actualRate: 0, billableAmount: 0, weightedRate: 0 });
      const group = grouped.get(key); group.hours += row.hours; group.billableHours += row.billableHours; group.billableAmount += row.billableAmount; group.weightedRate += row.actualRate * row.hours;
    }
    return [...grouped.values()].map((row) => ({ ...row, actualRate: row.hours ? row.weightedRate / row.hours : 0 }));
  }
  if (grouping === 'tipo') {
    return ['billable', 'internal'].map((kind) => {
      const selected = inMonth.filter((entry) => Boolean(entry.is_billable) === (kind === 'billable'));
      const hours = selected.reduce((sum, entry) => sum + duration(entry), 0);
      const billableAmount = projectSummaries.reduce((sum, row) => sum + (row.project.billing_type === 'hourly' ? row.billableAmount * ((row.billableHours || 0) ? selected.filter((entry) => entry.project_id === row.project.id).reduce((h, entry) => h + duration(entry), 0) / row.billableHours : 0) : (kind === 'billable' ? row.billableAmount : 0)), 0);
      return { project: { id: kind, name: kind === 'billable' ? 'Horas facturables' : 'Horas internas', billing_type: 'mixed' }, client: '—', hours, billableHours: kind === 'billable' ? hours : 0, actualRate: hours ? billableAmount / hours : 0, billableAmount };
    });
  }
  return projectSummaries;
}

function docRow(doc, clients, projects, quotes) {
  const client = clients.find((item) => item.id === doc.client_id);
  const project = projects.find((item) => item.id === doc.project_id);
  const quote = quotes.find((item) => item.id === doc.quote_id);
  return `<li class="document-row flex items-center justify-between gap-3 px-5 py-4" data-document-row data-type="${safe(doc.doc_type)}" data-client="${safe(doc.client_id || '')}">
    <div class="min-w-0"><strong class="block truncate text-[12px] font-medium" title="${safe(doc.file_name)}">${safe(doc.file_name || doc.title || 'Archivo')}</strong><div class="mt-1 flex flex-wrap items-center gap-2"><span class="${TYPE_STYLES[doc.doc_type] || ''} rounded-full px-2 py-0.5 text-[10px]">${safe(TYPES[doc.doc_type] || 'Otro')}</span><span class="text-[11px] muted">${safe(client?.name || 'Sin cliente')}</span>${project ? `<span class="text-[11px] muted">${safe(projectName(project))}</span>` : ''}${quote ? `<span class="text-[11px] muted">${safe(quote.quote_number || 'Presupuesto')}</span>` : ''}<time class="tabular-nums text-[10px] muted">${dateLabel(doc.created_at)}</time></div></div>
    <div class="shrink-0"><button type="button" class="document-open rounded-full border border-[var(--border-default)] px-3 py-1.5 text-[10px] hover:bg-[var(--surface-hover)]" data-path="${safe(doc.file_path || doc.storage_path || '')}" data-name="${safe(doc.file_name || 'documento')}">Ver / Descargar</button></div>
  </li>`;
}

function uploadDialog(clients, projects, quotes) {
  return `<dialog id="document-dialog" class="manual-dialog w-[min(620px,calc(100vw-28px))] rounded-2xl border border-[var(--border-default)] bg-white p-0"><form id="document-form" class="space-y-4 p-6 sm:p-7" enctype="multipart/form-data"><div class="flex items-start justify-between"><div><p class="text-[11px] muted">Flujo 7 · Legajo documental</p><h2 class="page-title text-[27px]">Subir comprobante</h2></div><button type="button" class="document-close grid h-8 w-8 place-items-center rounded-full hover:bg-[var(--surface-hover)]" aria-label="Cerrar">×</button></div>
    <label class="block text-[12px]">Archivo *<input class="form-control mt-1.5 block w-full" type="file" name="file" required /></label><label class="block text-[12px]">Tipo de documento *<select name="doc_type" class="form-control mt-1.5 block w-full" required>${Object.entries(TYPES).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select></label>
    <div class="grid gap-3 sm:grid-cols-2"><label class="block text-[12px]">Cliente<select name="client_id" class="form-control mt-1.5 block w-full"><option value="">Sin cliente</option>${clients.map((client) => `<option value="${safe(client.id)}">${safe(client.name)}</option>`).join('')}</select></label><label class="block text-[12px]">Proyecto<select name="project_id" class="form-control mt-1.5 block w-full"><option value="">Sin proyecto</option>${projects.map((project) => `<option value="${safe(project.id)}" data-client="${safe(clientId(project) || '')}">${safe(projectName(project))}</option>`).join('')}</select></label></div>
    <label class="block text-[12px]">Presupuesto relacionado<select name="quote_id" class="form-control mt-1.5 block w-full"><option value="">Sin presupuesto</option>${quotes.map((quote) => `<option value="${safe(quote.id)}" data-client="${safe(quote.client_id || '')}">${safe(quote.quote_number || 'Presupuesto')}${quote.client_name ? ` · ${safe(quote.client_name)}` : ''}</option>`).join('')}</select></label><p id="document-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p><div class="flex justify-end gap-2"><button type="button" class="document-close rounded-full border px-4 py-2 text-[12px]">Cancelar</button><button class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[12px] text-[var(--action-primary-fg)]" type="submit">Subir archivo</button></div></form></dialog>`;
}

export function renderFacturacionReportes({ projects = [], clients = [], timeEntries = [], documents = [], quotes = [], month = localMonth(), grouping = 'proyecto', documentType = 'all', documentClient = 'all', profitabilities = {} } = {}) {
  const rows = summaryRows({ projects, clients, entries: timeEntries, month, grouping, profitabilities });
  const bounds = monthBounds(month);
  const monthEntries = timeEntries.filter((entry) => { const date = new Date(entry.started_at); return date >= bounds.from && date < bounds.to; });
  const billableHours = monthEntries.filter((entry) => entry.is_billable).reduce((sum, entry) => sum + duration(entry), 0);
  const internalHours = monthEntries.filter((entry) => !entry.is_billable).reduce((sum, entry) => sum + duration(entry), 0);
  const projected = rows.reduce((sum, row) => sum + row.billableAmount, 0);
  const fixed = rows.filter((row) => row.project.billing_type === 'fixed' && row.hours > 0);
  const fixedRate = fixed.length ? fixed.reduce((sum, row) => sum + row.actualRate, 0) / fixed.length : 0;
  const visibleDocs = documents.filter((doc) => (documentType === 'all' || doc.doc_type === documentType) && (documentClient === 'all' || doc.client_id === documentClient));
  const typeLabel = grouping === 'cliente' ? 'Cliente' : grouping === 'tipo' ? 'Tipo de hora' : 'Proyecto';
  const reportRows = rows.map((row) => {
    const hasLimit = row.project.time_limit_hours != null && row.project.time_limit_hours !== '';
    const limit = Number(row.project.time_limit_hours || 0);
    const limitStatus = !hasLimit ? 'Sin límite' : row.hours > limit ? 'Excedido' : row.hours >= limit * 0.8 ? 'Cerca del límite' : 'Dentro del límite';
    const stateStyle = limitStatus === 'Excedido' ? 'status-danger' : limitStatus === 'Cerca del límite' ? 'status-warn' : limitStatus === 'Dentro del límite' ? 'status-ok' : '';
    return `<tr class="border-t border-[var(--border-default)] hover:bg-[var(--surface-subtle)]"><td class="px-4 py-3.5 text-[12px] font-medium">${safe(projectName(row.project))}</td><td class="px-4 py-3.5 text-[11px] muted">${safe(row.client)}</td><td class="px-4 py-3.5"><span class="rounded-full border border-[var(--border-default)] px-2 py-1 text-[10px]">${row.project.billing_type === 'fixed' ? 'Valor fijo' : row.project.billing_type === 'hourly' ? 'Valor hora' : 'Mixta'}</span></td><td class="tabular-nums px-4 py-3.5 text-right text-[11px]">${hourText(row.hours)}</td><td class="tabular-nums px-4 py-3.5 text-right text-[11px]">${money(row.actualRate)} / h</td><td class="tabular-nums px-4 py-3.5 text-right text-[11px] font-medium">${money(row.billableAmount)}</td><td class="px-4 py-3.5 text-right"><span class="${stateStyle} rounded-full px-2.5 py-1 text-[10px]">${limitStatus}</span></td></tr>`;
  }).join('');
  const docRows = visibleDocs.map((doc) => docRow(doc, clients, projects, quotes)).join('');
  return `<section class="space-y-5">
    <header class="flex flex-wrap items-end justify-between gap-4"><div><p class="mb-1 text-[11px] muted">Administración · Flujo 7</p><h1 class="page-title text-[34px] leading-tight">Facturación y reportes</h1><p class="mt-1 text-[12px] muted">Resumen financiero y documentación de clientes.</p></div><div class="flex flex-wrap items-center gap-2"><label class="sr-only" for="report-month">Período mensual</label><input id="report-month" class="form-control !w-auto tabular-nums" type="month" value="${safe(month)}"/><div role="group" aria-label="Agrupación del resumen" class="inline-flex rounded-full border border-[var(--border-default)] bg-white p-1">${[['proyecto','Por proyecto'],['cliente','Por cliente'],['tipo','Por tipo de hora']].map(([value,label]) => `<button type="button" class="group-tab rounded-full px-3 py-1.5 text-[10px] ${grouping === value ? 'bg-[var(--action-primary-bg)] text-white' : 'muted hover:bg-[var(--surface-subtle)]'}" data-group="${value}" aria-pressed="${grouping === value}">${label}</button>`).join('')}</div><button id="export-report" type="button" class="rounded-full border border-[var(--border-default)] bg-white px-4 py-2 text-[11px] hover:bg-[var(--surface-subtle)]">↓ Exportar CSV</button></div></header>
    <section aria-label="Indicadores clave de facturación" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><article class="panel !p-4"><span class="text-[11px] muted">Horas facturables vs. internas</span><p class="tabular-nums mt-2 font-mono text-[17px]">${hourText(billableHours)} / ${hourText(internalHours)}</p><span class="mt-1 block text-[10px] muted">${billableHours + internalHours ? (billableHours / (billableHours + internalHours) * 100).toFixed(1) : '0,0'}% del tiempo facturable</span></article><article class="panel !p-4"><span class="text-[11px] muted">Facturable proyectado del período</span><p class="tabular-nums mt-2 font-mono text-[17px]">${money(projected)} ARS</p><span class="mt-1 block text-[10px] muted">${projects.length} proyectos incluidos</span></article><article class="panel !p-4"><span class="text-[11px] muted">Rentabilidad promedio real Valor fijo</span><p class="tabular-nums mt-2 font-mono text-[17px]">${fixedRate ? `${money(fixedRate)} / h` : '—'}</p><span class="mt-1 block text-[10px] muted">Valor fijo / horas registradas del período</span></article><article class="panel !p-4"><span class="text-[11px] muted">Documentos en legajo</span><p class="tabular-nums mt-2 font-mono text-[17px]">${documents.length} archivos</p><span class="mt-1 block text-[10px] muted">${documents.length ? `Último: ${dateLabel(documents[0].created_at)}` : 'Sin documentos todavía'}</span></article></section>
    <section class="grid items-start gap-4 xl:grid-cols-12"><article class="panel !p-0 overflow-hidden xl:col-span-full"><div class="flex items-center justify-between gap-3 border-b border-[var(--border-default)] px-5 py-4"><div><h2 class="text-[15px] font-semibold">Resumen financiero ${grouping === 'proyecto' ? 'por proyecto' : grouping === 'cliente' ? 'por cliente' : 'por tipo de hora'}</h2><p class="mt-0.5 text-[10px] muted">Detalle mensual de horas, tarifa efectiva y estado del límite</p></div><span class="tabular-nums text-[11px] muted">${rows.length} registros</span></div><div class="overflow-x-auto"><table class="w-full min-w-[910px] border-collapse text-left"><thead class="bg-[var(--table-head)]"><tr class="text-[9px] uppercase tracking-wide muted"><th class="px-4 py-3">${typeLabel}</th><th class="px-4 py-3">Cliente</th><th class="px-4 py-3">Modalidad</th><th class="px-4 py-3 text-right">Horas</th><th class="px-4 py-3 text-right">Tarifa real/h</th><th class="px-4 py-3 text-right">Facturable ARS</th><th class="px-4 py-3 text-right">Límite</th></tr></thead><tbody>${reportRows || '<tr><td colspan="7" class="px-4 py-12 text-center text-[12px] muted">No hay horas registradas para este período.</td></tr>'}</tbody></table></div></article>
      <article class="panel !p-0 overflow-hidden xl:col-span-5"><div class="flex items-center justify-between gap-3 border-b border-[var(--border-default)] px-5 py-4"><div><h2 class="text-[15px] font-semibold">Legajo documental</h2><p class="mt-0.5 text-[10px] muted">Archivos privados y comprobantes</p></div><button id="open-document-dialog" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-3.5 py-2 text-[10px] text-[var(--action-primary-fg)]">+ Subir comprobante</button></div><div class="grid gap-2 border-b border-[var(--border-default)] bg-[var(--surface-subtle)] p-3 sm:grid-cols-2"><label><span class="sr-only">Filtrar tipo de documento</span><select id="document-type-filter" class="form-control w-full !min-h-9 !py-1.5 text-[11px]"><option value="all">Todos los tipos</option>${Object.entries(TYPES).map(([value,label]) => `<option value="${value}" ${documentType === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label><label><span class="sr-only">Filtrar por cliente</span><select id="document-client-filter" class="form-control w-full !min-h-9 !py-1.5 text-[11px]"><option value="all">Todos los clientes</option>${clients.map((client) => `<option value="${safe(client.id)}" ${documentClient === client.id ? 'selected' : ''}>${safe(client.name)}</option>`).join('')}</select></label></div><ul id="document-list" class="divide-y divide-[var(--border-default)]">${docRows || '<li class="px-5 py-12 text-center text-[12px] muted">No hay documentos para estos filtros.</li>'}</ul></article></section>${uploadDialog(clients, projects, quotes)}</section>`;
}

export function bindFacturacionReportes({ projects = [], clients = [], timeEntries = [], quotes = [], month, grouping, documentType, documentClient, onStateChange = () => {}, onRefresh = async () => {}, onError = () => {} } = {}) {
  const form = document.querySelector('#document-form');
  const dialog = document.querySelector('#document-dialog');
  document.querySelector('#report-month').addEventListener('change', (event) => onStateChange({ month: event.target.value || localMonth() }));
  document.querySelectorAll('.group-tab').forEach((button) => button.addEventListener('click', () => onStateChange({ grouping: button.dataset.group })));
  document.querySelector('#document-type-filter').addEventListener('change', (event) => onStateChange({ documentType: event.target.value }));
  document.querySelector('#document-client-filter').addEventListener('change', (event) => onStateChange({ documentClient: event.target.value }));
  document.querySelector('#open-document-dialog').addEventListener('click', () => dialog.showModal());
  document.querySelectorAll('.document-close').forEach((button) => button.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  form.elements.client_id.addEventListener('change', () => {
    const selectedClient = form.elements.client_id.value;
    for (const option of form.elements.project_id.options) option.hidden = Boolean(option.value && selectedClient && option.dataset.client !== selectedClient);
    for (const option of form.elements.quote_id.options) option.hidden = Boolean(option.value && selectedClient && option.dataset.client && option.dataset.client !== selectedClient);
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = document.querySelector('#document-error'); error.textContent = '';
    const button = form.querySelector('[type="submit"]'); button.disabled = true;
    try {
      const data = new FormData(form); const file = data.get('file');
      if (!file?.size) throw new Error('Seleccioná un archivo válido.');
      const documentId = crypto.randomUUID(); const safeName = file.name.replace(/[^\p{L}\p{N}._-]+/gu, '-'); const path = `${documentId}/${safeName}`;
      await uploadDocument(file, path);
      await createDocument({ client_id: data.get('client_id') || null, project_id: data.get('project_id') || null, quote_id: data.get('quote_id') || null, doc_type: data.get('doc_type'), file_name: file.name, file_path: path, mime_type: file.type || null, file_size: file.size });
      form.reset(); dialog.close(); await onRefresh();
    } catch (cause) { error.textContent = localizeError(cause, 'No se pudo subir el documento.'); }
    finally { button.disabled = false; }
  });
  document.querySelectorAll('.document-open').forEach((button) => button.addEventListener('click', async () => {
    try {
      let url;
      if (isSupabaseConfigured()) url = await createDocumentSignedUrl(button.dataset.path);
      else { onError('La descarga de archivos está disponible cuando se conecta Supabase.'); return; }
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error) { onError(localizeError(error, 'No se pudo abrir el archivo.')); }
  }));
  document.querySelector('#export-report').addEventListener('click', () => {
    const bounds = monthBounds(month || localMonth());
    const entries = timeEntries.filter((entry) => { const date = new Date(entry.started_at); return date >= bounds.from && date < bounds.to; });
    const rows = summaryRows({ projects, clients, entries, month: month || localMonth(), grouping: grouping || 'proyecto', profitabilities: {} });
    const values = [['Proyecto / grupo', 'Cliente', 'Modalidad', 'Horas registradas', 'Tarifa real por hora ARS', 'Monto facturable ARS', 'Estado límite de horas'], ...rows.map((row) => {
      const limit = Number(row.project.time_limit_hours || 0); const status = !limit ? 'Sin límite' : row.hours > limit ? 'Excedido' : row.hours >= limit * .8 ? 'Cerca del límite' : 'Dentro del límite';
      return [projectName(row.project), row.client, row.project.billing_type === 'fixed' ? 'Valor fijo' : row.project.billing_type === 'hourly' ? 'Valor hora' : 'Mixta', row.hours.toFixed(2), row.actualRate.toFixed(2), row.billableAmount.toFixed(2), status];
    })];
    const csv = `\uFEFF${values.map((line) => line.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(';')).join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `facturacion-${month || localMonth()}.csv`; anchor.click(); URL.revokeObjectURL(url);
  });
}

export async function loadFacturacionProfitabilities(projects) {
  if (!isSupabaseConfigured()) return {};
  const results = await Promise.all(projects.map(async (project) => {
    try {
      const { data, error } = await supabase.rpc('get_project_profitability', { p_project_id: project.id });
      if (error) return [project.id, null];
      return [project.id, data?.[0] ?? null];
    } catch { return [project.id, null]; }
  }));
  return Object.fromEntries(results);
}

export { listDocuments };
