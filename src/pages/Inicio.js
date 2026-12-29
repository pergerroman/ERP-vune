import {
  assignments,
  calendar,
  clientDependencies,
  clients,
  kpis,
  overdueTasks,
  projectBilling,
  projects,
  runtimeMeta,
  tasks,
  timeEntries,
  users,
} from '../data/mock-data.js';
import { normalizeHex } from '../utils/colors.js';
import { computeClientMetrics } from '../utils/clientMetrics.js';
import { DEFAULT_TIMEZONE, formatDurationHM, formatMoney, localDateKey, parseLocalDate, toArs } from '../utils/formatters.js';
import { escapeHtml } from '../utils/html.js';
import { resolveInicioLayout } from '../utils/inicioLayout.js';
import { formatTime } from '../utils/timer.js';
import { isClientVisibleOnInicio, isProjectVisibleOnInicio, isTaskVisibleOnInicio } from '../utils/visibility.js';

let lastBindCallbacks = {
  onQuickStart: () => {},
  onTaskToggle: () => {},
  onNewTask: () => {},
  onOpenTask: () => {},
};

const icon = (name, extra = '') => `<span aria-hidden="true" class="material-symbols-outlined ${extra}">${name}</span>`;
const panel = (title, body, trailing = '', id = '') => `
  <section${id ? ` id="${escapeHtml(id)}"` : ''} class="panel" aria-label="${escapeHtml(title)}">
    <div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">${escapeHtml(title)}</h2>${trailing}</div>
    ${body}
  </section>`;
const clientBadge = (text) => `<span class="mt-1 inline-flex rounded-full bg-[#f1eee7] px-2 py-0.5 text-[10px] muted">${text}</span>`;

function resolveEffectiveClient(selectedClient, currentUserId) {
  if (!selectedClient || selectedClient === 'all') return 'all';
  const client = clients.find((item) => item.id === selectedClient);
  if (client && !isClientVisibleOnInicio(client, currentUserId)) return 'all';
  return selectedClient;
}

function getVisibleClients(currentUserId, selectedClient) {
  const effective = resolveEffectiveClient(selectedClient, currentUserId);
  return clients.filter(
    (client) => isClientVisibleOnInicio(client, currentUserId) && (effective === 'all' || client.id === effective)
  );
}

function getVisibleProjects(currentUserId, selectedClient) {
  const effective = resolveEffectiveClient(selectedClient, currentUserId);
  return projects.filter(
    (project) => !project.deleted_at
      && isProjectVisibleOnInicio(project, clients, currentUserId)
      && (effective === 'all' || (project.client_id ?? project.clientId ?? project.client?.id) === effective)
  );
}

function getVisibleTasks(currentUserId, selectedClient) {
  const effective = resolveEffectiveClient(selectedClient, currentUserId);
  return tasks.filter(
    (task) => !task._legacyStage
      && isTaskVisibleOnInicio(task, projects, clients, currentUserId)
      && (effective === 'all' || task.clientId === effective)
  );
}

function renderClientLimitAlerts({ selectedClient = 'all', currentUserId = null, exchangeRate = null } = {}) {
  const rate = exchangeRate ?? runtimeMeta.exchangeRate ?? null;
  const visibleClients = getVisibleClients(currentUserId, selectedClient);
  const alerts = visibleClients
    .map((client) => {
      const metrics = computeClientMetrics({ client, projects, timeEntries, exchangeRate: rate });
      if (metrics.alertLevel !== 'warn' && metrics.alertLevel !== 'danger') return null;
      return { client, metrics };
    })
    .filter(Boolean);

  if (!alerts.length) return '<div id="client-limit-alerts" class="hidden"></div>';

  const badges = alerts.map(({ client, metrics }) => {
    const isDanger = metrics.alertLevel === 'danger';
    const cls = isDanger ? 'status-danger' : 'status-warn';
    const label = isDanger ? 'Alerta 75% activa' : 'Alerta 50% superada';
    return `<div class="inline-flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)] px-3 py-1.5">
      <span class="text-[12px] font-medium">${escapeHtml(client.name)}</span>
      <span class="tabular-nums text-[11px] muted">${metrics.weightedMonthHours.toFixed(1)} / ${Number(metrics.monthlyLimit).toFixed(0)} hs</span>
      <span class="tabular-nums text-[12px] font-semibold">${Math.round(metrics.limitPct)}%</span>
      <span class="${cls} rounded-full px-2 py-0.5 text-[10px] font-medium">${label}</span>
    </div>`;
  }).join('');

  return `<section id="client-limit-alerts" class="panel flex flex-col justify-between gap-3 md:flex-row md:items-center" aria-label="Alertas de límite mensual de clientes">
    <div class="flex items-center gap-2.5">
      ${icon('monitoring', 'muted')}
      <div>
        <h2 class="text-[14px] font-semibold">Límite mensual de horas</h2>
        <p class="text-[11px] muted">Clientes propios que superaron el 50 % o 75 % del abono mensual</p>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2">${badges}</div>
  </section>`;
}

