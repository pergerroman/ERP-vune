import { clients as runtimeClients, projects, tasks, timeEntries, users } from '../data/mock-data.js';
import { DEFAULT_TIMEZONE, localDateKey } from '../utils/formatters.js';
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

function formatTopbarDate(now = new Date(), timezone = DEFAULT_TIMEZONE) {
  const tz = timezone || DEFAULT_TIMEZONE;
  const options = {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  };
  let dateText;
  try {
    dateText = new Intl.DateTimeFormat('es-AR', { ...options, timeZone: tz }).format(now);
  } catch {
    dateText = new Intl.DateTimeFormat('es-AR', options).format(now);
  }
  const dateValue = localDateKey(now, tz)
    || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return { dateText, dateValue };
}

function resolveShellState({
  route = 'inicio',
  selectedClient = 'all',
  clients = [],
  profile = null,
  avatarColor = null,
  unreadCount = 0,
  currentUserId = null,
  effectiveRole = undefined,
  realRole = undefined,
  timezone = undefined,
} = {}) {
  const resolvedTimezone = timezone || profile?.timezone || DEFAULT_TIMEZONE;
  const { dateText, dateValue } = formatTopbarDate(new Date(), resolvedTimezone);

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

  return {
    route,
    dateText,
    dateValue,
    resolvedTimezone,
    filterableClients,
    effectiveSelectedClient,
    displayName,
    initials,
    avatarBg,
    avatarFg,
    timeFormat,
    roleLabel,
    unreadCount: Math.max(0, Number(unreadCount) || 0),
    avatarUrl: profile?.avatar_url || '',
  };
}

function buildClientOptionsHtml(filterableClients, effectiveSelectedClient) {
  return `<option value="all" ${effectiveSelectedClient === 'all' ? 'selected' : ''}>Todos los clientes</option>${filterableClients
    .map((client) => `<option value="${escapeHtml(client.id)}" ${effectiveSelectedClient === client.id ? 'selected' : ''}>${escapeHtml(client.name)}</option>`)
    .join('')}`;
}

export function renderShell(
  content,
  options = {}
) {
  const {
    route,
    dateText,
    dateValue,
    resolvedTimezone,
    filterableClients,
    effectiveSelectedClient,
    displayName,
    initials,
    avatarBg,
    avatarFg,
    timeFormat,
    roleLabel,
    unreadCount,
    avatarUrl,
  } = resolveShellState(options);

  return `
    <header class="topbar fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-[var(--border-default)] bg-white px-6">
      <div class="topbar-left flex min-w-0 items-center gap-3 sm:gap-5">
        <button id="sidebar-toggle" class="sidebar-toggle grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-[var(--surface-hover)]" type="button" aria-label="Abrir menú de navegación" aria-expanded="false" aria-controls="app-sidebar">${icon('menu')}</button>
        <img class="topbar-logo h-8 w-[88px] shrink-0 object-contain object-left" src="/assets/vune-logo.svg" alt="Vuné" />
        <span aria-hidden="true" class="topbar-divider h-5 w-px bg-[var(--border-default)]"></span>
        <time class="topbar-date text-[13px] muted" datetime="${dateValue}">${escapeHtml(dateText)}</time>
      </div>
      <div class="topbar-right flex shrink-0 items-center gap-2 sm:gap-3">
        <label class="sr-only" for="client-filter">Filtrar por cliente</label>
        <select id="client-filter" class="h-9 max-w-48 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-white px-3 text-[13px]">
          ${buildClientOptionsHtml(filterableClients, effectiveSelectedClient)}
        </select>
        <button id="topbar-new-task" class="topbar-new-task shrink-0 whitespace-nowrap rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[13px] font-medium text-[var(--action-primary-fg)] transition-opacity hover:opacity-85" type="button">+ Nueva tarea</button>
        <div id="topbar-timer-pill" class="topbar-timer-pill flex h-10 items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-app)] px-2 transition-colors">
          <span id="active-task-label" class="active-task-label max-w-36 truncate text-[11px] muted"></span>
          <output class="tabular-nums px-1 text-[13px]" id="live-timer" aria-live="off">00:00:00</output>
          <button aria-label="Iniciar cronómetro" aria-pressed="false" class="timer-toggle flex h-8 w-8 items-center justify-center rounded-full transition-colors" id="timer-toggle" type="button">${icon('play_arrow')}</button>
        </div>
        <div class="relative">
          <button aria-label="Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}" class="topbar-notifications relative flex h-9 w-9 items-center justify-center rounded-full muted transition-colors hover:bg-[var(--surface-hover)]" type="button" aria-expanded="false" aria-controls="notifications-panel">${icon('notifications')}${unreadCount ? '<span class="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--vune-burgundy)]"></span>' : ''}</button>
          <div id="notifications-panel" class="fixed left-3 right-3 top-[64px] z-50 hidden overflow-hidden rounded-2xl border border-[var(--border-default)] bg-white p-3 shadow-sm min-[701px]:absolute min-[701px]:left-auto min-[701px]:right-0 min-[701px]:top-11 min-[701px]:w-80" role="region" aria-label="Notificaciones"></div>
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
        <div class="sidebar-mobile-action flex-col gap-2">
          <button id="sidebar-new-task" class="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--action-primary-bg)] px-4 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)]" type="button">
            ${icon('add')}<span>Nueva tarea</span>
          </button>
          <button id="sidebar-notifications" class="flex w-full items-center justify-between gap-2 rounded-full border border-[var(--border-default)] bg-white px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]" type="button" aria-controls="notifications-panel" aria-expanded="false" aria-label="Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}">
            <span class="flex items-center gap-2">${icon('notifications')}<span>Notificaciones</span></span>
            <span id="sidebar-notifications-badge" class="tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${unreadCount ? 'bg-[var(--vune-burgundy)] text-white' : 'bg-[var(--surface-subtle)] muted'}">${unreadCount}</span>
          </button>
        </div>
        <nav aria-label="Navegación principal" class="space-y-1">${navigation.map((item) => renderNavLink(item, route)).join('')}</nav>
      </div>
      <div class="space-y-3">
        <nav aria-label="Soporte y mejoras" class="space-y-1">${supportNavigation.map((item) => renderNavLink(item, route)).join('')}</nav>
        <div class="space-y-2 border-t border-[var(--border-default)] pt-3">
          <nav aria-label="Cuenta" class="space-y-1">
            <a href="#perfil" data-route="perfil" class="sidebar-avatar-card ${route === 'perfil' ? 'active-nav' : ''}" ${route === 'perfil' ? 'aria-current="page"' : ''} title="${escapeHtml(displayName)} · ${escapeHtml(roleLabel)}" aria-label="Perfil de ${escapeHtml(displayName)} (${escapeHtml(roleLabel)})">
              <span class="sidebar-avatar" data-user-avatar style="background-color:${escapeHtml(avatarBg)};color:${escapeHtml(avatarFg)}">${avatarUrl ? `<img src="${escapeHtml(avatarUrl)}" alt="Foto de perfil de ${escapeHtml(displayName)}" class="h-full w-full rounded-full object-cover" />` : escapeHtml(initials)}</span>
              <span class="sidebar-avatar-meta min-w-0">
                <span class="sidebar-avatar-name block truncate text-[13px] font-semibold leading-tight">${escapeHtml(displayName)}</span>
                <span class="sidebar-avatar-role block truncate text-[11px] leading-tight muted">${escapeHtml(roleLabel)}</span>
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
    </main>${renderNewTaskModal({ projects, profiles: users, tasks, timeEntries, timeFormat, timezone: resolvedTimezone })}`;
}

