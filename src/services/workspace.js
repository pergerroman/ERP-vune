import { replaceRuntimeData } from '../data/mock-data.js';
import { requireSupabase } from '../lib/supabase.js';
import { normalizeHex } from '../utils/colors.js';
import { formatDurationHM, localDateKey } from '../utils/formatters.js';
import { listInternalProfiles } from './auth.js';
import { listClients, listProspects } from './clients.js';
import { listNotifications } from './notifications.js';
import { listProjects, listProjectStages, listProjectTemplates, listTrashedProjects } from './projects.js';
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
  const cursor = new Date(`${startIso}T12:00:00`);
  const end = new Date(`${endIso}T12:00:00`);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime())) return [];

  for (let i = 0; i < maxDays && cursor <= end; i += 1) {
    dates.push(localDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function mapTask(task, projects, directSecondsByTask, childrenByParent) {
  const project = projects.find((item) => item.id === task.project_id) ?? task.project ?? {};
  const client = project.client ?? {};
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
    clientId: project.client_id ?? project.clientId ?? client.id ?? null,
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
  const client = project.client ?? clients.find((item) => item.id === (project.client_id ?? project.clientId)) ?? {};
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

function mapEntry(entry, tasks, projects, profiles) {
  const task = tasks.find((item) => item.id === entry.task_id) ?? entry.task ?? {};
  const project = projects.find((item) => item.id === entry.project_id) ?? entry.project ?? {};
  const profile = profiles.find((item) => item.id === entry.user_id) ?? entry.profile ?? {};
  const seconds = entry.ended_at
    ? Math.max(0, Math.floor((new Date(entry.ended_at) - new Date(entry.started_at)) / 1000))
    : Math.max(0, Math.floor((Date.now() - new Date(entry.started_at)) / 1000));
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

function buildCalendarAndColorDots(tasks, timeEntries) {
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
    const iso = localDateKey(new Date(entry.started_at));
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

export async function loadWorkspaceData() {
  requireSupabase();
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
    listTrashedProjects(),
    listTasks(),
    listTimeEntries(),
    listInternalProfiles(),
    listNotifications(),
    listProspects(),
    listProjectTemplates(),
    getExchangeRate(),
    listProjectStages(),
  ]);

  const clients = rawClients.map((client) => ({
    ...client,
    abbreviation: client.abbreviation || client.name.slice(0, 2).toUpperCase(),
    color_hex: normalizeHex(client.color_hex ?? '') ?? null,
  }));

  const mergedRawTasks = mergeLegacyStagesIntoTasks(rawTasks, rawStages);

  const timeEntries = rawEntries.map((entry) => mapEntry(entry, mergedRawTasks, rawProjects, profiles));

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

  const projectSummaries = rawProjects.map((project) =>
    mapProject(
      project,
      clients,
      mergedRawTasks.filter((task) => task.project_id === project.id),
      timeEntries.filter((entry) => entry.project_id === project.id)
    )
  );

  const trashedProjects = rawTrashedProjects.map((project) =>
    mapProject(
      project,
      clients,
      project.tasks ?? [],
      []
    )
  );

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

  const users = profiles.map((profile) => ({
    id: profile.id,
    name: profile.full_name || 'Equipo',
    initials: profile.avatar_initials || (profile.full_name || 'EV').slice(0, 2).toUpperCase(),
    role: profile.role,
    avatar_url: profile.avatar_url || null,
    background_color_id: profile.background_color_id ?? null,
  }));

  const todayIso = localDateKey();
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

  const weekStart = new Date();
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
      const daysAgo = created ? Math.max(0, Math.floor((Date.now() - created.getTime()) / 86400000)) : 0;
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
    .map((t) => ({
      id: t.id,
      clientId: t.clientId,
      title: t.title,
      due_date: t.due_date,
      date: new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' }).format(new Date(`${t.due_date}T12:00:00`)),
    }));

  const { calendarTasksByDate, userTaskColorDots } = buildCalendarAndColorDots(tasks, timeEntries);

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

  return {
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
  };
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
