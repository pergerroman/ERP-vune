import { tasks as runtimeTasks } from '../data/mock-data.js';
import { DEFAULT_TIMEZONE, formatDurationHM, getContrastText, localDateKey, parseLocalDate } from '../utils/formatters.js';
import { escapeHtml } from '../utils/html.js';

let lastRenderedTasks = [];

const weekdaysFull = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const weekdaysShort = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const key = (date, timezone = null) => localDateKey(date, timezone);
const monthLabel = (date) => new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(date);
const isDone = (task) => ['done', 'completed'].includes(task.status) || task.done === true;
const isOpen = (task) => !isDone(task) && task.status !== 'cancelled';

function projectFor(task, projects) {
  return projects.find((project) => project.id === task.project_id) ?? task.project ?? {};
}

function statusFor(task, today) {
  if (isDone(task)) return ['Realizada', 'status-ok'];
  if (task.dependency_type === 'client') return ['Dep. cliente', 'status-warn'];
  if (isOpen(task) && task.due_date && task.due_date < today) return ['Vencida', 'status-danger'];
  if (isOpen(task) && task.due_date === today) return ['Urgente', 'status-danger'];
  return ['Al día', 'status-ok'];
}

function matchesDayScheduled(task, dayKey) {
  if (!isOpen(task)) return false;
  if (task.start_date && task.due_date) {
    return task.start_date <= dayKey && task.due_date >= dayKey;
  }
  if (task.start_date && !task.due_date) return task.start_date === dayKey;
  return task.due_date === dayKey;
}

function entryDurationSeconds(entry) {
  if (entry.duration_seconds != null) return Math.max(0, Number(entry.duration_seconds) || 0);
  if (entry.started_at && entry.ended_at) {
    return Math.max(0, Math.floor((new Date(entry.ended_at) - new Date(entry.started_at)) / 1000));
  }
  return 0;
}

function filteredTasks({ tasks, projects, selectedClient, assigneeId, projectId }) {
  return tasks.filter((task) => {
    if (task._legacyStage) return false;
    const project = projectFor(task, projects);
    const clientId = project.client_id ?? project.clientId ?? project.client?.id ?? task.clientId;
    return (selectedClient === 'all' || clientId === selectedClient)
      && (!assigneeId || task.assignee_id === assigneeId)
      && (!projectId || task.project_id === projectId);
  });
}

function filteredEntries({ timeEntries, projects, tasks, selectedClient, assigneeId, projectId }) {
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  return timeEntries.filter((entry) => {
    if (!entry.started_at) return false;
    const project = projects.find((p) => p.id === entry.project_id) ?? entry.project ?? {};
    const clientId = project.client_id ?? project.clientId ?? project.client?.id ?? entry.clientId;
    const task = entry.task_id ? taskMap.get(entry.task_id) : null;
    const matchesClient = selectedClient === 'all' || clientId === selectedClient;
    const matchesProject = !projectId || entry.project_id === projectId;
    const matchesAssignee = !assigneeId || entry.user_id === assigneeId || task?.assignee_id === assigneeId;
    return matchesClient && matchesProject && matchesAssignee;
  });
}

function daySetsForDate(dayKey, visibleTasks, visibleEntries, projects, timezone = DEFAULT_TIMEZONE) {
  const scheduled = visibleTasks.filter((task) => matchesDayScheduled(task, dayKey));
  const entriesOnDay = visibleEntries.filter((entry) => localDateKey(entry.started_at, timezone) === dayKey);
  const secondsByTask = new Map();
  const standaloneEntries = [];
  let totalSeconds = 0;

  for (const entry of entriesOnDay) {
    const secs = entryDurationSeconds(entry);
    totalSeconds += secs;
    if (entry.task_id) {
      secondsByTask.set(entry.task_id, (secondsByTask.get(entry.task_id) ?? 0) + secs);
    } else {
      standaloneEntries.push(entry);
    }
  }

  const realizedMap = new Map();
  for (const task of visibleTasks) {
    const doneDate = task.due_date || task.start_date;
    if (isDone(task) && doneDate === dayKey) {
      realizedMap.set(task.id, task);
    } else if (secondsByTask.has(task.id)) {
      realizedMap.set(task.id, task);
    }
  }
  const realized = [...realizedMap.values()];

  const allItems = [];
  const seen = new Set();
  for (const t of [...scheduled, ...realized]) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    const project = projectFor(t, projects);
    const color = t.color_hex || project.color_hex || null;
    allItems.push({ task: t, color, isRealized: realizedMap.has(t.id) });
  }

  return { scheduled, realized, standaloneEntries, secondsByTask, totalSeconds, allItems };
}

