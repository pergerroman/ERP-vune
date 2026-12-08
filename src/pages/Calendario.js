import { escapeHtml } from '../utils/html.js';

const weekdays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const key = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const monthLabel = (date) => new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(date);
const isOpen = (task) => !['done', 'completed', 'cancelled'].includes(task.status) && !task.done;

function projectFor(task, projects) { return projects.find((project) => project.id === task.project_id) ?? task.project ?? {}; }
function statusFor(task, today) {
  if (task.dependency_type === 'client') return ['Dep. cliente', 'status-warn'];
  if (isOpen(task) && task.due_date && task.due_date < today) return ['Vencida', 'status-danger'];
  if (isOpen(task) && task.due_date === today) return ['Urgente', 'status-danger'];
  return ['Al día', 'status-ok'];
}
function filteredTasks({ tasks, projects, selectedClient, assigneeId, projectId }) {
  return tasks.filter((task) => {
    const project = projectFor(task, projects);
    const clientId = project.client_id ?? project.clientId ?? project.client?.id ?? task.clientId;
    return (selectedClient === 'all' || clientId === selectedClient)
      && (!assigneeId || task.assignee_id === assigneeId)
      && (!projectId || task.project_id === projectId);
  });
}
function calendarMarkup({ date, tasks, projects, selectedDate }) {
  const today = key(new Date());
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const days = Math.ceil((offset + new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()) / 7) * 7;
  return `<section class="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-default)] bg-white" aria-label="Grilla mensual">
    <div class="grid grid-cols-7 border-b border-[var(--border-default)]">${weekdays.map((day, index) => `<div class="px-2 py-3 text-[10px] font-semibold uppercase tracking-wide muted sm:px-3 ${index > 0 ? 'border-l border-[var(--border-default)]' : ''} ${index > 4 ? 'bg-[var(--surface-subtle)]' : ''}">${day}</div>`).join('')}</div>
    <div class="grid grid-cols-7">${Array.from({ length: days }, (_, index) => {
      const dayDate = new Date(date.getFullYear(), date.getMonth(), index - offset + 1);
      const dayKey = key(dayDate), inMonth = dayDate.getMonth() === date.getMonth();
      const matches = tasks.filter((task) => (task.start_date && task.start_date <= dayKey && (task.due_date || task.start_date) >= dayKey) || (!task.start_date && task.due_date === dayKey));
      return `<div class="min-h-[112px] border-b border-r border-[var(--border-default)] p-1.5 sm:min-h-[128px] sm:p-2 ${!inMonth ? 'bg-[var(--surface-subtle)]' : index % 7 > 4 ? 'bg-[rgba(91,51,33,.02)]' : ''} ${dayKey === today ? 'bg-[rgba(151,158,108,.08)]' : ''}" data-calendar-day="${dayKey}">
        <button type="button" class="calendar-select-day mb-1 grid h-7 min-w-7 place-items-center rounded-full px-1 text-[12px] tabular-nums ${dayKey === selectedDate ? 'calendar-day--today' : ''} ${!inMonth ? 'muted' : ''}" data-date="${dayKey}" aria-label="Seleccionar ${dayKey}" aria-pressed="${dayKey === selectedDate}">${dayDate.getDate()}</button>
        <div class="space-y-1">${matches.slice(0, 3).map((task) => {
          const [label, cls] = statusFor(task, today);
          return `<div class="calendar-task truncate rounded-md px-1.5 py-1 text-[9px] sm:text-[10px] ${cls}" title="${escapeHtml(task.title ?? task.name)} · ${label}">${escapeHtml(task.title ?? task.name)}</div>`;
        }).join('')}${matches.length > 3 ? `<span class="block text-[9px] muted">+${matches.length - 3} más</span>` : ''}</div>
      </div>`;
    }).join('')}</div>
  </section>`;
}

function taskList(items, projects, today, emptyText) {
  if (!items.length) return `<p class="py-4 text-[12px] muted">${emptyText}</p>`;
  return `<ul class="divide-y divide-[var(--border-default)]">${items.map((task) => {
    const project = projectFor(task, projects), [label, cls] = statusFor(task, today);
    const date = task.due_date || task.start_date;
    return `<li class="flex items-center justify-between gap-3 py-3"><div class="flex min-w-0 items-start gap-3"><time class="w-[72px] shrink-0 text-[11px] tabular-nums muted">${escapeHtml(date ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)) : 'Sin fecha')}</time><div class="min-w-0"><p class="truncate text-[12px] font-medium">${escapeHtml(task.title ?? task.name)}</p><p class="truncate text-[10px] muted">${escapeHtml(project.name ?? project.title ?? 'Sin proyecto')}</p></div></div><span class="${cls} shrink-0 rounded-full px-2 py-1 text-[9px]">${label}</span></li>`;
  }).join('')}</ul>`;
}

