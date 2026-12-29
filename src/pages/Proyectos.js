import { bindColorPicker, renderColorPicker } from '../components/ColorPicker.js';
import { normalizeHex } from '../utils/colors.js';
import { localizeError } from '../utils/errors.js';
import {
  DEFAULT_TIMEZONE,
  formatDurationHM,
  formatMoney,
  getContrastText,
  localDateKey,
  parseLocalDate,
  toArs,
} from '../utils/formatters.js';
import { escapeHtml, formatDate } from '../utils/html.js';

function mapStageStatus(status) {
  if (status === 'completed' || status === 'done') return 'done';
  if (status === 'in_progress') return 'in_progress';
  return 'todo';
}

function normalizeTemplateSubtask(sub) {
  if (typeof sub === 'string') {
    return { title: sub.trim(), color_hex: null, is_billable: true, start_offset_days: null, duration_days: null };
  }
  return {
    title: String(sub?.title ?? sub?.name ?? '').trim(),
    color_hex: normalizeHex(sub?.color_hex ?? ''),
    is_billable: sub?.is_billable !== undefined ? Boolean(sub.is_billable) : true,
    start_offset_days: sub?.start_offset_days !== '' && sub?.start_offset_days != null ? Number(sub.start_offset_days) : null,
    duration_days: sub?.duration_days !== '' && sub?.duration_days != null ? Number(sub.duration_days) : null,
  };
}

function normalizeTemplateStages(stages) {
  if (!Array.isArray(stages)) return [];
  return stages
    .map((stage) => {
      if (typeof stage === 'string') {
        return { name: stage.trim(), status: 'todo', color_hex: null, start_offset_days: null, duration_days: null, subtasks: [] };
      }
      return {
        name: String(stage?.name ?? '').trim(),
        status: mapStageStatus(stage?.status),
        color_hex: normalizeHex(stage?.color_hex ?? ''),
        start_offset_days: stage?.start_offset_days !== '' && stage?.start_offset_days != null ? Number(stage.start_offset_days) : null,
        duration_days: stage?.duration_days !== '' && stage?.duration_days != null ? Number(stage.duration_days) : null,
        subtasks: Array.isArray(stage?.subtasks) ? stage.subtasks.map(normalizeTemplateSubtask).filter((sub) => sub.title) : [],
      };
    })
    .filter((stage) => stage.name);
}

const PROJECT_STATUS = {
  active: ['Activo', 'status-ok'],
  paused: ['Pausado', 'status-warn'],
  completed: ['Completado', 'status-info'],
  archived: ['Archivado', 'status-danger'],
};

const TASK_STATUS_LABELS = {
  todo: 'Por hacer',
  in_progress: 'En progreso',
  review: 'En revisión',
  in_review: 'En revisión',
  blocked: 'Bloqueado',
  done: 'Completado',
  completed: 'Completado',
};

const projectName = (project) => project?.name ?? project?.title ?? '';
const projectClientId = (project) => project?.client_id ?? project?.clientId ?? project?.client?.id ?? '';
const projectStatus = (project) => project?.status || 'active';

function entrySeconds(entry) {
  if (entry?.started_at) {
    const startMs = new Date(entry.started_at).getTime();
    const endMs = entry.ended_at ? new Date(entry.ended_at).getTime() : Date.now();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
      return Math.max(0, Math.floor((endMs - startMs) / 1000));
    }
  }
  return Math.max(0, Number(entry?.duration_seconds) || 0);
}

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

function computeProjectMetrics(project, tasks = [], entries = []) {
  const projectTasks = tasks.filter((task) => task.project_id === project.id && !task._legacyStage);
  const actionableTasks = projectTasks.filter((task) => !task.is_stage);
  const progressPool = actionableTasks.length ? actionableTasks : projectTasks;
  // Suma directa desde timeEntries para evitar doble conteo con tareas madre.
  const totalSeconds = entries
    .filter((entry) => entry.project_id === project.id)
    .reduce((sum, entry) => sum + entrySeconds(entry), 0);
  const totalHours = totalSeconds / 3600;
  const activeTasks = progressPool.filter((task) => !['done', 'completed'].includes(task.status) && !task.done).length;
  const doneTasks = progressPool.filter((task) => task.status === 'done' || task.done).length;
  const progress = progressPool.length ? Math.round((doneTasks / progressPool.length) * 100) : (project.progress ?? 0);
  const variance = project.time_limit_hours ? totalHours - Number(project.time_limit_hours) : 0;
  return { projectTasks, actionableTasks, totalSeconds, totalHours, activeTasks, doneTasks, progress, variance };
}

function normalizeTab(activeTab) {
  if (activeTab === 'gantt') return 'gantt';
  if (activeTab === 'trash' || activeTab === 'papelera') return 'trash';
  return 'active';
}

function resolveUser(users = [], userId) {
  if (!userId) return null;
  return users.find((user) => user.id === userId) ?? null;
}

function renderUserOptions(users = [], selectedId = '') {
  return `<option value="">Sin responsable</option>${users
    .map((user) => {
      const label = user.name || user.full_name || 'Usuario';
      return `<option value="${escapeHtml(user.id)}" ${user.id === selectedId ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    })
    .join('')}`;
}

function projectRow(project, { clients, tasks, timeEntries, users }) {
  const client = clients.find((item) => item.id === projectClientId(project)) ?? project.client ?? {};
  const clientName = typeof client === 'string' ? client : client.name ?? '—';
  const owner = resolveUser(users, project.owner_id);
  const metrics = computeProjectMetrics(project, tasks, timeEntries);
  const status = PROJECT_STATUS[projectStatus(project)] ?? PROJECT_STATUS.active;
  const currency = project.currency || 'ARS';
  const billing = project.billing_type === 'fixed'
    ? `Fijo · ${formatMoney(project.fixed_amount ?? 0, currency)}`
    : `Por hora · ${formatMoney(project.hourly_rate ?? 0, currency)} / h`;
  const colorHex = normalizeHex(project.color_hex ?? '');
  const badgeBg = colorHex || '#F7F7F4';
  const badgeFg = colorHex ? getContrastText(colorHex) : '#1E1E1E';
  const factor = Number(project.usage_factor ?? 1);
  const abbreviationLabel = project.abbreviation?.trim() || 'Sin sigla';
  const searchText = `${projectName(project)} ${clientName} ${abbreviationLabel} ${owner?.name || ''}`.toLocaleLowerCase();

  return `<tr class="project-row border-t border-[var(--border-default)] hover:bg-[var(--surface-subtle)]" data-project-row data-search="${escapeHtml(searchText)}" data-client="${escapeHtml(projectClientId(project))}" data-status="${escapeHtml(projectStatus(project))}" data-billing="${escapeHtml(project.billing_type ?? 'hourly')}">
    <td class="px-5 py-4">
      <div class="flex items-center gap-3">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--border-default)] text-[10px] font-semibold" style="background-color:${escapeHtml(badgeBg)};color:${escapeHtml(badgeFg)}">${escapeHtml((project.abbreviation || 'PR').slice(0, 4))}</span>
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <strong class="truncate text-[13px] font-medium">${escapeHtml(projectName(project))}</strong>
            ${colorHex ? `<span class="h-2 w-2 shrink-0 rounded-full border border-black/15" style="background-color:${escapeHtml(colorHex)}" title="Color ${escapeHtml(colorHex)}"></span>` : ''}
          </div>
          <small class="block text-[11px] font-medium tabular-nums muted">${escapeHtml(abbreviationLabel)}</small>
          <small class="block text-[10px] muted">${metrics.actionableTasks.length} ${metrics.actionableTasks.length === 1 ? 'tarea' : 'tareas'}${owner ? ` · ${escapeHtml(owner.name || owner.full_name)}` : ''}</small>
        </div>
      </div>
    </td>
    <td class="px-4 py-4 text-[12px]">${escapeHtml(clientName)}</td>
    <td class="px-4 py-4">
      <span class="inline-block rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[10px] tabular-nums">${escapeHtml(billing)}</span>
      <div class="mt-1 flex flex-wrap items-center gap-1 text-[10px] muted">
        <span>${project.default_billable !== false ? 'Facturable' : 'No facturable'}</span>
        ${factor !== 1 ? `<span>·</span><span class="tabular-nums font-medium">${escapeHtml(project.usage_factor_label || `x${factor}`)}</span>` : ''}
      </div>
    </td>
    <td class="px-4 py-4 text-[12px] tabular-nums"><span class="block">${metrics.activeTasks} activas</span><small class="muted">${metrics.doneTasks} completadas</small></td>
    <td class="px-4 py-4"><div class="flex min-w-28 items-center gap-2"><div class="progress-track h-1.5 flex-1"><div class="progress-fill" style="width:${Math.min(100, metrics.progress)}%"></div></div><span class="tabular-nums text-[10px]">${metrics.progress}%</span></div></td>
    <td class="px-4 py-4"><span class="tabular-nums text-[12px]">${formatDurationHM(metrics.totalSeconds)} hs</span>${project.time_limit_hours ? `<small class="block text-[10px] tabular-nums muted">de ${Number(project.time_limit_hours).toFixed(1)} hs</small>` : ''}</td>
    <td class="px-4 py-4"><span class="${status[1]} rounded-full px-2.5 py-1 text-[10px] font-medium">${status[0]}</span></td>
    <td class="px-4 py-4 text-right">
      <div class="inline-flex flex-wrap justify-end gap-1.5">
        <button class="project-detail-button rounded-full border border-[var(--border-default)] bg-white px-3 py-1.5 text-[11px] hover:bg-[var(--surface-hover)]" type="button" data-project-id="${escapeHtml(project.id)}">Ver ficha</button>
        <button class="project-edit-button rounded-full border border-[var(--border-default)] bg-white px-3 py-1.5 text-[11px] hover:bg-[var(--surface-hover)]" type="button" data-project-id="${escapeHtml(project.id)}">Editar</button>
        <button class="project-delete-button rounded-full border border-[var(--border-default)] bg-white px-2.5 py-1.5 text-[11px] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" type="button" data-project-id="${escapeHtml(project.id)}" aria-label="Enviar ${escapeHtml(projectName(project))} a papelera">Eliminar</button>
      </div>
    </td>
  </tr>`;
}

function renderTrashTab(trashedProjects = [], { clients = [], selectedClient = 'all', userRole = 'designer', timezone = DEFAULT_TIMEZONE } = {}) {
  const visibleTrash = trashedProjects.filter(
    (project) => selectedClient === 'all' || projectClientId(project) === selectedClient
  );
  const nowMs = Date.now();
  const expiredCount = visibleTrash.filter((project) => project.purge_after && new Date(project.purge_after).getTime() <= nowMs).length;

  const rows = visibleTrash.map((project) => {
    const client = clients.find((item) => item.id === projectClientId(project)) ?? project.client ?? {};
    const clientName = typeof client === 'string' ? client : client.name ?? '—';
    const purgeMs = project.purge_after ? new Date(project.purge_after).getTime() : 0;
    const daysLeft = purgeMs ? Math.max(0, Math.ceil((purgeMs - nowMs) / 86400000)) : 0;
    const isExpired = !purgeMs || purgeMs <= nowMs;
    const canHardDelete = isExpired || userRole === 'admin';
    const abbr = project.abbreviation?.trim() || 'Sin sigla';

    return `<tr class="border-t border-[var(--border-default)] hover:bg-[var(--surface-subtle)]">
      <td class="px-5 py-4">
        <strong class="block text-[13px] font-medium">${escapeHtml(projectName(project))}</strong>
        <small class="block text-[11px] tabular-nums muted">${escapeHtml(abbr)}</small>
      </td>
      <td class="px-4 py-4 text-[12px]">${escapeHtml(clientName)}</td>
      <td class="px-4 py-4 text-[12px] tabular-nums">${formatDate(project.deleted_at, undefined, timezone)}</td>
      <td class="px-4 py-4">
        ${isExpired
          ? '<span class="status-danger rounded-full px-2.5 py-1 text-[10px] font-medium">Plazo vencido</span>'
          : `<span class="status-warn rounded-full px-2.5 py-1 text-[10px] font-medium tabular-nums">${daysLeft} ${daysLeft === 1 ? 'día restante' : 'días restantes'}</span>`}
      </td>
      <td class="px-4 py-4 text-right">
        <div class="inline-flex flex-wrap justify-end gap-1.5">
          <button type="button" class="restore-project-btn rounded-full border border-[var(--border-default)] bg-white px-3 py-1.5 text-[11px] font-medium hover:bg-[var(--surface-hover)]" data-project-id="${escapeHtml(project.id)}">Restaurar</button>
          <button type="button" class="hard-delete-project-btn rounded-full border border-[var(--border-default)] bg-white px-3 py-1.5 text-[11px] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)] disabled:cursor-not-allowed disabled:opacity-45" data-project-id="${escapeHtml(project.id)}" data-expired="${isExpired ? 'true' : 'false'}" ${canHardDelete ? '' : 'disabled title="Disponible al vencer los 45 días o para administradores"'}>Eliminar definitivo</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  return `<section class="panel !p-0 overflow-hidden" aria-label="Papelera de proyectos">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] px-5 py-4">
      <div>
        <h2 class="text-[16px] font-semibold">Papelera de proyectos (retención de 45 días)</h2>
        <p class="mt-0.5 text-[12px] muted">Los proyectos eliminados permanecen aquí 45 días antes de depurarse definitivamente. Podés restaurarlos en cualquier momento dentro del plazo.</p>
      </div>
      <button id="purge-expired-projects-btn" type="button" class="rounded-full border border-[var(--border-default)] bg-white px-4 py-2 text-[12px] font-medium hover:bg-[var(--surface-hover)] disabled:opacity-45" ${expiredCount === 0 && visibleTrash.length === 0 ? 'disabled' : ''}>Depurar vencidos${expiredCount ? ` (${expiredCount})` : ''}</button>
    </div>
    <div tabindex="0" role="region" aria-label="Listado de proyectos en papelera" data-preserve-scroll="projects-trash-table" class="overflow-x-auto">
      <table class="w-full min-w-[760px] border-collapse text-left">
        <thead class="bg-[var(--table-head)]">
          <tr class="text-[10px] uppercase tracking-wide muted">
            <th class="px-5 py-3" scope="col">Proyecto</th>
            <th class="px-4 py-3" scope="col">Cliente</th>
            <th class="px-4 py-3" scope="col">Eliminado</th>
            <th class="px-4 py-3" scope="col">Retención</th>
            <th class="px-4 py-3 text-right" scope="col">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${rows || '<tr><td colspan="5" class="px-5 py-14 text-center text-[13px] muted">No hay proyectos en la papelera.</td></tr>'}
        </tbody>
      </table>
    </div>
  </section>`;
}