const TASK_STATUS_META = {
  todo: { label: 'Por hacer', cls: 'status-warn' },
  in_progress: { label: 'En progreso', cls: 'status-info' },
  review: { label: 'En revisión', cls: 'status-warn' },
  blocked: { label: 'Bloqueada', cls: 'status-danger' },
  done: { label: 'Completada', cls: 'status-ok' },
};

function resolveTaskClientAndProject(task) {
  const project = projects.find((item) => item.id === task.project_id) ?? null;
  const clientId = project?.client_id ?? project?.clientId ?? task.clientId ?? null;
  const client = clients.find((item) => item.id === clientId) ?? null;
  const clientTag = client?.abbreviation || client?.name || '';
  const projectName = project?.title ?? project?.name ?? task.project ?? 'Sin proyecto';
  const projectCode = project?.abbreviation || '';
  const colorHex = normalizeHex(client?.color_hex || project?.color_hex || '') || null;
  return { clientTag, projectName, projectCode, colorHex };
}

function renderTasks(selectedClient, currentUserId) {
  const visibleTasks = getVisibleTasks(currentUserId, selectedClient).filter((task) => !task.done && task.status !== 'done' && !task.is_stage);
  const body = visibleTasks.length
    ? `<div class="divide-y divide-[var(--border-default)]">
      ${visibleTasks.map((task) => {
        const elapsed = task.elapsedLabel ?? formatDurationHM(task.elapsedSeconds ?? 0);
        const meta = resolveTaskClientAndProject(task);
        const statusKey = TASK_STATUS_META[task.status] ? task.status : 'todo';
        const statusCls = TASK_STATUS_META[statusKey].cls;
        const clientChip = meta.clientTag
          ? `<span class="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-2 py-0.5 text-[10px] font-semibold tracking-wide">${meta.colorHex ? `<span class="h-1.5 w-1.5 rounded-full" style="background-color:${escapeHtml(meta.colorHex)}" aria-hidden="true"></span>` : ''}${escapeHtml(meta.clientTag)}</span>`
          : '';
        const projectLabel = meta.projectCode && meta.clientTag
          ? `${meta.projectCode}.${meta.clientTag}`
          : meta.projectName;

        return `<article class="task-row flex flex-wrap items-center justify-between gap-2.5 py-3 first:pt-0 last:pb-0 ${task.done ? 'is-complete' : ''}" data-task-id="${escapeHtml(task.id)}">
          <div class="flex min-w-0 flex-1 items-start gap-3">
            <input aria-label="Marcar ${escapeHtml(task.title)} como completada" class="task-checkbox mt-1 shrink-0" type="checkbox" ${task.done ? 'checked' : ''} />
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                ${task.color_hex ? `<span class="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10" style="background-color:${escapeHtml(task.color_hex)}" aria-hidden="true"></span>` : ''}
                <button type="button" class="inicio-open-task task-title truncate text-left text-[13px] font-medium hover:text-[#0e6b7c] hover:underline" data-task-id="${escapeHtml(task.id)}">${escapeHtml(task.title)}</button>
              </div>
              <div class="mt-1 flex flex-wrap items-center gap-1.5">
                ${clientChip}
                <span class="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] muted" title="${escapeHtml(meta.projectName)}">${escapeHtml(projectLabel)}</span>
              </div>
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <select aria-label="Estado de ${escapeHtml(task.title)}" class="inicio-task-status ${statusCls} h-7 cursor-pointer rounded-full border border-[var(--border-default)] px-2.5 text-[10px] font-medium focus:outline-none" data-task-id="${escapeHtml(task.id)}">
              ${Object.entries(TASK_STATUS_META).map(([key, info]) => `<option value="${key}" ${statusKey === key ? 'selected' : ''}>${escapeHtml(info.label)}</option>`).join('')}
            </select>
            <span class="tabular-nums text-[12px] muted">${escapeHtml(elapsed)}</span>
            <button class="quick-play grid h-8 w-8 place-items-center rounded-full border border-[var(--border-default)] muted transition-colors hover:border-[var(--vune-cyan)] hover:bg-[var(--vune-cyan)] hover:text-[var(--vune-ink)]" type="button" aria-label="Iniciar tarea: ${escapeHtml(task.title)}">${icon('play_arrow')}</button>
          </div>
        </article>`;
      }).join('')}
    </div>`
    : '<p class="text-[13px] muted">No hay tareas pendientes para tus clientes visibles.</p>';
  return `<section id="today-tasks" class="panel" aria-label="Tareas para hoy"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Tareas para hoy</h2><span class="tabular-nums text-[12px] muted">${visibleTasks.length} tareas</span></div>${body}</section>`;
}

