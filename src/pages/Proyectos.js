import { localizeError } from '../utils/errors.js';
import { escapeHtml, formatDate } from '../utils/html.js';
import { formatTime } from '../utils/timer.js';

const STATUS = { active: ['Activo', 'status-ok'], paused: ['Pausado', 'status-warn'], completed: ['Completado', 'status-info'], archived: ['Archivado', 'status-danger'] };
const money = (amount, currency = 'ARS') => new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(amount || 0));
const projectName = (project) => project.name ?? project.title ?? '';
const projectClientId = (project) => project.client_id ?? project.clientId ?? project.client?.id;
const projectStatus = (project) => project.status || 'active';
const durationHours = (entry) => Math.max(0, ((entry.ended_at ? new Date(entry.ended_at) : new Date()).getTime() - new Date(entry.started_at).getTime()) / 3600000);

function projectMetrics(project, tasks, entries) {
  const projectTasks = tasks.filter((task) => task.project_id === project.id);
  const totalHours = entries.filter((entry) => entry.project_id === project.id).reduce((sum, entry) => sum + durationHours(entry), 0);
  const activeTasks = projectTasks.filter((task) => !['done', 'completed'].includes(task.status) && !task.done).length;
  const doneTasks = projectTasks.filter((task) => task.status === 'done' || task.done).length;
  const progress = project.progress ?? (projectTasks.length ? Math.round(doneTasks / projectTasks.length * 100) : 0);
  const variance = project.time_limit_hours ? totalHours - Number(project.time_limit_hours) : 0;
  return { projectTasks, totalHours, activeTasks, doneTasks, progress, variance };
}

function projectRow(project, { clients, tasks, timeEntries }) {
  const client = clients.find((item) => item.id === projectClientId(project)) ?? project.client ?? {};
  const clientName = typeof client === 'string' ? client : client.name ?? '—';
  const metrics = projectMetrics(project, tasks, timeEntries);
  const status = STATUS[projectStatus(project)] ?? STATUS.active;
  const billing = project.billing_type === 'fixed'
    ? `Fijo · ${money(project.fixed_amount, project.currency)}`
    : `Por hora · ${money(project.hourly_rate, project.currency)} / h`;
  const searchText = `${projectName(project)} ${clientName} ${project.abbreviation ?? ''}`.toLocaleLowerCase();
  return `<tr class="project-row border-t border-[var(--border-default)]" data-project-row data-search="${escapeHtml(searchText)}" data-client="${escapeHtml(projectClientId(project) ?? '')}" data-status="${escapeHtml(projectStatus(project))}" data-billing="${escapeHtml(project.billing_type ?? 'hourly')}">
    <td class="px-5 py-4"><div class="flex items-center gap-3"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--surface-subtle)] text-[10px] font-semibold">${escapeHtml(project.abbreviation || 'PR')}</span><span><strong class="block text-[13px] font-medium">${escapeHtml(projectName(project))}</strong><small class="block text-[10px] tabular-nums muted">${escapeHtml(project.project_code || '')}</small><small class="text-[10px] muted">${metrics.projectTasks.length} ${metrics.projectTasks.length === 1 ? 'tarea' : 'tareas'} · desde ${formatDate(project.created_at)}</small></span></div></td>
    <td class="px-4 py-4 text-[12px]">${escapeHtml(clientName)}</td>
    <td class="px-4 py-4"><span class="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[10px]">${billing}</span></td>
    <td class="px-4 py-4 text-[12px]"><span class="block">${metrics.activeTasks} activas</span><small class="muted">${metrics.doneTasks} completadas</small></td>
    <td class="px-4 py-4"><div class="flex min-w-28 items-center gap-2"><div class="progress-track h-1.5 flex-1"><div class="progress-fill" style="width:${Math.min(100, metrics.progress)}%"></div></div><span class="tabular-nums text-[10px]">${metrics.progress}%</span></div></td>
    <td class="px-4 py-4"><span class="tabular-nums text-[12px]">${metrics.totalHours.toFixed(1)} hs</span>${project.time_limit_hours ? `<small class="block text-[10px] muted">de ${Number(project.time_limit_hours).toFixed(1)} hs</small>` : ''}</td>
    <td class="px-4 py-4"><span class="${status[1]} rounded-full px-2.5 py-1 text-[10px]">${status[0]}</span></td>
    <td class="px-4 py-4"><button class="project-detail-button rounded-full border border-[var(--border-default)] px-3 py-1.5 text-[11px] hover:bg-[var(--surface-hover)]" type="button" data-project-id="${escapeHtml(project.id)}">Ver ficha</button></td>
  </tr>`;
}

