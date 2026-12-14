import { clients, users } from '../data/mock-data.js';
import { escapeHtml } from '../utils/html.js';
import { projects } from '../data/mock-data.js';
import { renderNewTaskModal } from './TaskModal.js';

const navigation = [
  ['home', 'Inicio', 'inicio'], ['schedule', 'Tiempo día', 'tiempo-dia'], ['folder', 'Proyectos', 'proyectos'],
  ['calendar_today', 'Calendario', 'calendario'], ['group', 'Clientes', 'clientes'], ['request_quote', 'Presupuestos', 'presupuestos'],
  ['receipt_long', 'Facturación/reportes', 'facturacion-reportes'],
];
const accountNavigation = [['person', 'Perfil', 'perfil'], ['settings', 'Configuración', 'configuracion']];
const icon = (name) => `<span aria-hidden="true" class="material-symbols-outlined">${name}</span>`;

function renderNavLink([symbol, label, route], activeRoute) {
  const active = route === activeRoute;
  return `<a data-route="${route}" title="${escapeHtml(label)}" class="sidebar-link flex items-center gap-3 rounded-lg px-3 py-2 transition-colors ${active ? 'active-nav' : 'muted hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'}" href="#${route}" ${active ? 'aria-current="page"' : ''}>
    ${icon(symbol)}<span class="sidebar-label whitespace-nowrap text-[13px]">${label}</span>
  </a>`;
}

export function renderShell(content, { route = 'inicio', selectedClient = 'all', profile = null, avatarColor = null, unreadCount = 0 } = {}) {
  const now = new Date();
  const dateText = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).format(now);
  const dateValue = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const displayName = profile?.full_name || profile?.name || 'Equipo';
  const initials = profile?.avatar_initials || profile?.initials || displayName.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  const avatarBg = avatarColor?.hex_color || '#1E1E1E';
  const avatarFg = avatarColor?.text_color || '#F6F3EC';
  return `
    <header class="topbar fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-[var(--border-default)] bg-white px-6">
      <div class="flex items-center gap-3 sm:gap-5">
        <button id="sidebar-toggle" class="sidebar-toggle grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-[var(--surface-hover)]" type="button" aria-label="Abrir menú de navegación" aria-expanded="false" aria-controls="app-sidebar">${icon('menu')}</button>
        <img class="topbar-logo h-8 w-[88px] object-contain object-left" src="/assets/vune-logo.svg" alt="Vuné" />
        <span aria-hidden="true" class="topbar-divider h-5 w-px bg-[var(--border-default)]"></span>
        <time class="topbar-date text-[13px] muted" datetime="${dateValue}">${dateText}</time>
      </div>
      <div class="flex items-center gap-3">
        <label class="sr-only" for="client-filter">Filtrar por cliente</label>
        <select id="client-filter" class="h-9 max-w-48 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-white px-3 text-[13px]">
          <option value="all" ${selectedClient === 'all' ? 'selected' : ''}>Todos los clientes</option>
          ${clients.map((client) => `<option value="${escapeHtml(client.id)}" ${selectedClient === client.id ? 'selected' : ''}>${escapeHtml(client.name)}</option>`).join('')}
        </select>
        <button class="topbar-new-task shrink-0 whitespace-nowrap rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[13px] font-medium text-[var(--action-primary-fg)] transition-opacity hover:opacity-85" type="button">+ Nueva tarea</button>
        <div class="flex h-10 items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-app)] px-2">
          <span id="active-task-label" class="active-task-label max-w-36 truncate text-[11px] muted"></span>
          <output class="tabular-nums px-1 text-[13px]" id="live-timer" aria-live="off">00:00:00</output>
          <button aria-label="Iniciar cronómetro" aria-pressed="false" class="timer-toggle flex h-8 w-8 items-center justify-center rounded-full timer-active transition-colors" id="timer-toggle" type="button">${icon('play_arrow')}</button>
        </div>
        <div class="relative"><button aria-label="Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}" class="topbar-notifications relative flex h-9 w-9 items-center justify-center rounded-full muted transition-colors hover:bg-[var(--surface-hover)]" type="button" aria-expanded="false">${icon('notifications')}${unreadCount ? '<span class="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--vune-burgundy)]"></span>' : ''}</button><div id="notifications-panel" class="absolute right-0 top-11 z-50 hidden w-80 overflow-hidden rounded-2xl border border-[var(--border-default)] bg-white p-3 shadow-sm" role="region" aria-label="Notificaciones"></div></div>
        <button aria-label="Cerrar sesión, ${escapeHtml(displayName)}" class="topbar-avatar grid h-8 w-8 place-items-center overflow-hidden rounded-full border border-[var(--border-default)] p-0 text-[11px] font-semibold" style="background-color:${escapeHtml(avatarBg)};color:${escapeHtml(avatarFg)}" id="sign-out" type="button">${profile?.avatar_url ? `<img src="${escapeHtml(profile.avatar_url)}" alt="Foto de perfil de ${escapeHtml(displayName)}" class="h-full w-full rounded-full object-cover" />` : escapeHtml(initials)}</button>
      </div>
    </header>
    <div id="sidebar-backdrop" class="sidebar-backdrop fixed inset-0 top-14 z-[35] hidden bg-black/25" aria-hidden="true"></div>
    <aside id="app-sidebar" class="sidebar fixed bottom-0 left-0 top-14 z-[42] flex w-[var(--sidebar-width)] flex-col justify-between border-r border-[var(--border-default)] bg-[var(--bg-sidebar)] p-4">
      <div class="space-y-6">
        <div class="sidebar-brand flex items-center gap-3 px-2 pt-1"><span class="sidebar-brand-copy whitespace-nowrap"><span class="block text-[14px] font-semibold">Estudio Vuné</span><span class="block text-[11px] muted">ERP interno</span></span></div>
        <nav aria-label="Navegación principal" class="space-y-1">${navigation.map((item) => renderNavLink(item, route)).join('')}</nav>
      </div>
      <nav aria-label="Cuenta" class="space-y-1 border-t border-[var(--border-default)] pt-4">${accountNavigation.map((item) => renderNavLink(item, route)).join('')}<button title="Cerrar sesión" class="sidebar-link flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] muted transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]" id="sidebar-sign-out" type="button">${icon('logout')}<span class="sidebar-label whitespace-nowrap">Cerrar sesión</span></button></nav>
    </aside>
    <main class="main-content ml-[var(--sidebar-width)] min-h-screen pt-14" id="main-content">
      <div class="main-inner mx-auto max-w-[1200px] space-y-6 px-6 py-6" id="page-content">${content}</div>
    </main>${renderNewTaskModal({ projects, profiles: users })}`;
}

