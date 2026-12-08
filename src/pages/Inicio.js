import { assignments, calendar, clientDependencies, kpis, overdueTasks, projectBilling, projects, tasks, timeEntries } from '../data/mock-data.js';
import { formatTime } from '../utils/timer.js';
import { escapeHtml } from '../utils/html.js';

const icon = (name, extra = '') => `<span aria-hidden="true" class="material-symbols-outlined ${extra}">${name}</span>`;
const panel = (title, body, trailing = '') => `
  <section class="panel" aria-label="${title}">
    <div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">${title}</h2>${trailing}</div>
    ${body}
  </section>`;
const clientBadge = (text) => `<span class="mt-1 inline-flex rounded-full bg-[#f1eee7] px-2 py-0.5 text-[10px] muted">${text}</span>`;

function renderTasks(selectedClient) {
  const visibleTasks = tasks.filter((task) => (selectedClient === 'all' || task.clientId === selectedClient) && task.status !== 'done');
  const body = visibleTasks.length ? `<div class="divide-y divide-[var(--border-default)]">
    ${visibleTasks.map((task) => `
      <article class="task-row flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 ${task.done ? 'is-complete' : ''}" data-task-id="${task.id}">
        <div class="flex min-w-0 items-start gap-3">
          <input aria-label="Marcar ${escapeHtml(task.title)} como completada" class="task-checkbox mt-1 shrink-0" type="checkbox" ${task.done ? 'checked' : ''} />
          <div class="min-w-0"><p class="task-title truncate text-[13px]">${escapeHtml(task.title)}</p>${clientBadge(escapeHtml(task.project))}</div>
        </div>
        <div class="flex shrink-0 items-center gap-2.5"><span class="tabular-nums text-[12px] muted">${escapeHtml(task.elapsedLabel ?? '00:00')}</span>
          <button class="quick-play grid h-8 w-8 place-items-center rounded-full border border-[var(--border-default)] muted transition-colors hover:border-[var(--vune-cyan)] hover:bg-[var(--vune-cyan)] hover:text-[var(--vune-ink)]" type="button" aria-label="Iniciar tarea: ${escapeHtml(task.title)}">${icon('play_arrow')}</button>
        </div>
      </article>`).join('')}
    </div>` : '<p class="text-[13px] muted">No hay tareas para este cliente.</p>';
  return `<section id="today-tasks" class="panel" aria-label="Tareas para hoy"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Tareas para hoy</h2><span class="tabular-nums text-[12px] muted">${visibleTasks.length} tareas</span></div>${body}</section>`;
}

function renderAssignments() {
  const body = `<div class="space-y-4">${assignments.map((member) => `
    <div><div class="mb-1.5 flex items-center justify-between"><span class="text-[13px]">${member.name}</span><span class="tabular-nums text-[12px] muted">${member.hours} / ${member.capacity} hs</span></div>
      <div class="progress-track" role="progressbar" aria-label="Carga semanal de ${member.name}" aria-valuemin="0" aria-valuemax="${member.capacity}" aria-valuenow="${member.hours}"><div class="progress-fill" style="width:${Math.min(100, member.hours / member.capacity * 100)}%"></div></div>
    </div>`).join('')}</div>`;
  return panel('Total de asignaciones', body, '<span class="text-[10px] muted">Carga semanal</span>');
}

function renderCalendar(selectedClient) {
  const deliveryItems = calendar.deliveries.filter((item) => selectedClient === 'all' || item.clientId === selectedClient);
  const days = calendar.days.map((day) => {
    const state = day.today ? 'calendar-day--today' : day.delivery ? 'calendar-day--delivery' : day.urgent ? 'calendar-day--urgent' : day.muted ? 'calendar-day--muted' : '';
    return `<span class="calendar-day ${state}">${day.label}</span>`;
  }).join('');
  const deliveries = deliveryItems.length ? deliveryItems.map((item) => `<li class="flex items-center justify-between gap-2"><span class="truncate text-[11px]">${item.title}</span><time class="tabular-nums shrink-0 text-[11px] muted">${item.date}</time></li>`).join('') : '<li class="text-[11px] muted">No hay entregas próximas.</li>';
  const body = `<div class="mb-2 grid grid-cols-7 gap-1 text-center text-[10px] muted">${calendar.weekdays.map((day) => `<span>${day}</span>`).join('')}</div>
    <div class="tabular-nums grid grid-cols-7 gap-1 text-center text-[12px]">${days}</div>
    <ul class="mt-4 space-y-2 border-t border-[var(--border-default)] pt-3">${deliveries}</ul>`;
  return `<section id="calendar-panel" class="panel" aria-label="Calendario reducción"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Calendario reducción</h2><span class="text-[11px] muted">${calendar.month}</span></div>${body}</section>`;
}

