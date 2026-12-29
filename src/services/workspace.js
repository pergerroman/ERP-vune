import { replaceRuntimeData } from '../data/mock-data.js';
import { requireSupabase } from '../lib/supabase.js';
import { normalizeHex } from '../utils/colors.js';
import { DEFAULT_TIMEZONE, formatDurationHM, localDateKey, parseLocalDate } from '../utils/formatters.js';
import { listInternalProfiles } from './auth.js';
import { listClients, listProspects } from './clients.js';
import { workspaceEvents } from './events.js';
import { listNotifications } from './notifications.js';
import { listProjects, listProjectStages, listProjectTemplates, listTrashedProjects, normalizeTemplateStages } from './projects.js';
import { getExchangeRate } from './settings.js';
import { listTasks } from './tasks.js';
import { listTimeEntries } from './timeEntries.js';

function mergeLegacyStagesIntoTasks(rawTasks, rawStages) {
  const merged = rawTasks.map((task) => ({ ...task }));
  if (!Array.isArray(rawStages) || !rawStages.length) return merged;

  const stageIdToMotherId = new Map();
  for (const task of merged) {
    if (task.is_stage && task.stage_id) {
      stageIdToMotherId.set(task.stage_id, task.id);
    }
  }

  for (const stage of rawStages) {
    const existing = merged.find(
      (task) => task.project_id === stage.project_id
        && task.is_stage
        && (task.stage_id === stage.id || task.name === stage.name)
    );
    if (existing) {
      stageIdToMotherId.set(stage.id, existing.id);
      continue;
    }

    const virtualId = `stage:${stage.id}`;
    stageIdToMotherId.set(stage.id, virtualId);
    merged.push({
      id: virtualId,
      task_code: null,
      project_id: stage.project_id,
      stage_id: stage.id,
      parent_task_id: null,
      is_stage: true,
      sort_order: stage.position ?? 0,
      color_hex: stage.color_hex ?? null,
      assignee_id: null,
      name: stage.name,
      start_date: null,
      due_date: null,
      is_billable: true,
      tag: 'Etapa',
      status: stage.status === 'completed' ? 'done' : stage.status === 'in_progress' ? 'in_progress' : 'todo',
      dependency_type: 'none',
      dependency_note: null,
      links: [],
      description: null,
      created_at: stage.created_at ?? null,
      _legacyStage: true,
    });
  }

  for (const task of merged) {
    if (!task.is_stage && !task.parent_task_id && task.stage_id && stageIdToMotherId.has(task.stage_id)) {
      task.parent_task_id = stageIdToMotherId.get(task.stage_id);
    }
  }

  return merged;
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

function mapUser(profile) {
  const name = profile.full_name || profile.name || 'Equipo';
  const initials = profile.avatar_initials || profile.initials || name.slice(0, 2).toUpperCase();
  return {
    id: profile.id,
    name,
    initials,
    role: profile.role,
    avatar_url: profile.avatar_url || null,
    background_color_id: profile.background_color_id ?? null,
  };
}

function mapTask(task, projects, directSecondsByTask, childrenByParent) {
  const project = projects.find((item) => item.id === task.project_id) ?? task.project ?? {};
  const directSeconds = directSecondsByTask.get(task.id) ?? 0;
  const subtasks = childrenByParent.get(task.id) ?? [];
  const subtasksSeconds = subtasks.reduce(
    (sum, sub) => sum + (directSecondsByTask.get(sub.id) ?? 0),
    0
  );
  const elapsedSeconds = directSeconds + subtasksSeconds;
  const subtasksCount = subtasks.length;
  const subtasksDoneCount = subtasks.filter((sub) => sub.status === 'done' || sub.done === true).length;

  return {
    ...task,
    title: task.name ?? task.title ?? '',
    project: project.name ?? project.title ?? 'Sin proyecto',
    projectColorHex: normalizeHex(project.color_hex ?? '') ?? null,
    clientId: project.client_id ?? project.clientId ?? project.client?.id ?? null,
    tag: task.tag || 'General',
    is_billable: Boolean(task.is_billable),
    is_stage: Boolean(task.is_stage),
    parent_task_id: task.parent_task_id ?? null,
    sort_order: Number(task.sort_order ?? 0),
    color_hex: normalizeHex(task.color_hex ?? '') ?? null,
    done: task.status === 'done' || task.done === true,
    status: task.status ?? (task.done ? 'done' : 'todo'),
    directSeconds,
    subtasksSeconds,
    elapsedSeconds,
    elapsedLabel: formatDurationHM(elapsedSeconds),
    subtasksCount,
    subtasksDoneCount,
  };
}

function mapProject(project, clients, projectTasks, projectEntries) {
  const resolvedClientId = project.client_id ?? project.clientId ?? project.client?.id;
  const client = clients.find((item) => item.id === resolvedClientId) ?? project.client ?? {};
  const nonStageTasks = projectTasks.filter((task) => !task.is_stage);
  const progressPool = nonStageTasks.length ? nonStageTasks : projectTasks;
  const count = progressPool.length;
  const completed = progressPool.filter((task) => task.status === 'done').length;
  const totalSeconds = projectEntries.reduce((sum, entry) => sum + (Number(entry.duration_seconds) || 0), 0);

  return {
    ...project,
    id: project.id,
    clientId: project.client_id ?? project.clientId ?? client.id,
    title: project.name ?? project.title ?? '',
    name: project.name ?? project.title ?? '',
    client: client.name ?? project.client ?? '',
    abbreviation: project.abbreviation ?? '',
    progress: project.progress ?? (count ? Math.round((completed / count) * 100) : 0),
    billing_type: project.billing_type ?? 'hourly',
    currency: project.currency ?? 'ARS',
    default_billable: project.default_billable !== undefined ? Boolean(project.default_billable) : true,
    usage_factor: Number(project.usage_factor ?? 1) || 1,
    usage_factor_label: project.usage_factor_label ?? null,
    color_hex: normalizeHex(project.color_hex ?? '') ?? null,
    owner_id: project.owner_id ?? null,
    deleted_at: project.deleted_at ?? null,
    purge_after: project.purge_after ?? null,
    totalSeconds,
  };
}

function mapEntry(entry, tasks, projects, profiles, nowMs = Date.now()) {
  const task = tasks.find((item) => item.id === entry.task_id) ?? entry.task ?? {};
  const project = projects.find((item) => item.id === entry.project_id) ?? entry.project ?? {};
  const profile = profiles.find((item) => item.id === entry.user_id) ?? entry.profile ?? {};
  const seconds = entry.ended_at
    ? Math.max(0, Math.floor((new Date(entry.ended_at) - new Date(entry.started_at)) / 1000))
    : Math.max(0, Math.floor((nowMs - new Date(entry.started_at)) / 1000));
  return {
    ...entry,
    description: entry.description || task.name || 'Trabajo general',
    tag: entry.tag ?? task.tag ?? 'General',
    status: entry.ended_at ? 'complete' : 'running',
    is_billable: Boolean(entry.is_billable),
    duration_seconds: seconds,
    project: project.name ?? project.title ?? '',
    clientId: project.client_id ?? project.clientId ?? project.client?.id ?? null,
    userName: profile.full_name ?? profile.name ?? 'Equipo',
    userInitials: profile.avatar_initials ?? profile.initials ?? 'EV',
  };
}

function buildCalendarAndColorDots(tasks, timeEntries, timezone = DEFAULT_TIMEZONE) {
  const calendarTasksByDate = {};
  const ensureDay = (iso) => {
    if (!calendarTasksByDate[iso]) {
      calendarTasksByDate[iso] = { scheduled: [], completed: [], entries: [] };
    }
    return calendarTasksByDate[iso];
  };

  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const seenScheduled = new Map();
  const seenCompleted = new Map();

  const addUnique = (bucket, seenMap, iso, task) => {
    if (!iso) return;
    if (!seenMap.has(iso)) seenMap.set(iso, new Set());
    const set = seenMap.get(iso);
    if (set.has(task.id)) return;
    set.add(task.id);
    bucket.push(task);
  };

  for (const task of tasks) {
    if (task.done || task.status === 'done') {
      const doneDate = task.due_date || task.start_date;
      if (doneDate) {
        addUnique(ensureDay(doneDate).completed, seenCompleted, doneDate, task);
      }
    } else {
      const dates = enumerateDateRange(task.start_date, task.due_date);
      for (const iso of dates) {
        addUnique(ensureDay(iso).scheduled, seenScheduled, iso, task);
      }
    }
  }

  for (const entry of timeEntries) {
    if (!entry.started_at) continue;
    const iso = localDateKey(new Date(entry.started_at), timezone);
    if (!iso) continue;
    const day = ensureDay(iso);
    day.entries.push(entry);
    if (entry.task_id && taskById.has(entry.task_id)) {
      addUnique(day.completed, seenCompleted, iso, taskById.get(entry.task_id));
    }
  }

  const byUser = {};
  const byDate = {};

  for (const task of tasks) {
    if (task.parent_task_id) continue;
    const hex = normalizeHex(task.color_hex ?? '');
    if (!hex || !task.assignee_id) continue;

    if (task.status !== 'done' && !task.done) {
      if (!byUser[task.assignee_id]) byUser[task.assignee_id] = [];
      if (!byUser[task.assignee_id].includes(hex)) byUser[task.assignee_id].push(hex);
    }

    const activeDates = enumerateDateRange(task.start_date, task.due_date);
    for (const iso of activeDates) {
      if (!byDate[iso]) byDate[iso] = {};
      if (!byDate[iso][task.assignee_id]) byDate[iso][task.assignee_id] = [];
      if (!byDate[iso][task.assignee_id].includes(hex)) byDate[iso][task.assignee_id].push(hex);
    }
  }

  return {
    calendarTasksByDate,
    userTaskColorDots: { byUser, byDate },
  };
}

function ensureWorkspaceRaw(workspace) {
  if (!workspace._raw) {
    const initialTasks = Array.isArray(workspace.rawTasks)
      ? workspace.rawTasks
      : (Array.isArray(workspace.tasks) ? workspace.tasks.filter((task) => !task._legacyStage) : []);
    workspace._raw = {
      clients: Array.isArray(workspace.rawClients) ? [...workspace.rawClients] : [...(workspace.clients ?? [])],
      projects: Array.isArray(workspace.rawProjects) ? [...workspace.rawProjects] : [...(workspace.projects ?? [])],
      trashedProjects: Array.isArray(workspace.rawTrashedProjects)
        ? [...workspace.rawTrashedProjects]
        : [...(workspace.trashedProjects ?? [])],
      tasks: [...initialTasks],
      stages: Array.isArray(workspace.rawStages) ? [...workspace.rawStages] : [...(workspace.stages ?? [])],
      entries: Array.isArray(workspace.rawEntries) ? [...workspace.rawEntries] : [...(workspace.timeEntries ?? [])],
    };
  }
  return workspace._raw;
}

function isSameValue(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!isSameValue(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || !isSameValue(a[key], b[key])) return false;
  }
  return true;
}