function getMonthRange(anchorDate) {
  const d = anchorDate instanceof Date ? anchorDate : new Date(anchorDate);
  const year = d.getFullYear();
  const month = d.getMonth();
  const start = new Date(year, month, 1, 0, 0, 0, 0);
  const end = new Date(year, month + 1, 0, 23, 59, 59, 999);
  const totalDays = end.getDate();
  const label = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(start);
  return { start, end, totalDays, label };
}

function computeBarGeometry(startIso, endIso, windowStart, totalDays) {
  const dayMs = 86400000;
  const winStartMs = windowStart.getTime();
  const winEndMs = winStartMs + totalDays * dayMs;

  if (!startIso && !endIso) return null;
  const sParsed = parseLocalDate(startIso || endIso);
  const eParsed = parseLocalDate(endIso || startIso);
  if (Number.isNaN(sParsed.getTime()) || Number.isNaN(eParsed.getTime())) return null;
  const sDate = new Date(sParsed.getFullYear(), sParsed.getMonth(), sParsed.getDate(), 0, 0, 0, 0);
  const eDate = new Date(eParsed.getFullYear(), eParsed.getMonth(), eParsed.getDate(), 23, 59, 59, 999);

  const sMs = Math.min(sDate.getTime(), eDate.getTime());
  const eMs = Math.max(sDate.getTime(), eDate.getTime());
  if (eMs < winStartMs || sMs > winEndMs) return null;

  const clampedStart = Math.max(sMs, winStartMs);
  const clampedEnd = Math.min(eMs, winEndMs);
  const leftPct = ((clampedStart - winStartMs) / (totalDays * dayMs)) * 100;
  const widthPct = Math.max(3, ((clampedEnd - clampedStart) / (totalDays * dayMs)) * 100);
  return { leftPct, widthPct };
}