function formatDayHeading(iso) {
  if (!iso) return 'Día seleccionado';
  const d = parseLocalDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const label = new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
  return label.replace(/^./, (ch) => ch.toLocaleUpperCase('es-AR'));
}

function calendarMarkup({ date, tasks, projects, timeEntries, selectedDate, timezone = DEFAULT_TIMEZONE }) {
  const today = key(new Date(), timezone);
  const first = new Date(date.getFullYear(), date.getMonth(), 1, 12, 0, 0);
  const offset = (first.getDay() + 6) % 7;
  const days = Math.ceil((offset + new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()) / 7) * 7;

  return `<section class="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-default)] bg-white" aria-label="Grilla mensual">
    <div class="grid grid-cols-7 border-b border-[var(--border-default)]">
      ${weekdaysFull.map((day, index) => `<div class="px-1 py-2.5 text-center text-[10px] font-semibold uppercase tracking-wide muted sm:px-2 sm:text-left ${index > 0 ? 'border-l border-[var(--border-default)]' : ''} ${index > 4 ? 'bg-[var(--surface-subtle)]' : ''}">
        <span class="sm:hidden">${weekdaysShort[index]}</span>
        <span class="hidden sm:inline">${day}</span>
      </div>`).join('')}
    </div>
    <div class="grid grid-cols-7">
      ${Array.from({ length: days }, (_, index) => {
        const dayDate = new Date(date.getFullYear(), date.getMonth(), index - offset + 1, 12, 0, 0);
        const dayKey = key(dayDate);
        const inMonth = dayDate.getMonth() === date.getMonth();
        const isSelected = dayKey === selectedDate;
        const isToday = dayKey === today;
        const { standaloneEntries, allItems } = daySetsForDate(dayKey, tasks, timeEntries, projects, timezone);
        const dots = [...new Set(allItems.map((item) => item.color).filter(Boolean))].slice(0, 4);
        const totalCount = allItems.length + standaloneEntries.length;

        const cellBg = isSelected
          ? 'bg-[rgba(50,200,225,0.10)] ring-2 ring-inset ring-[var(--vune-ink)]'
          : !inMonth
            ? 'bg-[var(--surface-subtle)]'
            : isToday
              ? 'bg-[rgba(151,158,108,0.08)]'
              : index % 7 > 4
                ? 'bg-[rgba(91,51,33,0.02)]'
                : 'bg-white';

        const dayPills = allItems.slice(0, 2).map(({ task, color, isRealized }) => {
          const [label, cls] = statusFor(task, today);
          const customStyle = color
            ? `style="background-color:${escapeHtml(color)};color:${escapeHtml(getContrastText(color))}"`
            : '';
          return `<div class="truncate rounded-md px-1.5 py-0.5 text-[10px] ${color ? '' : cls} ${isRealized ? 'opacity-85' : ''}" ${customStyle} title="${escapeHtml(task.title ?? task.name)} · ${label}">${isRealized ? '✓ ' : ''}${escapeHtml(task.title ?? task.name)}</div>`;
        }).join('');

        return `<button type="button" data-date="${dayKey}" aria-label="Seleccionar ${dayKey}${totalCount ? ` (${totalCount} items)` : ''}" aria-pressed="${isSelected}" ${isToday ? 'aria-current="date"' : ''} class="calendar-select-day flex min-h-[58px] min-w-0 flex-col items-stretch justify-between border-b border-r border-[var(--border-default)] p-1 text-left transition-colors hover:bg-[var(--surface-hover)] sm:min-h-[118px] sm:p-2 ${cellBg}">
          <div class="flex items-center justify-between gap-1">
            <span class="tabular-nums grid h-6 min-w-6 place-items-center rounded-full px-1 text-[11px] font-medium sm:h-7 sm:min-w-7 sm:text-[12px] ${isToday ? 'calendar-day--today' : isSelected ? 'bg-[var(--vune-cyan)] text-[var(--vune-ink)] font-semibold' : !inMonth ? 'muted' : ''}">${dayDate.getDate()}</span>
            ${totalCount ? `<span class="tabular-nums hidden rounded-full bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[9px] font-medium muted sm:inline-block">${totalCount}</span>` : ''}
          </div>
          ${dots.length ? `<div class="mt-1 flex flex-wrap items-center gap-1 sm:hidden">${dots.map((hex) => `<span class="h-1.5 w-1.5 rounded-full" style="background-color:${escapeHtml(hex)}"></span>`).join('')}${totalCount > dots.length ? `<span class="tabular-nums text-[9px] muted">+${totalCount - dots.length}</span>` : ''}</div>` : ''}
          <div class="mt-1 hidden w-full space-y-1 sm:block">
            ${dayPills}
            ${allItems.length > 2 ? `<span class="block text-[9px] muted">+${allItems.length - 2} más</span>` : ''}
          </div>
        </button>`;
      }).join('')}
    </div>
  </section>`;
}