export function renderCalendario({ tasks = [], projects = [], users = [], selectedClient = 'all', date = new Date(), selectedDate = key(new Date()), assigneeId = '', projectId = '' } = {}) {
  const visible = filteredTasks({ tasks, projects, selectedClient, assigneeId, projectId });
  const monthStart = key(new Date(date.getFullYear(), date.getMonth(), 1));
  const monthEnd = key(new Date(date.getFullYear(), date.getMonth() + 1, 0));
  const monthTasks = visible.filter((task) => (task.start_date && task.start_date <= monthEnd && (task.due_date || task.start_date) >= monthStart) || (task.due_date && task.due_date >= monthStart && task.due_date <= monthEnd));
  const deliveries = visible.filter((task) => task.due_date >= monthStart && task.due_date <= monthEnd).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const milestones = visible.filter((task) => isOpen(task) && (task.dependency_type === 'client' || (task.due_date && task.due_date >= key(new Date()) && task.due_date <= key(new Date(Date.now() + 30 * 86400000))))).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const projectOptions = projects.filter((project) => selectedClient === 'all' || (project.client_id ?? project.clientId ?? project.client?.id) === selectedClient);
  const today = key(new Date());
  return `<header class="flex flex-wrap items-end justify-between gap-4"><div><p class="mb-1 text-[11px] muted">Planificación del estudio</p><h1 class="page-title text-[36px] leading-tight">Calendario</h1></div><button id="calendar-new-task" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] text-[var(--action-primary-fg)]" type="button">+ Nuevo hito / tarea</button></header>
  <section class="flex flex-wrap items-center justify-between gap-3" aria-label="Navegación y filtros del calendario"><div class="flex flex-wrap items-center gap-2"><div class="flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-white px-2 py-1"><button id="calendar-prev" aria-label="Mes anterior" class="grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button"><span class="material-symbols-outlined">chevron_left</span></button><span class="min-w-32 px-2 text-center text-[13px] font-semibold">${escapeHtml(monthLabel(date).replace(/^./, (letter) => letter.toLocaleUpperCase('es-AR')))}</span><button id="calendar-next" aria-label="Mes siguiente" class="grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button"><span class="material-symbols-outlined">chevron_right</span></button></div><button id="calendar-today" class="rounded-full border border-[var(--border-default)] bg-white px-4 py-2 text-[12px]" type="button">Hoy</button></div><div class="flex flex-wrap items-center gap-2"><label class="sr-only" for="calendar-assignee">Filtrar por responsable</label><select id="calendar-assignee" class="form-control"><option value="">Todos los responsables</option>${users.map((user) => `<option value="${escapeHtml(user.id)}" ${assigneeId === user.id ? 'selected' : ''}>${escapeHtml(user.name ?? user.full_name)}</option>`).join('')}</select><label class="sr-only" for="calendar-project">Filtrar por proyecto</label><select id="calendar-project" class="form-control"><option value="">Todos los proyectos</option>${projectOptions.map((project) => `<option value="${escapeHtml(project.id)}" ${projectId === project.id ? 'selected' : ''}>${escapeHtml(project.name ?? project.title)}</option>`).join('')}</select></div></section>
  ${calendarMarkup({ date, tasks: monthTasks, projects, selectedDate })}
  <div class="grid gap-4 lg:grid-cols-2"><section class="panel"><div class="mb-2 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Entregas del mes</h2><span class="text-[11px] muted">${deliveries.length} tareas</span></div>${taskList(deliveries, projects, today, 'No hay entregas con fecha en este mes.')}</section><section class="panel"><div class="mb-2 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Próximos hitos / bloqueos</h2><span class="text-[11px] muted">${milestones.length} tareas</span></div>${taskList(milestones, projects, today, 'No hay hitos ni bloqueos próximos.')}</section></div>`;
}

export function bindCalendario({ date, selectedDate, onDateChange = () => {}, onFilterChange = () => {}, onNewTask = () => {} }) {
  document.querySelector('#calendar-prev').addEventListener('click', () => onDateChange(new Date(date.getFullYear(), date.getMonth() - 1, 1), selectedDate));
  document.querySelector('#calendar-next').addEventListener('click', () => onDateChange(new Date(date.getFullYear(), date.getMonth() + 1, 1), selectedDate));
  document.querySelector('#calendar-today').addEventListener('click', () => { const now = new Date(); onDateChange(new Date(now.getFullYear(), now.getMonth(), 1), key(now)); });
  document.querySelectorAll('.calendar-select-day').forEach((button) => button.addEventListener('click', () => onDateChange(date, button.dataset.date)));
  document.querySelector('#calendar-assignee').addEventListener('change', (event) => onFilterChange({ assigneeId: event.target.value }));
  document.querySelector('#calendar-project').addEventListener('change', (event) => onFilterChange({ projectId: event.target.value }));
  document.querySelector('#calendar-new-task').addEventListener('click', () => onNewTask(selectedDate));
}