function resolveUserDotsSummary(selectedClient, currentUserId) {
  const visibleTasks = getVisibleTasks(currentUserId, selectedClient).filter((t) => !t.parent_task_id && t.status !== 'done' && !t.done);
  const byUserMap = new Map();
  const countByUser = new Map();

  for (const task of visibleTasks) {
    if (!task.assignee_id) continue;
    countByUser.set(task.assignee_id, (countByUser.get(task.assignee_id) ?? 0) + 1);
    const hex = normalizeHex(task.color_hex ?? '');
    if (hex) {
      if (!byUserMap.has(task.assignee_id)) byUserMap.set(task.assignee_id, []);
      const arr = byUserMap.get(task.assignee_id);
      if (!arr.includes(hex)) arr.push(hex);
    }
  }

  return users.map((user) => ({
    ...user,
    dots: byUserMap.get(user.id) ?? [],
    openCount: countByUser.get(user.id) ?? 0,
  }));
}

function renderAssignments(selectedClient, currentUserId) {
  const userDots = resolveUserDotsSummary(selectedClient, currentUserId);
  const dotsById = new Map(userDots.map((u) => [u.id, u]));

  const rows = assignments.length
    ? assignments.map((member) => {
        const meta = dotsById.get(member.id);
        const dotsHtml = (meta?.dots || []).slice(0, 6).map((hex) => `<span class="h-2.5 w-2.5 rounded-full border border-black/10" style="background-color:${escapeHtml(hex)}" title="Color de tarea (${escapeHtml(hex)})" aria-hidden="true"></span>`).join('');
        return `<div>
          <div class="mb-1.5 flex items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--vune-ink)] text-[9px] font-semibold text-[var(--vune-cream)]">${escapeHtml(meta?.initials || member.name.slice(0, 2).toUpperCase())}</span>
              <span class="truncate text-[13px]">${escapeHtml(member.name)}</span>
              ${dotsHtml ? `<span class="inline-flex items-center gap-1" aria-label="Colores de tareas de ${escapeHtml(member.name)}">${dotsHtml}</span>` : ''}
            </div>
            <span class="tabular-nums shrink-0 text-[12px] muted">${member.hours} / ${member.capacity} hs${meta ? ` · ${meta.openCount} t.` : ''}</span>
          </div>
          <div class="progress-track" role="progressbar" aria-label="Carga semanal de ${escapeHtml(member.name)}" aria-valuemin="0" aria-valuemax="${member.capacity}" aria-valuenow="${member.hours}"><div class="progress-fill" style="width:${Math.min(100, (member.hours / member.capacity) * 100)}%"></div></div>
        </div>`;
      }).join('')
    : '<p class="text-[13px] muted">Sin asignaciones registradas esta semana.</p>';

  return panel('Total de asignaciones', `<div class="space-y-4">${rows}</div>`, '<span class="text-[10px] muted">Carga semanal</span>', 'assignments-panel');
}

