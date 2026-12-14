import { localizeError } from '../utils/errors.js';
import { clients, projectBilling, projects, taskHistory, timeEntries, users } from '../data/mock-data.js';
import { formatTime } from '../utils/timer.js';

let latestEntryId = null;
const html = (value = '') => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const localDateKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const getDuration = (entry) => entry.duration_seconds ?? (entry.ended_at ? Math.max(0, Math.floor((new Date(entry.ended_at) - new Date(entry.started_at)) / 1000)) : 0);
const startOfWeek = (date) => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
};
const hourMinute = (dateString) => new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(dateString));
const dateLabel = (date) => {
  const d = new Date(`${date}T12:00:00`);
  const weekday = new Intl.DateTimeFormat('es-AR', { weekday: 'short' }).format(d).replace('.', '');
  const day = new Intl.DateTimeFormat('es-AR', { day: 'numeric' }).format(d);
  const month = new Intl.DateTimeFormat('es-AR', { month: 'short' }).format(d).replace('.', '');
  return `${localDateKey(new Date()) === date ? 'Hoy · ' : ''}${weekday[0].toUpperCase()}${weekday.slice(1)} ${day} ${month}`;
};

function getProject(projectId) { return projects.find((project) => project.id === projectId); }
function getUser(userId) { return users.find((user) => user.id === userId) ?? users[0]; }
function getClient(projectId) { return clients.find((client) => client.id === getProject(projectId)?.clientId); }
function getCurrentDayEntries({ selectedDate, selectedClient, timer }) {
  const activeId = timer.isRunning() ? timer.getActiveEntry()?.id : null;
  const entries = timeEntries.filter((entry) => {
    const sameDate = localDateKey(entry.started_at) === selectedDate;
    const sameClient = selectedClient === 'all' || getClient(entry.project_id)?.id === selectedClient;
    return sameDate && sameClient && entry.id !== activeId;
  });
  const active = timer.isRunning() ? timer.getActiveEntry() : null;
  if (active && localDateKey(active.started_at) === selectedDate && (selectedClient === 'all' || getClient(active.project_id)?.id === selectedClient)) {
    entries.unshift({ ...active, duration_seconds: timer.getElapsed() });
  }
  return entries.sort((a, b) => {
    if (a.status === 'running') return -1;
    if (b.status === 'running') return 1;
    if (a.id === latestEntryId) return -1;
    if (b.id === latestEntryId) return 1;
    return new Date(b.started_at) - new Date(a.started_at);
  });
}