function renderOverdue(selectedClient) {
  const items = overdueTasks.filter((task) => selectedClient === 'all' || task.clientId === selectedClient);
  const body = items.length ? `<div class="space-y-3">${items.map((task) => `
    <article class="rounded-xl border border-[rgba(161,49,91,.2)] bg-[rgba(161,49,91,.05)] p-3">
      <div class="mb-1 flex items-center justify-between gap-2"><span class="status-danger rounded-full px-2 py-0.5 text-[10px]">${task.urgency}</span><span class="tabular-nums text-[11px]" style="color:var(--status-danger-fg)">${task.elapsed}</span></div>
      <p class="text-[13px]">${task.title}</p><p class="mt-0.5 text-[10px] muted">${task.project}</p>
    </article>`).join('')}</div>` : '<p class="text-[13px] muted">No hay tareas vencidas o urgentes.</p>';
  return `<section id="overdue-panel" class="panel" aria-label="Tareas vencidas / urgentes"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Tareas vencidas / urgentes</h2><span aria-label="Hay tareas urgentes" class="h-2 w-2 rounded-full bg-[var(--vune-burgundy)]"></span></div>${body}</section>`;
}

function renderProjects(selectedClient) {
  const visibleProjects = projects.filter((project) => selectedClient === 'all' || project.clientId === selectedClient);
  const body = visibleProjects.length ? `<div class="space-y-3">${visibleProjects.map((project) => `
    <article class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)] p-3.5">
      <div class="mb-1 flex items-center justify-between gap-2"><h3 class="truncate text-[13px] font-semibold">${project.title}</h3><span class="tabular-nums text-[12px]" style="color:var(--status-ok-fg)">${project.progress}%</span></div>
      <p class="mb-2 text-[10px] muted">${project.client}</p><div class="progress-track h-1.5"><div class="progress-fill progress-fill--project" style="width:${project.progress}%"></div></div>
    </article>`).join('')}</div>` : '<p class="text-[13px] muted">No hay proyectos para este cliente.</p>';
  return `<section id="projects-panel" class="panel" aria-label="Proyecto avance"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Proyecto avance</h2><a class="text-[11px] muted hover:text-[var(--text-primary)]" href="#proyectos">Ver todos</a></div>${body}</section>`;
}

function renderDependencies(selectedClient) {
  const items = clientDependencies.filter((item) => selectedClient === 'all' || item.clientId === selectedClient);
  const body = items.length ? `<div class="space-y-3">${items.map((item) => `
    <article class="rounded-xl border border-[var(--border-default)] bg-[rgba(188,87,39,.05)] p-3.5">
      <div class="mb-1 flex items-center justify-between gap-2"><span class="text-[10px]" style="color:var(--status-warn-fg)">${item.kind}</span><span class="tabular-nums text-[10px] muted">${item.age}</span></div>
      <p class="text-[13px]">${item.title}</p><p class="mt-0.5 text-[10px] muted">${item.client}</p>
    </article>`).join('')}</div>` : '<p class="text-[13px] muted">No hay dependencias pendientes.</p>';
  return `<section id="dependencies-panel" class="panel" aria-label="Dependencias cliente"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Dependencias cliente</h2><span class="status-warn rounded-full px-2.5 py-0.5 text-[10px]">${items.length} pendientes</span></div>${body}</section>`;
}

function inicioStats({ selectedClient = 'all', timer = null } = {}) {
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const weekStart = new Date(today); weekStart.setHours(0, 0, 0, 0); weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const visible = timeEntries.filter((entry) => selectedClient === 'all' || projects.find((project) => project.id === entry.project_id)?.clientId === selectedClient);
  const seconds = (entry) => entry.ended_at ? Math.max(0, (new Date(entry.ended_at) - new Date(entry.started_at)) / 1000) : Math.max(0, (Date.now() - new Date(entry.started_at)) / 1000);
  const durationToday = visible.filter((entry) => entry.started_at?.slice(0, 10) === todayKey).reduce((sum, entry) => sum + seconds(entry), 0);
  const durationWeek = visible.filter((entry) => new Date(entry.started_at) >= weekStart).reduce((sum, entry) => sum + seconds(entry), 0);
  const current = timer?.getActiveEntry();
  const currentIncluded = current && (selectedClient === 'all' || projects.find((project) => project.id === current.project_id)?.clientId === selectedClient);
  const todayTotal = durationToday + (currentIncluded && current.started_at?.slice(0, 10) === todayKey ? timer.getElapsed() : 0);
  const weekTotal = durationWeek + (currentIncluded && new Date(current.started_at) >= weekStart ? timer.getElapsed() : 0);
  const monthEntries = visible.filter((entry) => {
    const date = new Date(entry.started_at);
    return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && entry.is_billable;
  });
  const byProject = new Map();
  monthEntries.forEach((entry) => byProject.set(entry.project_id, (byProject.get(entry.project_id) ?? 0) + seconds(entry)));
  if (currentIncluded && current.is_billable && current.project_id && new Date(current.started_at).getMonth() === today.getMonth()) byProject.set(current.project_id, (byProject.get(current.project_id) ?? 0) + timer.getElapsed());
  let amount = 0;
  byProject.forEach((secs, projectId) => {
    const billing = projectBilling.find((item) => item.project_id === projectId);
    if (billing?.billing_type === 'fixed') amount += Number(billing.fixed_amount ?? 0);
    else if (billing?.billing_type === 'hourly') amount += secs / 3600 * Number(billing.hourly_rate ?? 0);
  });
  return { todayTotal, weekTotal, amount };
}