function enumerateDateRange(startIso, endIso, maxDays = 90) {
  if (!startIso && !endIso) return [];
  if (!startIso) return [endIso];
  if (!endIso) return [startIso];
  if (startIso >= endIso) return [endIso];

  const dates = [];
  const cursor = parseLocalDate(startIso);
  const end = parseLocalDate(endIso);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime())) return [];

  for (let i = 0; i < maxDays && cursor <= end; i += 1) {
    dates.push(localDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function renderCalendar(selectedClient, currentUserId, timezone = DEFAULT_TIMEZONE) {
  const effective = resolveEffectiveClient(selectedClient, currentUserId);
  const visibleTasks = getVisibleTasks(currentUserId, effective);
  const openTasks = visibleTasks.filter((t) => t.status !== 'done' && !t.done);
  const todayIso = localDateKey(new Date(), timezone);

  const deliveryItems = calendar.deliveries
    .filter((item) => {
      const task = tasks.find((t) => t.id === item.id);
      if (task && !isTaskVisibleOnInicio(task, projects, clients, currentUserId)) return false;
      if (!task && item.clientId) {
        const cl = clients.find((c) => c.id === item.clientId);
        if (!isClientVisibleOnInicio(cl, currentUserId)) return false;
      }
      return effective === 'all' || item.clientId === effective;
    });

  const dueDates = new Set(openTasks.filter((t) => t.due_date && t.due_date >= todayIso).map((t) => t.due_date));
  const overdueDates = new Set(openTasks.filter((t) => t.due_date && t.due_date < todayIso).map((t) => t.due_date));

  const dayDotsMap = new Map();
  for (const task of openTasks) {
    const hex = normalizeHex(task.color_hex ?? '');
    if (!hex) continue;
    for (const iso of enumerateDateRange(task.start_date, task.due_date)) {
      if (!dayDotsMap.has(iso)) dayDotsMap.set(iso, []);
      const arr = dayDotsMap.get(iso);
      if (!arr.includes(hex)) arr.push(hex);
    }
  }

  const days = calendar.days.map((day) => {
    const iso = day.date || '';
    const isUrgent = !day.today && (iso ? overdueDates.has(iso) : day.urgent);
    const isDelivery = !day.today && !isUrgent && (iso ? dueDates.has(iso) : day.delivery);
    const state = day.today
      ? 'calendar-day--today'
      : isUrgent
        ? 'calendar-day--urgent'
        : isDelivery
          ? 'calendar-day--delivery'
          : day.muted
            ? 'calendar-day--muted'
            : '';

    const dots = (dayDotsMap.get(iso) || []).slice(0, 3);
    const dotsMarkup = dots.length
      ? `<span class="flex items-center justify-center gap-0.5">${dots.map((hex) => `<span class="h-1 w-1 rounded-full" style="background-color:${escapeHtml(hex)}"></span>`).join('')}</span>`
      : '';

    const statusHint = day.today ? ' (Hoy)' : isUrgent ? ' (Vencida)' : isDelivery ? ' (Entrega)' : '';
    return `<button type="button" class="calendar-day calendar-mini-day flex flex-col items-center justify-center gap-0.5 py-1 transition-colors hover:bg-[var(--surface-hover)] ${state}" data-date="${escapeHtml(iso)}" aria-label="${escapeHtml(`${iso || day.label}${statusHint}`)}" ${day.today ? 'aria-current="date"' : ''}><span>${escapeHtml(day.label)}</span>${dotsMarkup}</button>`;
  }).join('');

  const deliveries = deliveryItems.length
    ? deliveryItems.map((item) => `<li class="flex items-center justify-between gap-2"><span class="truncate text-[11px]">${escapeHtml(item.title)}</span><time class="tabular-nums shrink-0 text-[11px] muted">${escapeHtml(item.date)}</time></li>`).join('')
    : '<li class="text-[11px] muted">No hay entregas próximas.</li>';

  const body = `<div class="mb-2 grid grid-cols-7 gap-1 text-center text-[10px] muted">${calendar.weekdays.map((day) => `<span>${escapeHtml(day)}</span>`).join('')}</div>
    <div class="tabular-nums grid grid-cols-7 gap-1 text-center text-[12px]">${days}</div>
    <ul class="mt-4 space-y-2 border-t border-[var(--border-default)] pt-3">${deliveries}</ul>`;

  return `<section id="calendar-panel" class="panel" aria-label="Calendario reducción"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Calendario reducción</h2><a href="#calendario" class="text-[11px] muted hover:text-[var(--text-primary)]">${escapeHtml(calendar.month)}</a></div>${body}</section>`;
}

function renderOverdue(selectedClient, currentUserId) {
  const effective = resolveEffectiveClient(selectedClient, currentUserId);
  const items = overdueTasks.filter((task) => {
    const fullTask = tasks.find((t) => t.id === task.id);
    if (fullTask && !isTaskVisibleOnInicio(fullTask, projects, clients, currentUserId)) return false;
    if (!fullTask && task.clientId) {
      const cl = clients.find((c) => c.id === task.clientId);
      if (!isClientVisibleOnInicio(cl, currentUserId)) return false;
    }
    return effective === 'all' || task.clientId === effective;
  });
  const body = items.length
    ? `<div class="space-y-3">${items.map((task) => `
      <article class="rounded-xl border border-[rgba(161,49,91,.2)] bg-[rgba(161,49,91,.05)] p-3">
        <div class="mb-1 flex items-center justify-between gap-2"><span class="status-danger rounded-full px-2 py-0.5 text-[10px]">${escapeHtml(task.urgency)}</span><span class="tabular-nums text-[11px]" style="color:var(--status-danger-fg)">${escapeHtml(task.elapsed)}</span></div>
        <button type="button" class="inicio-open-task text-left text-[13px] hover:underline" data-task-id="${escapeHtml(task.id)}">${escapeHtml(task.title)}</button>
        <p class="mt-0.5 text-[10px] muted">${escapeHtml(task.project)}</p>
      </article>`).join('')}</div>`
    : '<p class="text-[13px] muted">No hay tareas vencidas o urgentes.</p>';
  return `<section id="overdue-panel" class="panel" aria-label="Tareas vencidas / urgentes"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Tareas vencidas / urgentes</h2><span aria-label="Hay tareas urgentes" class="h-2 w-2 rounded-full bg-[var(--vune-burgundy)]"></span></div>${body}</section>`;
}

function renderProjects(selectedClient, currentUserId) {
  const visibleProjects = getVisibleProjects(currentUserId, selectedClient);
  const body = visibleProjects.length
    ? `<div class="space-y-3">${visibleProjects.map((project) => `
      <article class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)] p-3.5">
        <div class="mb-1 flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2">
            ${project.color_hex ? `<span class="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10" style="background-color:${escapeHtml(project.color_hex)}" aria-hidden="true"></span>` : ''}
            <h3 class="truncate text-[13px] font-semibold">${escapeHtml(project.title || project.name)}</h3>
          </div>
          <span class="tabular-nums text-[12px]" style="color:var(--status-ok-fg)">${project.progress ?? 0}%</span>
        </div>
        <p class="mb-2 text-[10px] muted">${escapeHtml(project.client)}</p>
        <div class="progress-track h-1.5"><div class="progress-fill progress-fill--project" style="width:${project.progress ?? 0}%"></div></div>
      </article>`).join('')}</div>`
    : '<p class="text-[13px] muted">No hay proyectos para tus clientes visibles.</p>';
  return `<section id="projects-panel" class="panel" aria-label="Proyecto avance"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Proyecto avance</h2><a class="text-[11px] muted hover:text-[var(--text-primary)]" href="#proyectos">Ver todos</a></div>${body}</section>`;
}