function renderSelectedDayPanel({ selectedDate, visibleTasks, visibleEntries, projects, today, timezone = DEFAULT_TIMEZONE }) {
  const { scheduled, realized, standaloneEntries, secondsByTask, totalSeconds } = daySetsForDate(
    selectedDate,
    visibleTasks,
    visibleEntries,
    projects,
    timezone
  );
  const isToday = selectedDate === today;

  const renderDetailItem = (task, { isRealized = false } = {}) => {
    const project = projectFor(task, projects);
    const [label, cls] = statusFor(task, today);
    const color = task.color_hex || project.color_hex || '#5B3321';
    const loggedSecs = secondsByTask.get(task.id) ?? 0;

    return `<li class="rounded-xl border border-[var(--border-default)] border-l-4 bg-[var(--bg-app)] p-3" style="border-left-color:${escapeHtml(color)}">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span class="h-2 w-2 shrink-0 rounded-full" style="background-color:${escapeHtml(color)}" aria-hidden="true"></span>
            <button type="button" class="calendar-open-task truncate text-left text-[13px] font-medium hover:text-[#0e6b7c] hover:underline" data-task-id="${escapeHtml(task.id)}">${escapeHtml(task.title ?? task.name)}</button>
          </div>
          <p class="mt-1 truncate text-[11px] muted">
            ${escapeHtml(project.name ?? project.title ?? 'Sin proyecto')}
            ${loggedSecs > 0 ? ` · <span class="tabular-nums">${formatDurationHM(loggedSecs)} hs registradas</span>` : ''}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <span class="${cls} rounded-full px-2 py-0.5 text-[10px]">${isRealized && loggedSecs > 0 && !isDone(task) ? 'Con tiempo' : label}</span>
        </div>
      </div>
    </li>`;
  };

  const standaloneHtml = standaloneEntries.map((entry) => `<li class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)] p-3">
    <div class="flex items-center justify-between gap-2">
      <div class="min-w-0">
        <p class="truncate text-[13px] font-medium">${escapeHtml(entry.description || 'Bloque de tiempo')}</p>
        <p class="mt-0.5 text-[11px] muted">${escapeHtml(entry.project || 'Sin proyecto')} · Registro directo</p>
      </div>
      <span class="tabular-nums status-ok shrink-0 rounded-full px-2 py-0.5 text-[10px]">${formatDurationHM(entryDurationSeconds(entry))} hs</span>
    </div>
  </li>`).join('');

  return `<section id="calendar-day-detail" class="panel space-y-5" aria-label="Detalle del día seleccionado">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-4">
      <div class="flex flex-wrap items-center gap-2.5">
        <h2 class="text-[18px] font-semibold">Detalle del día seleccionado · ${escapeHtml(formatDayHeading(selectedDate))}</h2>
        ${isToday ? '<span class="status-info rounded-full px-2.5 py-0.5 text-[11px] font-medium">Hoy</span>' : ''}
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="tabular-nums rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-medium">Tiempo registrado: ${formatDurationHM(totalSeconds)} hs</span>
        <a href="#tiempo-dia?date=${encodeURIComponent(selectedDate)}" class="rounded-full border border-[var(--border-default)] bg-white px-3.5 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)]">Ir a Tiempo del día</a>
        <button id="calendar-day-new-task" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-1.5 text-[12px] font-medium text-[var(--action-primary-fg)] hover:opacity-90">+ Nueva tarea en esta fecha</button>
      </div>
    </div>
    <div class="grid gap-5 lg:grid-cols-2">
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-[12px] font-semibold uppercase tracking-wide muted">Tareas programadas / pendientes</h3>
          <span class="tabular-nums text-[11px] muted">${scheduled.length}</span>
        </div>
        ${scheduled.length
          ? `<ul class="space-y-2.5">${scheduled.map((t) => renderDetailItem(t)).join('')}</ul>`
          : '<p class="rounded-xl border border-dashed border-[var(--border-default)] p-4 text-[12px] muted">No hay tareas programadas ni pendientes para esta fecha.</p>'}
      </div>
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-[12px] font-semibold uppercase tracking-wide muted">Tareas realizadas / con tiempo registrado</h3>
          <span class="tabular-nums text-[11px] muted">${realized.length + standaloneEntries.length}</span>
        </div>
        ${realized.length || standaloneEntries.length
          ? `<ul class="space-y-2.5">${realized.map((t) => renderDetailItem(t, { isRealized: true })).join('')}${standaloneHtml}</ul>`
          : '<p class="rounded-xl border border-dashed border-[var(--border-default)] p-4 text-[12px] muted">No hay tareas realizadas ni bloques registrados en esta fecha.</p>'}
      </div>
    </div>
  </section>`;
}

