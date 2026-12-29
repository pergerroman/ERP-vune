import { clients as runtimeClients, projects, tasks, timeEntries, users } from '../data/mock-data.js';
import { escapeHtml } from '../utils/html.js';
import { isClientVisibleOnInicio } from '../utils/visibility.js';
import { renderNewTaskModal } from './TaskModal.js';

const navigation = [
  ['home', 'Inicio', 'inicio'],
  ['schedule', 'Tiempo día', 'tiempo-dia'],
  ['folder', 'Proyectos', 'proyectos'],
  ['calendar_today', 'Calendario', 'calendario'],
  ['group', 'Clientes', 'clientes'],
  ['request_quote', 'Presupuestos', 'presupuestos'],
  ['receipt_long', 'Facturación/reportes', 'facturacion-reportes'],
];
const supportNavigation = [
  ['confirmation_number', 'Ticketera', 'ticketera'],
];
const accountNavigation = [
  ['settings', 'Configuración', 'configuracion'],
];
const icon = (name) => `<span aria-hidden="true" class="material-symbols-outlined">${name}</span>`;
let shellKeydownCleanup = null;

function renderNavLink([symbol, label, route], activeRoute) {
  const active = route === activeRoute;
  return `<a data-route="${route}" title="${escapeHtml(label)}" class="sidebar-link flex items-center gap-3 rounded-lg px-3 py-2 transition-colors ${active ? 'active-nav' : 'muted hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'}" href="#${route}" ${active ? 'aria-current="page"' : ''}>
    ${icon(symbol)}<span class="sidebar-label whitespace-nowrap text-[13px]">${escapeHtml(label)}</span>
  </a>`;
}