function renderDependencies(selectedClient, currentUserId) {
  const effective = resolveEffectiveClient(selectedClient, currentUserId);
  const items = clientDependencies.filter((item) => {
    const fullTask = tasks.find((t) => t.id === item.id);
    if (fullTask && !isTaskVisibleOnInicio(fullTask, projects, clients, currentUserId)) return false;
    if (!fullTask && item.clientId) {
      const cl = clients.find((c) => c.id === item.clientId);
      if (!isClientVisibleOnInicio(cl, currentUserId)) return false;
    }
    return effective === 'all' || item.clientId === effective;
  });
  const body = items.length
    ? `<div class="space-y-3">${items.map((item) => `
      <article class="rounded-xl border border-[var(--border-default)] bg-[rgba(188,87,39,.05)] p-3.5">
        <div class="mb-1 flex items-center justify-between gap-2"><span class="text-[10px]" style="color:var(--status-warn-fg)">${escapeHtml(item.kind)}</span><span class="tabular-nums text-[10px] muted">${escapeHtml(item.age)}</span></div>
        <button type="button" class="inicio-open-task text-left text-[13px] hover:underline" data-task-id="${escapeHtml(item.id)}">${escapeHtml(item.title)}</button>
        <p class="mt-0.5 text-[10px] muted">${escapeHtml(item.client)}</p>
      </article>`).join('')}</div>`
    : '<p class="text-[13px] muted">No hay dependencias pendientes.</p>';
  return `<section id="dependencies-panel" class="panel" aria-label="Dependencias cliente"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="text-[16px] font-semibold">Dependencias cliente</h2><span class="status-warn rounded-full px-2.5 py-0.5 text-[10px]">${items.length} pendientes</span></div>${body}</section>`;
}

function inicioStats({ selectedClient = 'all', timer = null, currentUserId = null, exchangeRate = null, timezone = DEFAULT_TIMEZONE } = {}) {
  const rate = exchangeRate ?? runtimeMeta.exchangeRate ?? null;
  const effective = resolveEffectiveClient(selectedClient, currentUserId);
  const today = new Date();
  const todayKey = localDateKey(today, timezone);
  const weekStart = parseLocalDate(todayKey);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekStartKey = localDateKey(weekStart);
  const monthPrefix = todayKey.slice(0, 7);

  const isVisibleEntry = (entry) => {
    const project = projects.find((item) => item.id === entry.project_id);
    if (project) {
      if (project.deleted_at || !isProjectVisibleOnInicio(project, clients, currentUserId)) return false;
    } else {
      const fallbackClientId = entry.clientId ?? entry.client_id ?? null;
      if (fallbackClientId) {
        const client = clients.find((item) => item.id === fallbackClientId);
        if (client && !isClientVisibleOnInicio(client, currentUserId)) return false;
      }
      if (entry.task_id) {
        const task = tasks.find((item) => item.id === entry.task_id);
        if (task && !isTaskVisibleOnInicio(task, projects, clients, currentUserId)) return false;
      }
    }
    const cId = project?.client_id ?? project?.clientId ?? entry.clientId ?? entry.client_id ?? null;
    return effective === 'all' || cId === effective;
  };

  const activeId = timer?.isRunning?.() ? timer.getActiveEntry()?.id : null;
  const visible = timeEntries.filter((entry) => (!activeId || entry.id !== activeId) && isVisibleEntry(entry));
  const seconds = (entry) => (entry.ended_at
    ? Math.max(0, (new Date(entry.ended_at) - new Date(entry.started_at)) / 1000)
    : Math.max(0, (Date.now() - new Date(entry.started_at)) / 1000));

  const durationToday = visible.filter((entry) => entry.started_at && localDateKey(entry.started_at, timezone) === todayKey).reduce((sum, entry) => sum + seconds(entry), 0);
  const durationWeek = visible.filter((entry) => entry.started_at && localDateKey(entry.started_at, timezone) >= weekStartKey).reduce((sum, entry) => sum + seconds(entry), 0);

  const current = timer?.getActiveEntry?.();
  const currentIncluded = current && isVisibleEntry(current);
  const todayTotal = durationToday + (currentIncluded && current.started_at && localDateKey(current.started_at, timezone) === todayKey ? timer.getElapsed() : 0);
  const weekTotal = durationWeek + (currentIncluded && current.started_at && localDateKey(current.started_at, timezone) >= weekStartKey ? timer.getElapsed() : 0);

  const monthEntries = visible.filter((entry) => {
    if (!entry.started_at || !entry.is_billable) return false;
    return localDateKey(entry.started_at, timezone).startsWith(monthPrefix);
  });

  // Sumar siempre desde timeEntries (nunca desde tasks.elapsedSeconds)
  const byProject = new Map();
  monthEntries.forEach((entry) => {
    if (entry.project_id) byProject.set(entry.project_id, (byProject.get(entry.project_id) ?? 0) + seconds(entry));
  });
  if (currentIncluded && current.is_billable && current.project_id && localDateKey(current.started_at, timezone).startsWith(monthPrefix)) {
    byProject.set(current.project_id, (byProject.get(current.project_id) ?? 0) + timer.getElapsed());
  }

  let amount = 0;
  let hasUnconvertedUsd = false;
  byProject.forEach((secs, projectId) => {
    const project = projects.find((item) => item.id === projectId);
    if (project?.deleted_at) return;
    const billing = project ?? projectBilling.find((item) => item.project_id === projectId);
    if (!billing) return;
    const rawAmount = billing.billing_type === 'fixed'
      ? Number(billing.fixed_amount ?? 0)
      : (secs / 3600) * Number(billing.hourly_rate ?? 0);
    const converted = toArs(rawAmount, billing.currency || 'ARS', rate);
    if (converted === null) hasUnconvertedUsd = true;
    else amount += converted;
  });

  return { todayTotal, weekTotal, amount, hasUnconvertedUsd };
}