function getStats({ selectedDate, selectedClient, timer }) {
  const weekStart = startOfWeek(new Date(`${selectedDate}T12:00:00`));
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const activeId = timer.isRunning() ? timer.getActiveEntry()?.id : null;
  const visible = timeEntries.filter((entry) => entry.id !== activeId && (selectedClient === 'all' || getClient(entry.project_id)?.id === selectedClient));
  const activeMatchesDate = localDateKey(new Date()) === selectedDate;
  const activeMatchesWeek = new Date() >= weekStart && new Date() < weekEnd;
  const activeMatchesMonth = new Date().getFullYear() === new Date(`${selectedDate}T12:00:00`).getFullYear() && new Date().getMonth() === new Date(`${selectedDate}T12:00:00`).getMonth();
  const plusActive = (entry, matchesPeriod) => timer.isRunning() && entry && matchesPeriod && (selectedClient === 'all' || getClient(entry.project_id)?.id === selectedClient) ? timer.getElapsed() : 0;
  const todaySeconds = visible.filter((entry) => localDateKey(entry.started_at) === selectedDate).reduce((sum, entry) => sum + getDuration(entry), 0) + plusActive(timer.getActiveEntry(), activeMatchesDate);
  const weekSeconds = visible.filter((entry) => {
    const date = new Date(entry.started_at);
    return date >= weekStart && date < weekEnd;
  }).reduce((sum, entry) => sum + getDuration(entry), 0) + plusActive(timer.getActiveEntry(), activeMatchesWeek);
  const monthEntries = visible.filter((entry) => {
    const date = new Date(entry.started_at);
    const selected = new Date(`${selectedDate}T12:00:00`);
    return date.getFullYear() === selected.getFullYear() && date.getMonth() === selected.getMonth() && entry.is_billable;
  });
  const monthlyHourly = new Map();
  const active = timer.isRunning() ? timer.getActiveEntry() : null;
  if (activeMatchesMonth && active?.is_billable && active.project_id && (selectedClient === 'all' || getClient(active.project_id)?.id === selectedClient)) {
    monthlyHourly.set(active.project_id, (monthlyHourly.get(active.project_id) ?? 0) + timer.getElapsed());
  }
  monthEntries.forEach((entry) => monthlyHourly.set(entry.project_id, (monthlyHourly.get(entry.project_id) ?? 0) + getDuration(entry)));
  const monthProjectIds = new Set(monthEntries.map((entry) => entry.project_id));
  if (activeMatchesMonth && active?.is_billable && active.project_id && (selectedClient === 'all' || getClient(active.project_id)?.id === selectedClient)) monthProjectIds.add(active.project_id);
  let billableAmount = 0;
  monthProjectIds.forEach((projectId) => {
    const billing = projectBilling.find((item) => item.project_id === projectId);
    if (!billing) return;
    if (billing.billing_type === 'fixed') billableAmount += billing.fixed_amount;
    else billableAmount += ((monthlyHourly.get(projectId) ?? 0) / 3600) * billing.hourly_rate;
  });
  return { todaySeconds, weekSeconds, billableAmount };
}

function money(value) { return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value); }

function renderKpis(stats) {
  const hours = formatTime(stats.todaySeconds).slice(0, 5);
  const weekly = formatTime(stats.weekSeconds).slice(0, 5);
  return `<section aria-label="Indicadores clave" class="grid grid-cols-1 gap-4 md:grid-cols-3">
    <article class="panel flex flex-col justify-between gap-2"><span class="text-[12px] muted">Horas registradas hoy</span><span id="time-today-kpi" class="tabular-nums text-[18px]">${hours} hs</span></article>
    <article class="panel flex flex-col justify-between gap-2"><span class="text-[12px] muted">Balance semanal</span><span id="time-week-kpi" class="tabular-nums text-[18px]">${weekly} / 35:00 hs</span></article>
    <article class="panel flex flex-col justify-between gap-2"><span class="text-[12px] muted">Monto facturable mes total</span><span id="time-month-kpi" class="tabular-nums text-[18px]">${money(stats.billableAmount)}</span></article>
  </section>`;
}

function renderProjectOptions(selectedProject = '') {
  return `<option value="">Sin proyecto</option>${projects.map((project) => `<option value="${project.id}" ${selectedProject === project.id ? 'selected' : ''}>${html(project.title)}</option>`).join('')}`;
}

function renderQuickBar() {
  return `<form id="quick-time-form" class="panel flex flex-wrap items-center gap-3" aria-label="Registro rápido de tiempo">
    <div class="relative min-w-52 flex-1">
      <label for="quick-task" class="sr-only">¿En qué estás trabajando?</label>
      <input id="quick-task" name="description" class="h-10 w-full rounded-[var(--radius-control)] border border-[var(--border-default)] bg-white px-3 text-[13px]" type="text" placeholder="¿En qué estás trabajando?" autocomplete="off" aria-autocomplete="list" aria-controls="task-suggestions" aria-expanded="false" required />
      <div id="task-suggestions" class="task-suggestions absolute inset-x-0 top-full z-20 mt-1 hidden overflow-hidden rounded-xl border border-[var(--border-default)] bg-white" role="listbox" aria-label="Historial de tareas"></div>
    </div>
    <label class="sr-only" for="quick-project">Proyecto</label>
    <select id="quick-project" name="project_id" class="h-10 max-w-60 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-white px-3 text-[13px]">${renderProjectOptions()}</select>
    <input id="quick-tag" name="tag" type="hidden" value="General" />
    <span id="quick-tag-badge" class="status-info rounded-full px-2.5 py-1 text-[11px]">General</span>
    <button id="quick-billable" class="billable-toggle grid h-10 w-10 place-items-center rounded-full border border-[var(--border-default)] text-[14px] font-semibold" type="button" aria-label="Marcar como facturable" aria-pressed="false">$</button>
    <button class="quick-start-button inline-flex h-10 items-center gap-2 rounded-full px-5 text-[13px] font-semibold" type="submit"><span aria-hidden="true">▶</span> Iniciar</button>
    <p id="quick-time-error" class="basis-full text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
  </form>`;
}

