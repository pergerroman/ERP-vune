import { replaceRuntimeData, clients as demoClients, projects as demoProjects, prospects as demoProspects, tasks as demoTasks, timeEntries as demoEntries, users as demoUsers } from '../data/mock-data.js';
import { isSupabaseConfigured } from '../lib/supabase.js';
import { listInternalProfiles } from './auth.js';
import { listClients } from './clients.js';
import { listProjects } from './projects.js';
import { listTasks } from './tasks.js';
import { listTimeEntries } from './timeEntries.js';
import { listNotifications } from './notifications.js';
import { listProspects } from './clients.js';
import { listProjectTemplates } from './projects.js';

function mapTask(task, projects) {
  const project = projects.find((item) => item.id === task.project_id) ?? task.project ?? {};
  const client = project.client ?? {};
  return {
    ...task,
    title: task.name ?? task.title ?? '',
    project: project.name ?? project.title ?? 'Sin proyecto',
    clientId: project.client_id ?? project.clientId ?? client.id ?? null,
    tag: task.tag || 'General',
    is_billable: Boolean(task.is_billable),
    done: task.status === 'done' || task.done === true,
    status: task.status ?? (task.done ? 'done' : 'todo'),
    elapsedSeconds: task.elapsed_seconds ?? 0,
    elapsedLabel: '00:00',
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
    progress: project.progress ?? (count ? Math.round(completed / count * 100) : 0),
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
  if (!isSupabaseConfigured()) {
    return {
      clients: demoClients, projects: demoProjects, tasks: demoTasks, timeEntries: demoEntries,
      taskHistory: demoTasks.map((task) => ({ task_id: task.id, description: task.title ?? task.name, project_id: task.project_id, tag: task.tag, is_billable: task.is_billable })),
      projectBilling: [], users: demoUsers, notifications: [], prospects: demoProspects, projectTemplates: await listProjectTemplates(),
    };
  }
  const [rawClients, rawProjects, rawTasks, rawEntries, profiles, notifications, prospects, projectTemplates] = await Promise.all([
    listClients({ activeOnly: false }), listProjects(), listTasks(), listTimeEntries(), listInternalProfiles(), listNotifications(), listProspects(), listProjectTemplates(),
  ]);
  const clients = rawClients.map((client) => ({ ...client, abbreviation: client.abbreviation || client.name.slice(0, 2).toUpperCase() }));
  const projectSummaries = rawProjects.map((project) => mapProject(project, clients, rawTasks.filter((task) => task.project_id === project.id)));
  const tasks = rawTasks.map((task) => mapTask(task, projectSummaries));
  const timeEntries = rawEntries.map((entry) => mapEntry(entry, rawTasks, projectSummaries, profiles));
  const taskHistory = tasks.map((task) => ({ task_id: task.id, description: task.title, project_id: task.project_id, tag: task.tag, is_billable: task.is_billable }));
  const projectBilling = projectSummaries.map(({ id, billing_type, fixed_amount, hourly_rate }) => ({ project_id: id, billing_type, fixed_amount, hourly_rate }));
  const users = profiles.map((profile) => ({ id: profile.id, name: profile.full_name || 'Equipo', initials: profile.avatar_initials || (profile.full_name || 'EV').slice(0, 2).toUpperCase() }));
  replaceRuntimeData({ clients, projects: projectSummaries, tasks, timeEntries, taskHistory, projectBilling, users, prospects });
  return { clients, projects: projectSummaries, tasks, timeEntries, taskHistory, projectBilling, users, notifications, prospects, projectTemplates };
}

export function mapRemoteTask(task) {
  return { ...task, title: task.name, clientId: task.project?.client_id ?? task.project?.client?.id, project: task.project?.name ?? 'Proyecto', done: task.status === 'done', elapsedSeconds: 0, elapsedLabel: '00:00' };
}

export function mapRemoteEntry(entry, tasks, projects, users) {
  return mapEntry(entry, tasks, projects, users);
}