function findRouteLink(target) {
  const el = target?.nodeType === 3 ? target.parentElement : target;
  if (!el) return null;
  if (typeof el.closest === 'function') return el.closest('a[data-route]');
  let cur = el;
  while (cur) {
    if (cur.dataset?.route && (cur.tagName === 'A' || cur.matches?.('a[data-route]'))) return cur;
    cur = cur.parentElement ?? null;
  }
  return null;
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
  onRouteIntent = () => {},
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
  sidebar?.querySelectorAll('[data-route], #sidebar-sign-out, #sidebar-new-task, #sidebar-notifications').forEach((item) => {
    item.addEventListener('click', () => setSidebarOpen(false));
  });

  let lastIntentRoute = null;
  const handleRouteIntent = (event) => {
    const link = findRouteLink(event?.target);
    const route = link?.dataset?.route;
    if (!route || route === lastIntentRoute) return;
    lastIntentRoute = route;
    onRouteIntent(route);
  };
  sidebar?.addEventListener('mouseover', handleRouteIntent);
  sidebar?.addEventListener('focusin', handleRouteIntent);
  sidebar?.addEventListener('touchstart', handleRouteIntent, { passive: true });

  document.querySelector('#client-filter')?.addEventListener('change', (event) => onClientChange(event.target.value));
  document.querySelector('#topbar-new-task')?.addEventListener('click', onNewTask);
  document.querySelector('#sidebar-new-task')?.addEventListener('click', onNewTask);
  document.querySelector('#sidebar-sign-out')?.addEventListener('click', onSignOut);

  const notificationButton = document.querySelector('.topbar-notifications');
  const sidebarNotificationButton = document.querySelector('#sidebar-notifications');
  const notificationPanel = document.querySelector('#notifications-panel');

  const syncExpanded = (expanded) => {
    notificationButton?.setAttribute('aria-expanded', String(expanded));
    sidebarNotificationButton?.setAttribute('aria-expanded', String(expanded));
  };

  const toggleNotifications = async ({ forceOpen = false } = {}) => {
    if (!notificationPanel) return;
    const isCurrentlyOpen = !notificationPanel.classList.contains('hidden');
    const nextOpen = forceOpen ? true : !isCurrentlyOpen;
    notificationPanel.classList.toggle('hidden', !nextOpen);
    syncExpanded(nextOpen);
    if (nextOpen) await onNotifications(notificationPanel);
  };

  notificationButton?.addEventListener('click', () => toggleNotifications());
  sidebarNotificationButton?.addEventListener('click', () => toggleNotifications({ forceOpen: true }));

  if (shellKeydownCleanup) {
    shellKeydownCleanup();
    shellKeydownCleanup = null;
  }
  const onKeyDown = (event) => {
    if (event.key !== 'Escape') return;
    if (sidebar?.classList.contains('is-open')) setSidebarOpen(false);
    if (notificationPanel && !notificationPanel.classList.contains('hidden')) {
      notificationPanel.classList.add('hidden');
      syncExpanded(false);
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

export function updateShellChrome(options = {}) {
  const {
    route,
    dateText,
    dateValue,
    filterableClients,
    effectiveSelectedClient,
    displayName,
    initials,
    avatarBg,
    avatarFg,
    roleLabel,
    unreadCount,
    avatarUrl,
  } = resolveShellState(options);

  setActiveNavigation(route);

  const dateEl = document.querySelector('.topbar-date');
  if (dateEl) {
    if (dateEl.textContent !== dateText) dateEl.textContent = dateText;
    if (dateEl.getAttribute('datetime') !== dateValue) dateEl.setAttribute('datetime', dateValue);
  }

  const clientSelect = document.querySelector('#client-filter');
  if (clientSelect) {
    const expectedSig = ['all\0Todos los clientes', ...filterableClients.map((c) => `${c.id}\0${c.name || ''}`)].join('\n');
    const currentSig = [...(clientSelect.options || [])].map((opt) => `${opt.value}\0${opt.textContent || ''}`).join('\n');
    if (currentSig !== expectedSig) {
      const hadFocus = document.activeElement === clientSelect;
      clientSelect.innerHTML = buildClientOptionsHtml(filterableClients, effectiveSelectedClient);
      clientSelect.value = effectiveSelectedClient;
      if (hadFocus) clientSelect.focus({ preventScroll: true });
    } else if (document.activeElement !== clientSelect && clientSelect.value !== effectiveSelectedClient) {
      clientSelect.value = effectiveSelectedClient;
    }
  }

  const avatarCard = document.querySelector('.sidebar-avatar-card');
  if (avatarCard) {
    avatarCard.setAttribute('href', '#perfil');
    avatarCard.setAttribute('title', `${displayName} · ${roleLabel}`);
    avatarCard.setAttribute('aria-label', `Perfil de ${displayName} (${roleLabel})`);
    const avatarCircle = avatarCard.querySelector('[data-user-avatar]');
    if (avatarCircle) {
      avatarCircle.style.backgroundColor = avatarBg;
      avatarCircle.style.color = avatarFg;
      const existingImg = avatarCircle.querySelector('img');
      if (avatarUrl) {
        if (!existingImg || existingImg.getAttribute('src') !== avatarUrl) {
          avatarCircle.innerHTML = `<img src="${escapeHtml(avatarUrl)}" alt="Foto de perfil de ${escapeHtml(displayName)}" class="h-full w-full rounded-full object-cover" />`;
        } else {
          existingImg.setAttribute('alt', `Foto de perfil de ${displayName}`);
        }
      } else if (existingImg || avatarCircle.textContent !== initials) {
        avatarCircle.textContent = initials;
      }
    }
    const nameEl = avatarCard.querySelector('.sidebar-avatar-name');
    if (nameEl && nameEl.textContent !== displayName) nameEl.textContent = displayName;
    const roleEl = avatarCard.querySelector('.sidebar-avatar-role');
    if (roleEl && roleEl.textContent !== roleLabel) roleEl.textContent = roleLabel;
  }

  const bellBtn = document.querySelector('.topbar-notifications');
  if (bellBtn) {
    bellBtn.setAttribute('aria-label', `Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}`);
    const dot = bellBtn.querySelector('span.rounded-full');
    if (unreadCount > 0 && !dot) {
      const nextDot = document.createElement('span');
      nextDot.className = 'absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--vune-burgundy)]';
      bellBtn.appendChild(nextDot);
    } else if (unreadCount === 0 && dot) {
      dot.remove();
    }
  }

  const sidebarBell = document.querySelector('#sidebar-notifications');
  if (sidebarBell) {
    sidebarBell.setAttribute('aria-label', `Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}`);
  }
  const sidebarBadge = document.querySelector('#sidebar-notifications-badge');
  if (sidebarBadge) {
    sidebarBadge.textContent = String(unreadCount);
    sidebarBadge.className = `tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${unreadCount ? 'bg-[var(--vune-burgundy)] text-white' : 'bg-[var(--surface-subtle)] muted'}`;
  }
}