function taskList(items, projects, today, emptyText) {
  if (!items.length) return `<p class="py-4 text-[12px] muted">${emptyText}</p>`;
  return `<ul class="divide-y divide-[var(--border-default)]">${items.map((task) => {
    const project = projectFor(task, projects);
    const [label, cls] = statusFor(task, today);
    const date = task.due_date || task.start_date;
    const parsedDate = date ? parseLocalDate(date) : null;
    const dateLabel = parsedDate && !Number.isNaN(parsedDate.getTime())
      ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short' }).format(parsedDate)
      : 'Sin fecha';
    const dot = task.color_hex || project.color_hex;
    return `<li class="flex items-center justify-between gap-3 py-3">
      <div class="flex min-w-0 items-start gap-3">
        <time class="w-[72px] shrink-0 text-[11px] tabular-nums muted">${escapeHtml(dateLabel)}</time>
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            ${dot ? `<span class="h-2 w-2 shrink-0 rounded-full" style="background-color:${escapeHtml(dot)}" aria-hidden="true"></span>` : ''}
            <button type="button" class="calendar-open-task truncate text-left text-[12px] font-medium hover:text-[#0e6b7c] hover:underline" data-task-id="${escapeHtml(task.id)}">${escapeHtml(task.title ?? task.name)}</button>
          </div>
          <p class="truncate text-[10px] muted">${escapeHtml(project.name ?? project.title ?? 'Sin proyecto')}</p>
        </div>
      </div>
      <span class="${cls} shrink-0 rounded-full px-2 py-1 text-[9px]">${label}</span>
    </li>`;
  }).join('')}</ul>`;
}

export function renderCalendario({
  tasks = [],
  projects = [],
  timeEntries = [],
  users = [],
  selectedClient = 'all',
  date = new Date(),
  selectedDate = null,
  assigneeId = '',
  projectId = '',
  timezone = DEFAULT_TIMEZONE,
} = {}) {
  lastRenderedTasks = tasks;
  const activeDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const today = key(new Date(), timezone);
  const activeSelectedDate = selectedDate || today;
  const visible = filteredTasks({ tasks, projects, selectedClient, assigneeId, projectId });
  const visibleEntries = filteredEntries({ timeEntries, projects, tasks, selectedClient, assigneeId, projectId });
  const monthStart = key(new Date(activeDate.getFullYear(), activeDate.getMonth(), 1, 12, 0, 0));
  const monthEnd = key(new Date(activeDate.getFullYear(), activeDate.getMonth() + 1, 0, 12, 0, 0));
  const inThirtyDays = key(new Date(Date.now() + 30 * 86400000), timezone);
  const deliveries = visible.filter((task) => task.due_date >= monthStart && task.due_date <= monthEnd).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const milestones = visible.filter((task) => isOpen(task) && (task.dependency_type === 'client' || (task.due_date && task.due_date >= today && task.due_date <= inThirtyDays))).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const projectOptions = projects.filter((project) => !project.deleted_at && (selectedClient === 'all' || (project.client_id ?? project.clientId ?? project.client?.id) === selectedClient));

  return `<header class="flex flex-wrap items-end justify-between gap-4">
      <div><p class="mb-1 text-[11px] muted">Planificación del estudio</p><h1 class="page-title text-[36px] leading-tight">Calendario</h1></div>
      <button id="calendar-new-task" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] text-[var(--action-primary-fg)]" type="button">+ Nuevo hito / tarea</button>
    </header>
    <section class="flex flex-wrap items-center justify-between gap-3" aria-label="Navegación y filtros del calendario">
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-white px-2 py-1">
          <button id="calendar-prev" aria-label="Mes anterior" class="grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button"><span class="material-symbols-outlined">chevron_left</span></button>
          <span class="min-w-32 px-2 text-center text-[13px] font-semibold">${escapeHtml(monthLabel(activeDate).replace(/^./, (letter) => letter.toLocaleUpperCase('es-AR')))}</span>
          <button id="calendar-next" aria-label="Mes siguiente" class="grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button"><span class="material-symbols-outlined">chevron_right</span></button>
        </div>
        <button id="calendar-today" class="rounded-full border border-[var(--border-default)] bg-white px-4 py-2 text-[12px]" type="button">Hoy</button>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <label class="sr-only" for="calendar-assignee">Filtrar por responsable</label>
        <select id="calendar-assignee" class="form-control"><option value="">Todos los responsables</option>${users.map((user) => `<option value="${escapeHtml(user.id)}" ${assigneeId === user.id ? 'selected' : ''}>${escapeHtml(user.name ?? user.full_name)}</option>`).join('')}</select>
        <label class="sr-only" for="calendar-project">Filtrar por proyecto</label>
        <select id="calendar-project" class="form-control"><option value="">Todos los proyectos</option>${projectOptions.map((project) => `<option value="${escapeHtml(project.id)}" ${projectId === project.id ? 'selected' : ''}>${escapeHtml(project.name ?? project.title)}</option>`).join('')}</select>
      </div>
    </section>
    ${calendarMarkup({ date: activeDate, tasks: visible, projects, timeEntries: visibleEntries, selectedDate: activeSelectedDate, timezone })}
    ${renderSelectedDayPanel({ selectedDate: activeSelectedDate, visibleTasks: visible, visibleEntries, projects, today, timezone })}
    <div class="grid gap-4 lg:grid-cols-2">
      <section class="panel"><div class="mb-2 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Entregas del mes</h2><span class="tabular-nums text-[11px] muted">${deliveries.length} tareas</span></div>${taskList(deliveries, projects, today, 'No hay entregas con fecha en este mes.')}</section>
      <section class="panel"><div class="mb-2 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Próximos hitos / bloqueos</h2><span class="tabular-nums text-[11px] muted">${milestones.length} tareas</span></div>${taskList(milestones, projects, today, 'No hay hitos ni bloqueos próximos.')}</section>
    </div>`;
}

