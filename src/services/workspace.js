import { replaceRuntimeData } from '../data/mock-data.js';
import { requireSupabase } from '../lib/supabase.js';
import { listInternalProfiles } from './auth.js';
import { listClients, listProspects } from './clients.js';
import { listProjects, listProjectTemplates } from './projects.js';
import { listTasks } from './tasks.js';
import { listTimeEntries } from './timeEntries.js';
import { listNotifications } from './notifications.js';

function localIsoDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatDurationHM(totalSeconds) {
  const mins = Math.max(0, Math.floor((Number(totalSeconds) || 0) / 60));
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function mapTask(task, projects, entries) {
  const project = projects.find((item) => item.id === task.project_id) ?? task.project ?? {};
  const client = project.client ?? {};
  const elapsedSeconds = entries
    .filter((entry) => entry.task_id === task.id)
    .reduce((sum, entry) => sum + (Number(entry.duration_seconds) || 0), 0);
  return {
    ...task,
    title: task.name ?? task.title ?? '',
    project: project.name ?? project.title ?? 'Sin proyecto',
    clientId: project.client_id ?? project.clientId ?? client.id ?? null,
    tag: task.tag || 'General',
    is_billable: Boolean(task.is_billable),
    done: task.status === 'done' || task.done === true,
    status: task.status ?? (task.done ? 'done' : 'todo'),
    elapsedSeconds,
    elapsedLabel: formatDurationHM(elapsedSeconds),
  };
}

function mapProject(project, clients, projectTasks) {
  const client = project.client ?? clients.find((item) => item.id === (project.client_id ?? project.clientId)) ?? {};
  const count = projectTasks.length;
  const completed = projectTasks.filter((task) => task.status === 'done').length;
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

export async function loadWorkspaceData() {
  requireSupabase();
  const [rawClients, rawProjects, rawTasks, rawEntries, profiles, notifications, prospects, projectTemplates] = await Promise.all([
    listClients({ activeOnly: false }),
    listProjects(),
    listTasks(),
    listTimeEntries(),
    listInternalProfiles(),
    listNotifications(),
    listProspects(),
    listProjectTemplates(),
  ]);

  const clients = rawClients.map((client) => ({
    ...client,
    abbreviation: client.abbreviation || client.name.slice(0, 2).toUpperCase(),
  }));
  const projectSummaries = rawProjects.map((project) =>
    mapProject(project, clients, rawTasks.filter((task) => task.project_id === project.id))
  );
  const timeEntries = rawEntries.map((entry) => mapEntry(entry, rawTasks, projectSummaries, profiles));
  const tasks = rawTasks.map((task) => mapTask(task, projectSummaries, timeEntries));
  const taskHistory = tasks.map((task) => ({
    task_id: task.id,
    description: task.title,
    project_id: task.project_id,
    tag: task.tag,
    is_billable: task.is_billable,
  }));
  const projectBilling = projectSummaries.map(({ id, billing_type, fixed_amount, hourly_rate }) => ({
    project_id: id,
    billing_type,
    fixed_amount,
    hourly_rate,
  }));
  const users = profiles.map((profile) => ({
    id: profile.id,
    name: profile.full_name || 'Equipo',
    initials: profile.avatar_initials || (profile.full_name || 'EV').slice(0, 2).toUpperCase(),
    role: profile.role,
    avatar_url: profile.avatar_url || null,
  }));

  const todayIso = localIsoDate();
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
      clientId: t.clientId,
      title: t.title,
      date: new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' }).format(new Date(`${t.due_date}T12:00:00`)),
    }));

  replaceRuntimeData({
    clients,
    projects: projectSummaries,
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
  });

  return { clients, projects: projectSummaries, tasks, timeEntries, taskHistory, projectBilling, users, notifications, prospects, projectTemplates };
}

export function mapRemoteTask(task) {
  return {
    ...task,
    title: task.name,
    clientId: task.project?.client_id ?? task.project?.client?.id,
    project: task.project?.name ?? 'Proyecto',
    done: task.status === 'done',
    elapsedSeconds: 0,
    elapsedLabel: '00:00',
  };
}

export function mapRemoteEntry(entry, tasks, projects, users) {
  return mapEntry(entry, tasks, projects, users);
}
