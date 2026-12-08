export const clients = [
  { id: 'casa-nube', client_code: 'CLI-0001', name: 'Casa Nube', abbreviation: 'CN' },
  { id: 'estudio-sur', client_code: 'CLI-0002', name: 'Estudio Sur', abbreviation: 'ES' },
  { id: 'cafe-tostado', client_code: 'CLI-0003', name: 'Café Tostado', abbreviation: 'CT' },
  { id: 'bodega-alta', client_code: 'CLI-0004', name: 'Bodega Alta', abbreviation: 'BA' },
];

export const users = [
  { id: 'roman', user_code: 'USR-0001', name: 'Román', initials: 'RV', role: 'designer' },
  { id: 'luana', user_code: 'USR-0002', name: 'Luana', initials: 'LC', role: 'designer' },
  { id: 'admin', user_code: 'USR-0003', name: 'Administración', initials: 'AD', role: 'admin' },
];
export const prospects = [];

export const projectBilling = [
  { project_id: 'project-1', billing_type: 'fixed', fixed_amount: 1200000, hourly_rate: null },
  { project_id: 'project-2', billing_type: 'hourly', fixed_amount: null, hourly_rate: 28000 },
  { project_id: 'project-3', billing_type: 'hourly', fixed_amount: null, hourly_rate: 24000 },
  { project_id: 'project-4', billing_type: 'fixed', fixed_amount: 560000, hourly_rate: null },
];

const currentDate = new Date();
const currentYear = currentDate.getFullYear();
const currentMonth = String(currentDate.getMonth() + 1).padStart(2, '0');
const currentMonthName = new Intl.DateTimeFormat('es-AR', { month: 'short' }).format(currentDate).replace('.', '');

export const kpis = {
  hoursToday: '04:35',
  weeklyBalance: '22:10',
  weeklyGoal: '35:00',
  monthlyBillable: '$ 1.480.000',
  month: `${currentMonthName[0].toUpperCase()}${currentMonthName.slice(1)} ${currentYear}`,
};

export const tasks = [
  { id: 'task-1', task_code: 'TAR-0001', clientId: 'casa-nube', project_id: 'project-1', title: 'Sistema tipográfico y grilla editorial', project: 'Identidad Casa Nube', tag: 'Diseño', status: 'in_progress', start_date: `${currentYear}-${currentMonth}-10`, due_date: `${currentYear}-${currentMonth}-15`, is_billable: true, elapsedSeconds: 6300, elapsedLabel: '01:45', done: false },
  { id: 'task-2', task_code: 'TAR-0002', clientId: 'estudio-sur', project_id: 'project-2', title: 'Prototipo home y fichas de archivo', project: 'Web Editorial Estudio Sur', tag: 'Desarrollo visual', status: 'review', start_date: `${currentYear}-${currentMonth}-10`, due_date: `${currentYear}-${currentMonth}-15`, is_billable: true, elapsedSeconds: 7800, elapsedLabel: '02:10', done: false },
  { id: 'task-3', task_code: 'TAR-0003', clientId: 'cafe-tostado', project_id: 'project-3', title: 'Ajuste de troquel bolsa 250g', project: 'Packaging Café Tostado', tag: 'Packaging', status: 'todo', start_date: `${currentYear}-${currentMonth}-10`, due_date: `${currentYear}-${currentMonth}-15`, is_billable: true, elapsedSeconds: 2400, elapsedLabel: '00:40', done: false },
  { id: 'task-4', task_code: 'TAR-0004', clientId: 'casa-nube', project_id: 'project-1', title: 'Revisión de paleta cromática imprenta', project: 'Identidad Casa Nube', tag: 'Correcciones', status: 'done', start_date: `${currentYear}-${currentMonth}-10`, due_date: `${currentYear}-${currentMonth}-15`, is_billable: true, elapsedSeconds: 3300, elapsedLabel: '00:55', done: true },
];

export const overdueTasks = [
  { id: 'urgent-1', clientId: 'cafe-tostado', urgency: 'Vencida · Ayer', title: 'Exportar artes finales para imprenta', project: 'Packaging Café Tostado', elapsed: '01:30' },
  { id: 'urgent-2', clientId: 'estudio-sur', urgency: 'Urgente · Hoy', title: 'Validar responsive en mobile', project: 'Web Editorial Estudio Sur', elapsed: '01:00' },
];

export const projects = [
  { id: 'project-1', project_code: 'PRY-0001', clientId: 'casa-nube', title: 'Identidad Casa Nube', client: 'Casa Nube', progress: 78, billing_type: 'fixed', fixed_amount: 1200000, hourly_rate: null, time_limit_hours: 48 },
  { id: 'project-2', project_code: 'PRY-0002', clientId: 'estudio-sur', title: 'Web Editorial', client: 'Estudio Sur', progress: 54, billing_type: 'hourly', fixed_amount: null, hourly_rate: 28000, time_limit_hours: 48 },
  { id: 'project-3', project_code: 'PRY-0003', clientId: 'cafe-tostado', title: 'Packaging 250g', client: 'Café Tostado', progress: 92, billing_type: 'hourly', fixed_amount: null, hourly_rate: 24000, time_limit_hours: 32 },
  { id: 'project-4', project_code: 'PRY-0004', clientId: 'bodega-alta', title: 'Manual de Marca', client: 'Bodega Alta', progress: 35, billing_type: 'fixed', fixed_amount: 560000, hourly_rate: null, time_limit_hours: 24 },
];

