export function isClientVisibleOnInicio(client, currentUserId) {
  if (!client || !client.owner_id) return true;
  return client.owner_id === currentUserId;
}

export function isProjectVisibleOnInicio(project, clients = [], currentUserId) {
  if (!project) return true;
  const clientId = project.client_id ?? project.clientId ?? project.client?.id ?? null;
  const client = (Array.isArray(clients) ? clients.find((item) => item.id === clientId) : null)
    ?? (project.client && typeof project.client === 'object' ? project.client : null);
  return isClientVisibleOnInicio(client, currentUserId);
}

export function isTaskVisibleOnInicio(task, projects = [], clients = [], currentUserId) {
  if (!task) return true;
  const projectId = task.project_id ?? task.projectId ?? task.project?.id ?? null;
  const project = (Array.isArray(projects) ? projects.find((item) => item.id === projectId) : null)
    ?? (task.project && typeof task.project === 'object' ? task.project : null);
  if (project) return isProjectVisibleOnInicio(project, clients, currentUserId);
  const clientId = task.clientId ?? task.client_id ?? null;
  if (clientId && Array.isArray(clients)) {
    const client = clients.find((item) => item.id === clientId) ?? null;
    return isClientVisibleOnInicio(client, currentUserId);
  }
  return true;
}