function renderGanttTab({
  projects = [],
  clients = [],
  tasks = [],
  timeEntries = [],
  selectedClient = 'all',
  ganttDate = new Date(),
  ganttProjectFilter = 'all',
  collapsedStages = new Set(),
  timezone = DEFAULT_TIMEZONE,
}) {
  const collapsedSet = collapsedStages instanceof Set ? collapsedStages : new Set(collapsedStages || []);
  const activeGanttDate = ganttDate instanceof Date && !Number.isNaN(ganttDate.getTime()) ? ganttDate : new Date();
  const visibleProjects = projects
    .filter((project) => selectedClient === 'all' || projectClientId(project) === selectedClient)
    .filter((project) => ganttProjectFilter === 'all' || project.id === ganttProjectFilter);

  const { start: winStart, totalDays, label: monthLabel } = getMonthRange(activeGanttDate);
  const todayIso = localDateKey(new Date(), timezone);
  const todayGeom = computeBarGeometry(todayIso, todayIso, winStart, totalDays);

  const directSecondsByTask = new Map();
  for (const entry of timeEntries) {
    if (!entry.task_id) continue;
    directSecondsByTask.set(entry.task_id, (directSecondsByTask.get(entry.task_id) ?? 0) + entrySeconds(entry));
  }

  const weeks = [
    { label: `Sem 1 (1–7)`, span: 7 },
    { label: `Sem 2 (8–14)`, span: 7 },
    { label: `Sem 3 (15–21)`, span: 7 },
    { label: `Sem 4 (22–${totalDays})`, span: totalDays - 21 },
  ];

  const rowsHtml = visibleProjects.map((project) => {
    const projectColor = normalizeHex(project.color_hex ?? '') || '#32C8E1';
    const projectTasks = tasks
      .filter((t) => t.project_id === project.id)
      .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
    const projectTaskIds = new Set(projectTasks.map((t) => t.id));
    const childrenByParent = new Map();
    for (const t of projectTasks) {
      if (!t.parent_task_id) continue;
      if (!childrenByParent.has(t.parent_task_id)) childrenByParent.set(t.parent_task_id, []);
      childrenByParent.get(t.parent_task_id).push(t);
    }
    const getSubtreeSeconds = (taskId, visited = new Set()) => {
      if (visited.has(taskId)) return 0;
      visited.add(taskId);
      const direct = directSecondsByTask.get(taskId) ?? 0;
      const kids = childrenByParent.get(taskId) ?? [];
      return direct + kids.reduce((sum, kid) => sum + getSubtreeSeconds(kid.id, visited), 0);
    };

    const stages = projectTasks.filter((t) => t.is_stage);
    const parentGroups = projectTasks.filter(
      (t) => t.is_stage || (childrenByParent.has(t.id) && (!t.parent_task_id || !projectTaskIds.has(t.parent_task_id)))
    );
    const parentGroupIds = new Set(parentGroups.map((g) => g.id));
    const standaloneTasks = projectTasks.filter(
      (t) => !parentGroupIds.has(t.id) && (!t.parent_task_id || !projectTaskIds.has(t.parent_task_id))
    );

    const renderBarCell = (task, { isStage = false, fallbackStart = null, fallbackEnd = null, loggedSeconds = 0 } = {}) => {
      const startIso = task.start_date || fallbackStart;
      const endIso = task.due_date || fallbackEnd;
      const geom = computeBarGeometry(startIso, endIso, winStart, totalDays);
      const barHex = normalizeHex(task.color_hex ?? '') || projectColor;
      const textHex = getContrastText(barHex);
      const hoursLabel = formatDurationHM(loggedSeconds);
      const titleText = task.name ?? task.title ?? '';
      const isLegacy = Boolean(task._legacyStage);

      if (!geom) {
        return `<div class="gantt-track flex items-center px-2">
          ${todayGeom ? `<span class="gantt-today-line" style="left:${todayGeom.leftPct.toFixed(2)}%" aria-hidden="true"></span>` : ''}
          ${isLegacy
            ? `<span class="relative z-10 rounded-full border border-dashed border-[var(--border-strong)] bg-white px-2.5 py-0.5 text-[10px] muted">Sin fechas en este mes · ${hoursLabel} hs</span>`
            : `<button type="button" class="gantt-task-trigger relative z-10 rounded-full border border-dashed border-[var(--border-strong)] bg-white px-2.5 py-0.5 text-[10px] muted hover:bg-[var(--surface-hover)]" data-task-id="${escapeHtml(task.id)}">Sin fechas en este mes · ${hoursLabel} hs</button>`}
        </div>`;
      }

      return `<div class="gantt-track">
        ${todayGeom ? `<span class="gantt-today-line" style="left:${todayGeom.leftPct.toFixed(2)}%" aria-hidden="true"></span>` : ''}
        ${isLegacy
          ? `<div class="gantt-bar ${isStage ? 'gantt-bar--stage' : ''}" style="left:${geom.leftPct.toFixed(2)}%;width:${geom.widthPct.toFixed(2)}%;background-color:${escapeHtml(barHex)};color:${escapeHtml(textHex)}" title="${escapeHtml(`${titleText} (${startIso || '—'} → ${endIso || '—'}) · ${hoursLabel} hs`)}"><span class="truncate">${escapeHtml(titleText)} · ${hoursLabel}h</span></div>`
          : `<button type="button" class="gantt-task-trigger gantt-bar ${isStage ? 'gantt-bar--stage' : ''}" data-task-id="${escapeHtml(task.id)}" style="left:${geom.leftPct.toFixed(2)}%;width:${geom.widthPct.toFixed(2)}%;background-color:${escapeHtml(barHex)};color:${escapeHtml(textHex)}" title="${escapeHtml(`${titleText} (${startIso || '—'} → ${endIso || '—'}) · ${hoursLabel} hs`)}">
          <span class="truncate">${escapeHtml(titleText)} · ${hoursLabel}h</span>
        </button>`}
      </div>`;
    };

    const projectMetrics = computeProjectMetrics(project, tasks, timeEntries);
    const projectHeader = `<div class="gantt-row bg-[var(--vune-warm-white)] px-3 rounded-lg">
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span class="h-2.5 w-2.5 shrink-0 rounded-full" style="background-color:${escapeHtml(projectColor)}"></span>
          <strong class="truncate text-[13px] font-semibold">${escapeHtml(projectName(project))}</strong>
        </div>
        <span class="block pl-4.5 text-[10px] tabular-nums muted">${escapeHtml(project.abbreviation || 'Sin sigla')} · ${formatDurationHM(projectMetrics.totalSeconds)} hs</span>
      </div>
      <div class="flex items-center justify-between px-2 text-[11px] muted">
        <span>${stages.length} ${stages.length === 1 ? 'etapa' : 'etapas'} · ${projectMetrics.actionableTasks.length} ${projectMetrics.actionableTasks.length === 1 ? 'tarea' : 'tareas'}</span>
        <button type="button" class="project-detail-button rounded-full border border-[var(--border-default)] bg-white px-2.5 py-0.5 text-[10px] hover:bg-[var(--surface-hover)]" data-project-id="${escapeHtml(project.id)}">Ver ficha</button>
      </div>
    </div>`;

    const stageRows = parentGroups.map((group) => {
      const children = childrenByParent.get(group.id) ?? [];
      const isCollapsed = collapsedSet.has(group.id);
      const groupDirect = directSecondsByTask.get(group.id) ?? 0;
      const childrenSecs = children.reduce((sum, c) => sum + getSubtreeSeconds(c.id), 0);
      const groupTotal = groupDirect + childrenSecs;

      const childDates = children.flatMap((c) => [c.start_date, c.due_date].filter(Boolean)).sort();
      const fallbackStart = childDates[0] || null;
      const fallbackEnd = childDates[childDates.length - 1] || null;

      const groupRow = `<div class="gantt-row px-3">
        <div class="flex min-w-0 items-center gap-1.5">
          ${children.length ? `<button type="button" class="gantt-stage-toggle grid h-6 w-6 shrink-0 place-items-center rounded-md hover:bg-[var(--surface-hover)]" data-stage-id="${escapeHtml(group.id)}" aria-expanded="${!isCollapsed}" aria-label="Expandir o contraer ${escapeHtml(group.name ?? group.title)}"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">${isCollapsed ? 'chevron_right' : 'expand_more'}</span></button>` : '<span class="w-6 shrink-0"></span>'}
          <span class="h-2 w-2 shrink-0 rounded-full" style="background-color:${escapeHtml(normalizeHex(group.color_hex ?? '') || projectColor)}"></span>
          ${group._legacyStage
            ? `<span class="truncate text-left text-[12px] font-medium">${escapeHtml(group.name ?? group.title ?? '')}</span>`
            : `<button type="button" class="gantt-task-trigger truncate text-left text-[12px] font-medium hover:underline" data-task-id="${escapeHtml(group.id)}">${escapeHtml(group.name ?? group.title ?? '')}</button>`}
        </div>
        ${renderBarCell(group, { isStage: Boolean(group.is_stage), fallbackStart, fallbackEnd, loggedSeconds: groupTotal })}
      </div>`;

      const childRows = isCollapsed ? '' : children.map((child) => {
        const subSecs = getSubtreeSeconds(child.id);
        return `<div class="gantt-row px-3">
          <div class="flex min-w-0 items-center gap-2 pl-7">
            <span class="h-2 w-2 shrink-0 rounded-full" style="background-color:${escapeHtml(normalizeHex(child.color_hex ?? '') || normalizeHex(group.color_hex ?? '') || projectColor)}"></span>
            <button type="button" class="gantt-task-trigger truncate text-left text-[12px] muted hover:text-[var(--text-primary)] hover:underline" data-task-id="${escapeHtml(child.id)}">${escapeHtml(child.name ?? child.title ?? '')}</button>
          </div>
          ${renderBarCell(child, { loggedSeconds: subSecs })}
        </div>`;
      }).join('');

      return `${groupRow}${childRows}`;
    }).join('');

    const standaloneRows = standaloneTasks.map((task) => {
      const taskSecs = directSecondsByTask.get(task.id) ?? 0;
      return `<div class="gantt-row px-3">
        <div class="flex min-w-0 items-center gap-2 pl-3">
          <span class="h-2 w-2 shrink-0 rounded-full" style="background-color:${escapeHtml(normalizeHex(task.color_hex ?? '') || projectColor)}"></span>
          <button type="button" class="gantt-task-trigger truncate text-left text-[12px] hover:underline" data-task-id="${escapeHtml(task.id)}">${escapeHtml(task.name ?? task.title ?? '')}</button>
        </div>
        ${renderBarCell(task, { loggedSeconds: taskSecs })}
      </div>`;
    }).join('');

    const emptyNotice = !parentGroups.length && !standaloneTasks.length
      ? '<div class="px-4 py-3 text-[12px] muted">Sin etapas ni tareas cargadas en este proyecto.</div>'
      : '';

    return `<div class="space-y-1">${projectHeader}${stageRows}${standaloneRows}${emptyNotice}</div>`;
  }).join('');

  const allScopedProjects = projects.filter((project) => selectedClient === 'all' || projectClientId(project) === selectedClient);

  return `<section class="panel space-y-4" aria-label="Diagrama de Gantt visual">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-[16px] font-semibold capitalize">Gantt visual — ${escapeHtml(monthLabel)}</h2>
        <p class="mt-0.5 text-[12px] muted">Hacé clic en cualquier barra o tarea para editar fechas, colores o registrar tiempo. La línea bordó marca hoy.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <label class="sr-only" for="gantt-project-filter">Filtrar proyecto en Gantt</label>
        <select id="gantt-project-filter" class="form-control !min-h-[34px] py-1 text-[12px]">
          <option value="all">Todos los proyectos</option>
          ${allScopedProjects.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === ganttProjectFilter ? 'selected' : ''}>${escapeHtml(projectName(p))}</option>`).join('')}
        </select>
        <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-white p-1">
          <button id="gantt-prev-month" type="button" class="rounded-full px-2.5 py-1 text-[11px] hover:bg-[var(--surface-hover)]" aria-label="Mes anterior">‹</button>
          <button id="gantt-today-month" type="button" class="rounded-full px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--surface-hover)]">Hoy</button>
          <button id="gantt-next-month" type="button" class="rounded-full px-2.5 py-1 text-[11px] hover:bg-[var(--surface-hover)]" aria-label="Mes siguiente">›</button>
        </div>
      </div>
    </div>

    <div tabindex="0" role="region" aria-label="Línea de tiempo Gantt" data-preserve-scroll="projects-gantt-scroll" class="gantt-scroll">
      <div class="gantt-grid space-y-3">
        <div class="gantt-row px-3 border-b border-[var(--border-default)]">
          <div class="gantt-header-cell text-left border-0 pb-0">Proyecto / Etapa / Tarea</div>
          <div class="grid" style="grid-template-columns:${weeks.map((w) => `${w.span}fr`).join(' ')}">
            ${weeks.map((w) => `<span class="gantt-header-cell border-0 pb-0">${escapeHtml(w.label)}</span>`).join('')}
          </div>
        </div>
        ${rowsHtml || '<p class="py-12 text-center text-[13px] muted">No hay proyectos activos para mostrar en el Gantt.</p>'}
      </div>
    </div>
  </section>`;
}

function renderProjectDialog(clients = [], templates = [], users = []) {
  return `<dialog id="project-dialog" closedby="closerequest" aria-labelledby="project-form-title" class="manual-dialog w-[min(680px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <form id="project-form" class="space-y-4 p-6 sm:p-8">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p id="project-form-eyebrow" class="text-[11px] muted">Alta de proyecto</p>
          <h2 id="project-form-title" class="page-title mt-1 text-[28px] leading-tight">Nuevo proyecto</h2>
        </div>
        <button class="close-project-dialog grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button>
      </div>

      <div id="project-template-wrap">
        <label class="block text-[13px]">Plantilla de etapas y facturación (opcional)
          <select name="template_id" class="form-control mt-1.5 block w-full">
            <option value="">Sin plantilla</option>
            ${templates.map((template) => `<option value="${escapeHtml(template.id)}">${escapeHtml(template.name)} (${template.billing_type === 'fixed' ? `Fijo · ${template.currency || 'ARS'}` : `Por hora · ${template.currency || 'ARS'}`})</option>`).join('')}
          </select>
          <span id="project-template-hint" class="mt-1 block text-[11px] muted">Al elegir una plantilla se completan modalidad, moneda, monto fijo/hora y sus etapas con subtareas.</span>
        </label>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block text-[13px]">Cliente *
          <select name="client_id" class="form-control mt-1.5 block w-full" required>
            <option value="">Seleccionar cliente</option>
            ${clients.map((client) => `<option value="${escapeHtml(client.id)}">${escapeHtml(client.name)}</option>`).join('')}
          </select>
        </label>
        <label class="block text-[13px]">Responsable asignado
          <select name="owner_id" class="form-control mt-1.5 block w-full">
            ${renderUserOptions(users)}
          </select>
        </label>
      </div>

      <div class="grid gap-4 sm:grid-cols-[1fr_140px]">
        <label class="block text-[13px]">Nombre del proyecto *
          <input name="name" class="form-control mt-1.5 block w-full" maxlength="140" required autofocus />
        </label>
        <label class="block text-[13px]">Abreviatura *
          <input name="abbreviation" class="form-control mt-1.5 block w-full uppercase tabular-nums" maxlength="10" required />
        </label>
      </div>

      <fieldset>
        <legend class="mb-2 text-[13px]">Modalidad de facturación *</legend>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="flex cursor-pointer items-start gap-2 rounded-xl border border-[var(--border-default)] p-3 text-[12px]">
            <input type="radio" name="billing_type" value="hourly" checked />
            <span><strong class="block">Valor hora</strong><span class="muted">Se factura según las horas facturables.</span></span>
          </label>
          <label class="flex cursor-pointer items-start gap-2 rounded-xl border border-[var(--border-default)] p-3 text-[12px]">
            <input type="radio" name="billing_type" value="fixed" />
            <span><strong class="block">Valor fijo</strong><span class="muted">Las horas no modifican el importe a facturar.</span></span>
          </label>
        </div>
      </fieldset>

      <div class="grid gap-4 sm:grid-cols-3">
        <label class="block text-[13px]">Moneda
          <select name="currency" class="form-control mt-1.5 block w-full">
            <option value="ARS">ARS ($)</option>
            <option value="USD">USD (U$D)</option>
          </select>
        </label>
        <label class="hourly-field block text-[13px]">Valor hora
          <input name="hourly_rate" class="form-control mt-1.5 block w-full tabular-nums" type="number" min="0" step="0.01" required />
          <span id="rate-suggestions" class="mt-2 flex flex-wrap gap-1.5 text-[10px] muted"></span>
        </label>
        <label class="fixed-field hidden text-[13px]">Importe fijo
          <input name="fixed_amount" class="form-control mt-1.5 block w-full tabular-nums" type="number" min="0" step="0.01" />
        </label>
        <label class="block text-[13px]">Límite de horas (opcional)
          <input name="time_limit_hours" class="form-control mt-1.5 block w-full tabular-nums" type="number" min="0" step="0.5" />
        </label>
      </div>

      <div class="grid gap-4 sm:grid-cols-3 items-end">
        <label class="block text-[13px]">Factor de uso (límite cliente)
          <input name="usage_factor" class="form-control mt-1.5 block w-full tabular-nums" type="number" min="0.1" step="0.1" value="1" required />
          <span class="mt-1.5 flex flex-wrap gap-1 text-[10px]">
            <button type="button" class="usage-preset rounded-full border border-[var(--border-default)] px-2 py-0.5 hover:bg-[var(--surface-hover)]" data-factor="1" data-label="Estándar x1">x1</button>
            <button type="button" class="usage-preset rounded-full border border-[var(--border-default)] px-2 py-0.5 hover:bg-[var(--surface-hover)]" data-factor="1.5" data-label="Urgencia x1,5">x1,5</button>
            <button type="button" class="usage-preset rounded-full border border-[var(--border-default)] px-2 py-0.5 hover:bg-[var(--surface-hover)]" data-factor="2" data-label="Presencial x2">x2</button>
          </span>
        </label>
        <label class="block text-[13px]">Etiqueta del factor
          <input name="usage_factor_label" class="form-control mt-1.5 block w-full" maxlength="60" placeholder="Ej. Urgencia x1,5" />
        </label>
        <label id="project-status-wrap" class="hidden block text-[13px]">Estado
          <select name="status" class="form-control mt-1.5 block w-full">
            <option value="active">Activo</option>
            <option value="paused">Pausado</option>
            <option value="completed">Completado</option>
            <option value="archived">Archivado</option>
          </select>
        </label>
      </div>

      <label class="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-2 text-[13px]">
        <input class="task-checkbox" name="default_billable" type="checkbox" checked />
        <span>Facturable por defecto en tareas nuevas</span>
      </label>

      <div id="project-color-picker-wrap" class="rounded-2xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-3.5">
        ${renderColorPicker({ name: 'color_hex', value: '', idPrefix: 'project-color', label: 'Color identificador del proyecto' })}
      </div>

      <p id="project-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>

      <div class="flex flex-wrap items-center justify-end gap-2">
        <button class="close-project-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button>
        <button id="save-project-btn" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] font-medium text-[var(--action-primary-fg)]" type="submit">Crear proyecto</button>
      </div>
    </form>
  </dialog>

  <dialog id="project-detail-dialog" closedby="any" aria-labelledby="project-detail-title" class="manual-dialog w-[min(860px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <section class="p-6 sm:p-8">
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-[11px] uppercase tracking-[.12em] muted">Ficha del proyecto</p>
            <span id="project-detail-abbr" class="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium tabular-nums"></span>
          </div>
          <h2 id="project-detail-title" class="page-title mt-1 text-[28px] leading-tight"></h2>
        </div>
        <button class="close-project-detail grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button>
      </div>
      <div id="project-detail-content" class="mt-5 space-y-5"></div>
    </section>
  </dialog>

  <dialog id="project-delete-dialog" closedby="closerequest" aria-labelledby="project-delete-title" class="manual-dialog w-[min(480px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <section class="space-y-4 p-6">
      <div class="flex items-start gap-3">
        <span class="material-symbols-outlined mt-0.5 text-[var(--status-danger-fg)]" aria-hidden="true">warning</span>
        <div>
          <h2 id="project-delete-title" class="text-[18px] font-semibold">Enviar proyecto a papelera</h2>
          <p id="project-delete-copy" class="mt-1 text-[13px] muted"></p>
        </div>
      </div>
      <div class="status-warn rounded-xl border border-[var(--vune-orange)]/25 p-3 text-[12px]">
        Retención de <strong>45 días</strong>: cualquier cronómetro activo en este proyecto se detendrá al confirmar. Podrás restaurarlo desde la pestaña <strong>Papelera (45 días)</strong> antes de que venza el plazo.
      </div>
      <p id="project-delete-error" class="min-h-4 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
      <div class="flex justify-end gap-2">
        <button id="cancel-project-delete" type="button" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" autofocus>Cancelar</button>
        <button id="confirm-project-delete" type="button" class="rounded-full bg-[var(--status-danger-fg)] px-4 py-2 text-[13px] font-medium text-white">Enviar a papelera</button>
      </div>
    </section>
  </dialog>

  <dialog id="project-hard-delete-dialog" closedby="closerequest" aria-labelledby="project-hard-delete-title" class="manual-dialog w-[min(480px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <section class="space-y-4 p-6">
      <div class="flex items-start gap-3">
        <span class="material-symbols-outlined mt-0.5 text-[var(--status-danger-fg)]" aria-hidden="true">delete_forever</span>
        <div>
          <h2 id="project-hard-delete-title" class="text-[18px] font-semibold">Eliminar proyecto definitivamente</h2>
          <p id="project-hard-delete-copy" class="mt-1 text-[13px] muted"></p>
        </div>
      </div>
      <p id="project-hard-delete-error" class="min-h-4 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
      <div class="flex justify-end gap-2">
        <button id="cancel-project-hard-delete" type="button" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" autofocus>Cancelar</button>
        <button id="confirm-project-hard-delete" type="button" class="rounded-full bg-[var(--status-danger-fg)] px-4 py-2 text-[13px] font-medium text-white">Eliminar para siempre</button>
      </div>
    </section>
  </dialog>`;
}

function renderDetailMarkup(project, stageList, profitability, { clients, tasks, entries, users, exchangeRate }) {
  const client = clients.find((item) => item.id === projectClientId(project));
  const owner = resolveUser(users, project.owner_id);
  const currency = project.currency || 'ARS';
  const metrics = computeProjectMetrics(project, tasks, entries);
  const limit = Number(project.time_limit_hours || 0);
  const effectiveHourly = profitability?.effective_hourly_rate
    ?? (project.billing_type === 'fixed' && metrics.totalHours
      ? Number(project.fixed_amount || 0) / metrics.totalHours
      : Number(project.hourly_rate || 0));
  const amount = profitability?.estimated_billable_amount
    ?? (project.billing_type === 'fixed'
      ? Number(project.fixed_amount || 0)
      : Number(project.hourly_rate || 0) * Number(profitability?.billable_hours ?? metrics.totalHours));
  const arsAmount = currency === 'USD' ? toArs(amount, currency, exchangeRate) : null;

  const directSecondsByTask = new Map();
  for (const entry of entries) {
    if (entry.project_id !== project.id || !entry.task_id) continue;
    directSecondsByTask.set(entry.task_id, (directSecondsByTask.get(entry.task_id) ?? 0) + entrySeconds(entry));
  }

  // Etapas madre en `tasks` (`is_stage = true`) + fallback de `project_stages` legacy si alguna aún no estuviera en `tasks`.
  const projectTasks = tasks
    .filter((t) => t.project_id === project.id)
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
  const motherStages = projectTasks.filter((t) => t.is_stage);
  for (const legacy of stageList || []) {
    const alreadyPresent = motherStages.some(
      (stage) => stage.stage_id === legacy.id || stage.name === legacy.name
    );
    if (!alreadyPresent) {
      motherStages.push({
        id: `stage:${legacy.id}`,
        project_id: project.id,
        stage_id: legacy.id,
        is_stage: true,
        parent_task_id: null,
        name: legacy.name,
        status: legacy.status === 'completed' ? 'done' : legacy.status === 'in_progress' ? 'in_progress' : 'todo',
        color_hex: legacy.color_hex || null,
        _legacyStage: true,
      });
    }
  }

  const projectTaskIds = new Set(projectTasks.map((t) => t.id));
  const detailChildrenByParent = new Map();
  for (const t of projectTasks) {
    if (!t.parent_task_id) continue;
    if (!detailChildrenByParent.has(t.parent_task_id)) detailChildrenByParent.set(t.parent_task_id, []);
    detailChildrenByParent.get(t.parent_task_id).push(t);
  }
  const stageIds = new Set(motherStages.map((s) => s.id));
  const standaloneTasks = projectTasks.filter(
    (t) => !t.is_stage && (!t.parent_task_id || (!stageIds.has(t.parent_task_id) && !projectTaskIds.has(t.parent_task_id)))
  );

  const stagesHtml = motherStages.map((stage) => {
    const subtasks = projectTasks.filter((t) => t.parent_task_id === stage.id);
    const directSecs = directSecondsByTask.get(stage.id) ?? 0;
    const subtasksSecs = subtasks.reduce((sum, sub) => sum + (directSecondsByTask.get(sub.id) ?? 0), 0);
    const totalStageSecs = directSecs + subtasksSecs;
    const stageColor = normalizeHex(stage.color_hex ?? '') || normalizeHex(project.color_hex ?? '') || '#9A9287';
    const stageStatusLabel = TASK_STATUS_LABELS[stage.status] || 'Por hacer';

    const subtasksRows = subtasks.map((sub) => {
      const subSecs = directSecondsByTask.get(sub.id) ?? 0;
      const done = sub.status === 'done' || sub.done === true;
      const subColor = normalizeHex(sub.color_hex ?? '') || stageColor;
      return `<li class="flex items-center justify-between gap-3 border-t border-[var(--border-default)] px-4 py-2.5 text-[12px]">
        <div class="flex min-w-0 items-center gap-2">
          <span class="h-2 w-2 shrink-0 rounded-full" style="background-color:${escapeHtml(subColor)}"></span>
          <button type="button" class="detail-open-task truncate text-left hover:underline ${done ? 'line-through muted' : ''}" data-task-id="${escapeHtml(sub.id)}">${escapeHtml(sub.name ?? sub.title ?? '')}</button>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <span class="${done ? 'status-ok' : 'status-info'} rounded-full px-2 py-0.5 text-[10px]">${escapeHtml(TASK_STATUS_LABELS[sub.status] || 'Por hacer')}</span>
          <span class="tabular-nums text-[11px] muted">${formatDurationHM(subSecs)} hs</span>
        </div>
      </li>`;
    }).join('') || '<li class="border-t border-[var(--border-default)] px-4 py-2.5 text-[11px] muted">Sin subtareas cargadas en esta etapa.</li>';

    const addSubtaskForm = stage._legacyStage
      ? ''
      : `<form class="detail-add-subtask flex flex-wrap items-center gap-2 border-t border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-2" data-stage-id="${escapeHtml(stage.id)}">
          <label class="sr-only" for="sub-input-${escapeHtml(stage.id)}">Nueva subtarea en ${escapeHtml(stage.name ?? stage.title)}</label>
          <input id="sub-input-${escapeHtml(stage.id)}" name="name" type="text" maxlength="160" placeholder="Agregar subtarea a esta etapa…" class="form-control !min-h-[34px] flex-1 bg-white text-[12px]" required />
          <button type="submit" class="rounded-full border border-[var(--border-default)] bg-white px-3 py-1 text-[11px] font-medium hover:bg-[var(--surface-hover)]">+ Subtarea</button>
        </form>`;

    return `<div class="relative overflow-hidden rounded-xl border border-[var(--border-default)] bg-white">
      <details open>
        <summary class="flex cursor-pointer list-none items-center justify-between gap-3 bg-[var(--vune-warm-white)] px-4 py-3 hover:bg-[var(--surface-hover)] ${stage._legacyStage ? '' : 'pr-20'}">
          <div class="flex min-w-0 items-center gap-2">
            <span class="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15" style="background-color:${escapeHtml(stageColor)}"></span>
            <strong class="truncate text-[13px] font-semibold">${escapeHtml(stage.name ?? stage.title ?? '')}</strong>
            <span class="rounded-full bg-white px-2 py-0.5 text-[10px] border border-[var(--border-default)]">${escapeHtml(stageStatusLabel)}</span>
          </div>
          <span class="tabular-nums shrink-0 text-[12px] font-semibold">${formatDurationHM(totalStageSecs)} hs</span>
        </summary>
        <ul>${subtasksRows}</ul>
        ${addSubtaskForm}
      </details>
      ${stage._legacyStage ? '' : `<button type="button" class="detail-open-task absolute right-4 top-3 rounded-full border border-[var(--border-default)] bg-white px-2.5 py-0.5 text-[10px] hover:bg-[var(--surface-hover)]" data-task-id="${escapeHtml(stage.id)}">Abrir</button>`}
    </div>`;
  }).join('') || '<p class="rounded-xl border border-dashed border-[var(--border-default)] p-4 text-[12px] muted">Todavía no hay etapas cargadas.</p>';

  const standaloneHtml = standaloneTasks.map((task) => {
    const subtasks = detailChildrenByParent.get(task.id) ?? [];
    const directSecs = directSecondsByTask.get(task.id) ?? 0;
    const subtasksSecs = subtasks.reduce((sum, sub) => sum + (directSecondsByTask.get(sub.id) ?? 0), 0);
    const taskSecs = directSecs + subtasksSecs;
    const done = task.status === 'done' || task.done === true;
    const subtasksMarkup = subtasks.length
      ? `<ul class="mt-2 space-y-1.5 border-l border-[var(--border-default)] pl-3">${subtasks.map((sub) => {
          const subSecs = directSecondsByTask.get(sub.id) ?? 0;
          const subDone = sub.status === 'done' || sub.done === true;
          return `<li class="flex items-center justify-between gap-3 text-[11px]">
            <button type="button" class="detail-open-task min-w-0 truncate text-left muted hover:text-[var(--text-primary)] hover:underline ${subDone ? 'line-through' : ''}" data-task-id="${escapeHtml(sub.id)}">${escapeHtml(sub.name ?? sub.title ?? '')}</button>
            <div class="flex shrink-0 items-center gap-2">
              <span class="tabular-nums muted">${formatDurationHM(subSecs)} hs</span>
              <span class="${subDone ? 'status-ok' : 'status-info'} rounded-full px-2 py-0.5 text-[10px]">${escapeHtml(TASK_STATUS_LABELS[sub.status] || 'Por hacer')}</span>
            </div>
          </li>`;
        }).join('')}</ul>`
      : '';
    return `<li class="border-t border-[var(--border-default)] first:border-t-0 py-2.5 text-[12px]">
      <div class="flex items-center justify-between gap-3">
        <button type="button" class="detail-open-task min-w-0 truncate text-left font-medium hover:underline ${done ? 'line-through muted' : ''}" data-task-id="${escapeHtml(task.id)}">${escapeHtml(task.name ?? task.title ?? '')}</button>
        <div class="flex shrink-0 items-center gap-2">
          <span class="tabular-nums text-[11px] muted">${formatDurationHM(taskSecs)} hs</span>
          <span class="${done ? 'status-ok' : 'status-info'} rounded-full px-2 py-0.5 text-[10px]">${escapeHtml(TASK_STATUS_LABELS[task.status] || 'Por hacer')}</span>
        </div>
      </div>
      ${subtasksMarkup}
    </li>`;
  }).join('') || '<li class="py-3 text-[12px] muted">Sin tareas sueltas fuera de etapas.</li>';

  return `
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-4">
      <div class="flex flex-wrap items-center gap-2 text-[12px]">
        <span class="rounded-full bg-white border border-[var(--border-default)] px-3 py-1">Cliente: <strong>${escapeHtml(client?.name ?? '—')}</strong></span>
        <span class="rounded-full bg-white border border-[var(--border-default)] px-3 py-1">Responsable: <strong>${escapeHtml(owner ? (owner.name || owner.full_name) : 'Sin asignar')}</strong></span>
        <span class="rounded-full bg-white border border-[var(--border-default)] px-3 py-1">${project.default_billable !== false ? 'Facturable por defecto' : 'No facturable por defecto'}</span>
        ${Number(project.usage_factor ?? 1) !== 1 ? `<span class="rounded-full bg-white border border-[var(--border-default)] px-3 py-1 tabular-nums">${escapeHtml(project.usage_factor_label || `Factor x${project.usage_factor}`)}</span>` : ''}
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="detail-edit-project rounded-full bg-[var(--action-primary-bg)] px-3.5 py-1.5 text-[11px] font-medium text-[var(--action-primary-fg)]" data-project-id="${escapeHtml(project.id)}">Editar proyecto</button>
        <button type="button" class="detail-delete-project rounded-full border border-[var(--border-default)] bg-white px-3.5 py-1.5 text-[11px] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" data-project-id="${escapeHtml(project.id)}">Enviar a papelera</button>
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-3">
      <article class="rounded-xl bg-[var(--bg-app)] p-4">
        <span class="text-[11px] muted">Tiempo consumido</span>
        <p class="mt-1 tabular-nums text-[14px] font-semibold">${formatDurationHM(metrics.totalSeconds)} hs${limit ? ` / ${limit.toFixed(1)} hs` : ''}</p>
      </article>
      <article class="rounded-xl bg-[var(--bg-app)] p-4">
        <span class="text-[11px] muted">Valor efectivo por hora</span>
        <p class="mt-1 tabular-nums text-[14px] font-semibold">${effectiveHourly ? `${formatMoney(effectiveHourly, currency)} / h` : '—'}</p>
      </article>
      <article class="rounded-xl bg-[var(--bg-app)] p-4">
        <span class="text-[11px] muted">Importe estimado a facturar</span>
        <p class="mt-1 tabular-nums text-[14px] font-semibold">${formatMoney(amount, currency)}</p>
        ${currency === 'USD' ? `<small class="block text-[10px] tabular-nums muted">${arsAmount != null ? `≈ ${formatMoney(arsAmount, 'ARS')}` : 'Configurá tipo de cambio U$D→ARS'}</small>` : ''}
      </article>
    </div>

    <section class="space-y-3" aria-label="Etapas y subtareas del proyecto">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-[14px] font-semibold">Etapas (tareas madre) y subtareas</h3>
        <span class="tabular-nums text-[12px] muted">Total proyecto: ${formatDurationHM(metrics.totalSeconds)} hs</span>
      </div>
      <form id="detail-add-stage-form" class="flex flex-wrap gap-2">
        <label class="sr-only" for="detail-new-stage-name">Nombre de nueva etapa</label>
        <input id="detail-new-stage-name" name="name" type="text" maxlength="160" placeholder="Nombre de nueva etapa…" class="form-control !min-h-[36px] flex-1 text-[12px]" required />
        <button type="submit" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-1.5 text-[12px] font-medium text-[var(--action-primary-fg)]">+ Etapa</button>
      </form>
      <p id="detail-stage-error" class="min-h-4 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
      <div class="space-y-2.5">${stagesHtml}</div>
    </section>

    <section aria-label="Tareas principales sin etapa">
      <h3 class="mb-2 text-[14px] font-semibold">Otras tareas del proyecto</h3>
      <ul class="rounded-xl border border-[var(--border-default)] bg-white px-4">${standaloneHtml}</ul>
    </section>`;
}

function renderActiveListSection({ visible = [], clients = [], tasks = [], timeEntries = [], users = [], selectedClient = 'all' }) {
  return `<section class="panel !p-0 overflow-hidden" aria-label="Listado de proyectos">
    <div class="space-y-4 px-5 py-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-[16px] font-semibold">Todos los proyectos</h2>
          <p class="mt-1 text-[11px] tabular-nums muted">${visible.length} registros</p>
        </div>
        <label class="text-[12px] muted">Cliente
          <select id="project-client-filter" class="form-control ml-2">
            <option value="all">Todos</option>
            ${clients.map((client) => `<option value="${escapeHtml(client.id)}" ${client.id === selectedClient ? 'selected' : ''}>${escapeHtml(client.name)}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="grid gap-2 sm:grid-cols-4">
        <input id="project-search" class="form-control sm:col-span-2" type="search" placeholder="Buscar proyecto, sigla o cliente" aria-label="Buscar proyectos" />
        <select id="project-status-filter" class="form-control" aria-label="Filtrar por estado">
          <option value="all">Todos los estados</option>
          <option value="active">Activo</option>
          <option value="paused">Pausado</option>
          <option value="completed">Completado</option>
          <option value="archived">Archivado</option>
        </select>
        <select id="project-billing-filter" class="form-control" aria-label="Filtrar por modalidad">
          <option value="all">Todas las modalidades</option>
          <option value="hourly">Valor hora</option>
          <option value="fixed">Valor fijo</option>
        </select>
      </div>
    </div>
    <div tabindex="0" role="region" aria-label="Tabla de proyectos" data-preserve-scroll="projects-active-table" class="overflow-x-auto">
      <table class="w-full min-w-[1140px] border-collapse text-left">
        <thead class="bg-[var(--table-head)]">
          <tr class="text-[10px] uppercase tracking-wide muted">
            <th class="px-5 py-3" scope="col">Proyecto</th>
            <th class="px-4 py-3" scope="col">Cliente</th>
            <th class="px-4 py-3" scope="col">Modalidad / importe</th>
            <th class="px-4 py-3" scope="col">Tareas</th>
            <th class="px-4 py-3" scope="col">Avance</th>
            <th class="px-4 py-3" scope="col">Horas consumidas</th>
            <th class="px-4 py-3" scope="col">Estado</th>
            <th class="px-4 py-3 text-right" scope="col">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${visible.map((project) => projectRow(project, { clients, tasks, timeEntries, users })).join('') || '<tr><td colspan="8" class="px-5 py-14 text-center text-[13px] muted">Todavía no hay proyectos para mostrar.</td></tr>'}
        </tbody>
      </table>
    </div>
  </section>`;
}

export function renderProyectos({
  projects = [],
  trashedProjects = [],
  clients = [],
  tasks = [],
  timeEntries = [],
  users = [],
  selectedClient = 'all',
  templates = [],
  activeTab = 'active',
  ganttDate = new Date(),
  ganttProjectFilter = 'all',
  collapsedStages = new Set(),
  userRole = 'designer',
  exchangeRate = null,
  timezone = DEFAULT_TIMEZONE,
} = {}) {
  const currentTab = normalizeTab(activeTab);
  const visible = projects.filter(
    (project) => selectedClient === 'all' || projectClientId(project) === selectedClient
  );
  const activeCount = visible.filter((project) => projectStatus(project) === 'active').length;
  const completedCount = visible.filter((project) => projectStatus(project) === 'completed').length;
  const totalSeconds = visible.reduce(
    (total, project) => total + computeProjectMetrics(project, tasks, timeEntries).totalSeconds,
    0
  );
  const overLimit = visible.filter(
    (project) => computeProjectMetrics(project, tasks, timeEntries).variance > 0
  ).length;

  const tabsHtml = `<div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="Vistas de proyectos">
    <button type="button" role="tab" aria-selected="${currentTab === 'active'}" data-projects-tab="active" class="projects-tab-btn rounded-full px-4 py-1.5 text-[12px] transition-colors ${currentTab === 'active' ? 'bg-[var(--vune-ink)] text-[var(--vune-cream)] font-medium' : 'border border-[var(--border-default)] bg-white muted hover:bg-[var(--surface-hover)]'}">Activos (${visible.length})</button>
    <button type="button" role="tab" aria-selected="${currentTab === 'gantt'}" data-projects-tab="gantt" class="projects-tab-btn rounded-full px-4 py-1.5 text-[12px] transition-colors ${currentTab === 'gantt' ? 'bg-[var(--vune-ink)] text-[var(--vune-cream)] font-medium' : 'border border-[var(--border-default)] bg-white muted hover:bg-[var(--surface-hover)]'}">Gantt visual</button>
    <button type="button" role="tab" aria-selected="${currentTab === 'trash'}" data-projects-tab="trash" class="projects-tab-btn rounded-full px-4 py-1.5 text-[12px] transition-colors ${currentTab === 'trash' ? 'bg-[var(--vune-ink)] text-[var(--vune-cream)] font-medium' : 'border border-[var(--border-default)] bg-white muted hover:bg-[var(--surface-hover)]'}">Papelera (45 días)${trashedProjects.length ? ` (${trashedProjects.length})` : ''}</button>
  </div>`;

  let bodySection = '';
  if (currentTab === 'trash') {
    bodySection = `<div id="projects-tab-panel">${renderTrashTab(trashedProjects, { clients, selectedClient, userRole, timezone })}</div>`;
  } else if (currentTab === 'gantt') {
    bodySection = `<div id="projects-tab-panel">${renderGanttTab({ projects, clients, tasks, timeEntries, selectedClient, ganttDate, ganttProjectFilter, collapsedStages, timezone })}</div>`;
  } else {
    bodySection = `<div id="projects-tab-panel">${renderActiveListSection({ visible, clients, tasks, timeEntries, users, selectedClient })}</div>`;
  }

  return `<header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="mb-1 text-[11px] muted">Gestión del estudio</p>
        <h1 class="page-title text-[36px] leading-tight">Proyectos</h1>
      </div>
      <button id="open-project-dialog" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)]">+ Nuevo proyecto</button>
    </header>

    ${tabsHtml}

    <section class="grid gap-4 md:grid-cols-3" aria-label="Indicadores de proyectos">
      <article class="panel">
        <span class="text-[12px] muted">Proyectos activos / completados</span>
        <p class="mt-2 text-[24px] tabular-nums">${activeCount} <small class="text-[13px] muted">/ ${completedCount}</small></p>
      </article>
      <article class="panel">
        <span class="text-[12px] muted">Horas consumidas</span>
        <p class="mt-2 text-[24px] tabular-nums">${formatDurationHM(totalSeconds)} hs</p>
      </article>
      <article class="panel">
        <span class="text-[12px] muted">Proyectos sobre su límite</span>
        <p class="mt-2 text-[24px] tabular-nums">${overLimit}</p>
      </article>
    </section>

    ${bodySection}
    ${renderProjectDialog(clients, templates, users)}`;
}

export function bindProyectos({
  projects = [],
  trashedProjects = [],
  clients = [],
  tasks = [],
  timeEntries = [],
  users = [],
  templates = [],
  selectedClient = 'all',
  activeTab = 'active',
  ganttDate: initialGanttDate = new Date(),
  ganttProjectFilter: initialGanttProjectFilter = 'all',
  collapsedStages: initialCollapsedStages = new Set(),
  userRole = 'designer',
  exchangeRate = null,
  timezone = DEFAULT_TIMEZONE,
  onTabChange = null,
  onClientChange = () => {},
  onGanttStateChange = () => {},
  onCreateProject = async () => {},
  onUpdateProject = async () => {},
  onSoftDeleteProject = async () => {},
  onRestoreProject = async () => {},
  onPurgeExpiredProjects = async () => {},
  onHardDeleteProject = async () => {},
  onProjectDetail = async () => ({ stages: [], profitability: null }),
  onOpenTask = () => {},
  onCreateStageOrSubtask = async () => {},
  onRateSuggestions = async () => [],
} = {}) {
  let localTasks = [...tasks];
  let currentTab = normalizeTab(activeTab);
  let ganttDate = initialGanttDate instanceof Date && !Number.isNaN(initialGanttDate.getTime())
    ? new Date(initialGanttDate.getTime())
    : new Date();
  let ganttProjectFilter = initialGanttProjectFilter || 'all';
  const collapsedStages = initialCollapsedStages instanceof Set
    ? new Set(initialCollapsedStages)
    : new Set(initialCollapsedStages || []);

  const dialog = document.querySelector('#project-dialog');
  const detailDialog = document.querySelector('#project-detail-dialog');
  const deleteDialog = document.querySelector('#project-delete-dialog');
  const hardDeleteDialog = document.querySelector('#project-hard-delete-dialog');

  [detailDialog].forEach(attachLightDismiss);

  const form = document.querySelector('#project-form');
  const projectColorPicker = bindColorPicker(document.querySelector('#project-color-picker-wrap'));
  const hourlyField = form?.querySelector('.hourly-field');
  const fixedField = form?.querySelector('.fixed-field');
  const hourlyInput = form?.elements?.hourly_rate;
  const fixedInput = form?.elements?.fixed_amount;
  const templateWrap = document.querySelector('#project-template-wrap');
  const statusWrap = document.querySelector('#project-status-wrap');

  const syncBillingFields = (billingType) => {
    const isFixed = billingType === 'fixed';
    hourlyField?.classList.toggle('hidden', isFixed);
    fixedField?.classList.toggle('hidden', !isFixed);
    if (hourlyInput) hourlyInput.required = !isFixed;
    if (fixedInput) fixedInput.required = isFixed;
  };

  function openProjectForm(project = null) {
    if (!form || !dialog) return;
    form.reset();
    document.querySelector('#project-form-error').textContent = '';
    document.querySelector('#rate-suggestions').innerHTML = '';

    const isEdit = Boolean(project);
    form.dataset.projectId = project?.id ?? '';
    document.querySelector('#project-form-eyebrow').textContent = isEdit ? 'Edición de proyecto' : 'Alta de proyecto';
    document.querySelector('#project-form-title').textContent = isEdit ? 'Editar proyecto' : 'Nuevo proyecto';
    document.querySelector('#save-project-btn').textContent = isEdit ? 'Guardar cambios' : 'Crear proyecto';

    templateWrap?.classList.toggle('hidden', isEdit);
    statusWrap?.classList.toggle('hidden', !isEdit);

    if (isEdit) {
      form.elements.client_id.value = projectClientId(project);
      form.elements.owner_id.value = project.owner_id ?? '';
      form.elements.name.value = projectName(project);
      form.elements.abbreviation.value = project.abbreviation ?? '';
      form.elements.abbreviation.dataset.edited = project.abbreviation ? 'true' : '';
      const billingType = project.billing_type === 'fixed' ? 'fixed' : 'hourly';
      form.querySelectorAll('[name="billing_type"]').forEach((r) => {
        r.checked = r.value === billingType;
      });
      syncBillingFields(billingType);
      form.elements.currency.value = project.currency === 'USD' ? 'USD' : 'ARS';
      form.elements.hourly_rate.value = project.hourly_rate ?? '';
      form.elements.fixed_amount.value = project.fixed_amount ?? '';
      form.elements.time_limit_hours.value = project.time_limit_hours ?? '';
      form.elements.usage_factor.value = project.usage_factor ?? 1;
      form.elements.usage_factor_label.value = project.usage_factor_label ?? '';
      form.elements.usage_factor_label.dataset.edited = project.usage_factor_label ? 'true' : '';
      form.elements.status.value = projectStatus(project);
      form.elements.default_billable.checked = project.default_billable !== false;
      projectColorPicker.setValue(project.color_hex ?? '');
    } else {
      if (form.elements.template_id) form.elements.template_id.value = '';
      form.elements.client_id.value = selectedClient !== 'all' ? selectedClient : '';
      if (form.elements.owner_id) form.elements.owner_id.value = '';
      if (form.elements.name) form.elements.name.value = '';
      form.elements.abbreviation.value = '';
      form.elements.abbreviation.dataset.edited = '';
      form.querySelectorAll('[name="billing_type"]').forEach((r) => {
        r.checked = r.value === 'hourly';
      });
      form.elements.currency.value = 'ARS';
      if (form.elements.hourly_rate) form.elements.hourly_rate.value = '';
      if (form.elements.fixed_amount) form.elements.fixed_amount.value = '';
      if (form.elements.time_limit_hours) form.elements.time_limit_hours.value = '';
      form.elements.usage_factor.value = 1;
      form.elements.usage_factor_label.value = '';
      form.elements.usage_factor_label.dataset.edited = '';
      form.elements.default_billable.checked = true;
      form.elements.status.value = 'active';
      projectColorPicker.setValue('');
      syncBillingFields('hourly');
    }

    dialog.showModal();
    form.elements.name?.focus();
  }

  let pendingSoftDeleteProject = null;
  function openSoftDeleteDialog(project) {
    if (!project || !deleteDialog) return;
    pendingSoftDeleteProject = project;
    document.querySelector('#project-delete-error').textContent = '';
    document.querySelector('#project-delete-copy').textContent = `¿Confirmás enviar "${projectName(project)}" a la papelera?`;
    deleteDialog.showModal();
  }

  let pendingHardDeleteProject = null;
  function openHardDeleteDialog(project) {
    if (!project || !hardDeleteDialog) return;
    pendingHardDeleteProject = project;
    document.querySelector('#project-hard-delete-error').textContent = '';
    document.querySelector('#project-hard-delete-copy').textContent = `¿Confirmás eliminar definitivamente "${projectName(project)}"? Se perderán sus tareas y registros asociados de forma irreversible.`;
    hardDeleteDialog.showModal();
  }

  async function openProjectDetail(project) {
    if (!project || !detailDialog) return;
    document.querySelector('#project-detail-title').textContent = projectName(project);
    document.querySelector('#project-detail-abbr').textContent = project.abbreviation?.trim() || 'Sin sigla';
    const target = document.querySelector('#project-detail-content');
    target.innerHTML = '<p class="text-[12px] muted">Cargando ficha…</p>';
    detailDialog.showModal();

    try {
      const detail = await onProjectDetail(project.id);
      const renderAndWireDetail = () => {
        target.innerHTML = renderDetailMarkup(project, detail?.stages ?? [], detail?.profitability, {
          clients,
          tasks: localTasks,
          entries: timeEntries,
          users,
          exchangeRate,
        });

        target.querySelector('.detail-edit-project')?.addEventListener('click', () => {
          detailDialog.close();
          openProjectForm(project);
        });
        target.querySelector('.detail-delete-project')?.addEventListener('click', () => {
          openSoftDeleteDialog(project);
        });
        target.querySelectorAll('.detail-open-task').forEach((btn) => {
          btn.addEventListener('click', () => {
            const task = localTasks.find((t) => t.id === btn.dataset.taskId);
            if (task) {
              detailDialog.close();
              onOpenTask(task);
            }
          });
        });

        const stageError = target.querySelector('#detail-stage-error');
        target.querySelector('#detail-add-stage-form')?.addEventListener('submit', async (event) => {
          event.preventDefault();
          const stageForm = event.currentTarget;
          const name = stageForm.elements.name.value.trim();
          if (!name) return;
          const submitBtn = stageForm.querySelector('[type="submit"]');
          submitBtn.disabled = true;
          if (stageError) stageError.textContent = '';
          try {
            const created = await onCreateStageOrSubtask({
              project_id: project.id,
              is_stage: true,
              parent_task_id: null,
              name,
              is_billable: project.default_billable !== false,
              color_hex: project.color_hex || null,
              status: 'todo',
            });
            if (created && created.id && !localTasks.some((t) => t.id === created.id)) {
              localTasks = [...localTasks, created];
            }
            if (target.isConnected) renderAndWireDetail();
          } catch (err) {
            if (stageError) stageError.textContent = localizeError(err, 'No se pudo crear la etapa.');
          } finally {
            submitBtn.disabled = false;
          }
        });

        target.querySelectorAll('.detail-add-subtask').forEach((subForm) => {
          subForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const stageId = subForm.dataset.stageId;
            const stageTask = localTasks.find((t) => t.id === stageId);
            const name = subForm.elements.name.value.trim();
            if (!name || !stageId) return;
            const submitBtn = subForm.querySelector('[type="submit"]');
            submitBtn.disabled = true;
            if (stageError) stageError.textContent = '';
            try {
              const created = await onCreateStageOrSubtask({
                project_id: project.id,
                is_stage: false,
                parent_task_id: stageId,
                name,
                is_billable: project.default_billable !== false,
                color_hex: stageTask?.color_hex || project.color_hex || null,
                status: 'todo',
              });
              if (created && created.id && !localTasks.some((t) => t.id === created.id)) {
                localTasks = [...localTasks, created];
              }
              if (target.isConnected) renderAndWireDetail();
            } catch (err) {
              if (stageError) stageError.textContent = localizeError(err, 'No se pudo crear la subtarea.');
            } finally {
              submitBtn.disabled = false;
            }
          });
        });
      };

      renderAndWireDetail();
    } catch (error) {
      target.innerHTML = `<p class="text-[12px] text-[var(--status-danger-fg)]">${escapeHtml(localizeError(error, 'No se pudo cargar la ficha.'))}</p>`;
    }
  }

  function wireActiveListEvents() {
    document.querySelector('#project-client-filter')?.addEventListener('change', (event) => onClientChange(event.target.value));
    const applyFilters = () => {
      const text = (document.querySelector('#project-search')?.value || '').trim().toLocaleLowerCase();
      const status = document.querySelector('#project-status-filter')?.value || 'all';
      const billing = document.querySelector('#project-billing-filter')?.value || 'all';
      document.querySelectorAll('[data-project-row]').forEach((row) => {
        const visible =
          (!text || (row.dataset.search || '').includes(text))
          && (status === 'all' || row.dataset.status === status)
          && (billing === 'all' || row.dataset.billing === billing);
        row.classList.toggle('hidden', !visible);
      });
    };
    ['#project-search', '#project-status-filter', '#project-billing-filter'].forEach((selector) => {
      document.querySelector(selector)?.addEventListener('input', applyFilters);
    });

    document.querySelectorAll('.project-detail-button').forEach((button) => {
      button.addEventListener('click', () => {
        const project = projects.find((item) => item.id === button.dataset.projectId);
        if (project) openProjectDetail(project);
      });
    });
    document.querySelectorAll('.project-edit-button').forEach((button) => {
      button.addEventListener('click', () => {
        const project = projects.find((item) => item.id === button.dataset.projectId);
        if (project) openProjectForm(project);
      });
    });
    document.querySelectorAll('.project-delete-button').forEach((button) => {
      button.addEventListener('click', () => {
        const project = projects.find((item) => item.id === button.dataset.projectId);
        if (project) openSoftDeleteDialog(project);
      });
    });
  }

  function wireTrashEvents() {
    document.querySelectorAll('.restore-project-btn').forEach((button) => {
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await onRestoreProject(button.dataset.projectId);
        } finally {
          button.disabled = false;
        }
      });
    });

    document.querySelectorAll('.hard-delete-project-btn').forEach((button) => {
      if (userRole === 'admin') {
        button.disabled = false;
        button.removeAttribute('title');
      }
      button.addEventListener('click', () => {
        const project = trashedProjects.find((item) => item.id === button.dataset.projectId);
        if (project) openHardDeleteDialog(project);
      });
    });

    document.querySelector('#purge-expired-projects-btn')?.addEventListener('click', async (event) => {
      const btn = event.currentTarget;
      btn.disabled = true;
      try {
        await onPurgeExpiredProjects();
      } finally {
        btn.disabled = false;
      }
    });
  }

  function renderAndWireGanttInline() {
    const host = document.querySelector('#projects-tab-panel');
    if (!host) return;
    host.innerHTML = renderGanttTab({
      projects,
      clients,
      tasks: localTasks,
      timeEntries,
      selectedClient,
      ganttDate,
      ganttProjectFilter,
      collapsedStages,
      timezone,
    });
    wireGanttEvents();
  }

  function notifyGanttStateChange() {
    onGanttStateChange({
      ganttDate,
      ganttProjectFilter,
      collapsedStages: new Set(collapsedStages),
    });
  }

  function wireGanttEvents() {
    document.querySelector('#gantt-project-filter')?.addEventListener('change', (event) => {
      ganttProjectFilter = event.target.value;
      notifyGanttStateChange();
      renderAndWireGanttInline();
    });
    document.querySelector('#gantt-prev-month')?.addEventListener('click', () => {
      ganttDate = new Date(ganttDate.getFullYear(), ganttDate.getMonth() - 1, 1);
      notifyGanttStateChange();
      renderAndWireGanttInline();
    });
    document.querySelector('#gantt-today-month')?.addEventListener('click', () => {
      ganttDate = new Date();
      notifyGanttStateChange();
      renderAndWireGanttInline();
    });
    document.querySelector('#gantt-next-month')?.addEventListener('click', () => {
      ganttDate = new Date(ganttDate.getFullYear(), ganttDate.getMonth() + 1, 1);
      notifyGanttStateChange();
      renderAndWireGanttInline();
    });
    document.querySelectorAll('.gantt-stage-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stageId = btn.dataset.stageId;
        if (collapsedStages.has(stageId)) collapsedStages.delete(stageId);
        else collapsedStages.add(stageId);
        notifyGanttStateChange();
        renderAndWireGanttInline();
      });
    });
    document.querySelectorAll('.gantt-task-trigger').forEach((btn) => {
      btn.addEventListener('click', () => {
        const task = localTasks.find((t) => t.id === btn.dataset.taskId);
        if (task) onOpenTask(task);
      });
    });
    document.querySelectorAll('#projects-tab-panel .project-detail-button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const project = projects.find((p) => p.id === btn.dataset.projectId);
        if (project) openProjectDetail(project);
      });
    });
  }

  document.querySelector('#open-project-dialog')?.addEventListener('click', () => openProjectForm(null));
  document.querySelectorAll('.close-project-dialog').forEach((btn) => btn.addEventListener('click', () => dialog?.close()));
  document.querySelectorAll('.close-project-detail').forEach((btn) => btn.addEventListener('click', () => detailDialog?.close()));

  document.querySelector('#cancel-project-delete')?.addEventListener('click', () => {
    pendingSoftDeleteProject = null;
    deleteDialog?.close();
  });
  document.querySelector('#confirm-project-delete')?.addEventListener('click', async () => {
    if (!pendingSoftDeleteProject) return;
    const btn = document.querySelector('#confirm-project-delete');
    const errEl = document.querySelector('#project-delete-error');
    btn.disabled = true;
    errEl.textContent = '';
    try {
      await onSoftDeleteProject(pendingSoftDeleteProject.id);
      pendingSoftDeleteProject = null;
      deleteDialog?.close();
      detailDialog?.close();
    } catch (reason) {
      errEl.textContent = localizeError(reason, 'No se pudo enviar el proyecto a la papelera.');
    } finally {
      btn.disabled = false;
    }
  });

  document.querySelector('#cancel-project-hard-delete')?.addEventListener('click', () => {
    pendingHardDeleteProject = null;
    hardDeleteDialog?.close();
  });
  document.querySelector('#confirm-project-hard-delete')?.addEventListener('click', async () => {
    if (!pendingHardDeleteProject) return;
    const btn = document.querySelector('#confirm-project-hard-delete');
    const errEl = document.querySelector('#project-hard-delete-error');
    btn.disabled = true;
    errEl.textContent = '';
    try {
      await onHardDeleteProject(pendingHardDeleteProject.id);
      pendingHardDeleteProject = null;
      hardDeleteDialog?.close();
    } catch (reason) {
      errEl.textContent = localizeError(reason, 'No se pudo eliminar definitivamente el proyecto.');
    } finally {
      btn.disabled = false;
    }
  });

  document.querySelectorAll('.projects-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = normalizeTab(btn.dataset.projectsTab);
      if (typeof onTabChange === 'function') {
        onTabChange(nextTab);
        return;
      }
      currentTab = nextTab;
      document.querySelectorAll('.projects-tab-btn').forEach((other) => {
        const active = other === btn;
        other.setAttribute('aria-selected', String(active));
        other.className = `projects-tab-btn rounded-full px-4 py-1.5 text-[12px] transition-colors ${active ? 'bg-[var(--vune-ink)] text-[var(--vune-cream)] font-medium' : 'border border-[var(--border-default)] bg-white muted hover:bg-[var(--surface-hover)]'}`;
      });
      if (nextTab === 'gantt') {
        renderAndWireGanttInline();
      } else if (nextTab === 'trash') {
        const host = document.querySelector('#projects-tab-panel');
        if (host) {
          host.innerHTML = renderTrashTab(trashedProjects, { clients, selectedClient, userRole, timezone });
          wireTrashEvents();
        }
      } else {
        const host = document.querySelector('#projects-tab-panel');
        if (host) {
          const visible = projects.filter(
            (project) => selectedClient === 'all' || projectClientId(project) === selectedClient
          );
          host.innerHTML = renderActiveListSection({ visible, clients, tasks: localTasks, timeEntries, users, selectedClient });
          wireActiveListEvents();
        }
      }
    });
  });

  form?.querySelectorAll('[name="billing_type"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) syncBillingFields(radio.value);
    });
  });

  form?.querySelectorAll('.usage-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!form.elements.usage_factor) return;
      form.elements.usage_factor.value = btn.dataset.factor;
      if (form.elements.usage_factor_label && !form.elements.usage_factor_label.dataset.edited) {
        form.elements.usage_factor_label.value = btn.dataset.label || '';
      }
    });
  });
  form?.elements?.usage_factor_label?.addEventListener('input', () => {
    form.elements.usage_factor_label.dataset.edited = form.elements.usage_factor_label.value.trim() ? 'true' : '';
  });

  form?.elements?.template_id?.addEventListener('change', () => {
    const templateId = form.elements.template_id.value;
    const template = templates.find((item) => item.id === templateId);
    if (!template) return;

    const billingType = template.billing_type === 'hourly' ? 'hourly' : 'fixed';
    form.querySelectorAll('[name="billing_type"]').forEach((radio) => {
      radio.checked = radio.value === billingType;
    });
    syncBillingFields(billingType);

    form.elements.currency.value = template.currency === 'USD' ? 'USD' : 'ARS';
    form.elements.default_billable.checked = template.default_billable !== false;

    if (billingType === 'fixed') {
      form.elements.fixed_amount.value = template.fixed_amount ?? '';
      form.elements.hourly_rate.value = '';
    } else {
      form.elements.hourly_rate.value = template.hourly_rate ?? '';
      form.elements.fixed_amount.value = '';
    }
  });

  form?.elements?.name?.addEventListener('input', () => {
    if (!form.elements.abbreviation.dataset.edited) {
      form.elements.abbreviation.value = form.elements.name.value
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase();
    }
  });
  form?.elements?.abbreviation?.addEventListener('input', () => {
    form.elements.abbreviation.dataset.edited = form.elements.abbreviation.value.trim() ? 'true' : '';
  });

  form?.elements?.client_id?.addEventListener('change', async () => {
    const suggestions = document.querySelector('#rate-suggestions');
    if (!suggestions || !form.elements.client_id.value) {
      if (suggestions) suggestions.innerHTML = '';
      return;
    }
    suggestions.innerHTML = 'Buscando tarifas anteriores…';
    try {
      const rates = await onRateSuggestions(form.elements.client_id.value);
      suggestions.innerHTML = rates.length
        ? rates
            .slice(0, 4)
            .map(
              (item) =>
                `<button class="rate-suggestion rounded-full border border-[var(--border-default)] px-2.5 py-1 tabular-nums hover:bg-[var(--surface-hover)]" data-rate="${Number(item.hourly_rate)}" data-currency="${escapeHtml(item.currency || 'ARS')}" type="button">${formatMoney(item.hourly_rate, item.currency || 'ARS')} / h</button>`
            )
            .join('')
        : '<span class="muted">Sin referencias previas para este cliente.</span>';
      suggestions.querySelectorAll('.rate-suggestion').forEach((button) => {
        button.addEventListener('click', () => {
          hourlyInput.value = button.dataset.rate;
          if (button.dataset.currency) form.elements.currency.value = button.dataset.currency === 'USD' ? 'USD' : 'ARS';
        });
      });
    } catch (error) {
      suggestions.textContent = localizeError(error, 'No se pudo consultar la tarifa histórica.');
    }
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = new FormData(form);
    const button = form.querySelector('[type="submit"]');
    const error = document.querySelector('#project-form-error');
    const billingType = String(values.get('billing_type') || 'hourly');
    const usageFactor = Number(values.get('usage_factor') || 1);

    if (!Number.isFinite(usageFactor) || usageFactor <= 0) {
      error.textContent = 'El factor de uso debe ser mayor a 0.';
      form.elements.usage_factor?.focus();
      return;
    }

    const template = templates.find((item) => item.id === values.get('template_id'));
    const templateStages = template ? normalizeTemplateStages(template.default_stages) : [];
    const input = {
      client_id: String(values.get('client_id') || ''),
      owner_id: String(values.get('owner_id') || '').trim() || null,
      name: String(values.get('name') || '').trim(),
      abbreviation: String(values.get('abbreviation') || '').trim().toUpperCase(),
      billing_type: billingType,
      currency: String(values.get('currency') || 'ARS') === 'USD' ? 'USD' : 'ARS',
      hourly_rate: billingType === 'hourly' && values.get('hourly_rate') !== '' ? Number(values.get('hourly_rate')) : null,
      fixed_amount: billingType === 'fixed' && values.get('fixed_amount') !== '' ? Number(values.get('fixed_amount')) : null,
      time_limit_hours: values.get('time_limit_hours') ? Number(values.get('time_limit_hours')) : null,
      default_billable: Boolean(form.elements.default_billable?.checked),
      usage_factor: usageFactor,
      usage_factor_label: String(values.get('usage_factor_label') || '').trim() || null,
      color_hex: projectColorPicker.getValue(),
    };

    const editingProjectId = form.dataset.projectId;
    if (editingProjectId) {
      input.status = String(values.get('status') || 'active');
    } else {
      input.template_id = template?.id ?? null;
      input.template_stages = templateStages;
      input.initial_stages = templateStages.map((stage) => stage.name);
    }

    button.disabled = true;
    error.textContent = '';
    try {
      if (editingProjectId) {
        await onUpdateProject(editingProjectId, input);
      } else {
        await onCreateProject(input);
      }
      form.reset();
      syncBillingFields('hourly');
      dialog?.close();
    } catch (reason) {
      error.textContent = localizeError(reason, editingProjectId ? 'No se pudo actualizar el proyecto.' : 'No se pudo crear el proyecto.');
    } finally {
      button.disabled = false;
    }
  });

  if (currentTab === 'trash') wireTrashEvents();
  else if (currentTab === 'gantt') wireGanttEvents();
  else wireActiveListEvents();
}