function renderProjectDialog(clients, templates) {
  return `<dialog id="project-dialog" class="manual-dialog w-[min(640px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]"><form id="project-form" class="space-y-4 p-6 sm:p-8">
    <div class="flex items-start justify-between"><div><p class="text-[11px] muted">Alta de proyecto</p><h2 class="page-title mt-1 text-[28px]">Nuevo proyecto</h2></div><button class="close-project-dialog grid h-8 w-8 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button></div>
    <label class="block text-[13px]">Cliente *<select name="client_id" class="form-control mt-1.5 block w-full" required><option value="">Seleccionar cliente</option>${clients.map((client) => `<option value="${escapeHtml(client.id)}">${escapeHtml(client.name)}</option>`).join('')}</select></label>
    <div class="grid gap-4 sm:grid-cols-[1fr_120px]"><label class="block text-[13px]">Nombre del proyecto *<input name="name" class="form-control mt-1.5 block w-full" maxlength="140" required /></label><label class="block text-[13px]">Abreviatura *<input name="abbreviation" class="form-control mt-1.5 block w-full uppercase" maxlength="8" required /></label></div>
    <fieldset><legend class="mb-2 text-[13px]">Modalidad de facturación *</legend><div class="grid gap-3 sm:grid-cols-2"><label class="flex cursor-pointer items-start gap-2 rounded-xl border border-[var(--border-default)] p-3 text-[12px]"><input type="radio" name="billing_type" value="hourly" checked /><span><strong class="block">Valor hora</strong><span class="muted">Se factura según las horas facturables.</span></span></label><label class="flex cursor-pointer items-start gap-2 rounded-xl border border-[var(--border-default)] p-3 text-[12px]"><input type="radio" name="billing_type" value="fixed" /><span><strong class="block">Valor fijo</strong><span class="muted">Las horas no modifican el importe a facturar.</span></span></label></div></fieldset>
    <div class="grid gap-4 sm:grid-cols-2"><label class="hourly-field block text-[13px]">Valor hora<input name="hourly_rate" class="form-control mt-1.5 block w-full" type="number" min="0" step="0.01" required /><span id="rate-suggestions" class="mt-2 flex flex-wrap gap-2 text-[10px] muted"></span></label><label class="fixed-field hidden text-[13px]">Importe fijo<input name="fixed_amount" class="form-control mt-1.5 block w-full" type="number" min="0" step="0.01" /></label><label class="block text-[13px]">Límite de horas (opcional)<input name="time_limit_hours" class="form-control mt-1.5 block w-full" type="number" min="0" step="0.5" /></label></div>
    <label class="block text-[13px]">Plantilla de etapas (opcional)<select name="template_id" class="form-control mt-1.5 block w-full"><option value="">Sin plantilla</option>${templates.map((template) => `<option value="${escapeHtml(template.id)}">${escapeHtml(template.name)}</option>`).join('')}</select></label>
    <p id="project-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p><div class="flex justify-end gap-3"><button class="close-project-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button><button class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] text-[var(--action-primary-fg)]" type="submit">Crear proyecto</button></div>
  </form></dialog>
  <dialog id="project-detail-dialog" class="manual-dialog w-[min(760px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]"><section class="p-6 sm:p-8"><div class="flex items-start justify-between"><div><p class="text-[11px] muted">Ficha del proyecto</p><h2 id="project-detail-title" class="page-title mt-1 text-[28px]"></h2></div><button class="close-project-detail grid h-8 w-8 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button></div><div id="project-detail-content" class="mt-6"></div></section></dialog>`;
}