export function bindCalendario({
  date = new Date(),
  selectedDate = null,
  timezone = DEFAULT_TIMEZONE,
  onDateChange = () => {},
  onFilterChange = () => {},
  onNewTask = () => {},
  onOpenTask = () => {},
} = {}) {
  const activeSelectedDate = selectedDate || key(new Date(), timezone);
  document.querySelector('#calendar-prev')?.addEventListener('click', () => onDateChange(new Date(date.getFullYear(), date.getMonth() - 1, 1), activeSelectedDate));
  document.querySelector('#calendar-next')?.addEventListener('click', () => onDateChange(new Date(date.getFullYear(), date.getMonth() + 1, 1), activeSelectedDate));
  document.querySelector('#calendar-today')?.addEventListener('click', () => {
    const todayIso = key(new Date(), timezone);
    const todayParsed = parseLocalDate(todayIso);
    onDateChange(new Date(todayParsed.getFullYear(), todayParsed.getMonth(), 1), todayIso);
  });
  document.querySelectorAll('.calendar-select-day').forEach((button) => {
    button.addEventListener('click', () => {
      const nextIso = button.dataset.date;
      if (!nextIso) return;
      const picked = parseLocalDate(nextIso);
      const nextMonth = Number.isNaN(picked.getTime()) ? date : new Date(picked.getFullYear(), picked.getMonth(), 1);
      onDateChange(nextMonth, nextIso);
    });
  });
  document.querySelector('#calendar-assignee')?.addEventListener('change', (event) => onFilterChange({ assigneeId: event.target.value }));
  document.querySelector('#calendar-project')?.addEventListener('change', (event) => onFilterChange({ projectId: event.target.value }));
  document.querySelector('#calendar-new-task')?.addEventListener('click', () => onNewTask({ selectedDate: activeSelectedDate }));
  document.querySelector('#calendar-day-new-task')?.addEventListener('click', () => onNewTask({ selectedDate: activeSelectedDate }));

  const taskPool = lastRenderedTasks.length ? lastRenderedTasks : runtimeTasks;
  document.querySelectorAll('.calendar-open-task').forEach((button) => {
    button.addEventListener('click', () => {
      const task = taskPool.find((item) => item.id === button.dataset.taskId)
        ?? runtimeTasks.find((item) => item.id === button.dataset.taskId);
      if (task) onOpenTask(task);
    });
  });
}