function statusBadge(status) {
  const labels = { complete: ['Registrado', 'status-ok'], running: ['En curso', 'status-info'], pending: ['Pendiente', 'status-warn'], review: ['En revisión', 'status-danger'] };
  const [label, color] = labels[status] ?? ['Registrado', 'status-ok'];
  return `<span class="${color} inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px]">${label}</span>`;
}

function renderRow(entry) {
  const project = getProject(entry.project_id);
  const client = getClient(entry.project_id);
  const user = getUser(entry.user_id);
  const isRunning = entry.status === 'running';
  const seconds = getDuration(entry);
  const duration = isRunning || seconds < 60 ? formatTime(seconds) : `${formatTime(seconds).slice(0, 5)} hs`;
  const start = hourMinute(entry.started_at);
  const end = entry.ended_at ? hourMinute(entry.ended_at) : 'En curso';
  return `<tr class="time-entry-row group border-t border-[var(--border-default)] ${isRunning ? 'is-running' : ''}" data-entry-id="${html(entry.id)}">
    <td class="px-4 py-4"><div class="flex min-w-52 items-start gap-2"><span class="mt-0.5 text-[13px]">${html(entry.description)}</span><span class="${entry.is_billable ? 'status-ok' : 'status-warn'} rounded-full px-1.5 py-0.5 text-[10px] font-semibold" title="${entry.is_billable ? 'Facturable' : 'No facturable'}">${entry.is_billable ? '$' : '—'}</span></div></td>
    <td class="px-4 py-4"><span class="block whitespace-nowrap text-[12px]">${html(project?.title ?? 'Sin proyecto')}</span><span class="text-[10px] muted">${html(client?.abbreviation ?? '—')}</span></td>
    <td class="px-4 py-4"><span class="status-warn rounded-full px-2.5 py-1 text-[10px]">${html(entry.tag || 'General')}</span></td>
    <td class="px-4 py-4">${statusBadge(entry.status)}</td>
    <td class="px-4 py-4"><span class="inline-flex items-center gap-2 whitespace-nowrap text-[12px]"><span class="grid h-7 w-7 place-items-center rounded-full bg-[var(--vune-ink)] text-[9px] font-semibold text-[var(--vune-cream)]">${html(user.initials)}</span>${html(user.name)}</span></td>
    <td class="px-4 py-3"><div class="flex min-w-48 items-center justify-between gap-3"><div><span class="block whitespace-nowrap text-[12px]">${start} – ${end}</span><span class="tabular-nums whitespace-nowrap text-[11px] muted" ${isRunning ? 'id="active-entry-duration"' : ''}>${duration}</span></div><div class="time-actions flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"><button class="${isRunning ? 'entry-stop' : 'entry-resume'} grid h-8 w-8 place-items-center rounded-full border border-[var(--border-default)]" type="button" title="${isRunning ? 'Detener cronómetro' : 'Retomar tarea'}" aria-label="${isRunning ? 'Detener bloque activo' : `Retomar: ${html(entry.description)}`}">${isRunning ? '■' : '▶'}</button>${isRunning ? '' : `<button class="entry-edit grid h-8 w-8 place-items-center rounded-full border border-[var(--border-default)]" type="button" title="Editar bloque" aria-label="Editar: ${html(entry.description)}">${iconPencil}</button>`}</div></div></td>
  </tr>`;
}
const iconPencil = '<span aria-hidden="true" class="material-symbols-outlined">edit</span>';