export function renderInicio({
  selectedClient = 'all',
  timer = null,
  inicioLayout = null,
  customKpis = [],
  kpiData = {},
  previewMode = false,
  currentUserId = null,
  exchangeRate = null,
  timezone = DEFAULT_TIMEZONE,
  userTaskColorDots = {},
} = {}) {
  const effectiveClient = resolveEffectiveClient(selectedClient, currentUserId);
  const summary = inicioStats({ selectedClient: effectiveClient, timer, currentUserId, exchangeRate, timezone });
  const hoursToday = `${formatDurationHM(summary.todayTotal)} hs`;
  const weeklyBalance = `${formatDurationHM(summary.weekTotal)} / ${kpis.weeklyGoal} hs`;
  const monthlyBillable = formatMoney(summary.amount, 'ARS');
  const alertsHtml = previewMode ? '' : renderClientLimitAlerts({ selectedClient: effectiveClient, currentUserId, exchangeRate });

  const stats = `
    <section aria-label="Indicadores clave" class="inicio-grid-12">
      <article class="panel inicio-span flex flex-col justify-between gap-2" style="--col-span:4"><span class="text-[12px] muted">Horas registradas hoy</span><div class="flex items-baseline justify-between gap-2"><span id="inicio-hours-today" class="tabular-nums text-[18px]">${hoursToday}</span><span class="rounded-full bg-[#f1eee7] px-2.5 py-0.5 text-[10px] muted">En curso</span></div></article>
      <article class="panel inicio-span flex flex-col justify-between gap-2" style="--col-span:4"><span class="text-[12px] muted">Balance semanal</span><div class="flex items-baseline justify-between gap-2"><span id="inicio-weekly-balance" class="tabular-nums text-[18px]">${weeklyBalance}</span><span class="status-ok rounded-full px-2.5 py-0.5 text-[10px]">Al día</span></div></article>
      <article class="panel inicio-span flex flex-col justify-between gap-2" style="--col-span:4"><div class="flex items-center justify-between gap-2"><span class="text-[12px] muted">Monto facturable mes total</span>${summary.hasUnconvertedUsd ? '<span class="status-warn rounded-full px-2 py-0.5 text-[10px]">Falta TC U$D</span>' : ''}</div><div class="flex items-baseline justify-between gap-2"><span id="inicio-monthly-billable" class="tabular-nums text-[18px]">${escapeHtml(monthlyBillable)}</span><span class="rounded-full bg-[#f1eee7] px-2.5 py-0.5 text-[10px] muted">${escapeHtml(kpis.month)}</span></div></article>
    </section>`;

  const header = `<div class="flex flex-wrap items-center justify-between gap-3"><h1 class="page-title text-[36px] leading-tight">Inicio</h1>${previewMode ? '' : '<div class="flex flex-wrap items-center gap-2"><button class="open-task-modal rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] font-medium text-[var(--action-primary-fg)] transition-opacity hover:opacity-85" type="button">+ Nueva tarea</button><a href="#configuracion?panel=pizarra" class="rounded-full border border-[var(--border-default)] bg-white px-4 py-2 text-[12px] font-medium hover:bg-[var(--surface-hover)]">Personalizar inicio</a></div>'}</div>`;

  if (inicioLayout || previewMode) {
    const layout = resolveInicioLayout(inicioLayout, customKpis);
    const values = { kpi_hours_today: hoursToday, kpi_weekly_balance: weeklyBalance, kpi_monthly_billable: monthlyBillable };
    const renderBlock = (block, { span = block?.colSpan || 4, inColumn = false } = {}) => {
      if (!block) return '';
      let html = ({
        tasks_today: () => renderTasks(effectiveClient, currentUserId),
        calendar_mini: () => renderCalendar(effectiveClient, currentUserId, timezone),
        projects_progress: () => renderProjects(effectiveClient, currentUserId),
        team_assignments: () => renderAssignments(effectiveClient, currentUserId),
        overdue_tasks: () => renderOverdue(effectiveClient, currentUserId),
        client_dependencies: () => renderDependencies(effectiveClient, currentUserId),
      }[block.id])?.();

      if (values[block.id] !== undefined) {
        const kpiId = { kpi_hours_today: 'inicio-hours-today', kpi_weekly_balance: 'inicio-weekly-balance', kpi_monthly_billable: 'inicio-monthly-billable' }[block.id];
        html = `<article class="panel flex min-h-24 flex-col justify-between gap-2"><span class="text-[12px] muted">${escapeHtml(block.title)}</span><span id="${kpiId}" class="tabular-nums text-[18px]">${escapeHtml(values[block.id])}</span></article>`;
      } else if (block.id.startsWith('custom_kpi:')) {
        const kpi = customKpis.find((item) => String(item.id) === block.id.slice('custom_kpi:'.length));
        html = `<article class="panel flex min-h-24 flex-col justify-between gap-2"><span class="text-[12px] muted">${escapeHtml(kpi?.name || block.title)}</span><span class="tabular-nums text-[24px]">${escapeHtml(kpiData[kpi?.id] ?? '—')}</span></article>`;
      }
      if (!html) return '';
      if (inColumn) return `<div class="${previewMode ? 'pointer-events-none' : ''}">${html}</div>`;
      return `<div class="inicio-span ${previewMode ? 'pointer-events-none' : ''}" style="--col-span:${span}">${previewMode ? `<span class="mb-2 inline-flex rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] muted">${span}/12 cols</span>` : ''}${html}</div>`;
    };
    const topBlocks = layout.topBlocks.map((block) => renderBlock(block, { span: block.colSpan, inColumn: false })).join('');
    const columns = layout.columns.filter((column) => column.blocks.length).map((column, index) => `<div class="inicio-span space-y-4 ${previewMode ? 'pointer-events-none' : ''}" style="--col-span:${column.colSpan}">${previewMode ? `<p class="text-[10px] font-medium muted">${escapeHtml(column.title || `Columna ${index + 1}`)} · ${column.colSpan}/12 cols</p>` : ''}${column.blocks.map((id) => renderBlock(layout.allBlocksMap.get(id), { span: column.colSpan, inColumn: true })).join('')}</div>`).join('');
    return `<div class="space-y-4">${previewMode ? '' : header}${alertsHtml}${topBlocks ? `<section aria-label="Indicadores y franja superior" class="inicio-grid-12">${topBlocks}</section>` : ''}${columns ? `<section aria-label="Columnas del tablero" class="inicio-grid-12">${columns}</section>` : ''}</div>`;
  }

  const customStats = customKpis.filter((item) => item.is_active).map((item) => `<article class="panel inicio-span flex flex-col justify-between gap-2" style="--col-span:4"><span class="text-[12px] muted">${escapeHtml(item.name)}</span><span class="tabular-nums text-[18px]">${escapeHtml(kpiData[item.id] ?? '—')}</span></article>`).join('');
  return `${header}
    ${alertsHtml}
    ${stats}
    ${customStats ? `<section aria-label="Indicadores personalizados" class="inicio-grid-12">${customStats}</section>` : ''}
    <section aria-label="Resumen del trabajo" class="inicio-grid-12">
      <div class="inicio-span space-y-4" style="--col-span:5" id="today-column">${renderTasks(effectiveClient, currentUserId)}${renderAssignments(effectiveClient, currentUserId)}</div>
      <div class="inicio-span space-y-4" style="--col-span:3" id="schedule-column">${renderCalendar(effectiveClient, currentUserId, timezone)}${renderOverdue(effectiveClient, currentUserId)}</div>
      <div class="inicio-span space-y-4" style="--col-span:4" id="projects-column">${renderProjects(effectiveClient, currentUserId)}${renderDependencies(effectiveClient, currentUserId)}</div>
    </section>`;
}