function matchesIncomingFields(existing, incoming) {
  if (!existing || !incoming) return false;
  for (const key of Object.keys(incoming)) {
    if (!isSameValue(existing[key], incoming[key])) return false;
  }
  return true;
}

function mergeIncomingRow(existing, incoming, clearNestedKeys = []) {
  if (!existing) return { ...incoming };
  const merged = { ...existing, ...incoming };
  for (const { fk, nested } of clearNestedKeys) {
    if (fk in incoming && incoming[fk] !== existing[fk]) {
      delete merged[nested];
    }
  }
  return merged;
}

function emitWorkspaceChange(domain, action, id, row, source = 'local') {
  workspaceEvents.emit(`domain:${domain}`, { domain, action, id, row, source });
  workspaceEvents.emit('workspace:changed', { domain, action, id, source });
}

export function recomputeWorkspaceState(workspace, { now = new Date(), timezone = DEFAULT_TIMEZONE } = {}) {
  const target = workspace || {};
  const raw = ensureWorkspaceRaw(target);
  const rawClients = raw.clients ?? [];
  const rawTasks = raw.tasks ?? [];
  const rawStages = raw.stages ?? [];
  const rawEntries = raw.entries ?? [];
  const nowMs = now instanceof Date ? now.getTime() : Date.now();

  const clients = rawClients.map((client) => ({
    ...client,
    abbreviation: client.abbreviation || (client.name || '').slice(0, 2).toUpperCase(),
    color_hex: normalizeHex(client.color_hex ?? '') ?? null,
  }));

  const activeRawProjects = [];
  const trashedRawProjects = [];
  const seenProjectIds = new Set();
  for (const proj of [...(raw.projects ?? []), ...(raw.trashedProjects ?? [])]) {
    if (!proj?.id || seenProjectIds.has(proj.id)) continue;
    seenProjectIds.add(proj.id);
    if (proj.deleted_at) trashedRawProjects.push(proj);
    else activeRawProjects.push(proj);
  }
  raw.projects = activeRawProjects;
  raw.trashedProjects = trashedRawProjects;

  const activeProjectIds = new Set(activeRawProjects.map((project) => project.id));

  // Filtrado crítico: evitar fuga de tareas/entradas de proyectos en papelera como 'Sin proyecto' conservando _raw intacto.
  const activeRawTasks = rawTasks.filter((task) => activeProjectIds.has(task.project_id));
  const activeRawStages = rawStages.filter((stage) => activeProjectIds.has(stage.project_id));
  const activeRawEntries = rawEntries.filter((entry) => activeProjectIds.has(entry.project_id));

  const mergedRawTasks = mergeLegacyStagesIntoTasks(activeRawTasks, activeRawStages);
  const users = (target.users ?? target.profiles ?? []).map(mapUser);
  const timeEntries = activeRawEntries.map((entry) => mapEntry(entry, mergedRawTasks, activeRawProjects, users, nowMs));

  // Regla anti-doble-conteo: totalizar horas siempre desde timeEntries, nunca desde tasks.elapsedSeconds.
  const directSecondsByTask = new Map();
  for (const entry of timeEntries) {
    if (!entry.task_id) continue;
    directSecondsByTask.set(
      entry.task_id,
      (directSecondsByTask.get(entry.task_id) ?? 0) + (Number(entry.duration_seconds) || 0)
    );
  }

  const childrenByParent = new Map();
  for (const task of mergedRawTasks) {
    if (!task.parent_task_id) continue;
    if (!childrenByParent.has(task.parent_task_id)) childrenByParent.set(task.parent_task_id, []);
    childrenByParent.get(task.parent_task_id).push(task);
  }

  const projectSummaries = activeRawProjects.map((project) =>
    mapProject(
      project,
      clients,
      mergedRawTasks.filter((task) => task.project_id === project.id),
      timeEntries.filter((entry) => entry.project_id === project.id)
    )
  );

  const trashedProjects = trashedRawProjects.map((project) => {
    const rawChildren = rawTasks.filter((task) => task.project_id === project.id);
    return mapProject(
      project,
      clients,
      rawChildren.length ? rawChildren : (project.tasks ?? []),
      []
    );
  });

  const tasks = mergedRawTasks.map((task) =>
    mapTask(task, projectSummaries, directSecondsByTask, childrenByParent)
  );

  const taskHistory = tasks
    .filter((task) => !task._legacyStage)
    .map((task) => ({
      task_id: task.id,
      description: task.title,
      project_id: task.project_id,
      tag: task.tag,
      is_billable: task.is_billable,
    }));

  const projectBilling = projectSummaries.map(({ id, billing_type, fixed_amount, hourly_rate, currency }) => ({
    project_id: id,
    billing_type,
    fixed_amount,
    hourly_rate,
    currency,
  }));

  const todayIso = localDateKey(now, timezone);
  const openTasks = tasks.filter((t) => t.status !== 'done');
  const overdueTasks = openTasks
    .filter((t) => t.due_date && t.due_date <= todayIso)
    .map((t) => ({
      id: t.id,
      clientId: t.clientId,
      urgency: t.due_date < todayIso ? 'Vencida' : 'Vence hoy',
      title: t.title,
      project: t.project,
      elapsed: t.elapsedLabel,
    }));

  const weekStart = new Date(nowMs);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const assignments = users.map((user) => {
    const secs = timeEntries
      .filter((e) => e.user_id === user.id && e.started_at && new Date(e.started_at) >= weekStart)
      .reduce((sum, e) => sum + (Number(e.duration_seconds) || 0), 0);
    return { id: user.id, name: user.name, hours: Number((secs / 3600).toFixed(1)), capacity: 35 };
  });

  const clientDependencies = openTasks
    .filter((t) => t.dependency_type === 'client')
    .map((t) => {
      const client = clients.find((c) => c.id === t.clientId);
      const created = t.created_at ? new Date(t.created_at) : null;
      const daysAgo = created ? Math.max(0, Math.floor((nowMs - created.getTime()) / 86400000)) : 0;
      return {
        id: t.id,
        clientId: t.clientId,
        kind: t.dependency_note || 'Pendiente de cliente',
        age: daysAgo === 0 ? 'Hoy' : `Hace ${daysAgo} d`,
        title: t.title,
        client: client?.name || t.project,
      };
    });

  const calendarDueDates = new Set(openTasks.filter((t) => t.due_date && t.due_date >= todayIso).map((t) => t.due_date));
  const calendarOverdueDates = new Set(openTasks.filter((t) => t.due_date && t.due_date < todayIso).map((t) => t.due_date));
  const calendarDeliveries = openTasks
    .filter((t) => t.due_date && t.due_date >= todayIso)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 5)
    .map((t) => {
      const parsedDue = parseLocalDate(t.due_date);
      return {
        id: t.id,
        clientId: t.clientId,
        title: t.title,
        due_date: t.due_date,
        date: Number.isNaN(parsedDue.getTime())
          ? t.due_date
          : new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' }).format(parsedDue),
      };
    });

  const { calendarTasksByDate, userTaskColorDots } = buildCalendarAndColorDots(tasks, timeEntries, timezone);
  const notifications = target.notifications ?? [];
  const prospects = target.prospects ?? [];
  const projectTemplates = target.projectTemplates ?? [];
  const exchangeRate = target.exchangeRate ?? null;

  replaceRuntimeData({
    clients,
    projects: projectSummaries,
    trashedProjects,
    tasks,
    timeEntries,
    taskHistory,
    projectBilling,
    users,
    prospects,
    overdueTasks,
    assignments,
    clientDependencies,
    calendarDeliveries,
    calendarDueDates,
    calendarOverdueDates,
    userTaskColorDots,
    calendarTasksByDate,
    exchangeRate,
  });

  Object.assign(target, {
    clients,
    projects: projectSummaries,
    trashedProjects,
    tasks,
    timeEntries,
    taskHistory,
    projectBilling,
    users,
    notifications,
    prospects,
    projectTemplates,
    exchangeRate,
    userTaskColorDots,
    calendarTasksByDate,
    overdueTasks,
    assignments,
    clientDependencies,
    calendarDeliveries,
  });

  return target;
}