export function renderProyectos({ projects = [], clients = [], tasks = [], timeEntries = [], selectedClient = 'all', templates = [] } = {}) {
  const visible = projects.filter((project) => selectedClient === 'all' || projectClientId(project) === selectedClient);
  const activeCount = visible.filter((project) => projectStatus(project) === 'active').length;
  const completedCount = visible.filter((project) => projectStatus(project) === 'completed').length;
  const hours = visible.reduce((total, project) => total + projectMetrics(project, tasks, timeEntries).totalHours, 0);
  const overLimit = visible.filter((project) => projectMetrics(project, tasks, timeEntries).variance > 0).length;
  return `<header class="flex flex-wrap items-end justify-between gap-4"><div><p class="mb-1 text-[11px] muted">Gestión del estudio</p><h1 class="page-title text-[36px] leading-tight">Proyectos</h1></div><button id="open-project-dialog" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)]">+ Nuevo proyecto</button></header>
    <section class="grid gap-4 md:grid-cols-3" aria-label="Indicadores de proyectos"><article class="panel"><span class="text-[12px] muted">Proyectos activos / completados</span><p class="mt-2 text-[24px] tabular-nums">${activeCount} <small class="text-[13px] muted">/ ${completedCount}</small></p></article><article class="panel"><span class="text-[12px] muted">Horas consumidas</span><p class="mt-2 text-[24px] tabular-nums">${hours.toFixed(1)} hs</p></article><article class="panel"><span class="text-[12px] muted">Proyectos sobre su límite</span><p class="mt-2 text-[24px] tabular-nums">${overLimit}</p></article></section>
    <section class="panel !p-0 overflow-hidden" aria-label="Listado de proyectos"><div class="space-y-4 px-5 py-4"><div class="flex flex-wrap items-center justify-between gap-3"><div><h2 class="text-[16px] font-semibold">Todos los proyectos</h2><p class="mt-1 text-[11px] muted">${visible.length} registros</p></div><label class="text-[12px] muted">Cliente<select id="project-client-filter" class="form-control ml-2"><option value="all">Todos</option>${clients.map((client) => `<option value="${escapeHtml(client.id)}" ${client.id === selectedClient ? 'selected' : ''}>${escapeHtml(client.name)}</option>`).join('')}</select></label></div><div class="grid gap-2 sm:grid-cols-4"><input id="project-search" class="form-control sm:col-span-2" type="search" placeholder="Buscar proyecto o cliente" aria-label="Buscar proyectos"/><select id="project-status-filter" class="form-control" aria-label="Filtrar por estado"><option value="all">Todos los estados</option><option value="active">Activo</option><option value="paused">Pausado</option><option value="completed">Completado</option><option value="archived">Archivado</option></select><select id="project-billing-filter" class="form-control" aria-label="Filtrar por modalidad"><option value="all">Todas las modalidades</option><option value="hourly">Valor hora</option><option value="fixed">Valor fijo</option></select></div></div>
      <div class="overflow-x-auto"><table class="w-full min-w-[1120px] border-collapse text-left"><thead class="bg-[var(--table-head)]"><tr class="text-[10px] uppercase tracking-wide muted"><th class="px-5 py-3">Proyecto</th><th class="px-4 py-3">Cliente</th><th class="px-4 py-3">Modalidad / importe</th><th class="px-4 py-3">Tareas</th><th class="px-4 py-3">Avance</th><th class="px-4 py-3">Horas consumidas</th><th class="px-4 py-3">Estado</th><th class="px-4 py-3"></th></tr></thead><tbody>${visible.map((project) => projectRow(project, { clients, tasks, timeEntries })).join('') || '<tr><td colspan="8" class="px-5 py-14 text-center text-[13px] muted">Todavía no hay proyectos para mostrar.</td></tr>'}</tbody></table></div>
    </section>${renderProjectDialog(clients, templates)}`;
}