export function bindInicio({
  timer: _timer = null,
  onQuickStart = () => {},
  onTaskToggle = () => {},
  onNewTask = () => {},
  onOpenTask = () => {},
} = {}) {
  lastBindCallbacks = { onQuickStart, onTaskToggle, onNewTask, onOpenTask };

  document.querySelectorAll('.open-task-modal').forEach((button) => {
    if (button.dataset.boundOpenTask) return;
    button.dataset.boundOpenTask = 'true';
    button.addEventListener('click', () => lastBindCallbacks.onNewTask());
  });

  document.querySelectorAll('.task-checkbox').forEach((checkbox) => {
    checkbox.addEventListener('change', (event) => {
      const row = event.target.closest('.task-row');
      if (!row) return;
      row.classList.toggle('is-complete', event.target.checked);
      const task = tasks.find((item) => item.id === row.dataset.taskId);
      if (task) onTaskToggle(task.id, event.target.checked ? 'done' : 'todo');
    });
  });

  document.querySelectorAll('.quick-play').forEach((button) => {
    button.addEventListener('click', () => {
      const task = tasks.find((item) => item.id === button.closest('[data-task-id]')?.dataset.taskId);
      if (task) {
        onQuickStart({
          task_id: task.id,
          project_id: task.project_id,
          description: task.title ?? task.name,
          tag: task.tag,
          is_billable: task.is_billable,
        });
      }
    });
  });

  document.querySelectorAll('.inicio-open-task').forEach((button) => {
    button.addEventListener('click', () => {
      const task = tasks.find((item) => item.id === button.dataset.taskId);
      if (task) onOpenTask(task);
    });
  });

  document.querySelectorAll('.inicio-task-status').forEach((select) => {
    select.addEventListener('change', (event) => {
      const taskId = event.currentTarget.dataset.taskId;
      const nextStatus = event.currentTarget.value;
      if (taskId && nextStatus) onTaskToggle(taskId, nextStatus);
    });
  });

  document.querySelectorAll('.calendar-mini-day').forEach((button) => {
    button.addEventListener('click', () => {
      const iso = button.dataset.date;
      if (iso) window.location.hash = `#calendario?date=${encodeURIComponent(iso)}`;
    });
  });
}