function money(value) { return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value); }

export function renderInicio({ selectedClient = 'all', timer = null, demoMode = true } = {}) {
  const summary = demoMode ? null : inicioStats({ selectedClient, timer });
  const hoursToday = summary ? `${formatTime(summary.todayTotal).slice(0, 5)} hs` : `${kpis.hoursToday} hs`;
  const weeklyBalance = summary ? `${formatTime(summary.weekTotal).slice(0, 5)} / ${kpis.weeklyGoal} hs` : `${kpis.weeklyBalance} / ${kpis.weeklyGoal} hs`;
  const monthlyBillable = summary ? money(summary.amount) : kpis.monthlyBillable;
  const stats = `
    <section aria-label="Indicadores clave" class="grid grid-cols-1 gap-4 md:grid-cols-3">
      <article class="panel flex flex-col justify-between gap-2"><span class="text-[12px] muted">Horas registradas hoy</span><div class="flex items-baseline justify-between gap-2"><span id="inicio-hours-today" class="tabular-nums text-[18px]">${hoursToday}</span><span class="rounded-full bg-[#f1eee7] px-2.5 py-0.5 text-[10px] muted">En curso</span></div></article>
      <article class="panel flex flex-col justify-between gap-2"><span class="text-[12px] muted">Balance semanal</span><div class="flex items-baseline justify-between gap-2"><span id="inicio-weekly-balance" class="tabular-nums text-[18px]">${weeklyBalance}</span><span class="status-ok rounded-full px-2.5 py-0.5 text-[10px]">Al día</span></div></article>
      <article class="panel flex flex-col justify-between gap-2"><span class="text-[12px] muted">Monto facturable mes total</span><div class="flex items-baseline justify-between gap-2"><span id="inicio-monthly-billable" class="tabular-nums text-[18px]">${monthlyBillable}</span><span class="rounded-full bg-[#f1eee7] px-2.5 py-0.5 text-[10px] muted">${kpis.month}</span></div></article>
    </section>`;

  return `<div class="flex items-center justify-between"><h1 class="text-[36px] leading-tight" style="font-family:var(--font-display)">Inicio</h1><button class="open-task-modal rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] font-medium text-[var(--action-primary-fg)] transition-opacity hover:opacity-85" type="button">+ Nueva tarea</button></div>
    ${stats}
    <section aria-label="Resumen del trabajo" class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <div class="space-y-4 lg:col-span-5" id="today-column">${renderTasks(selectedClient)}${renderAssignments()}</div>
      <div class="space-y-4 lg:col-span-3" id="schedule-column">${renderCalendar(selectedClient)}${renderOverdue(selectedClient)}</div>
      <div class="space-y-4 lg:col-span-4" id="projects-column">${renderProjects(selectedClient)}${renderDependencies(selectedClient)}</div>
    </section>`;
}

export function bindInicio({ timer, onQuickStart = () => {}, onTaskToggle = () => {}, onNewTask = () => {} }) {
  document.querySelector('.open-task-modal')?.addEventListener('click', onNewTask);
  document.querySelectorAll('.task-checkbox').forEach((checkbox) => checkbox.addEventListener('change', (event) => {
    event.target.closest('.task-row').classList.toggle('is-complete', event.target.checked);
    const task = tasks.find((item) => item.id === event.target.closest('.task-row').dataset.taskId);
    if (task) onTaskToggle(task.id, event.target.checked ? 'done' : 'todo');
  }));
  document.querySelectorAll('.quick-play').forEach((button) => button.addEventListener('click', () => {
    const task = tasks.find((item) => item.id === button.closest('[data-task-id]').dataset.taskId);
    if (task) onQuickStart({ task_id: task.id, project_id: task.project_id, description: task.title, tag: task.tag, is_billable: task.is_billable });
  }));
}

export function updateInicioStats({ selectedClient, timer, demoMode }) {
  if (demoMode) return;
  const today = document.querySelector('#inicio-hours-today');
  const week = document.querySelector('#inicio-weekly-balance');
  const amount = document.querySelector('#inicio-monthly-billable');
  if (!today || !week || !amount) return;
  const stats = inicioStats({ selectedClient, timer });
  today.textContent = `${formatTime(stats.todayTotal).slice(0, 5)} hs`;
  week.textContent = `${formatTime(stats.weekTotal).slice(0, 5)} / ${kpis.weeklyGoal} hs`;
  amount.textContent = money(stats.amount);
}

export function renderClientFilteredSections({ selectedClient, timer }) {
  document.querySelector('#today-tasks').outerHTML = renderTasks(selectedClient);
  document.querySelector('#calendar-panel').outerHTML = renderCalendar(selectedClient);
  document.querySelector('#overdue-panel').outerHTML = renderOverdue(selectedClient);
  document.querySelector('#projects-panel').outerHTML = renderProjects(selectedClient);
  document.querySelector('#dependencies-panel').outerHTML = renderDependencies(selectedClient);
  bindInicio({ timer });
}

export { formatTime };
