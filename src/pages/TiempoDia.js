import {
  clients as runtimeClients,
  projectBilling as runtimeProjectBilling,
  projects as runtimeProjects,
  runtimeMeta,
  taskHistory as runtimeTaskHistory,
  tasks as runtimeTasks,
  timeEntries as runtimeTimeEntries,
  users as runtimeUsers,
} from '../data/mock-data.js';
import { localizeError } from '../utils/errors.js';
import { formatClockTime, formatDurationHM, formatMoney, localDateKey, toArs } from '../utils/formatters.js';
import { escapeHtml } from '../utils/html.js';
import { formatTime } from '../utils/timer.js';

let latestEntryId = null;
let lastRenderedSources = null;

function toLocalTimeInput(dateString) {
  if (!dateString) return '';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getDuration(entry) {
  if (entry.duration_seconds != null) return Math.max(0, Number(entry.duration_seconds) || 0);
  if (entry.started_at && entry.ended_at) {
    return Math.max(0, Math.floor((new Date(entry.ended_at) - new Date(entry.started_at)) / 1000));
  }
  return 0;
}

function startOfWeek(date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

function dateLabel(date) {
  const d = new Date(`${date}T12:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  const weekday = new Intl.DateTimeFormat('es-AR', { weekday: 'short' }).format(d).replace('.', '');
  const day = new Intl.DateTimeFormat('es-AR', { day: 'numeric' }).format(d);
  const month = new Intl.DateTimeFormat('es-AR', { month: 'short' }).format(d).replace('.', '');
  return `${localDateKey(new Date()) === date ? 'Hoy · ' : ''}${weekday[0].toUpperCase()}${weekday.slice(1)} ${day} ${month}`;
}

function weekRangeLabel(selectedDate) {
  const start = startOfWeek(new Date(`${selectedDate}T12:00:00`));
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const fmt = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

function resolveSources({ projects = [], tasks = [], timeEntries = [] } = {}) {
  return {
    projectsList: projects.length ? projects : runtimeProjects,
    tasksList: tasks.length ? tasks : runtimeTasks,
    entriesList: timeEntries.length ? timeEntries : runtimeTimeEntries,
  };
}

function getProject(projectId, projectsList) {
  return projectsList.find((project) => project.id === projectId);
}

function getUser(userId) {
  return runtimeUsers.find((user) => user.id === userId) ?? runtimeUsers[0] ?? { name: 'Equipo', initials: 'EV' };
}

function getClient(projectId, projectsList) {
  const project = getProject(projectId, projectsList);
  const clientId = project?.client_id ?? project?.clientId ?? project?.client?.id;
  return runtimeClients.find((client) => client.id === clientId) ?? project?.client ?? null;
}

function getProjectDefaultBillable(projectId, projectsList) {
  const project = getProject(projectId, projectsList);
  if (!project) return true;
  return project.default_billable !== undefined ? Boolean(project.default_billable) : true;
}

function getCurrentDayEntries({ selectedDate, selectedClient, timer, projectsList, entriesList }) {
  const activeId = timer?.isRunning?.() ? timer.getActiveEntry()?.id : null;
  const entries = entriesList.filter((entry) => {
    const sameDate = localDateKey(entry.started_at) === selectedDate;
    const sameClient = selectedClient === 'all' || getClient(entry.project_id, projectsList)?.id === selectedClient;
    return sameDate && sameClient && entry.id !== activeId;
  });
  const active = timer?.isRunning?.() ? timer.getActiveEntry() : null;
  if (active && localDateKey(active.started_at) === selectedDate && (selectedClient === 'all' || getClient(active.project_id, projectsList)?.id === selectedClient)) {
    entries.unshift({ ...active, status: 'running', duration_seconds: timer.getElapsed() });
  }
  return entries.sort((a, b) => {
    if (a.status === 'running') return -1;
    if (b.status === 'running') return 1;
    if (a.id === latestEntryId) return -1;
    if (b.id === latestEntryId) return 1;
    return new Date(b.started_at) - new Date(a.started_at);
  });
}

function getWeekEntries({ selectedDate, selectedClient, timer, projectsList, entriesList }) {
  const weekStart = startOfWeek(new Date(`${selectedDate}T12:00:00`));
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const activeId = timer?.isRunning?.() ? timer.getActiveEntry()?.id : null;
  const entries = entriesList.filter((entry) => {
    if (entry.id === activeId || !entry.started_at) return false;
    const started = new Date(entry.started_at);
    const sameClient = selectedClient === 'all' || getClient(entry.project_id, projectsList)?.id === selectedClient;
    return started >= weekStart && started < weekEnd && sameClient;
  });
  const active = timer?.isRunning?.() ? timer.getActiveEntry() : null;
  if (active?.started_at) {
    const started = new Date(active.started_at);
    const sameClient = selectedClient === 'all' || getClient(active.project_id, projectsList)?.id === selectedClient;
    if (started >= weekStart && started < weekEnd && sameClient) {
      entries.unshift({ ...active, status: 'running', duration_seconds: timer.getElapsed() });
    }
  }
  return { weekStart, entries };
}

function getStats({ selectedDate, selectedClient, timer, exchangeRate = null, projectsList = runtimeProjects, entriesList = runtimeTimeEntries }) {
  const rate = exchangeRate ?? runtimeMeta.exchangeRate ?? null;
  const weekStart = startOfWeek(new Date(`${selectedDate}T12:00:00`));
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const activeId = timer?.isRunning?.() ? timer.getActiveEntry()?.id : null;
  const visible = entriesList.filter((entry) => entry.id !== activeId && (selectedClient === 'all' || getClient(entry.project_id, projectsList)?.id === selectedClient));
  const activeMatchesDate = localDateKey(new Date()) === selectedDate;
  const activeMatchesWeek = new Date() >= weekStart && new Date() < weekEnd;
  const selectedRef = new Date(`${selectedDate}T12:00:00`);
  const activeMatchesMonth = new Date().getFullYear() === selectedRef.getFullYear() && new Date().getMonth() === selectedRef.getMonth();
  const plusActive = (entry, matchesPeriod) => (timer?.isRunning?.() && entry && matchesPeriod && (selectedClient === 'all' || getClient(entry.project_id, projectsList)?.id === selectedClient) ? timer.getElapsed() : 0);

  const todaySeconds = visible
    .filter((entry) => localDateKey(entry.started_at) === selectedDate)
    .reduce((sum, entry) => sum + getDuration(entry), 0) + plusActive(timer?.getActiveEntry?.(), activeMatchesDate);

  const weekSeconds = visible
    .filter((entry) => {
      const date = new Date(entry.started_at);
      return date >= weekStart && date < weekEnd;
    })
    .reduce((sum, entry) => sum + getDuration(entry), 0) + plusActive(timer?.getActiveEntry?.(), activeMatchesWeek);

  // Sumar siempre directamente desde timeEntries (nunca desde tasks.elapsedSeconds)
  const monthEntries = visible.filter((entry) => {
    const date = new Date(entry.started_at);
    return date.getFullYear() === selectedRef.getFullYear() && date.getMonth() === selectedRef.getMonth() && entry.is_billable;
  });

  const monthlyHourly = new Map();
  const active = timer?.isRunning?.() ? timer.getActiveEntry() : null;
  if (activeMatchesMonth && active?.is_billable && active.project_id && (selectedClient === 'all' || getClient(active.project_id, projectsList)?.id === selectedClient)) {
    monthlyHourly.set(active.project_id, (monthlyHourly.get(active.project_id) ?? 0) + timer.getElapsed());
  }
  monthEntries.forEach((entry) => {
    if (entry.project_id) monthlyHourly.set(entry.project_id, (monthlyHourly.get(entry.project_id) ?? 0) + getDuration(entry));
  });

  const monthProjectIds = new Set(monthEntries.map((entry) => entry.project_id).filter(Boolean));
  if (activeMatchesMonth && active?.is_billable && active.project_id && (selectedClient === 'all' || getClient(active.project_id, projectsList)?.id === selectedClient)) {
    monthProjectIds.add(active.project_id);
  }

  let billableAmount = 0;
  let hasUnconvertedUsd = false;
  monthProjectIds.forEach((projectId) => {
    const project = getProject(projectId, projectsList);
    const billing = project ?? runtimeProjectBilling.find((item) => item.project_id === projectId);
    if (!billing) return;
    const currency = billing.currency || 'ARS';
    const rawAmount = billing.billing_type === 'fixed'
      ? Number(billing.fixed_amount || 0)
      : ((monthlyHourly.get(projectId) ?? 0) / 3600) * Number(billing.hourly_rate || 0);
    const converted = toArs(rawAmount, currency, rate);
    if (converted === null) hasUnconvertedUsd = true;
    else billableAmount += converted;
  });

  return { todaySeconds, weekSeconds, billableAmount, hasUnconvertedUsd };
}

function renderKpis(stats) {
  const hours = formatDurationHM(stats.todaySeconds);
  const weekly = formatDurationHM(stats.weekSeconds);
  return `<section aria-label="Indicadores clave" class="grid grid-cols-1 gap-4 md:grid-cols-3">
    <article class="panel flex flex-col justify-between gap-2"><span class="text-[12px] muted">Horas registradas hoy</span><span id="time-today-kpi" class="tabular-nums text-[18px]">${hours} hs</span></article>
    <article class="panel flex flex-col justify-between gap-2"><span class="text-[12px] muted">Balance semanal</span><span id="time-week-kpi" class="tabular-nums text-[18px]">${weekly} / 35:00 hs</span></article>
    <article class="panel flex flex-col justify-between gap-2"><div class="flex items-center justify-between gap-2"><span class="text-[12px] muted">Monto facturable mes total</span>${stats.hasUnconvertedUsd ? '<span class="status-warn rounded-full px-2 py-0.5 text-[10px]">Falta TC U$D</span>' : ''}</div><span id="time-month-kpi" class="tabular-nums text-[18px]">${escapeHtml(formatMoney(stats.billableAmount, 'ARS'))}</span></article>
  </section>`;
}

function renderProjectOptions(projectsList, selectedProject = '') {
  const active = projectsList.filter((p) => !p.deleted_at);
  return `<option value="">Sin proyecto</option>${active.map((project) => `<option value="${escapeHtml(project.id)}" data-default-billable="${project.default_billable !== false ? 'true' : 'false'}" ${selectedProject === project.id ? 'selected' : ''}>${escapeHtml(project.title ?? project.name)}</option>`).join('')}`;
}

function renderTaskOptions(tasksList, projectId = '', selectedTaskId = '') {
  const filtered = tasksList.filter((t) => !t._legacyStage && (!projectId || t.project_id === projectId));
  return `<option value="">Sin tarea asociada</option>${filtered.map((t) => {
    const prefix = t.parent_task_id ? '↳ ' : t.is_stage ? '[Etapa] ' : '';
    return `<option value="${escapeHtml(t.id)}" ${selectedTaskId === t.id ? 'selected' : ''}>${escapeHtml(`${prefix}${t.title ?? t.name}`)}</option>`;
  }).join('')}`;
}

function renderQuickBar(projectsList) {
  return `<form id="quick-time-form" class="panel grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center" aria-label="Registro rápido de tiempo">
    <div class="relative lg:col-span-5">
      <label for="quick-task" class="sr-only">¿En qué estás trabajando?</label>
      <input id="quick-task" name="description" class="form-control w-full" type="text" placeholder="¿En qué estás trabajando?" autocomplete="off" aria-autocomplete="list" aria-controls="task-suggestions" aria-expanded="false" required />
      <div id="task-suggestions" class="task-suggestions absolute inset-x-0 top-full z-20 mt-1 hidden max-h-60 overflow-y-auto rounded-xl border border-[var(--border-default)] bg-white shadow-sm" role="listbox" aria-label="Historial de tareas"></div>
    </div>
    <div class="lg:col-span-3">
      <label class="sr-only" for="quick-project">Proyecto</label>
      <select id="quick-project" name="project_id" class="form-control w-full">${renderProjectOptions(projectsList)}</select>
    </div>
    <div class="lg:col-span-2">
      <label class="sr-only" for="quick-tag">Etiqueta</label>
      <input id="quick-tag" name="tag" type="text" value="General" maxlength="60" placeholder="Etiqueta" class="form-control w-full" />
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 lg:col-span-2 lg:justify-end">
      <label class="flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-2 text-[12px]">
        <input id="quick-billable" name="is_billable" type="checkbox" class="task-checkbox" checked />
        <span>Facturable</span>
      </label>
      <button class="quick-start-button inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-5 text-[13px] font-semibold" type="submit"><span aria-hidden="true">▶</span> Iniciar</button>
    </div>
    <p id="quick-time-error" class="text-[12px] text-[var(--status-danger-fg)] empty:hidden lg:col-span-12" role="alert"></p>
  </form>`;
}

function statusBadge(status) {
  const labels = { complete: ['Registrado', 'status-ok'], running: ['En curso', 'status-info'], pending: ['Pendiente', 'status-warn'], review: ['En revisión', 'status-danger'] };
  const [label, color] = labels[status] ?? ['Registrado', 'status-ok'];
  return `<span class="${color} inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px]">${label}</span>`;
}

const iconPencil = '<span aria-hidden="true" class="material-symbols-outlined">edit</span>';
const iconTrash = '<span aria-hidden="true" class="material-symbols-outlined">delete</span>';

function renderRow(entry, { timeFormat, projectsList, tasksList }) {
  const project = getProject(entry.project_id, projectsList);
  const client = getClient(entry.project_id, projectsList);
  const task = entry.task_id ? tasksList.find((item) => item.id === entry.task_id && !item._legacyStage) : null;
  const user = getUser(entry.user_id);
  const isRunning = entry.status === 'running';
  const seconds = getDuration(entry);
  const duration = isRunning || seconds < 60 ? `${formatTime(seconds)} hs` : `${formatDurationHM(seconds)} hs`;
  const start = formatClockTime(entry.started_at, timeFormat);
  const end = entry.ended_at ? formatClockTime(entry.ended_at, timeFormat) : 'En curso';
  const dotColor = task?.color_hex || project?.color_hex || null;

  const titleMarkup = task
    ? `<button type="button" class="tiempo-open-task text-left text-[13px] font-medium hover:text-[#0e6b7c] hover:underline" data-task-id="${escapeHtml(task.id)}">${escapeHtml(entry.description || task.title || task.name)}</button>`
    : `<span class="text-[13px]">${escapeHtml(entry.description)}</span>`;

  return `<tr class="time-entry-row group border-t border-[var(--border-default)] ${isRunning ? 'is-running' : ''}" data-entry-id="${escapeHtml(entry.id)}">
    <td class="px-4 py-4">
      <div class="flex min-w-52 items-start gap-2.5">
        ${dotColor ? `<span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border border-black/10" style="background-color:${escapeHtml(dotColor)}" aria-hidden="true"></span>` : ''}
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            ${titleMarkup}
            <span class="${entry.is_billable ? 'status-ok' : 'status-warn'} rounded-full px-1.5 py-0.5 text-[10px] font-semibold" title="${entry.is_billable ? 'Facturable' : 'No facturable'}">${entry.is_billable ? '$' : '—'}</span>
          </div>
          ${task && entry.description && entry.description !== (task.title ?? task.name) ? `<p class="mt-0.5 text-[11px] muted">Tarea: ${escapeHtml(task.title ?? task.name)}</p>` : ''}
        </div>
      </div>
    </td>
    <td class="px-4 py-4"><span class="block whitespace-nowrap text-[12px]">${escapeHtml(project?.title ?? project?.name ?? 'Sin proyecto')}</span><span class="text-[10px] muted">${escapeHtml(client?.abbreviation ?? '—')}</span></td>
    <td class="px-4 py-4"><span class="status-warn rounded-full px-2.5 py-1 text-[10px]">${escapeHtml(entry.tag || 'General')}</span></td>
    <td class="px-4 py-4">${statusBadge(entry.status)}</td>
    <td class="px-4 py-4"><span class="inline-flex items-center gap-2 whitespace-nowrap text-[12px]"><span class="grid h-7 w-7 place-items-center rounded-full bg-[var(--vune-ink)] text-[9px] font-semibold text-[var(--vune-cream)]">${escapeHtml(user.initials)}</span>${escapeHtml(user.name)}</span></td>
    <td class="px-4 py-3">
      <div class="flex min-w-52 items-center justify-between gap-3">
        <div>
          <span class="tabular-nums block whitespace-nowrap text-[12px]">${escapeHtml(start)} – ${escapeHtml(end)}</span>
          <span class="tabular-nums whitespace-nowrap text-[11px] muted" ${isRunning ? 'id="active-entry-duration"' : ''}>${duration}</span>
        </div>
        <div class="time-actions flex items-center gap-1 opacity-100 transition-opacity sm:opacity-75 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button class="${isRunning ? 'entry-stop' : 'entry-resume'} grid h-8 w-8 place-items-center rounded-full border border-[var(--border-default)]" type="button" title="${isRunning ? 'Detener cronómetro' : 'Retomar tarea'}" aria-label="${isRunning ? 'Detener bloque activo' : `Retomar: ${escapeHtml(entry.description)}`}">${isRunning ? '■' : '▶'}</button>
          ${isRunning ? '' : `<button class="entry-edit grid h-8 w-8 place-items-center rounded-full border border-[var(--border-default)]" type="button" title="Editar bloque" aria-label="Editar: ${escapeHtml(entry.description)}">${iconPencil}</button><button class="entry-delete grid h-8 w-8 place-items-center rounded-full border border-[var(--border-default)] text-[var(--status-danger-fg)] hover:!border-[var(--status-danger-fg)] hover:!bg-[var(--status-danger-bg)]" type="button" title="Eliminar bloque" aria-label="Eliminar: ${escapeHtml(entry.description)}">${iconTrash}</button>`}
        </div>
      </div>
    </td>
  </tr>`;
}

function renderTable(entries, { timeFormat, projectsList, tasksList }) {
  const totalSeconds = entries.reduce((sum, entry) => sum + getDuration(entry), 0);
  const rows = entries.length
    ? entries.map((entry) => renderRow(entry, { timeFormat, projectsList, tasksList })).join('')
    : '<tr><td colspan="6" class="px-6 py-12 text-center text-[13px] muted">Todavía no hay registros para esta fecha y cliente.</td></tr>';
  return `<section class="panel overflow-hidden !p-0" aria-label="Registros de tiempo">
    <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <h2 class="text-[16px] font-semibold">Registros de tiempo</h2>
      <span class="tabular-nums text-[11px] muted">${entries.length} bloques · ${formatDurationHM(totalSeconds)} hs</span>
    </div>
    <div class="overflow-x-auto"><table class="w-full min-w-[920px] border-collapse text-left">
      <thead class="bg-[var(--table-head)]"><tr class="text-[10px] font-semibold uppercase tracking-wide muted"><th scope="col" class="px-4 py-3">Tarea</th><th scope="col" class="px-4 py-3">Proyecto</th><th scope="col" class="px-4 py-3">Etiqueta</th><th scope="col" class="px-4 py-3">Estado</th><th scope="col" class="px-4 py-3">Usuario</th><th scope="col" class="px-4 py-3">Tiempo (${escapeHtml(timeFormat)})</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}

function renderWeekTimesheet({ selectedDate, selectedClient, timer, projectsList, tasksList, entriesList }) {
  const { weekStart, entries } = getWeekEntries({ selectedDate, selectedClient, timer, projectsList, entriesList });
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const iso = localDateKey(d);
    const shortDay = new Intl.DateTimeFormat('es-AR', { weekday: 'short' }).format(d).replace('.', '');
    return {
      iso,
      label: `${shortDay[0].toUpperCase()}${shortDay.slice(1)} ${d.getDate()}`,
      isSelected: iso === selectedDate,
      isToday: iso === localDateKey(new Date()),
    };
  });

  const groups = new Map();
  for (const entry of entries) {
    const task = entry.task_id ? tasksList.find((t) => t.id === entry.task_id && !t._legacyStage) : null;
    const project = getProject(entry.project_id, projectsList);
    const client = getClient(entry.project_id, projectsList);
    const groupKey = `${entry.project_id || 'none'}::${entry.task_id || entry.description || 'sin-tarea'}`;
    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        project,
        client,
        task,
        title: task?.title ?? task?.name ?? entry.description ?? 'Trabajo general',
        byDay: Object.fromEntries(days.map((d) => [d.iso, 0])),
        total: 0,
      });
    }
    const g = groups.get(groupKey);
    const iso = localDateKey(entry.started_at);
    const secs = getDuration(entry);
    if (iso in g.byDay) g.byDay[iso] += secs;
    g.total += secs;
  }

  const dailyTotals = Object.fromEntries(days.map((d) => [d.iso, 0]));
  let grandTotal = 0;
  for (const group of groups.values()) {
    for (const d of days) dailyTotals[d.iso] += group.byDay[d.iso];
    grandTotal += group.total;
  }

  const rowsMarkup = groups.size
    ? [...groups.values()].map((g) => `<tr class="border-t border-[var(--border-default)] hover:bg-[var(--surface-subtle)]">
      <td class="px-4 py-3.5">
        <div class="flex items-start gap-2">
          ${g.task?.color_hex || g.project?.color_hex ? `<span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border border-black/10" style="background-color:${escapeHtml(g.task?.color_hex || g.project?.color_hex)}" aria-hidden="true"></span>` : ''}
          <div class="min-w-0">
            ${g.task
              ? `<button type="button" class="tiempo-open-task text-left text-[13px] font-medium hover:text-[#0e6b7c] hover:underline" data-task-id="${escapeHtml(g.task.id)}">${escapeHtml(g.title)}</button>`
              : `<span class="block text-[13px] font-medium">${escapeHtml(g.title)}</span>`}
            <span class="block text-[11px] muted">${escapeHtml(g.project?.title ?? g.project?.name ?? 'Sin proyecto')}${g.client?.abbreviation ? ` · ${escapeHtml(g.client.abbreviation)}` : ''}</span>
          </div>
        </div>
      </td>
      ${days.map((d) => {
        const secs = g.byDay[d.iso];
        return `<td class="tabular-nums px-3 py-3.5 text-center text-[12px] ${d.isSelected ? 'bg-[rgba(50,200,225,0.08)] font-medium' : ''} ${secs ? '' : 'muted'}">${secs ? formatDurationHM(secs) : '—'}</td>`;
      }).join('')}
      <td class="tabular-nums px-4 py-3.5 text-right text-[13px] font-semibold">${formatDurationHM(g.total)}</td>
    </tr>`).join('')
    : `<tr><td colspan="9" class="px-6 py-12 text-center text-[13px] muted">Todavía no hay registros en esta semana para el filtro seleccionado.</td></tr>`;

  return `<section class="panel overflow-hidden !p-0" aria-label="Hoja de horas semanal">
    <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div>
        <h2 class="text-[16px] font-semibold">Hoja de horas semanal</h2>
        <p class="text-[11px] muted">${escapeHtml(weekRangeLabel(selectedDate))}</p>
      </div>
      <span class="tabular-nums text-[12px] font-medium">Total semanal: ${formatDurationHM(grandTotal)} hs</span>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[820px] border-collapse text-left">
        <thead class="bg-[var(--table-head)]">
          <tr class="text-[10px] font-semibold uppercase tracking-wide muted">
            <th scope="col" class="px-4 py-3">Proyecto / Tarea</th>
            ${days.map((d) => `<th scope="col" class="px-3 py-3 text-center ${d.isSelected ? 'bg-[rgba(50,200,225,0.14)] text-[var(--text-primary)]' : ''}">${escapeHtml(d.label)}${d.isToday ? ' · Hoy' : ''}</th>`).join('')}
            <th scope="col" class="px-4 py-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody>${rowsMarkup}</tbody>
        <tfoot>
          <tr class="border-t border-[var(--border-strong)] bg-[var(--table-head)] font-semibold">
            <td class="px-4 py-3 text-[12px]">Totales diarios</td>
            ${days.map((d) => `<td class="tabular-nums px-3 py-3 text-center text-[12px] ${d.isSelected ? 'bg-[rgba(50,200,225,0.14)]' : ''}">${formatDurationHM(dailyTotals[d.iso])}</td>`).join('')}
            <td class="tabular-nums px-4 py-3 text-right text-[13px]">${formatDurationHM(grandTotal)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>`;
}

function renderModal(selectedDate, projectsList, tasksList) {
  return `<dialog id="manual-time-dialog" closedby="any" aria-labelledby="manual-dialog-title" class="manual-dialog w-[min(560px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)] shadow-xl">
    <form id="manual-time-form" class="space-y-4 p-6">
      <div class="flex items-start justify-between gap-4"><div><h2 id="manual-dialog-title" class="text-[20px] font-semibold">Cargar bloque de tiempo</h2><p class="mt-1 text-[12px] muted">Sumá un registro manual al día seleccionado.</p></div><button type="button" class="dialog-close rounded-full p-2 muted" aria-label="Cerrar">✕</button></div>
      <div><label for="manual-description" class="mb-1 block text-[12px] font-medium">Descripción *</label><input id="manual-description" name="description" type="text" list="manual-task-history" class="form-control w-full" required /><datalist id="manual-task-history">${runtimeTaskHistory.map((task) => `<option value="${escapeHtml(task.description)}"></option>`).join('')}</datalist></div>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><label for="manual-project" class="mb-1 block text-[12px] font-medium">Proyecto *</label><select id="manual-project" name="project_id" class="form-control w-full" required>${renderProjectOptions(projectsList)}</select></div>
        <div><label for="manual-task-id" class="mb-1 block text-[12px] font-medium">Tarea (opcional)</label><select id="manual-task-id" name="task_id" class="form-control w-full">${renderTaskOptions(tasksList)}</select></div>
      </div>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3"><div><label for="manual-date" class="mb-1 block text-[12px] font-medium">Fecha</label><input id="manual-date" name="date" type="date" value="${escapeHtml(selectedDate)}" class="form-control w-full" required /></div><div><label for="manual-start" class="mb-1 block text-[12px] font-medium">Hora inicio</label><input id="manual-start" name="start" type="time" class="form-control w-full" required /></div><div><label for="manual-end" class="mb-1 block text-[12px] font-medium">Hora fin</label><input id="manual-end" name="end" type="time" class="form-control w-full" required /></div></div>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2"><div><label for="manual-tag" class="mb-1 block text-[12px] font-medium">Etiqueta</label><input id="manual-tag" name="tag" type="text" value="General" class="form-control w-full" /></div><label class="billable-choice flex items-center gap-2 self-end pb-2 text-[13px]"><input id="manual-billable" name="is_billable" type="checkbox" class="task-checkbox" checked /> Facturable</label></div>
      <p id="manual-form-error" class="hidden text-[12px]" style="color:var(--status-danger-fg)" role="alert"></p>
      <div class="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4"><button type="button" class="dialog-close rounded-full px-4 py-2 text-[13px]">Cancelar</button><button type="submit" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] font-medium text-[var(--action-primary-fg)]">Guardar bloque</button></div>
    </form>
  </dialog>
  <dialog id="delete-entry-dialog" closedby="any" aria-labelledby="delete-entry-title" class="manual-dialog w-[min(440px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)] shadow-xl">
    <div class="space-y-4 p-6">
      <div class="flex items-start justify-between gap-3">
        <h2 id="delete-entry-title" class="text-[18px] font-semibold">Eliminar registro de tiempo</h2>
        <button type="button" class="delete-dialog-close rounded-full p-1.5 muted" aria-label="Cerrar">✕</button>
      </div>
      <p class="text-[13px] muted">¿Confirmás eliminar <strong id="delete-entry-label" class="text-[var(--text-primary)]">este bloque</strong>? Esta acción no se puede deshacer.</p>
      <p id="delete-entry-error" class="hidden text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
      <div class="flex justify-end gap-2 border-t border-[var(--border-default)] pt-4">
        <button type="button" class="delete-dialog-close rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]">Cancelar</button>
        <button type="button" id="confirm-delete-entry" class="rounded-full bg-[var(--status-danger-fg)] px-4 py-2 text-[13px] font-medium text-white">Sí, eliminar</button>
      </div>
    </div>
  </dialog>`;
}

export function renderTiempoDia({
  selectedDate = localDateKey(new Date()),
  selectedClient = 'all',
  timer = null,
  viewMode = 'day',
  timeFormat = '24h',
  projects = [],
  tasks = [],
  timeEntries = [],
  exchangeRate = null,
} = {}) {
  const sources = resolveSources({ projects, tasks, timeEntries });
  lastRenderedSources = sources;
  const { projectsList, tasksList, entriesList } = sources;
  const normalizedView = viewMode === 'week' ? 'week' : 'day';
  const normalizedFormat = timeFormat === '12h' ? '12h' : '24h';
  const stats = getStats({ selectedDate, selectedClient, timer, exchangeRate, projectsList, entriesList });
  const dayEntries = getCurrentDayEntries({ selectedDate, selectedClient, timer, projectsList, entriesList });

  return `<div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="page-title text-[36px] leading-tight">Tiempo del día</h1>
      <div class="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Modo de visualización de tiempo" class="inline-flex rounded-full border border-[var(--border-default)] bg-[var(--surface-subtle)] p-1">
          <button id="tiempo-tab-day" role="tab" type="button" data-view-mode="day" aria-selected="${normalizedView === 'day'}" class="tiempo-view-tab rounded-full px-3.5 py-1.5 text-[12px] font-medium ${normalizedView === 'day' ? 'bg-white text-[var(--text-primary)] shadow-xs' : 'muted'}">Día</button>
          <button id="tiempo-tab-week" role="tab" type="button" data-view-mode="week" aria-selected="${normalizedView === 'week'}" class="tiempo-view-tab rounded-full px-3.5 py-1.5 text-[12px] font-medium ${normalizedView === 'week' ? 'bg-white text-[var(--text-primary)] shadow-xs' : 'muted'}">Semana (Hoja de horas)</button>
        </div>
        <div class="flex h-10 items-center gap-2 rounded-full border border-[var(--border-default)] bg-white px-2">
          <button id="date-previous" class="date-step grid h-7 w-7 place-items-center rounded-full" type="button" aria-label="${normalizedView === 'week' ? 'Semana anterior' : 'Día anterior'}">‹</button>
          <button id="date-today" class="rounded-full px-2 text-[12px] font-medium" type="button">${normalizedView === 'week' ? escapeHtml(weekRangeLabel(selectedDate)) : escapeHtml(dateLabel(selectedDate))}</button>
          <button id="date-next" class="date-step grid h-7 w-7 place-items-center rounded-full" type="button" aria-label="${normalizedView === 'week' ? 'Semana siguiente' : 'Día siguiente'}">›</button>
        </div>
        <button id="open-manual-time" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)] transition-opacity hover:opacity-85" type="button">+ Carga manual</button>
      </div>
    </div>
    ${renderKpis(stats)}
    ${renderQuickBar(projectsList)}
    <div id="tiempo-view-day" class="${normalizedView === 'day' ? '' : 'hidden'}">
      <div id="time-table-container">${renderTable(dayEntries, { timeFormat: normalizedFormat, projectsList, tasksList })}</div>
    </div>
    <div id="tiempo-view-week" class="${normalizedView === 'week' ? '' : 'hidden'}">
      ${renderWeekTimesheet({ selectedDate, selectedClient, timer, projectsList, tasksList, entriesList })}
    </div>
    ${renderModal(selectedDate, projectsList, tasksList)}`;
}

function findTaskHistory(description, tasksList) {
  const query = String(description ?? '').trim().toLocaleLowerCase();
  if (!query) return null;
  const fromHistory = runtimeTaskHistory.find((task) => task.description.trim().toLocaleLowerCase() === query);
  if (fromHistory) return fromHistory;
  const fromTask = tasksList.find((task) => !task._legacyStage && (task.title ?? task.name ?? '').trim().toLocaleLowerCase() === query);
  if (!fromTask) return null;
  return {
    task_id: fromTask.id,
    description: fromTask.title ?? fromTask.name,
    project_id: fromTask.project_id,
    tag: fromTask.tag || 'General',
    is_billable: fromTask.is_billable !== false,
  };
}

function makeEntry({ description, projectId, tag, isBillable, startedAt, endedAt, taskId = null, userId = null, status = 'complete' }) {
  return {
    id: `time-${crypto.randomUUID()}`,
    task_id: taskId || null,
    project_id: projectId || null,
    user_id: userId,
    description,
    tag: tag || 'General',
    status,
    started_at: new Date(startedAt).toISOString(),
    ended_at: endedAt ? new Date(endedAt).toISOString() : null,
    is_billable: Boolean(isBillable),
  };
}

function makeInlineEditor(entry, { projectsList, tasksList, onEntryUpdate, onRefresh }) {
  const row = document.querySelector(`[data-entry-id="${CSS.escape(entry.id)}"]`);
  if (!row) return;
  const sibling = row.nextElementSibling;
  if (sibling?.classList.contains('inline-editor-row')) {
    sibling.remove();
    return;
  }
  document.querySelectorAll('.inline-editor-row').forEach((item) => item.remove());
  const editor = document.createElement('tr');
  editor.className = 'inline-editor-row border-t border-[var(--border-default)] bg-[var(--bg-app)]';
  editor.innerHTML = `<td colspan="6" class="px-4 py-4">
    <form class="inline-edit-form grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end" data-entry-id="${escapeHtml(entry.id)}">
      <label class="flex flex-col gap-1 text-[11px] font-medium sm:col-span-4">Descripción *
        <input name="description" class="form-control" value="${escapeHtml(entry.description ?? '')}" required />
      </label>
      <label class="flex flex-col gap-1 text-[11px] font-medium sm:col-span-4">Proyecto *
        <select name="project_id" class="form-control" required>${renderProjectOptions(projectsList, entry.project_id ?? '')}</select>
      </label>
      <label class="flex flex-col gap-1 text-[11px] font-medium sm:col-span-4">Tarea
        <select name="task_id" class="form-control">${renderTaskOptions(tasksList, entry.project_id ?? '', entry.task_id ?? '')}</select>
      </label>
      <label class="flex flex-col gap-1 text-[11px] font-medium sm:col-span-2">Fecha *
        <input name="date" type="date" class="form-control tabular-nums" value="${escapeHtml(localDateKey(entry.started_at))}" required />
      </label>
      <label class="flex flex-col gap-1 text-[11px] font-medium sm:col-span-2">Inicio *
        <input name="start_time" type="time" class="form-control tabular-nums" value="${escapeHtml(toLocalTimeInput(entry.started_at))}" required />
      </label>
      <label class="flex flex-col gap-1 text-[11px] font-medium sm:col-span-2">Fin *
        <input name="end_time" type="time" class="form-control tabular-nums" value="${escapeHtml(toLocalTimeInput(entry.ended_at))}" required />
      </label>
      <label class="flex flex-col gap-1 text-[11px] font-medium sm:col-span-3">Etiqueta
        <input name="tag" type="text" maxlength="60" class="form-control" value="${escapeHtml(entry.tag || 'General')}" />
      </label>
      <label class="flex min-h-[40px] cursor-pointer items-center gap-2 text-[12px] sm:col-span-3">
        <input name="is_billable" type="checkbox" class="task-checkbox" ${entry.is_billable ? 'checked' : ''} />
        <span>Facturable</span>
      </label>
      <div class="flex flex-wrap items-center justify-end gap-2 sm:col-span-12">
        <p class="inline-edit-error mr-auto text-[12px] text-[var(--status-danger-fg)] empty:hidden" role="alert"></p>
        <button class="inline-edit-cancel rounded-full border border-[var(--border-default)] bg-white px-4 py-2 text-[12px]" type="button">Cancelar</button>
        <button class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]" type="submit">Guardar cambios</button>
      </div>
    </form>
  </td>`;
  row.after(editor);

  const editForm = editor.querySelector('.inline-edit-form');
  const projectSel = editForm.querySelector('[name="project_id"]');
  const taskSel = editForm.querySelector('[name="task_id"]');
  const errorEl = editForm.querySelector('.inline-edit-error');

  projectSel?.addEventListener('change', () => {
    if (taskSel) taskSel.innerHTML = renderTaskOptions(tasksList, projectSel.value, '');
  });

  editForm.querySelector('.inline-edit-cancel')?.addEventListener('click', () => editor.remove());

  editForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (errorEl) errorEl.textContent = '';
    const values = new FormData(editForm);
    const day = values.get('date');
    const started = new Date(`${day}T${values.get('start_time')}:00`);
    const ended = new Date(`${day}T${values.get('end_time')}:00`);
    if (Number.isNaN(started.getTime()) || Number.isNaN(ended.getTime())) {
      if (errorEl) errorEl.textContent = 'Indicá una fecha y horario válidos.';
      return;
    }
    if (ended <= started) {
      if (errorEl) errorEl.textContent = 'La hora de fin debe ser posterior a la hora de inicio.';
      return;
    }
    const projectId = values.get('project_id');
    if (!projectId) {
      if (errorEl) errorEl.textContent = 'Seleccioná un proyecto.';
      return;
    }
    const changes = {
      description: String(values.get('description') || '').trim(),
      project_id: projectId,
      task_id: values.get('task_id') || null,
      started_at: started.toISOString(),
      ended_at: ended.toISOString(),
      tag: String(values.get('tag') || '').trim() || 'General',
      is_billable: values.has('is_billable'),
    };
    const submitBtn = editForm.querySelector('[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const saved = await onEntryUpdate(entry.id, changes);
      Object.assign(entry, changes, saved || {}, { duration_seconds: undefined });
      onRefresh();
    } catch (reason) {
      if (errorEl) errorEl.textContent = localizeError(reason, 'No se pudo actualizar el bloque.');
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  editForm.querySelector('input[name="description"]')?.focus();
}

export function bindTiempoDia({
  selectedDate,
  selectedClient = 'all',
  timer,
  viewMode = 'day',
  timeFormat: _timeFormat = '24h',
  onViewModeChange = () => {},
  onRefresh = () => {},
  onDateChange = () => {},
  onQuickStart = async () => {},
  onManualSave = async () => ({}),
  onEntryUpdate = async () => ({}),
  onEntryDelete = async () => {},
  onOpenTask = () => {},
} = {}) {
  const projectsList = lastRenderedSources?.projectsList?.length ? lastRenderedSources.projectsList : runtimeProjects;
  const tasksList = lastRenderedSources?.tasksList?.length ? lastRenderedSources.tasksList : runtimeTasks;
  const entriesList = lastRenderedSources?.entriesList?.length ? lastRenderedSources.entriesList : runtimeTimeEntries;
  const dialog = document.querySelector('#manual-time-dialog');
  const deleteDialog = document.querySelector('#delete-entry-dialog');
  const descriptionInput = document.querySelector('#quick-task');
  const projectInput = document.querySelector('#quick-project');
  const tagInput = document.querySelector('#quick-tag');
  const billableCheckbox = document.querySelector('#quick-billable');
  const suggestions = document.querySelector('#task-suggestions');
  let selectedHistory = null;
  let currentView = viewMode === 'week' ? 'week' : 'day';
  let pendingDeleteId = null;

  const setBillableState = (next) => {
    if (billableCheckbox) billableCheckbox.checked = Boolean(next);
  };

  const prefillHistory = (previous) => {
    if (!previous) {
      if (tagInput) tagInput.value = 'General';
      return;
    }
    if (projectInput) projectInput.value = previous.project_id ?? '';
    if (tagInput) tagInput.value = previous.tag || 'General';
    setBillableState(previous.is_billable !== false);
  };

  const chooseHistory = (task) => {
    selectedHistory = task;
    if (descriptionInput) descriptionInput.value = task.description;
    prefillHistory(task);
    suggestions?.classList.add('hidden');
    descriptionInput?.setAttribute('aria-expanded', 'false');
  };

  projectInput?.addEventListener('change', () => {
    setBillableState(getProjectDefaultBillable(projectInput.value, projectsList));
  });

  descriptionInput?.addEventListener('input', () => {
    selectedHistory = null;
    const query = descriptionInput.value.trim().toLocaleLowerCase();
    if (!query) {
      suggestions?.classList.add('hidden');
      descriptionInput.setAttribute('aria-expanded', 'false');
      return;
    }
    const matches = runtimeTaskHistory.filter((task) => task.description.toLocaleLowerCase().includes(query));
    if (!suggestions) return;
    suggestions.innerHTML = matches
      .map((task) => `<button class="task-suggestion block w-full px-3 py-2 text-left text-[12px]" role="option" aria-selected="false" type="button" data-history-index="${runtimeTaskHistory.indexOf(task)}"><span class="block font-medium">${escapeHtml(task.description)}</span><span class="block text-[10px] muted">${escapeHtml(getProject(task.project_id, projectsList)?.title ?? 'Sin proyecto')} · ${escapeHtml(task.tag)} · ${task.is_billable ? 'Facturable' : 'No facturable'}</span></button>`)
      .join('');
    suggestions.classList.toggle('hidden', matches.length === 0);
    descriptionInput.setAttribute('aria-expanded', String(matches.length > 0));
    suggestions.querySelectorAll('[data-history-index]').forEach((button) => {
      button.addEventListener('click', () => chooseHistory(runtimeTaskHistory[Number(button.dataset.historyIndex)]));
    });
  });

  descriptionInput?.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && suggestions && !suggestions.classList.contains('hidden')) {
      event.preventDefault();
      suggestions.querySelector('button')?.focus();
    }
    if (event.key === 'Escape') {
      suggestions?.classList.add('hidden');
      descriptionInput.setAttribute('aria-expanded', 'false');
    }
  });

  suggestions?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      suggestions.classList.add('hidden');
      descriptionInput?.setAttribute('aria-expanded', 'false');
      descriptionInput?.focus();
    }
  });

  document.querySelector('#quick-time-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = document.querySelector('#quick-time-error');
    if (error) error.textContent = '';
    const projectId = projectInput?.value || selectedHistory?.project_id;
    if (!projectId) {
      if (error) error.textContent = 'Seleccioná un proyecto para iniciar el registro.';
      projectInput?.focus();
      return;
    }
    try {
      await onQuickStart(
        makeEntry({
          description: descriptionInput?.value.trim() || '',
          projectId,
          tag: tagInput?.value.trim() || 'General',
          isBillable: Boolean(billableCheckbox?.checked),
          startedAt: new Date(),
          taskId: selectedHistory?.task_id ?? null,
          status: 'running',
        })
      );
    } catch (reason) {
      if (error) error.textContent = localizeError(reason, 'No se pudo iniciar el cronómetro.');
    }
  });

  document.querySelectorAll('.tiempo-view-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const nextView = tab.dataset.viewMode === 'week' ? 'week' : 'day';
      if (nextView === currentView) return;
      currentView = nextView;
      document.querySelectorAll('.tiempo-view-tab').forEach((btn) => {
        const selected = btn.dataset.viewMode === nextView;
        btn.setAttribute('aria-selected', String(selected));
        btn.classList.toggle('bg-white', selected);
        btn.classList.toggle('shadow-xs', selected);
        btn.classList.toggle('muted', !selected);
      });
      document.querySelector('#tiempo-view-day')?.classList.toggle('hidden', nextView !== 'day');
      document.querySelector('#tiempo-view-week')?.classList.toggle('hidden', nextView !== 'week');
      onViewModeChange(nextView);
    });
  });

  document.querySelector('#date-previous')?.addEventListener('click', () => onDateChange(currentView === 'week' ? -7 : -1));
  document.querySelector('#date-next')?.addEventListener('click', () => onDateChange(currentView === 'week' ? 7 : 1));
  document.querySelector('#date-today')?.addEventListener('click', () => onDateChange(0, true));

  document.querySelector('#open-manual-time')?.addEventListener('click', () => dialog?.showModal());
  document.querySelectorAll('.dialog-close').forEach((button) => button.addEventListener('click', () => dialog?.close()));
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  const manualDescription = dialog?.querySelector('#manual-description');
  const manualProject = dialog?.querySelector('#manual-project');
  const manualTask = dialog?.querySelector('#manual-task-id');
  const manualBillable = dialog?.querySelector('#manual-billable');

  manualProject?.addEventListener('change', () => {
    if (manualBillable) manualBillable.checked = getProjectDefaultBillable(manualProject.value, projectsList);
    if (manualTask) manualTask.innerHTML = renderTaskOptions(tasksList, manualProject.value, '');
  });

  manualDescription?.addEventListener('change', () => {
    const history = findTaskHistory(manualDescription.value, tasksList);
    if (!history) return;
    if (manualProject) manualProject.value = history.project_id ?? '';
    if (manualTask) manualTask.innerHTML = renderTaskOptions(tasksList, history.project_id ?? '', history.task_id ?? '');
    const manualTag = dialog.querySelector('#manual-tag');
    if (manualTag) manualTag.value = history.tag || 'General';
    if (manualBillable) manualBillable.checked = Boolean(history.is_billable);
  });

  dialog?.querySelector('#manual-time-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const start = new Date(`${values.get('date')}T${values.get('start')}:00`);
    const end = new Date(`${values.get('date')}T${values.get('end')}:00`);
    const error = dialog.querySelector('#manual-form-error');
    if (error) {
      error.textContent = '';
      error.classList.add('hidden');
    }
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      if (error) {
        error.textContent = 'Indicá una fecha y horas válidas.';
        error.classList.remove('hidden');
      }
      return;
    }
    if (end <= start) {
      if (error) {
        error.textContent = 'La hora de fin debe ser posterior a la hora de inicio.';
        error.classList.remove('hidden');
      }
      return;
    }
    const history = findTaskHistory(values.get('description'), tasksList);
    const entry = makeEntry({
      description: String(values.get('description') || '').trim(),
      projectId: values.get('project_id') || history?.project_id,
      tag: String(values.get('tag') || '').trim() || 'General',
      isBillable: values.has('is_billable'),
      startedAt: start,
      endedAt: end,
      taskId: values.get('task_id') || history?.task_id || null,
    });
    try {
      const saved = await onManualSave(entry);
      addStoppedTimeEntry({ ...entry, ...(saved || {}) });
      if (saved?.id) latestEntryId = saved.id;
      dialog.close();
      onRefresh();
    } catch (reason) {
      if (error) {
        error.textContent = localizeError(reason, 'No se pudo guardar el bloque.');
        error.classList.remove('hidden');
      }
    }
  });

  document.querySelectorAll('.tiempo-open-task').forEach((button) => {
    button.addEventListener('click', () => {
      const task = tasksList.find((item) => item.id === button.dataset.taskId);
      if (task) onOpenTask(task);
    });
  });

  document.querySelectorAll('.entry-resume').forEach((button) => {
    button.addEventListener('click', () => {
      const entryId = button.closest('[data-entry-id]')?.dataset.entryId;
      const entry = entriesList.find((item) => item.id === entryId) ?? runtimeTimeEntries.find((item) => item.id === entryId);
      if (!entry) return;
      onQuickStart({ ...entry, id: `time-${crypto.randomUUID()}`, started_at: null, ended_at: null, status: 'running' });
    });
  });

  document.querySelectorAll('.entry-stop').forEach((button) => {
    button.addEventListener('click', () => timer?.stop?.());
  });

  document.querySelectorAll('.entry-edit').forEach((button) => {
    button.addEventListener('click', () => {
      const entryId = button.closest('[data-entry-id]')?.dataset.entryId;
      const entry = entriesList.find((item) => item.id === entryId) ?? runtimeTimeEntries.find((item) => item.id === entryId);
      if (entry) makeInlineEditor(entry, { projectsList, tasksList, onEntryUpdate, onRefresh });
    });
  });

  document.querySelectorAll('.entry-delete').forEach((button) => {
    button.addEventListener('click', () => {
      const entryId = button.closest('[data-entry-id]')?.dataset.entryId;
      const entry = entriesList.find((item) => item.id === entryId) ?? runtimeTimeEntries.find((item) => item.id === entryId);
      if (!entry || !deleteDialog) return;
      pendingDeleteId = entry.id;
      const labelEl = deleteDialog.querySelector('#delete-entry-label');
      const errorEl = deleteDialog.querySelector('#delete-entry-error');
      if (labelEl) labelEl.textContent = entry.description || 'este bloque';
      if (errorEl) {
        errorEl.textContent = '';
        errorEl.classList.add('hidden');
      }
      deleteDialog.showModal();
    });
  });

  deleteDialog?.querySelectorAll('.delete-dialog-close').forEach((btn) => {
    btn.addEventListener('click', () => {
      pendingDeleteId = null;
      deleteDialog.close();
    });
  });

  deleteDialog?.addEventListener('click', (event) => {
    if (event.target === deleteDialog) {
      pendingDeleteId = null;
      deleteDialog.close();
    }
  });

  deleteDialog?.querySelector('#confirm-delete-entry')?.addEventListener('click', async (event) => {
    if (!pendingDeleteId) return;
    const btn = event.currentTarget;
    const errorEl = deleteDialog.querySelector('#delete-entry-error');
    btn.disabled = true;
    try {
      await onEntryDelete(pendingDeleteId);
      const idx = runtimeTimeEntries.findIndex((item) => item.id === pendingDeleteId);
      if (idx >= 0) runtimeTimeEntries.splice(idx, 1);
      pendingDeleteId = null;
      deleteDialog.close();
      onRefresh();
    } catch (reason) {
      if (errorEl) {
        errorEl.textContent = localizeError(reason, 'No se pudo eliminar el registro.');
        errorEl.classList.remove('hidden');
      }
    } finally {
      btn.disabled = false;
    }
  });
}

export function updateTiempoStats({ selectedDate, selectedClient = 'all', timer, exchangeRate = null } = {}) {
  const today = document.querySelector('#time-today-kpi');
  const week = document.querySelector('#time-week-kpi');
  const month = document.querySelector('#time-month-kpi');
  if (!today || !week || !month) return;
  const stats = getStats({ selectedDate, selectedClient, timer, exchangeRate });
  today.textContent = `${formatDurationHM(stats.todaySeconds)} hs`;
  week.textContent = `${formatDurationHM(stats.weekSeconds)} / 35:00 hs`;
  month.textContent = formatMoney(stats.billableAmount, 'ARS');
  const activeDuration = document.querySelector('#active-entry-duration');
  if (activeDuration && timer?.isRunning?.()) activeDuration.textContent = `${formatTime(timer.getElapsed())} hs`;
}

export function addStoppedTimeEntry(entry) {
  const { duration_seconds: _durationSeconds, ...record } = entry;
  const existing = runtimeTimeEntries.find((item) => item.id === entry.id);
  if (existing) Object.assign(existing, record, { status: 'complete' });
  else runtimeTimeEntries.unshift({ ...record, status: 'complete' });
  latestEntryId = entry.id;
}