export function updateInicioStats({ selectedClient = 'all', timer = null, currentUserId = null, exchangeRate = null, timezone = DEFAULT_TIMEZONE } = {}) {
  const today = document.querySelector('#inicio-hours-today');
  const week = document.querySelector('#inicio-weekly-balance');
  const amount = document.querySelector('#inicio-monthly-billable');
  if (!today || !week || !amount) return;
  const stats = inicioStats({ selectedClient, timer, currentUserId, exchangeRate, timezone });
  today.textContent = `${formatDurationHM(stats.todayTotal)} hs`;
  week.textContent = `${formatDurationHM(stats.weekTotal)} / ${kpis.weeklyGoal} hs`;
  amount.textContent = formatMoney(stats.amount, 'ARS');
}

export function renderClientFilteredSections({
  selectedClient = 'all',
  timer = null,
  currentUserId = null,
  exchangeRate = null,
  timezone = DEFAULT_TIMEZONE,
  userTaskColorDots = {},
  onQuickStart,
  onTaskToggle,
  onNewTask,
  onOpenTask,
} = {}) {
  const effectiveClient = resolveEffectiveClient(selectedClient, currentUserId);
  const alertsEl = document.querySelector('#client-limit-alerts');
  if (alertsEl) alertsEl.outerHTML = renderClientLimitAlerts({ selectedClient: effectiveClient, currentUserId, exchangeRate });
  const today = document.querySelector('#today-tasks');
  if (today) today.outerHTML = renderTasks(effectiveClient, currentUserId);
  const assignmentsEl = document.querySelector('#assignments-panel');
  if (assignmentsEl) assignmentsEl.outerHTML = renderAssignments(effectiveClient, currentUserId, userTaskColorDots);
  const calendarEl = document.querySelector('#calendar-panel');
  if (calendarEl) calendarEl.outerHTML = renderCalendar(effectiveClient, currentUserId, timezone);
  const overdueEl = document.querySelector('#overdue-panel');
  if (overdueEl) overdueEl.outerHTML = renderOverdue(effectiveClient, currentUserId);
  const projectsEl = document.querySelector('#projects-panel');
  if (projectsEl) projectsEl.outerHTML = renderProjects(effectiveClient, currentUserId);
  const dependenciesEl = document.querySelector('#dependencies-panel');
  if (dependenciesEl) dependenciesEl.outerHTML = renderDependencies(effectiveClient, currentUserId);

  bindInicio({
    timer,
    onQuickStart: onQuickStart ?? lastBindCallbacks.onQuickStart,
    onTaskToggle: onTaskToggle ?? lastBindCallbacks.onTaskToggle,
    onNewTask: onNewTask ?? lastBindCallbacks.onNewTask,
    onOpenTask: onOpenTask ?? lastBindCallbacks.onOpenTask,
  });
}

export { formatTime };