export function getDefaultTimeEntriesWindowStart(now = new Date()) {
  const refDate = now instanceof Date ? new Date(now.getTime()) : new Date(now);
  const safeRef = Number.isNaN(refDate.getTime()) ? new Date() : refDate;
  const ninetyDaysAgoMs = safeRef.getTime() - 90 * 86400000;
  const prevMonthMinusOneDayMs = Date.UTC(safeRef.getUTCFullYear(), safeRef.getUTCMonth() - 1, 1) - 86400000;
  return new Date(Math.min(ninetyDaysAgoMs, prevMonthMinusOneDayMs)).toISOString();
}

function parseIsoMs(iso) {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

export async function loadWorkspaceData({ includeTrashedProjects = true, timeEntriesFrom = null } = {}) {
  requireSupabase();
  const normalizedFrom = timeEntriesFrom ? String(timeEntriesFrom) : null;
  const [
    rawClients,
    rawProjects,
    rawTrashedProjects,
    rawTasks,
    rawEntries,
    profiles,
    notifications,
    prospects,
    projectTemplates,
    exchangeRate,
    rawStages,
  ] = await Promise.all([
    listClients({ activeOnly: false }),
    listProjects(),
    includeTrashedProjects ? listTrashedProjects() : Promise.resolve([]),
    listTasks(),
    listTimeEntries(normalizedFrom ? { from: normalizedFrom } : {}),
    listInternalProfiles(),
    listNotifications(),
    listProspects(),
    listProjectTemplates(),
    getExchangeRate(),
    listProjectStages(),
  ]);

  const workspace = {
    _raw: {
      clients: rawClients,
      projects: rawProjects,
      trashedProjects: rawTrashedProjects,
      tasks: rawTasks,
      stages: rawStages,
      entries: rawEntries,
    },
    _timeEntriesFrom: normalizedFrom,
    _allTimeEntriesLoaded: !normalizedFrom,
    _trashedProjectsLoaded: Boolean(includeTrashedProjects),
    _trashedProjectsPromise: null,
    _timeEntriesPromise: null,
    _timeEntriesTargetFrom: null,
    users: profiles.map(mapUser),
    notifications,
    prospects,
    projectTemplates,
    exchangeRate,
  };

  return recomputeWorkspaceState(workspace);
}

export async function ensureTrashedProjectsLoaded(workspace, { force = false } = {}) {
  if (!workspace) return false;

  while (workspace._trashedProjectsPromise) {
    if (!force) return workspace._trashedProjectsPromise;
    try {
      await workspace._trashedProjectsPromise;
    } catch {
      break;
    }
  }

  if (workspace._trashedProjectsLoaded && !force) return false;

  const loadPromise = (async () => {
    const trashed = await listTrashedProjects();
    const raw = ensureWorkspaceRaw(workspace);
    const fetchedList = Array.isArray(trashed) ? trashed : [];

    if (force) {
      raw.trashedProjects = [...fetchedList];
    } else {
      const byId = new Map();
      for (const item of raw.trashedProjects ?? []) {
        if (item?.id) byId.set(item.id, item);
      }
      for (const item of fetchedList) {
        if (item?.id) byId.set(item.id, item);
      }
      raw.trashedProjects = Array.from(byId.values());
    }

    raw.trashedProjects.sort((a, b) => new Date(b?.deleted_at || 0) - new Date(a?.deleted_at || 0));
    workspace._trashedProjectsLoaded = true;
    recomputeWorkspaceState(workspace);
    emitWorkspaceChange('projects', 'hydrate', null, null, 'lazy');
    return true;
  })();

  workspace._trashedProjectsPromise = loadPromise;
  try {
    return await loadPromise;
  } finally {
    if (workspace._trashedProjectsPromise === loadPromise) {
      workspace._trashedProjectsPromise = null;
    }
  }
}

export async function ensureTimeEntriesLoaded(workspace, { requiredFromIso = null, full = false } = {}) {
  if (!workspace) return false;

  const effectiveFull = Boolean(full || !requiredFromIso);
  const reqMs = effectiveFull ? null : parseIsoMs(requiredFromIso);
  const normalizedReqIso = reqMs !== null
    ? new Date(reqMs).toISOString()
    : (effectiveFull ? null : String(requiredFromIso));

  while (workspace._timeEntriesPromise) {
    const inFlightTarget = workspace._timeEntriesTargetFrom;
    const inFlightMs = parseIsoMs(inFlightTarget);
    const covers = inFlightTarget === null
      || (!effectiveFull && inFlightTarget !== undefined && (
        reqMs !== null && inFlightMs !== null
          ? inFlightMs <= reqMs
          : String(inFlightTarget) <= String(normalizedReqIso)
      ));
    if (covers) return workspace._timeEntriesPromise;
    try {
      await workspace._timeEntriesPromise;
    } catch {
      break;
    }
  }

  if (workspace._allTimeEntriesLoaded) return false;

  const currentFrom = workspace._timeEntriesFrom ?? null;
  if (!effectiveFull && currentFrom) {
    const currentMs = parseIsoMs(currentFrom);
    const covered = reqMs !== null && currentMs !== null
      ? reqMs >= currentMs
      : String(normalizedReqIso) >= String(currentFrom);
    if (covered) return false;
  }

  const targetFrom = effectiveFull ? null : normalizedReqIso;
  workspace._timeEntriesTargetFrom = targetFrom;

  const loadPromise = (async () => {
    const fetched = await listTimeEntries({
      from: targetFrom,
      to: currentFrom,
    });
    const raw = ensureWorkspaceRaw(workspace);
    const existingIds = new Set((raw.entries ?? []).map((item) => item?.id).filter(Boolean));
    let changed = false;

    for (const row of Array.isArray(fetched) ? fetched : []) {
      if (!row?.id || existingIds.has(row.id)) continue;
      raw.entries.push(row);
      existingIds.add(row.id);
      changed = true;
    }

    if (effectiveFull) {
      workspace._timeEntriesFrom = null;
      workspace._allTimeEntriesLoaded = true;
    } else {
      workspace._timeEntriesFrom = targetFrom;
      workspace._allTimeEntriesLoaded = false;
    }

    if (changed) {
      raw.entries.sort((a, b) => new Date(b?.started_at || 0) - new Date(a?.started_at || 0));
      recomputeWorkspaceState(workspace);
      emitWorkspaceChange('timeEntries', 'hydrate', null, null, 'lazy');
    }

    return changed;
  })();

  workspace._timeEntriesPromise = loadPromise;
  try {
    return await loadPromise;
  } finally {
    if (workspace._timeEntriesPromise === loadPromise) {
      workspace._timeEntriesPromise = null;
      workspace._timeEntriesTargetFrom = null;
    }
  }
}

export const refreshWorkspace = loadWorkspaceData;

function upsertInRawList(list, row, { prepend = false, clearNestedKeys = [] } = {}) {
  const idx = list.findIndex((item) => item?.id === row.id);
  if (idx >= 0) {
    const existing = list[idx];
    if (matchesIncomingFields(existing, row)) return false;
    list[idx] = mergeIncomingRow(existing, row, clearNestedKeys);
    return true;
  }
  if (prepend) list.unshift({ ...row });
  else list.push({ ...row });
  return true;
}

function removeFromList(list, id) {
  const idx = list.findIndex((item) => item?.id === id);
  if (idx < 0) return false;
  list.splice(idx, 1);
  return true;
}

export function upsertClientInWorkspace(workspace, clientRow, { source = 'local' } = {}) {
  if (!workspace || !clientRow?.id) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  const changed = upsertInRawList(raw.clients, clientRow);
  if (!changed) return { changed: false };
  raw.clients.sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || ''), 'es'));
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('clients', 'upsert', clientRow.id, clientRow, source);
  return { changed: true };
}