export function renderShell(
  content,
  {
    route = 'inicio',
    selectedClient = 'all',
    clients = [],
    profile = null,
    avatarColor = null,
    unreadCount = 0,
    currentUserId = null,
    effectiveRole = undefined,
    realRole = undefined,
  } = {}
) {
  const now = new Date();
  const dateText = new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(now);
  const dateValue = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const effectiveUserId = currentUserId ?? profile?.id ?? null;
  const sourceClients = Array.isArray(clients) && clients.length ? clients : runtimeClients;
  const filterableClients = route === 'inicio'
    ? sourceClients.filter((client) => isClientVisibleOnInicio(client, effectiveUserId))
    : sourceClients;
  const effectiveSelectedClient = selectedClient === 'all' || filterableClients.some((c) => c.id === selectedClient)
    ? selectedClient
    : 'all';

  const displayName = profile?.full_name || profile?.name || 'Equipo';
  const initials = profile?.avatar_initials
    || profile?.initials
    || displayName.split(/\s+/).map((part) => part[0]).filter(Boolean).join('').slice(0, 2).toUpperCase()
    || 'EV';
  const avatarBg = avatarColor?.hex_color || '#1E1E1E';
  const avatarFg = avatarColor?.text_color || '#F6F3EC';
  const timeFormat = profile?.time_format === '12h' ? '12h' : '24h';
  const resolvedRealRole = realRole ?? profile?.role ?? 'designer';
  const resolvedEffectiveRole = effectiveRole ?? resolvedRealRole;
  const roleLabel = resolvedEffectiveRole === 'admin'
    ? 'Administrador'
    : resolvedEffectiveRole === 'designer'
      ? (resolvedRealRole === 'admin' ? 'Diseño (vista)' : 'Diseño')
      : resolvedEffectiveRole;

  return `
    <header class="topbar fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-[var(--border-default)] bg-white px-6">
      <div class="flex min-w-0 items-center gap-3 sm:gap-5">
        <button id="sidebar-toggle" class="sidebar-toggle grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-[var(--surface-hover)]" type="button" aria-label="Abrir menú de navegación" aria-expanded="false" aria-controls="app-sidebar">${icon('menu')}</button>
        <img class="topbar-logo h-8 w-[88px] shrink-0 object-contain object-left" src="/assets/vune-logo.svg" alt="Vuné" />
        <span aria-hidden="true" class="topbar-divider h-5 w-px bg-[var(--border-default)]"></span>
        <time class="topbar-date text-[13px] muted" datetime="${dateValue}">${escapeHtml(dateText)}</time>
      </div>
      <div class="flex shrink-0 items-center gap-2 sm:gap-3">
        <label class="sr-only" for="client-filter">Filtrar por cliente</label>
        <select id="client-filter" class="h-9 max-w-48 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-white px-3 text-[13px]">
          <option value="all" ${effectiveSelectedClient === 'all' ? 'selected' : ''}>Todos los clientes</option>
          ${filterableClients.map((client) => `<option value="${escapeHtml(client.id)}" ${effectiveSelectedClient === client.id ? 'selected' : ''}>${escapeHtml(client.name)}</option>`).join('')}
        </select>
        <button id="topbar-new-task" class="topbar-new-task shrink-0 whitespace-nowrap rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[13px] font-medium text-[var(--action-primary-fg)] transition-opacity hover:opacity-85" type="button">+ Nueva tarea</button>
        <div id="topbar-timer-pill" class="topbar-timer-pill flex h-10 items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-app)] px-2 transition-colors">
          <span id="active-task-label" class="active-task-label max-w-36 truncate text-[11px] muted"></span>
          <output class="tabular-nums px-1 text-[13px]" id="live-timer" aria-live="off">00:00:00</output>
          <button aria-label="Iniciar cronómetro" aria-pressed="false" class="timer-toggle flex h-8 w-8 items-center justify-center rounded-full transition-colors" id="timer-toggle" type="button">${icon('play_arrow')}</button>
        </div>
        <div class="relative">
          <button aria-label="Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}" class="topbar-notifications relative flex h-9 w-9 items-center justify-center rounded-full muted transition-colors hover:bg-[var(--surface-hover)]" type="button" aria-expanded="false" aria-controls="notifications-panel">${icon('notifications')}${unreadCount ? '<span class="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--vune-burgundy)]"></span>' : ''}</button>
          <div id="notifications-panel" class="absolute right-0 top-11 z-50 hidden w-80 overflow-hidden rounded-2xl border border-[var(--border-default)] bg-white p-3 shadow-sm" role="region" aria-label="Notificaciones"></div>
        </div>
      </div>
    </header>
    <div id="sidebar-backdrop" class="sidebar-backdrop fixed inset-0 top-14 z-[35] hidden bg-black/25" aria-hidden="true"></div>
    <aside id="app-sidebar" class="sidebar fixed bottom-0 left-0 top-14 z-[42] flex w-[var(--sidebar-width)] flex-col justify-between gap-4 overflow-y-auto border-r border-[var(--border-default)] bg-[var(--bg-sidebar)] p-4">
      <div class="space-y-5">
        <div class="sidebar-brand flex items-center gap-3 px-2 pt-1">
          <span class="sidebar-brand-copy whitespace-nowrap">
            <span class="block text-[14px] font-semibold">Estudio Vuné</span>
            <span class="block text-[11px] muted">ERP interno</span>
          </span>
        </div>
        <button id="sidebar-new-task" class="sidebar-mobile-action w-full items-center justify-center gap-2 rounded-full bg-[var(--action-primary-bg)] px-4 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)]" type="button">
          ${icon('add')}<span>Nueva tarea</span>
        </button>
        <nav aria-label="Navegación principal" class="space-y-1">${navigation.map((item) => renderNavLink(item, route)).join('')}</nav>
      </div>
      <div class="space-y-3">
        <nav aria-label="Soporte y mejoras" class="space-y-1">${supportNavigation.map((item) => renderNavLink(item, route)).join('')}</nav>
        <div class="space-y-2 border-t border-[var(--border-default)] pt-3">
          <nav aria-label="Cuenta" class="space-y-1">
            <a href="#perfil" data-route="perfil" class="sidebar-avatar-card ${route === 'perfil' ? 'active-nav' : ''}" ${route === 'perfil' ? 'aria-current="page"' : ''} title="${escapeHtml(displayName)} · ${escapeHtml(roleLabel)}" aria-label="Perfil de ${escapeHtml(displayName)} (${escapeHtml(roleLabel)})">
              <span class="sidebar-avatar" data-user-avatar style="background-color:${escapeHtml(avatarBg)};color:${escapeHtml(avatarFg)}">${profile?.avatar_url ? `<img src="${escapeHtml(profile.avatar_url)}" alt="Foto de perfil de ${escapeHtml(displayName)}" class="h-full w-full rounded-full object-cover" />` : escapeHtml(initials)}</span>
              <span class="sidebar-avatar-meta min-w-0">
                <span class="block truncate text-[13px] font-semibold leading-tight">${escapeHtml(displayName)}</span>
                <span class="block truncate text-[11px] leading-tight muted">${escapeHtml(roleLabel)}</span>
              </span>
            </a>
            ${accountNavigation.map((item) => renderNavLink(item, route)).join('')}
          </nav>
          <button title="Cerrar sesión" class="sidebar-link flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] muted transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--status-danger-fg)]" id="sidebar-sign-out" type="button">${icon('logout')}<span class="sidebar-label whitespace-nowrap">Cerrar sesión</span></button>
        </div>
      </div>
    </aside>
    <main class="main-content ml-[var(--sidebar-width)] min-h-screen pt-14" id="main-content">
      <div class="main-inner mx-auto max-w-[1200px] space-y-6 px-6 py-6" id="page-content">${content}</div>
    </main>${renderNewTaskModal({ projects, profiles: users, tasks, timeEntries, timeFormat })}`;
}