function renderTable(entries) {
  const rows = entries.length ? entries.map(renderRow).join('') : '<tr><td colspan="6" class="px-6 py-12 text-center text-[13px] muted">Todavía no hay registros para esta fecha y cliente.</td></tr>';
  return `<section class="panel overflow-hidden !p-0" aria-label="Registros de tiempo">
    <div class="flex items-center justify-between gap-3 px-5 py-4"><h2 class="text-[16px] font-semibold">Registros de tiempo</h2><span class="text-[11px] muted">${entries.length} bloques</span></div>
    <div class="overflow-x-auto"><table class="w-full min-w-[920px] border-collapse text-left">
      <thead class="bg-[var(--table-head)]"><tr class="text-[10px] font-semibold uppercase tracking-wide muted"><th scope="col" class="px-4 py-3">Tarea</th><th scope="col" class="px-4 py-3">Proyecto</th><th scope="col" class="px-4 py-3">Etiquetas</th><th scope="col" class="px-4 py-3">Estado</th><th scope="col" class="px-4 py-3">Usuario</th><th scope="col" class="px-4 py-3">Tiempo</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}

function renderModal(selectedDate) {
  return `<dialog id="manual-time-dialog" class="manual-dialog w-[min(560px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)] shadow-xl">
    <form id="manual-time-form" class="space-y-4 p-6">
      <div class="flex items-start justify-between gap-4"><div><h2 class="text-[20px] font-semibold">Cargar bloque de tiempo</h2><p class="mt-1 text-[12px] muted">Sumá un registro manual al día seleccionado.</p></div><button type="button" class="dialog-close rounded-full p-2 muted" aria-label="Cerrar">✕</button></div>
      <div><label for="manual-description" class="mb-1 block text-[12px] font-medium">Tarea</label><input id="manual-description" name="description" type="text" list="manual-task-history" class="form-control w-full" required /><datalist id="manual-task-history">${taskHistory.map((task) => `<option value="${html(task.description)}"></option>`).join('')}</datalist></div>
      <div><label for="manual-project" class="mb-1 block text-[12px] font-medium">Proyecto</label><select id="manual-project" name="project_id" class="form-control w-full">${renderProjectOptions()}</select></div>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3"><div><label for="manual-date" class="mb-1 block text-[12px] font-medium">Fecha</label><input id="manual-date" name="date" type="date" value="${selectedDate}" class="form-control w-full" required /></div><div><label for="manual-start" class="mb-1 block text-[12px] font-medium">Hora inicio</label><input id="manual-start" name="start" type="time" class="form-control w-full" required /></div><div><label for="manual-end" class="mb-1 block text-[12px] font-medium">Hora fin</label><input id="manual-end" name="end" type="time" class="form-control w-full" required /></div></div>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2"><div><label for="manual-tag" class="mb-1 block text-[12px] font-medium">Etiqueta</label><input id="manual-tag" name="tag" type="text" value="General" class="form-control w-full" /></div><label class="billable-choice flex items-center gap-2 self-end pb-2 text-[13px]"><input name="is_billable" type="checkbox" class="task-checkbox" /> Facturable</label></div>
      <p id="manual-form-error" class="hidden text-[12px]" style="color:var(--status-danger-fg)"></p>
      <div class="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4"><button type="button" class="dialog-close rounded-full px-4 py-2 text-[13px]">Cancelar</button><button type="submit" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] font-medium text-[var(--action-primary-fg)]">Guardar bloque</button></div>
    </form>
  </dialog>`;
}

export function renderTiempoDia({ selectedDate, selectedClient, timer }) {
  const stats = getStats({ selectedDate, selectedClient, timer });
  const entries = getCurrentDayEntries({ selectedDate, selectedClient, timer });
  return `<div class="flex flex-wrap items-center justify-between gap-4"><h1 class="page-title text-[36px] leading-tight">Tiempo del día</h1>
    <div class="flex flex-wrap items-center gap-3"><div class="flex h-10 items-center gap-2 rounded-full border border-[var(--border-default)] bg-white px-2"><button id="date-previous" class="date-step grid h-7 w-7 place-items-center rounded-full" type="button" aria-label="Día anterior">‹</button><button id="date-today" class="rounded-full px-2 text-[12px] font-medium" type="button">${dateLabel(selectedDate)}</button><button id="date-next" class="date-step grid h-7 w-7 place-items-center rounded-full" type="button" aria-label="Día siguiente">›</button></div><button id="open-manual-time" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)] transition-opacity hover:opacity-85" type="button">+ Nuevo elemento</button></div>
    </div>
    ${renderKpis(stats)}
    ${renderQuickBar()}
    <div id="time-table-container">${renderTable(entries)}</div>
    ${renderModal(selectedDate)}`;
}

function findTaskHistory(description) { return taskHistory.find((task) => task.description.trim().toLocaleLowerCase() === description.trim().toLocaleLowerCase()); }
function makeEntry({ description, projectId, tag, isBillable, startedAt, endedAt, taskId = null, userId = 'roman', status = 'complete' }) {
  return { id: `time-${crypto.randomUUID()}`, task_id: taskId, project_id: projectId || null, user_id: userId, description, tag: tag || 'General', status, started_at: new Date(startedAt).toISOString(), ended_at: endedAt ? new Date(endedAt).toISOString() : null, is_billable: Boolean(isBillable) };
}

function makeInlineEditor(entry) {
  const row = document.querySelector(`[data-entry-id="${CSS.escape(entry.id)}"]`);
  if (!row) return;
  const sibling = row.nextElementSibling;
  if (sibling?.classList.contains('inline-editor-row')) { sibling.remove(); return; }
  document.querySelectorAll('.inline-editor-row').forEach((item) => item.remove());
  const editor = document.createElement('tr');
  editor.className = 'inline-editor-row border-t border-[var(--border-default)] bg-[var(--bg-app)]';
  editor.innerHTML = `<td colspan="6" class="px-4 py-4"><form class="inline-edit-form flex flex-wrap items-end gap-3" data-entry-id="${html(entry.id)}">
    <label class="flex min-w-56 flex-1 flex-col gap-1 text-[11px]">Descripción<input name="description" class="form-control" value="${html(entry.description)}" required /></label>
    <label class="flex flex-col gap-1 text-[11px]">Inicio<input name="start" type="time" class="form-control" value="${hourMinute(entry.started_at)}" required /></label>
    <label class="flex flex-col gap-1 text-[11px]">Fin<input name="end" type="time" class="form-control" value="${hourMinute(entry.ended_at)}" required /></label>
    <button class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] text-[var(--action-primary-fg)]" type="submit">Guardar cambios</button>
  </form></td>`;
  row.after(editor);
  editor.querySelector('input[name="description"]').focus();
}

export function bindTiempoDia({ selectedDate, selectedClient, timer, onRefresh, onDateChange, onQuickStart, onManualSave, onEntryUpdate }) {
  const dialog = document.querySelector('#manual-time-dialog');
  const descriptionInput = document.querySelector('#quick-task');
  const projectInput = document.querySelector('#quick-project');
  const tagInput = document.querySelector('#quick-tag');
  const tagBadge = document.querySelector('#quick-tag-badge');
  const billableToggle = document.querySelector('#quick-billable');
  const suggestions = document.querySelector('#task-suggestions');
  let billable = false;
  let selectedHistory = null;

  const prefillHistory = (previous) => {
    if (!previous) { tagInput.value = 'General'; tagBadge.textContent = 'General'; return; }
    projectInput.value = previous.project_id ?? '';
    tagInput.value = previous.tag;
    tagBadge.textContent = previous.tag;
    billable = previous.is_billable;
    billableToggle.setAttribute('aria-pressed', String(billable));
    billableToggle.setAttribute('aria-label', billable ? 'Marcar como no facturable' : 'Marcar como facturable');
    billableToggle.classList.toggle('billable-active', billable);
  };
  const chooseHistory = (task) => {
    selectedHistory = task;
    descriptionInput.value = task.description;
    prefillHistory(task);
    suggestions.classList.add('hidden');
    descriptionInput.setAttribute('aria-expanded', 'false');
  };
  descriptionInput.addEventListener('input', () => {
    selectedHistory = null;
    const query = descriptionInput.value.trim().toLocaleLowerCase();
    tagInput.value = 'General'; tagBadge.textContent = 'General'; projectInput.value = '';
    billable = false;
    billableToggle.setAttribute('aria-pressed', 'false');
    billableToggle.setAttribute('aria-label', 'Marcar como facturable');
    billableToggle.classList.remove('billable-active');
    if (!query) { suggestions.classList.add('hidden'); descriptionInput.setAttribute('aria-expanded', 'false'); return; }
    const matches = taskHistory.filter((task) => task.description.toLocaleLowerCase().includes(query));
    suggestions.innerHTML = matches.map((task, index) => `<button class="task-suggestion block w-full px-3 py-2 text-left text-[12px]" role="option" aria-selected="false" type="button" data-history-index="${taskHistory.indexOf(task)}"><span class="block font-medium">${html(task.description)}</span><span class="block text-[10px] muted">${html(getProject(task.project_id)?.title ?? 'Sin proyecto')} · ${html(task.tag)} · ${task.is_billable ? 'Facturable' : 'No facturable'}</span></button>`).join('');
    suggestions.classList.toggle('hidden', matches.length === 0);
    descriptionInput.setAttribute('aria-expanded', String(matches.length > 0));
    suggestions.querySelectorAll('[data-history-index]').forEach((button) => button.addEventListener('click', () => chooseHistory(taskHistory[Number(button.dataset.historyIndex)])));
  });
  descriptionInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && !suggestions.classList.contains('hidden')) { event.preventDefault(); suggestions.querySelector('button')?.focus(); }
    if (event.key === 'Escape') { suggestions.classList.add('hidden'); descriptionInput.setAttribute('aria-expanded', 'false'); }
  });
  suggestions.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { suggestions.classList.add('hidden'); descriptionInput.setAttribute('aria-expanded', 'false'); descriptionInput.focus(); }
  });
  billableToggle.addEventListener('click', () => {
    billable = !billable;
    billableToggle.setAttribute('aria-pressed', String(billable));
    billableToggle.setAttribute('aria-label', billable ? 'Marcar como no facturable' : 'Marcar como facturable');
    billableToggle.classList.toggle('billable-active', billable);
  });
  document.querySelector('#quick-time-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = document.querySelector('#quick-time-error');
    error.textContent = '';
    const projectId = projectInput.value || selectedHistory?.project_id;
    if (!projectId) { error.textContent = 'Seleccioná un proyecto para iniciar el registro.'; projectInput.focus(); return; }
    try {
      await onQuickStart(makeEntry({ description: descriptionInput.value.trim(), projectId, tag: tagInput.value, isBillable: billable, startedAt: new Date(), taskId: selectedHistory?.task_id, status: 'running' }));
    } catch (reason) { error.textContent = localizeError(reason, 'No se pudo iniciar el cronómetro.'); }
  });

  document.querySelector('#date-previous').addEventListener('click', () => onDateChange(-1));
  document.querySelector('#date-next').addEventListener('click', () => onDateChange(1));
  document.querySelector('#date-today').addEventListener('click', () => onDateChange(0, true));
  document.querySelector('#open-manual-time').addEventListener('click', () => dialog.showModal());
  document.querySelectorAll('.dialog-close').forEach((button) => button.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });

  const manualDescription = dialog.querySelector('#manual-description');
  manualDescription.addEventListener('change', () => {
    const history = findTaskHistory(manualDescription.value);
    if (!history) return;
    dialog.querySelector('#manual-project').value = history.project_id ?? '';
    dialog.querySelector('#manual-tag').value = history.tag;
    dialog.querySelector('[name="is_billable"]').checked = history.is_billable;
  });
  dialog.querySelector('#manual-time-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const start = new Date(`${values.get('date')}T${values.get('start')}:00`);
    const end = new Date(`${values.get('date')}T${values.get('end')}:00`);
    const error = dialog.querySelector('#manual-form-error');
    if (end <= start) { error.textContent = 'La hora de fin debe ser posterior a la hora de inicio.'; error.classList.remove('hidden'); return; }
    const history = findTaskHistory(values.get('description'));
    const entry = makeEntry({ description: values.get('description').trim(), projectId: values.get('project_id') || history?.project_id, tag: values.get('tag'), isBillable: values.has('is_billable'), startedAt: start, endedAt: end, taskId: history?.task_id });
    try {
      const saved = await onManualSave(entry);
      addStoppedTimeEntry({ ...entry, ...saved });
      latestEntryId = saved.id;
      dialog.close();
      onRefresh();
    } catch (reason) { error.textContent = localizeError(reason, 'No se pudo guardar el bloque.'); error.classList.remove('hidden'); }
  });

  document.querySelectorAll('.entry-resume').forEach((button) => button.addEventListener('click', () => {
    const entry = timeEntries.find((item) => item.id === button.closest('[data-entry-id]').dataset.entryId);
    if (!entry) return;
    onQuickStart({ ...entry, id: `time-${crypto.randomUUID()}`, started_at: null, ended_at: null, status: 'running' });
  }));
  document.querySelectorAll('.entry-stop').forEach((button) => button.addEventListener('click', () => timer.stop()));
  document.querySelectorAll('.entry-edit').forEach((button) => button.addEventListener('click', () => {
    const entry = timeEntries.find((item) => item.id === button.closest('[data-entry-id]').dataset.entryId);
    if (entry) makeInlineEditor(entry);
  }));
  document.querySelectorAll('.inline-edit-form').forEach((form) => form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = new FormData(form);
    const entry = timeEntries.find((item) => item.id === form.dataset.entryId);
    if (!entry) return;
    const day = localDateKey(entry.started_at);
    const started = new Date(`${day}T${values.get('start')}:00`);
    const ended = new Date(`${day}T${values.get('end')}:00`);
    if (ended <= started) { form.querySelector('[name="end"]').setCustomValidity('La hora de fin debe ser posterior al inicio.'); form.reportValidity(); return; }
    try {
      const changes = { description: values.get('description').trim(), started_at: started.toISOString(), ended_at: ended.toISOString() };
      const saved = await onEntryUpdate(entry.id, changes);
      Object.assign(entry, changes, saved);
      onRefresh();
    } catch (reason) { form.insertAdjacentHTML('beforeend', `<p class="basis-full text-[12px] text-[var(--status-danger-fg)]">${html(localizeError(reason, 'No se pudo actualizar el bloque.'))}</p>`); }
  }));
}

export function updateTiempoStats({ selectedDate, selectedClient, timer }) {
  const today = document.querySelector('#time-today-kpi');
  const week = document.querySelector('#time-week-kpi');
  const month = document.querySelector('#time-month-kpi');
  if (!today || !week || !month) return;
  const stats = getStats({ selectedDate, selectedClient, timer });
  today.textContent = `${formatTime(stats.todaySeconds).slice(0, 5)} hs`;
  week.textContent = `${formatTime(stats.weekSeconds).slice(0, 5)} / 35:00 hs`;
  month.textContent = money(stats.billableAmount);
  const activeDuration = document.querySelector('#active-entry-duration');
  if (activeDuration && timer.isRunning()) activeDuration.textContent = `${formatTime(timer.getElapsed())} hs`;
}

export function addStoppedTimeEntry(entry) {
  const { duration_seconds: _durationSeconds, ...record } = entry;
  const existing = timeEntries.find((item) => item.id === entry.id);
  if (existing) Object.assign(existing, record, { status: 'complete' });
  else timeEntries.unshift({ ...record, status: 'complete' });
  latestEntryId = entry.id;
}