export function removeClientInWorkspace(workspace, clientId, { source = 'local' } = {}) {
  if (!workspace || !clientId) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  if (!removeFromList(raw.clients, clientId)) return { changed: false };
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('clients', 'remove', clientId, null, source);
  return { changed: true };
}

export function upsertProspectInWorkspace(workspace, prospectRow, { source = 'local' } = {}) {
  if (!workspace || !prospectRow?.id) return { changed: false };
  ensureWorkspaceRaw(workspace);
  if (!Array.isArray(workspace.prospects)) workspace.prospects = [];
  const changed = upsertInRawList(workspace.prospects, prospectRow, { prepend: true });
  if (!changed) return { changed: false };
  workspace.prospects.sort((a, b) => new Date(b?.created_at || 0) - new Date(a?.created_at || 0));
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('prospects', 'upsert', prospectRow.id, prospectRow, source);
  return { changed: true };
}

export function removeProspectInWorkspace(workspace, prospectId, { source = 'local' } = {}) {
  if (!workspace || !prospectId) return { changed: false };
  ensureWorkspaceRaw(workspace);
  if (!Array.isArray(workspace.prospects) || !removeFromList(workspace.prospects, prospectId)) {
    return { changed: false };
  }
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('prospects', 'remove', prospectId, null, source);
  return { changed: true };
}