export function bindShell({
  timer,
  onClientChange = () => {},
  onTimerTick = () => {},
  onTimerStart = () => {},
  onTimerStop = () => {},
  onTimerStartRequest = () => {},
  onNewTask = () => {},
  onSignOut = () => {},
  onNotifications = () => {},
} = {}) {
  const toggle = document.querySelector('#timer-toggle');
  const timerPill = document.querySelector('#topbar-timer-pill');
  const updateTimerButton = ({ running }) => {
    if (!toggle) return;
    toggle.innerHTML = icon(running ? 'stop' : 'play_arrow');
    toggle.setAttribute('aria-label', running ? 'Detener cronómetro' : 'Iniciar cronómetro');
    toggle.setAttribute('aria-pressed', String(Boolean(running)));
    toggle.classList.toggle('timer-active', Boolean(running));
    toggle.classList.toggle('timer-running', Boolean(running));
    timerPill?.classList.toggle('is-running', Boolean(running));
  };

  toggle?.addEventListener('click', () => {
    if (timer?.isRunning?.()) timer.stop();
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
  sidebar?.querySelectorAll('[data-route], #sidebar-sign-out, #sidebar-new-task').forEach((item) => {
    item.addEventListener('click', () => setSidebarOpen(false));
  });

  document.querySelector('#client-filter')?.addEventListener('change', (event) => onClientChange(event.target.value));
  document.querySelector('#topbar-new-task')?.addEventListener('click', onNewTask);
  document.querySelector('#sidebar-new-task')?.addEventListener('click', onNewTask);
  document.querySelector('#sidebar-sign-out')?.addEventListener('click', onSignOut);

  const notificationButton = document.querySelector('.topbar-notifications');
  const notificationPanel = document.querySelector('#notifications-panel');
  notificationButton?.addEventListener('click', async () => {
    if (!notificationPanel) return;
    const isOpen = !notificationPanel.classList.contains('hidden');
    notificationPanel.classList.toggle('hidden', isOpen);
    notificationButton.setAttribute('aria-expanded', String(!isOpen));
    if (!isOpen) await onNotifications(notificationPanel);
  });

  if (shellKeydownCleanup) {
    shellKeydownCleanup();
    shellKeydownCleanup = null;
  }
  const onKeyDown = (event) => {
    if (event.key !== 'Escape') return;
    if (sidebar?.classList.contains('is-open')) setSidebarOpen(false);
    if (notificationPanel && !notificationPanel.classList.contains('hidden')) {
      notificationPanel.classList.add('hidden');
      notificationButton?.setAttribute('aria-expanded', 'false');
    }
  };
  document.addEventListener('keydown', onKeyDown);
  shellKeydownCleanup = () => document.removeEventListener('keydown', onKeyDown);

  timer?.setCallbacks?.({
    onTick: ({ label, entry }) => {
      const liveTimer = document.querySelector('#live-timer');
      if (liveTimer) liveTimer.textContent = label;
      const taskLabel = document.querySelector('#active-task-label');
      if (taskLabel) taskLabel.textContent = entry?.description ?? '';
      onTimerTick();
    },
    onStateChange: updateTimerButton,
    onStart: onTimerStart,
    onStop: onTimerStop,
  });

  updateTimerButton({ running: Boolean(timer?.isRunning?.()) });
}

export function setActiveNavigation(route) {
  document.querySelectorAll('nav [data-route]').forEach((link) => {
    const active = link.dataset.route === route;
    link.classList.toggle('active-nav', active);
    if (link.classList.contains('sidebar-link')) {
      link.classList.toggle('muted', !active);
    }
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}