function renderDetail(project, stageList, profitability, { clients, tasks, entries }) {
  const client = clients.find((item) => item.id === projectClientId(project));
  const projectTasks = tasks.filter((task) => task.project_id === project.id);
  const totalHours = entries.filter((entry) => entry.project_id === project.id).reduce((sum, entry) => sum + durationHours(entry), 0);
  const limit = Number(project.time_limit_hours || 0);
  const effectiveHourly = profitability?.effective_hourly_rate ?? (project.billing_type === 'fixed' && totalHours ? Number(project.fixed_amount || 0) / totalHours : Number(project.hourly_rate || 0));
  const statusLabels = { todo: 'Por hacer', in_progress: 'En progreso', review: 'En revisión', blocked: 'Bloqueado', done: 'Completado', completed: 'Completado' };
  const currentTasks = projectTasks.map((task) => `<li class="flex items-start justify-between gap-4 border-t border-[var(--border-default)] py-3"><span><strong class="block text-[12px]">${escapeHtml(task.title ?? task.name)}</strong><small class="muted">${escapeHtml(task.tag || 'General')}</small></span><span class="${['done', 'completed'].includes(task.status) ? 'status-ok' : 'status-info'} rounded-full px-2.5 py-1 text-[10px]">${escapeHtml(statusLabels[task.status] || statusLabels.todo)}</span></li>`).join('') || '<li class="py-3 text-[12px] muted">No hay tareas asignadas.</li>';
  const stages = stageList.map((stage) => `<li class="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-default)] p-3 text-[12px]"><span>${escapeHtml(stage.name)}</span><span class="status-info rounded-full px-2.5 py-1 text-[10px]">${escapeHtml(stage.status)}</span></li>`).join('') || '<li class="text-[12px] muted">No hay etapas cargadas.</li>';
  const amount = profitability?.estimated_billable_amount ?? (project.billing_type === 'fixed' ? Number(project.fixed_amount || 0) : Number(project.hourly_rate || 0) * Number(profitability?.billable_hours ?? totalHours));
  return `<div class="grid gap-4 sm:grid-cols-3"><article class="rounded-xl bg-[var(--bg-app)] p-4"><small class="muted">Cliente</small><p class="mt-1 text-[13px]">${escapeHtml(client?.name ?? '—')}</p></article><article class="rounded-xl bg-[var(--bg-app)] p-4"><small class="muted">Tiempo consumido</small><p class="mt-1 tabular-nums text-[13px]">${totalHours.toFixed(1)} hs${limit ? ` / ${limit.toFixed(1)} hs` : ''}</p></article><article class="rounded-xl bg-[var(--bg-app)] p-4"><small class="muted">Valor efectivo por hora</small><p class="mt-1 tabular-nums text-[13px]">${effectiveHourly ? `${money(effectiveHourly, project.currency)} / h` : '—'}</p></article><article class="rounded-xl bg-[var(--bg-app)] p-4 sm:col-span-3"><small class="muted">Importe estimado a facturar</small><p class="mt-1 tabular-nums text-[15px]">${money(amount, project.currency)} <small class="font-sans text-[11px] muted">${project.billing_type === 'fixed' ? 'Valor fijo; las horas no alteran este importe.' : 'Según horas facturables registradas.'}</small></p></article></div><div class="mt-6 grid gap-6 md:grid-cols-2"><section><h3 class="mb-3 text-[14px] font-semibold">Etapas</h3><ul class="space-y-2">${stages}</ul></section><section><h3 class="mb-3 text-[14px] font-semibold">Tareas</h3><ul>${currentTasks}</ul></section></div>`;
}