export function upsertProjectInWorkspace(workspace, projectRow, { source = 'local' } = {}) {
  if (!workspace || !projectRow?.id) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  const activeIdx = raw.projects.findIndex((item) => item?.id === projectRow.id);
  const trashedIdx = raw.trashedProjects.findIndex((item) => item?.id === projectRow.id);
  const existing = activeIdx >= 0 ? raw.projects[activeIdx] : (trashedIdx >= 0 ? raw.trashedProjects[trashedIdx] : null);
  const wasTrashed = trashedIdx >= 0 && activeIdx < 0;
  const isNowTrashed = Boolean(projectRow.deleted_at);

  if (existing && wasTrashed === isNowTrashed && matchesIncomingFields(existing, projectRow)) {
    return { changed: false };
  }

  const nextRow = mergeIncomingRow(existing, projectRow, [{ fk: 'client_id', nested: 'client' }]);
  if (activeIdx >= 0) raw.projects.splice(activeIdx, 1);
  if (trashedIdx >= 0) raw.trashedProjects.splice(trashedIdx, 1);

  if (isNowTrashed) {
    raw.trashedProjects.unshift(nextRow);
    raw.trashedProjects.sort((a, b) => new Date(b?.deleted_at || 0) - new Date(a?.deleted_at || 0));
  } else {
    raw.projects.unshift(nextRow);
    raw.projects.sort((a, b) => new Date(b?.created_at || 0) - new Date(a?.created_at || 0));
  }

  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('projects', 'upsert', projectRow.id, nextRow, source);
  return { changed: true };
}

