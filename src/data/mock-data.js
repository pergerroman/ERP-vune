// Contenedor en memoria del estado operativo real cargado exclusivamente tras autenticación verificada.
// Nunca contiene datos ficticios ni precargados.

const currentDate = new Date();
const currentYear = currentDate.getFullYear();
const currentMonthName = new Intl.DateTimeFormat('es-AR', { month: 'short' }).format(currentDate).replace('.', '');
const capitalize = (text) => (text ? `${text[0].toUpperCase()}${text.slice(1)}` : '');

export const clients = [];
export const users = [];
export const prospects = [];
export const projectBilling = [];
export const tasks = [];
export const overdueTasks = [];
export const projects = [];
export const trashedProjects = [];
export const assignments = [];
export const clientDependencies = [];
export const timeEntries = [];
export const taskHistory = [];
export const userTaskColorDots = { byUser: {}, byDate: {} };
export const calendarTasksByDate = {};
export const runtimeMeta = { exchangeRate: null };

export const kpis = {
  hoursToday: '00:00',
  weeklyBalance: '00:00',
  weeklyGoal: '35:00',
  monthlyBillable: '$ 0,00',
  month: `${capitalize(currentMonthName)} ${currentYear}`,
};

export function buildCurrentCalendarDays(dueDates = new Set(), overdueDates = new Set()) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(today);
  const mondayOffset = (today.getDay() + 6) % 7;
  start.setDate(today.getDate() - mondayOffset);
  return Array.from({ length: 14 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const isToday = d.getTime() === today.getTime();
    return {
      date: iso,
      label: String(d.getDate()),
      today: isToday,
      urgent: !isToday && overdueDates.has(iso),
      delivery: !isToday && !overdueDates.has(iso) && dueDates.has(iso),
      muted: d.getMonth() !== today.getMonth(),
    };
  });
}

export const calendar = {
  month: capitalize(currentMonthName),
  weekdays: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
  days: buildCurrentCalendarDays(),
  deliveries: [],
};

function replaceObject(target, source) {
  for (const key of Object.keys(target)) delete target[key];
  if (source && typeof source === 'object') Object.assign(target, source);
}

export function replaceRuntimeData({
  clients: nextClients,
  projects: nextProjects,
  trashedProjects: nextTrashedProjects,
  tasks: nextTasks,
  timeEntries: nextEntries,
  taskHistory: nextHistory,
  projectBilling: nextBilling,
  users: nextUsers,
  prospects: nextProspects,
  overdueTasks: nextOverdue,
  assignments: nextAssignments,
  clientDependencies: nextDependencies,
  calendarDeliveries: nextDeliveries,
  calendarDueDates,
  calendarOverdueDates,
  userTaskColorDots: nextColorDots,
  calendarTasksByDate: nextCalendarByDate,
  exchangeRate,
} = {}) {
  const replace = (target, source) => {
    if (Array.isArray(source)) target.splice(0, target.length, ...source);
  };
  replace(clients, nextClients);
  replace(projects, nextProjects);
  replace(trashedProjects, nextTrashedProjects ?? []);
  replace(tasks, nextTasks);
  replace(timeEntries, nextEntries);
  replace(taskHistory, nextHistory);
  replace(projectBilling, nextBilling);
  replace(users, nextUsers);
  replace(prospects, nextProspects);
  replace(overdueTasks, nextOverdue ?? []);
  replace(assignments, nextAssignments ?? []);
  replace(clientDependencies, nextDependencies ?? []);
  replace(calendar.deliveries, nextDeliveries ?? []);
  calendar.days.splice(0, calendar.days.length, ...buildCurrentCalendarDays(calendarDueDates, calendarOverdueDates));
  if (nextColorDots !== undefined) {
    replaceObject(userTaskColorDots, nextColorDots ?? { byUser: {}, byDate: {} });
  }
  if (nextCalendarByDate !== undefined) {
    replaceObject(calendarTasksByDate, nextCalendarByDate ?? {});
  }
  if (exchangeRate !== undefined) {
    runtimeMeta.exchangeRate = exchangeRate;
  }
}

export function clearRuntimeData() {
  replaceRuntimeData({
    clients: [],
    projects: [],
    trashedProjects: [],
    tasks: [],
    timeEntries: [],
    taskHistory: [],
    projectBilling: [],
    users: [],
    prospects: [],
    overdueTasks: [],
    assignments: [],
    clientDependencies: [],
    calendarDeliveries: [],
    userTaskColorDots: { byUser: {}, byDate: {} },
    calendarTasksByDate: {},
    exchangeRate: null,
  });
}