export const calendar = {
  month: currentMonthName,
  weekdays: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
  days: [
    { label: '7', muted: true }, { label: '8', today: true }, { label: '9' }, { label: '10', delivery: true }, { label: '11' }, { label: '12', muted: true }, { label: '13', muted: true },
    { label: '14', muted: true }, { label: '15', urgent: true }, { label: '16' }, { label: '17' }, { label: '18', delivery: true }, { label: '19', muted: true }, { label: '20', muted: true },
  ],
  deliveries: [
    { clientId: 'casa-nube', title: 'Entrega Casa Nube', date: '10 Dic' },
    { clientId: 'cafe-tostado', title: 'Cierre Café Tostado', date: '15 Dic' },
  ],
};

export const assignments = [
  { id: 'roman', name: 'Román', hours: 22, capacity: 35 },
  { id: 'luana', name: 'Luana', hours: 19, capacity: 35 },
];

export const clientDependencies = [
  { id: 'dependency-1', clientId: 'cafe-tostado', kind: 'Feedback pendiente', age: 'Hace 2d', title: 'Aprobación de bocetos de etiqueta', client: 'Café Tostado' },
  { id: 'dependency-2', clientId: 'estudio-sur', kind: 'Material faltante', age: 'Hace 4d', title: 'Textos finales sección Nosotros', client: 'Estudio Sur' },
];

const timeToday = (hour, minute) => {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};
const timeOnDay = (daysAgo, hour, minute) => {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

// Shape aligned to the future PostgreSQL time_entries table.
export const timeEntries = [
  { id: 'time-1', task_id: 'task-1', project_id: 'project-1', user_id: 'roman', description: 'Sistema tipográfico y grilla editorial', tag: 'Diseño', status: 'complete', started_at: timeToday(9, 15), ended_at: timeToday(10, 45), is_billable: true },
  { id: 'time-2', task_id: 'task-2', project_id: 'project-2', user_id: 'roman', description: 'Prototipo home y fichas de archivo', tag: 'Desarrollo visual', status: 'complete', started_at: timeToday(11, 0), ended_at: timeToday(12, 30), is_billable: true },
  { id: 'time-3', task_id: 'task-3', project_id: 'project-3', user_id: 'luana', description: 'Ajuste de troquel bolsa 250g', tag: 'Packaging', status: 'review', started_at: timeToday(13, 0), ended_at: timeToday(14, 10), is_billable: true },
  { id: 'time-4', task_id: null, project_id: 'project-1', user_id: 'roman', description: 'Revisión interna de avances', tag: 'Interno', status: 'complete', started_at: timeToday(14, 15), ended_at: timeToday(14, 35), is_billable: false },
  { id: 'time-5', task_id: 'task-4', project_id: 'project-1', user_id: 'luana', description: 'Revisión de paleta cromática imprenta', tag: 'Correcciones', status: 'pending', started_at: timeToday(15, 0), ended_at: timeToday(15, 35), is_billable: true },
  { id: 'time-6', task_id: 'task-2', project_id: 'project-2', user_id: 'roman', description: 'Prototipo home y fichas de archivo', tag: 'Desarrollo visual', status: 'complete', started_at: timeOnDay(2, 9, 0), ended_at: timeOnDay(2, 11, 30), is_billable: true },
  { id: 'time-7', task_id: 'task-3', project_id: 'project-3', user_id: 'luana', description: 'Ajuste de troquel bolsa 250g', tag: 'Packaging', status: 'complete', started_at: timeOnDay(3, 9, 0), ended_at: timeOnDay(3, 14, 50), is_billable: true },
];

export const taskHistory = [
  { task_id: 'task-1', description: 'Sistema tipográfico y grilla editorial', project_id: 'project-1', tag: 'Diseño', is_billable: true },
  { task_id: 'task-2', description: 'Prototipo home y fichas de archivo', project_id: 'project-2', tag: 'Desarrollo visual', is_billable: true },
  { task_id: 'task-3', description: 'Ajuste de troquel bolsa 250g', project_id: 'project-3', tag: 'Packaging', is_billable: true },
  { task_id: 'task-4', description: 'Revisión de paleta cromática imprenta', project_id: 'project-1', tag: 'Correcciones', is_billable: true },
  { task_id: null, description: 'Revisión interna de avances', project_id: 'project-1', tag: 'Interno', is_billable: false },
];

export function replaceRuntimeData({ clients: nextClients, projects: nextProjects, tasks: nextTasks, timeEntries: nextEntries, taskHistory: nextHistory, projectBilling: nextBilling, users: nextUsers, prospects: nextProspects } = {}) {
  const replace = (target, source) => {
    if (source) target.splice(0, target.length, ...source);
  };
  replace(clients, nextClients);
  replace(projects, nextProjects);
  replace(tasks, nextTasks);
  replace(timeEntries, nextEntries);
  replace(taskHistory, nextHistory);
  replace(projectBilling, nextBilling);
  replace(users, nextUsers);
  replace(prospects, nextProspects);
}