export function removeProjectInWorkspace(workspace, projectId, { source = 'local' } = {}) {
  if (!workspace || !projectId) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  const removedActive = removeFromList(raw.projects, projectId);
  const removedTrashed = removeFromList(raw.trashedProjects, projectId);
  const prevTasksLen = raw.tasks.length;
  const prevStagesLen = raw.stages.length;
  const prevEntriesLen = raw.entries.length;
  raw.tasks = raw.tasks.filter((task) => task.project_id !== projectId);
  raw.stages = raw.stages.filter((stage) => stage.project_id !== projectId);
  raw.entries = raw.entries.filter((entry) => entry.project_id !== projectId);

  const removedChildren = (
    raw.tasks.length !== prevTasksLen
    || raw.stages.length !== prevStagesLen
    || raw.entries.length !== prevEntriesLen
  );
  if (!removedActive && !removedTrashed && !removedChildren) return { changed: false };

  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('projects', 'remove', projectId, null, source);
  return { changed: true };
}

export async function hydrateRestoredProjectChildren(workspace, projectId, { source = 'realtime' } = {}) {
  if (!workspace || !projectId) return { changed: false };
  const supabase = requireSupabase();
  const [tasksRes, stages, entriesRes] = await Promise.all([
    supabase
      .from('tasks')
      .select('id, task_code, project_id, stage_id, parent_task_id, is_stage, sort_order, color_hex, assignee_id, name, start_date, due_date, is_billable, tag, status, dependency_type, dependency_note, links, description, created_at')
      .eq('project_id', projectId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
    listProjectStages(projectId),
    supabase
      .from('time_entries')
      .select('id, task_id, project_id, user_id, description, tag, started_at, ended_at, is_billable, created_at')
      .eq('project_id', projectId)
      .order('started_at', { ascending: false }),
  ]);

  if (tasksRes.error) throw tasksRes.error;
  if (entriesRes.error) throw entriesRes.error;

  const raw = ensureWorkspaceRaw(workspace);
  const nextTasks = tasksRes.data ?? [];
  const nextStages = stages ?? [];
  const nextEntries = entriesRes.data ?? [];

  const prevTasks = raw.tasks.filter((task) => task.project_id === projectId);
  const prevStages = raw.stages.filter((stage) => stage.project_id === projectId);
  const prevEntries = raw.entries.filter((entry) => entry.project_id === projectId);

  const tasksChanged = prevTasks.length !== nextTasks.length || !isSameValue(prevTasks, nextTasks);
  const stagesChanged = prevStages.length !== nextStages.length || !isSameValue(prevStages, nextStages);
  const entriesChanged = prevEntries.length !== nextEntries.length || !isSameValue(prevEntries, nextEntries);

  if (!tasksChanged && !stagesChanged && !entriesChanged) {
    return { changed: false };
  }

  raw.tasks = [...raw.tasks.filter((task) => task.project_id !== projectId), ...nextTasks];
  raw.stages = [...raw.stages.filter((stage) => stage.project_id !== projectId), ...nextStages];
  raw.entries = [...raw.entries.filter((entry) => entry.project_id !== projectId), ...nextEntries];

  recomputeWorkspaceState(workspace);
  if (tasksChanged || stagesChanged) {
    workspaceEvents.emit('domain:tasks', { domain: 'tasks', action: 'hydrate', id: projectId, source });
  }
  if (entriesChanged) {
    workspaceEvents.emit('domain:timeEntries', { domain: 'timeEntries', action: 'hydrate', id: projectId, source });
  }
  emitWorkspaceChange('projects', 'hydrate', projectId, null, source);
  return { changed: true };
}

export function upsertStageInWorkspace(workspace, stageRow, { source = 'local' } = {}) {
  if (!workspace || !stageRow?.id) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  const changed = upsertInRawList(raw.stages, stageRow);
  if (!changed) return { changed: false };
  raw.stages.sort((a, b) => Number(a?.position ?? 0) - Number(b?.position ?? 0));
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('tasks', 'upsert', stageRow.id, stageRow, source);
  return { changed: true };
}

export function removeStageInWorkspace(workspace, stageId, { source = 'local' } = {}) {
  if (!workspace || !stageId) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  if (!removeFromList(raw.stages, stageId)) return { changed: false };
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('tasks', 'remove', stageId, null, source);
  return { changed: true };
}

export function upsertTaskInWorkspace(workspace, taskRow, { source = 'local' } = {}) {
  if (!workspace || !taskRow?.id) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  const changed = upsertInRawList(raw.tasks, taskRow, {
    clearNestedKeys: [{ fk: 'project_id', nested: 'project' }],
  });
  if (!changed) return { changed: false };
  raw.tasks.sort((a, b) => (Number(a?.sort_order ?? 0) - Number(b?.sort_order ?? 0))
    || (new Date(b?.created_at || 0) - new Date(a?.created_at || 0)));
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('tasks', 'upsert', taskRow.id, taskRow, source);
  return { changed: true };
}

export function removeTaskInWorkspace(workspace, taskId, { source = 'local' } = {}) {
  if (!workspace || !taskId) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  const removedIds = new Set([taskId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const task of raw.tasks) {
      if (task?.id && task.parent_task_id && removedIds.has(task.parent_task_id) && !removedIds.has(task.id)) {
        removedIds.add(task.id);
        expanded = true;
      }
    }
  }

  const nextTasks = raw.tasks.filter((task) => !removedIds.has(task?.id));
  if (nextTasks.length === raw.tasks.length) return { changed: false };

  raw.tasks = nextTasks;
  raw.entries = raw.entries.map((entry) => (
    entry?.task_id && removedIds.has(entry.task_id)
      ? { ...entry, task_id: null, task: null }
      : entry
  ));

  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('tasks', 'remove', taskId, null, source);
  return { changed: true };
}

export function upsertTimeEntryInWorkspace(workspace, entryRow, { source = 'local' } = {}) {
  if (!workspace || !entryRow?.id) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  const changed = upsertInRawList(raw.entries, entryRow, {
    prepend: true,
    clearNestedKeys: [
      { fk: 'task_id', nested: 'task' },
      { fk: 'project_id', nested: 'project' },
      { fk: 'user_id', nested: 'profile' },
    ],
  });
  if (!changed) return { changed: false };
  raw.entries.sort((a, b) => new Date(b?.started_at || 0) - new Date(a?.started_at || 0));
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('timeEntries', 'upsert', entryRow.id, entryRow, source);
  return { changed: true };
}

export function removeTimeEntryInWorkspace(workspace, entryId, { source = 'local' } = {}) {
  if (!workspace || !entryId) return { changed: false };
  const raw = ensureWorkspaceRaw(workspace);
  if (!removeFromList(raw.entries, entryId)) return { changed: false };
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('timeEntries', 'remove', entryId, null, source);
  return { changed: true };
}

export function upsertNotificationInWorkspace(workspace, row, { source = 'local' } = {}) {
  if (!workspace || !row?.id) return { changed: false };
  ensureWorkspaceRaw(workspace);
  if (!Array.isArray(workspace.notifications)) workspace.notifications = [];
  const changed = upsertInRawList(workspace.notifications, row, { prepend: true });
  if (!changed) return { changed: false };
  workspace.notifications.sort((a, b) => new Date(b?.created_at || 0) - new Date(a?.created_at || 0));
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('notifications', 'upsert', row.id, row, source);
  return { changed: true };
}

export function removeNotificationInWorkspace(workspace, id, { source = 'local' } = {}) {
  if (!workspace || !id) return { changed: false };
  ensureWorkspaceRaw(workspace);
  if (!Array.isArray(workspace.notifications) || !removeFromList(workspace.notifications, id)) {
    return { changed: false };
  }
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('notifications', 'remove', id, null, source);
  return { changed: true };
}

export function upsertTemplateInWorkspace(workspace, row, { source = 'local' } = {}) {
  if (!workspace || !row?.id) return { changed: false };
  ensureWorkspaceRaw(workspace);
  if (!Array.isArray(workspace.projectTemplates)) workspace.projectTemplates = [];
  const normalized = {
    ...row,
    billing_type: row.billing_type || 'fixed',
    currency: row.currency || 'ARS',
    default_billable: row.default_billable !== undefined ? Boolean(row.default_billable) : true,
    default_stages: normalizeTemplateStages(row.default_stages),
  };
  const changed = upsertInRawList(workspace.projectTemplates, normalized);
  if (!changed) return { changed: false };
  workspace.projectTemplates.sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || ''), 'es'));
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('projectTemplates', 'upsert', normalized.id, normalized, source);
  return { changed: true };
}