export function bindProyectos({ projects, clients, tasks, timeEntries, templates = [], selectedClient = 'all', onClientChange, onCreateProject, onProjectDetail, onRateSuggestions = async () => [] }) {
  const dialog = document.querySelector('#project-dialog');
  const detailDialog = document.querySelector('#project-detail-dialog');
  document.querySelector('#open-project-dialog').addEventListener('click', () => dialog.showModal());
  document.querySelectorAll('.close-project-dialog').forEach((button) => button.addEventListener('click', () => dialog.close()));
  document.querySelectorAll('.close-project-detail').forEach((button) => button.addEventListener('click', () => detailDialog.close()));
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  detailDialog.addEventListener('click', (event) => { if (event.target === detailDialog) detailDialog.close(); });
  document.querySelector('#project-client-filter').addEventListener('change', (event) => onClientChange(event.target.value));
  const applyFilters = () => {
    const text = document.querySelector('#project-search').value.trim().toLocaleLowerCase();
    const status = document.querySelector('#project-status-filter').value;
    const billing = document.querySelector('#project-billing-filter').value;
    document.querySelectorAll('[data-project-row]').forEach((row) => {
      const visible = (!text || row.dataset.search.includes(text)) && (status === 'all' || row.dataset.status === status) && (billing === 'all' || row.dataset.billing === billing);
      row.classList.toggle('hidden', !visible);
    });
  };
  ['#project-search', '#project-status-filter', '#project-billing-filter'].forEach((selector) => document.querySelector(selector).addEventListener('input', applyFilters));
  const form = document.querySelector('#project-form');
  const hourlyField = form.querySelector('.hourly-field'); const fixedField = form.querySelector('.fixed-field');
  const hourlyInput = form.elements.hourly_rate; const fixedInput = form.elements.fixed_amount;
  form.querySelectorAll('[name="billing_type"]').forEach((radio) => radio.addEventListener('change', () => {
    const fixed = radio.value === 'fixed' && radio.checked;
    hourlyField.classList.toggle('hidden', fixed); fixedField.classList.toggle('hidden', !fixed);
    hourlyInput.required = !fixed; fixedInput.required = fixed;
  }));
  form.elements.name.addEventListener('input', () => {
    if (!form.elements.abbreviation.dataset.edited) form.elements.abbreviation.value = form.elements.name.value.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
  });
  form.elements.abbreviation.addEventListener('input', () => { form.elements.abbreviation.dataset.edited = 'true'; });
  form.elements.client_id.addEventListener('change', async () => {
    const suggestions = document.querySelector('#rate-suggestions'); suggestions.innerHTML = 'Buscando tarifas anteriores…';
    try {
      const rates = await onRateSuggestions(form.elements.client_id.value);
      suggestions.innerHTML = rates.length ? rates.slice(0, 4).map((item) => `<button class="rate-suggestion rounded-full border border-[var(--border-default)] px-2.5 py-1 tabular-nums hover:bg-[var(--surface-hover)]" data-rate="${Number(item.hourly_rate)}" type="button">${money(item.hourly_rate, item.currency || 'ARS')} / h</button>`).join('') : '<span class="muted">Sin referencias previas para este cliente.</span>';
      suggestions.querySelectorAll('.rate-suggestion').forEach((button) => button.addEventListener('click', () => { hourlyInput.value = button.dataset.rate; }));
    } catch (error) { suggestions.textContent = localizeError(error, 'No se pudo consultar la tarifa histórica.'); }
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); const values = new FormData(form); const button = form.querySelector('[type="submit"]'); const error = document.querySelector('#project-form-error');
    const billingType = values.get('billing_type');
    const template = templates.find((item) => item.id === values.get('template_id'));
    const stages = Array.isArray(template?.default_stages) ? template.default_stages.map((stage) => typeof stage === 'string' ? stage : stage.name).filter(Boolean) : [];
    const input = { client_id: values.get('client_id'), name: values.get('name').trim(), abbreviation: values.get('abbreviation').trim(), billing_type: billingType, hourly_rate: billingType === 'hourly' ? Number(values.get('hourly_rate')) : null, fixed_amount: billingType === 'fixed' ? Number(values.get('fixed_amount')) : null, time_limit_hours: values.get('time_limit_hours') ? Number(values.get('time_limit_hours')) : null, currency: 'ARS', initial_stages: stages };
    button.disabled = true; error.textContent = '';
    try { await onCreateProject(input); form.reset(); hourlyInput.required = true; fixedInput.required = false; fixedField.classList.add('hidden'); hourlyField.classList.remove('hidden'); dialog.close(); }
    catch (reason) { error.textContent = localizeError(reason, 'No se pudo crear el proyecto.'); }
    finally { button.disabled = false; }
  });
  document.querySelectorAll('.project-detail-button').forEach((button) => button.addEventListener('click', async () => {
    const project = projects.find((item) => item.id === button.dataset.projectId); if (!project) return;
    document.querySelector('#project-detail-title').textContent = projectName(project);
    const target = document.querySelector('#project-detail-content'); target.innerHTML = '<p class="text-[12px] muted">Cargando detalle…</p>';
    detailDialog.showModal();
    try {
      const detail = await onProjectDetail(project.id);
      target.innerHTML = renderDetail(project, detail?.stages ?? [], detail?.profitability, { clients, tasks, entries: timeEntries });
    } catch (error) { target.innerHTML = `<p class="text-[12px] text-[var(--status-danger-fg)]">${escapeHtml(localizeError(error, 'No se pudo cargar la ficha.'))}</p>`; }
  }));
}