export function bindShell({ timer, onClientChange, onTimerTick = () => {}, onTimerStart = () => {}, onTimerStop = () => {}, onTimerStartRequest = () => {}, onNewTask = () => {}, onSignOut = () => {}, onNotifications = () => {} }) {
  const toggle = document.querySelector('#timer-toggle');
  const updateTimerButton = ({ running }) => {
    toggle.innerHTML = icon(running ? 'stop' : 'play_arrow');
    toggle.setAttribute('aria-label', running ? 'Detener cronómetro' : 'Iniciar cronómetro');
    toggle.setAttribute('aria-pressed', String(running));
    toggle.classList.toggle('timer-running', running);
  };
  toggle.addEventListener('click', () => {
    if (timer.isRunning()) timer.stop();
    else onTimerStartRequest();
  });
  const sidebar = document.querySelector('#app-sidebar');
  const sidebarToggle = document.querySelector('#sidebar-toggle');
  const sidebarBackdrop = document.querySelector('#sidebar-backdrop');
  const setSidebarOpen = (open) => {
    if (!sidebar || !sidebarToggle) return;
    sidebar.classList.toggle('is-open', open);
    sidebarBackdrop?.classList.toggle('hidden', !open);
    sidebarToggle.setAttribute('aria-expanded', String(open));
    sidebarToggle.setAttribute('aria-label', open ? 'Cerrar menú de navegación' : 'Abrir menú de navegación');
    sidebarToggle.innerHTML = icon(open ? 'close' : 'menu');
  };
  sidebarToggle?.addEventListener('click', () => setSidebarOpen(!sidebar?.classList.contains('is-open')));
  sidebarBackdrop?.addEventListener('click', () => setSidebarOpen(false));
  sidebar?.querySelectorAll('[data-route], #sidebar-sign-out').forEach((item) => item.addEventListener('click', () => setSidebarOpen(false)));
  document.querySelector('#client-filter').addEventListener('change', (event) => onClientChange(event.target.value));
  document.querySelector('.topbar-new-task').addEventListener('click', onNewTask);
  document.querySelector('#sign-out').addEventListener('click', onSignOut);
  document.querySelector('#sidebar-sign-out').addEventListener('click', onSignOut);
  const notificationButton = document.querySelector('.topbar-notifications');
  notificationButton.addEventListener('click', async () => {
    const panel = document.querySelector('#notifications-panel');
    const isOpen = !panel.classList.contains('hidden');
    panel.classList.toggle('hidden', isOpen);
    notificationButton.setAttribute('aria-expanded', String(!isOpen));
    if (!isOpen) await onNotifications(panel);
  });
  timer.setCallbacks({
    onTick: ({ label, entry }) => {
      document.querySelector('#live-timer').textContent = label;
      const taskLabel = document.querySelector('#active-task-label');
      if (taskLabel) taskLabel.textContent = entry?.description ?? '';
      onTimerTick();
    },
    onStateChange: updateTimerButton,
    onStart: onTimerStart,
    onStop: onTimerStop,
  });
  updateTimerButton({ running: timer.isRunning() });
}

export function setActiveNavigation(route) {
  document.querySelectorAll('[data-route]').forEach((link) => {
    const active = link.dataset.route === route;
    link.classList.toggle('active-nav', active);
    link.classList.toggle('muted', !active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}