export function removeTemplateInWorkspace(workspace, id, { source = 'local' } = {}) {
  if (!workspace || !id) return { changed: false };
  ensureWorkspaceRaw(workspace);
  if (!Array.isArray(workspace.projectTemplates) || !removeFromList(workspace.projectTemplates, id)) {
    return { changed: false };
  }
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('projectTemplates', 'remove', id, null, source);
  return { changed: true };
}

export function setExchangeRateInWorkspace(workspace, rate, { source = 'local' } = {}) {
  if (!workspace) return { changed: false };
  ensureWorkspaceRaw(workspace);
  const nextRate = rate === null || rate === undefined || rate === '' ? null : Number(rate);
  if (Object.is(workspace.exchangeRate ?? null, nextRate)) return { changed: false };
  workspace.exchangeRate = nextRate;
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('settings', 'upsert', 'exchangeRate', { exchangeRate: nextRate }, source);
  return { changed: true };
}

export function updateUserProfileInWorkspace(workspace, profileRow, { source = 'local' } = {}) {
  if (!workspace || !profileRow?.id) return { changed: false };
  ensureWorkspaceRaw(workspace);
  if (!Array.isArray(workspace.users)) workspace.users = [];
  const mappedUser = mapUser(profileRow);
  const changed = upsertInRawList(workspace.users, mappedUser);
  if (!changed) return { changed: false };
  workspace.users.sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || ''), 'es'));
  recomputeWorkspaceState(workspace);
  emitWorkspaceChange('profile', 'upsert', mappedUser.id, mappedUser, source);
  return { changed: true };
}

export function mapRemoteTask(task) {
  return {
    ...task,
    title: task.name,
    clientId: task.project?.client_id ?? task.project?.client?.id,
    project: task.project?.name ?? 'Proyecto',
    done: task.status === 'done',
    directSeconds: 0,
    subtasksSeconds: 0,
    elapsedSeconds: 0,
    elapsedLabel: '00:00',
    subtasksCount: 0,
    subtasksDoneCount: 0,
  };
}

export function mapRemoteEntry(entry, tasks, projects, users) {
  return mapEntry(entry, tasks, projects, users);
}
