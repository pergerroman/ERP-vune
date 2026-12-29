import './styles/vune-tokens.css';
import { bindShell, renderShell, updateShellChrome } from './components/Shell.js';
import { bindNewTaskModal } from './components/TaskModal.js';
import { clampOnboardingPosition, clearOnboardingHighlights, getOnboardingCard, mountOnboardingGuide } from './components/OnboardingGuide.js';
import { createDocumentSignedUrl, listDocuments as listBillingDocuments } from './services/documents.js';
import { bindLogin, renderLogin } from './pages/Login.js';
import { isSupabaseConfigured, supabase } from './lib/supabase.js';
import { clearRuntimeData } from './data/mock-data.js';
import { clearAvatarUrlCache, DEFAULT_BACKGROUND_COLORS, getInternalProfile, getSession, listBackgroundColors, onAuthStateChange, removeProfileAvatar, resetPassword, signIn, signOut, updateInternalProfile, updatePassword, uploadProfileAvatar } from './services/auth.js';
import { convertProspectToClient, createClient, createProspect, deleteClient, updateClient } from './services/clients.js';
import { createProject, createProjectTemplate, createUserKpi, deleteProjectTemplate, deleteUserKpi, getHourlyRateSuggestions, getProjectProfitability, hardDeleteTrashedProject, listProjectStages, listUserKpis, purgeExpiredProjects, restoreProject, softDeleteProject, updateProject, updateProjectTemplate, updateUserKpi } from './services/projects.js';
import { createTask, createTasksBatch, deleteTask, updateTask, updateTaskStatus } from './services/tasks.js';
import { createTimeEntry, deleteTimeEntry, getActiveTimeEntry, startTimeEntry, stopTimeEntry, updateTimeEntry } from './services/timeEntries.js';
import { createTicket, createTicketComment, deleteTicket, deleteTicketAttachment, deleteTicketComment, getTicketAttachmentUrl, getTicketById, listTickets, sortTicketRelations, updateTicket, uploadTicketAttachments, validateTicketAttachment } from './services/tickets.js';
import { setExchangeRate } from './services/settings.js';
import { buildLiveWorkspaceAlerts, dismissNotification, formatNotificationSummary, getNotificationRoute, getNotificationTypeLabel, listNotifications, markNotificationRead } from './services/notifications.js';
import { workspaceEvents } from './services/events.js';
import { subscribeWorkspaceRealtime, syncRealtimeAuth } from './services/realtime.js';
import {
  ensureTimeEntriesLoaded,
  ensureTrashedProjectsLoaded,
  getDefaultTimeEntriesWindowStart,
  hydrateRestoredProjectChildren,
  loadWorkspaceData,
  removeClientInWorkspace,
  removeNotificationInWorkspace,
  removeProjectInWorkspace,
  removeProspectInWorkspace,
  removeStageInWorkspace,
  removeTaskInWorkspace,
  removeTemplateInWorkspace,
  removeTimeEntryInWorkspace,
  setExchangeRateInWorkspace,
  updateUserProfileInWorkspace,
  upsertClientInWorkspace,
  upsertNotificationInWorkspace,
  upsertProjectInWorkspace,
  upsertProspectInWorkspace,
  upsertStageInWorkspace,
  upsertTaskInWorkspace,
  upsertTemplateInWorkspace,
  upsertTimeEntryInWorkspace,
} from './services/workspace.js';

const routeModules = {};
const routeModuleLoaders = {
  inicio: () => import('./pages/Inicio.js'),
  'tiempo-dia': () => import('./pages/TiempoDia.js'),
  proyectos: () => import('./pages/Proyectos.js'),
  clientes: () => import('./pages/Clientes.js'),
  calendario: () => import('./pages/Calendario.js'),
  presupuestos: () => import('./pages/Presupuestos.js'),
  'facturacion-reportes': () => import('./pages/FacturacionReportes.js'),
  ticketera: () => import('./pages/Tiquetera.js'),
  perfil: () => import('./pages/PerfilConfig.js'),
  configuracion: () => import('./pages/PerfilConfig.js'),
};
const pendingRouteLoads = new Map();

function ensureRouteModuleAsync(route) {
  const key = routeModuleLoaders[route] ? route : 'inicio';
  if (routeModules[key]) return Promise.resolve(routeModules[key]);
  if (pendingRouteLoads.has(key)) return pendingRouteLoads.get(key);
  const promise = routeModuleLoaders[key]()
    .then((mod) => {
      routeModules[key] = mod;
      if (key === 'perfil' || key === 'configuracion') {
        routeModules.perfil = mod;
        routeModules.configuracion = mod;
      }
      return mod;
    })
    .finally(() => {
      pendingRouteLoads.delete(key);
    });
  pendingRouteLoads.set(key, promise);
  return promise;
}

function ensureRouteModule(route) {
  const key = routeModuleLoaders[route] ? route : 'inicio';
  if (routeModules[key]) return routeModules[key];
  ensureRouteModuleAsync(key)
    .then(() => { if (session && profile) render(); })
    .catch((error) => showFeedback(localizeError(error, 'No se pudo cargar la vista.')));
  return null;
}
import { createQuote, duplicateQuote, generateQuotePdf, listQuotes, updateQuote } from './services/quotes.js';
import { listAuditLogs } from './services/auditLogs.js';
import { addSecondaryEmail, listUserEmails, removeSecondaryEmail, resendEmailVerification, verifySecondaryEmailToken } from './services/userEmails.js';
import { escapeHtml } from './utils/html.js';
import { DEFAULT_TIMEZONE, formatMoney, localDateKey, parseLocalDate, toArs } from './utils/formatters.js';
import { isClientVisibleOnInicio, isProjectVisibleOnInicio, isTaskVisibleOnInicio } from './utils/visibility.js';
import { createTimer } from './utils/timer.js';
import { localizeError } from './utils/errors.js';

const VALID_ROUTES = [
  'inicio',
  'tiempo-dia',
  'proyectos',
  'clientes',
  'calendario',
  'presupuestos',
  'facturacion-reportes',
  'ticketera',
  'perfil',
  'configuracion',
];

const routeTitles = {
  inicio: 'Inicio',
  'tiempo-dia': 'Tiempo día',
  proyectos: 'Proyectos',
  clientes: 'Clientes',
  calendario: 'Calendario',
  presupuestos: 'Presupuestos',
  'facturacion-reportes': 'Facturación/reportes',
  ticketera: 'Ticketera',
  perfil: 'Perfil',
  configuracion: 'Configuración',
};

const localMonth = (date = new Date(), timezone = DEFAULT_TIMEZONE) => {
  const key = localDateKey(date, timezone);
  return key ? key.slice(0, 7) : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

const app = document.querySelector('#app');
const timer = createTimer();
let selectedClient = 'all';
let selectedDate = localDateKey(new Date(), DEFAULT_TIMEZONE);
let tiempoViewMode = 'day';
let projectsTab = 'active';
let ganttDate = new Date();
let ganttProjectFilter = 'all';
let collapsedStages = new Set();
let calendarDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let calendarSelectedDate = localDateKey(new Date(), DEFAULT_TIMEZONE);
let calendarFilters = { assigneeId: '', projectId: '' };
let showProspects = false;
let quotes = [];
const INITIAL_TICKET_FILTERS = {
  search: '',
  category: 'all',
  status: 'all',
  priority: 'all',
  sector: 'all',
  assignee: 'all',
};
let tickets = [];
let ticketFilters = { ...INITIAL_TICKET_FILTERS };
let ticketAttachmentUrls = new Map();
let ticketAttachmentInFlight = new Set();
let workspace = null;
let profile = null;
let session = null;
let sessionLoadingFor = null;
let sessionLoadingEpoch = 0;
let pendingTimerStop = Promise.resolve();
let authSubscription = null;
let recoveryMode = false;
let invitationMode = false;
let emailVerificationState = null;
let profileEmails = [];
let backgroundColors = [];
let userKpis = [];
let auditLogs = [];
let auditFilters = { table_name: '', action: '' };
let billingDocuments = [];
let billingProfitabilities = {};
let facturacionState = { month: localMonth(), grouping: 'proyecto', documentType: 'all', documentClient: 'all' };
let onboardingOpen = false;
let onboardingStep = -1;
let onboardingCard = 0;
let onboardingManual = false;
let onboardingResumed = false;
let onboardingDismissedThisVisit = false;
let lastRenderedRoute = null;
let lastSyncedHash = '';
let taskModalDirty = false;
let projectDetailDirty = false;
let shellMounted = false;
let taskModalController = null;
let pendingPageRender = false;
let pageRenderDebounceTimer = null;
let realtimeUnsubscribe = null;
let activeRealtimeUserId = null;
let wasRealtimeDisconnected = false;
let suppressTimerStop = false;
let pendingFacturacionProfitRefresh = false;
let sessionEpoch = 0;
let quotesLoaded = false;
let quotesInFlight = null;
let ticketsLoaded = false;
let ticketsInFlight = null;
let auditLogsLoaded = false;
let auditLogsInFlight = null;
let auditLogsKey = '';
let facturacionDataLoaded = false;
let facturacionDataInFlight = null;
let profileEmailsLoaded = false;
let profileEmailsInFlight = null;
let idlePrefetchHandle = null;
let idlePrefetchMode = null;

const onboardingStepKey = (userId) => `vune_onboarding_step_${userId}`;
const uiRoleModeKey = (userId) => `vune_ui_role_mode_${userId}`;

function getEffectiveRole(currentProfile) {
  const realRole = currentProfile?.role || 'designer';
  if (!currentProfile?.id) return realRole;
  const key = uiRoleModeKey(currentProfile.id);
  if (realRole !== 'admin') {
    try { localStorage.removeItem(key); } catch {}
    return realRole;
  }
  try {
    return localStorage.getItem(key) === 'designer' ? 'designer' : 'admin';
  } catch {
    return 'admin';
  }
}

function setUiRoleMode(currentProfile, mode) {
  if (!currentProfile?.id || currentProfile.role !== 'admin') return 'designer';
  const nextMode = mode === 'designer' ? 'designer' : 'admin';
  try { localStorage.setItem(uiRoleModeKey(currentProfile.id), nextMode); } catch {}
  return nextMode;
}

function canQueryAuditLogs(currentProfile) {
  return currentProfile?.role === 'admin' && getEffectiveRole(currentProfile) === 'admin';
}

function cancelIdlePrefetch() {
  if (idlePrefetchHandle == null) return;
  if (idlePrefetchMode === 'idle' && typeof window.cancelIdleCallback === 'function') {
    window.cancelIdleCallback(idlePrefetchHandle);
  } else {
    window.clearTimeout(idlePrefetchHandle);
  }
  idlePrefetchHandle = null;
  idlePrefetchMode = null;
}

function resetDeferredDomainState() {
  quotesLoaded = false;
  quotesInFlight = null;
  ticketsLoaded = false;
  ticketsInFlight = null;
  auditLogsLoaded = false;
  auditLogsInFlight = null;
  auditLogsKey = '';
  facturacionDataLoaded = false;
  facturacionDataInFlight = null;
  profileEmailsLoaded = false;
  profileEmailsInFlight = null;
}

function ensureQuotesLoaded({ force = false } = {}) {
  if (quotesLoaded && !force) return Promise.resolve(quotes);
  if (quotesInFlight && !force) return quotesInFlight;
  const epoch = sessionEpoch;
  const previousInFlight = quotesInFlight;
  const run = async () => {
    if (previousInFlight && force) {
      try { await previousInFlight; } catch {}
    }
    if (epoch !== sessionEpoch) return quotes;
    const rows = await listQuotes();
    if (epoch !== sessionEpoch) return quotes;
    quotes = rows;
    quotesLoaded = true;
    if (workspace) workspace.quotes = quotes;
    return quotes;
  };
  const promise = run().finally(() => {
    if (quotesInFlight === promise) quotesInFlight = null;
  });
  quotesInFlight = promise;
  return promise;
}

function ensureTicketsLoaded({ force = false } = {}) {
  if (ticketsLoaded && !force) return Promise.resolve(tickets);
  if (ticketsInFlight && !force) return ticketsInFlight;
  const epoch = sessionEpoch;
  const previousInFlight = ticketsInFlight;
  const run = async () => {
    if (previousInFlight && force) {
      try { await previousInFlight; } catch {}
    }
    if (epoch !== sessionEpoch) return tickets;
    const rows = await listTickets();
    if (epoch !== sessionEpoch) return tickets;
    tickets = rows;
    ticketsLoaded = true;
    return tickets;
  };
  const promise = run().finally(() => {
    if (ticketsInFlight === promise) ticketsInFlight = null;
  });
  ticketsInFlight = promise;
  return promise;
}

function ensureAuditLogsLoaded({ force = false, filters = auditFilters } = {}) {
  if (!canQueryAuditLogs(profile)) {
    auditLogs = [];
    auditLogsLoaded = false;
    auditLogsKey = '';
    return Promise.resolve([]);
  }
  const nextKey = `${filters?.table_name || ''}\0${filters?.action || ''}`;
  if (auditLogsLoaded && !force && auditLogsKey === nextKey) return Promise.resolve(auditLogs);
  if (auditLogsInFlight && !force && auditLogsKey === nextKey) return auditLogsInFlight;
  const epoch = sessionEpoch;
  const previousInFlight = auditLogsInFlight;
  auditLogsKey = nextKey;
  const run = async () => {
    if (previousInFlight && force) {
      try { await previousInFlight; } catch {}
    }
    if (epoch !== sessionEpoch || !canQueryAuditLogs(profile)) return [];
    const rows = await listAuditLogs(filters);
    if (epoch !== sessionEpoch || !canQueryAuditLogs(profile)) return [];
    auditLogs = rows;
    auditLogsLoaded = true;
    return auditLogs;
  };
  const promise = run().finally(() => {
    if (auditLogsInFlight === promise) auditLogsInFlight = null;
  });
  auditLogsInFlight = promise;
  return promise;
}

function ensureFacturacionDataLoaded({ force = false, projectsPromise = null } = {}) {
  if (facturacionDataLoaded && !force) {
    return Promise.resolve({ documents: billingDocuments, profitabilities: billingProfitabilities });
  }
  if (facturacionDataInFlight && !force) return facturacionDataInFlight;
  const epoch = sessionEpoch;
  const previousInFlight = facturacionDataInFlight;
  const run = async () => {
    if (previousInFlight && force) {
      try { await previousInFlight; } catch {}
    }
    if (epoch !== sessionEpoch) {
      return { documents: billingDocuments, profitabilities: billingProfitabilities };
    }
    const mod = await ensureRouteModuleAsync('facturacion-reportes');
    const docsPromise = listBillingDocuments();
    const resolvedProjects = projectsPromise ? await projectsPromise : (workspace?.projects ?? []);
    if (epoch !== sessionEpoch) {
      return { documents: billingDocuments, profitabilities: billingProfitabilities };
    }
    const [docs, profits] = await Promise.all([
      docsPromise,
      mod.loadFacturacionProfitabilities(resolvedProjects ?? []),
    ]);
    if (epoch !== sessionEpoch) {
      return { documents: billingDocuments, profitabilities: billingProfitabilities };
    }
    billingDocuments = docs;
    billingProfitabilities = profits;
    facturacionDataLoaded = true;
    return { documents: billingDocuments, profitabilities: billingProfitabilities };
  };
  const promise = run().finally(() => {
    if (facturacionDataInFlight === promise) facturacionDataInFlight = null;
  });
  facturacionDataInFlight = promise;
  return promise;
}

function ensureProfileEmailsLoaded({ force = false } = {}) {
  const userId = profile?.id;
  if (!userId) return Promise.resolve([]);
  if (profileEmailsLoaded && !force) return Promise.resolve(profileEmails);
  if (profileEmailsInFlight && !force) return profileEmailsInFlight;
  const epoch = sessionEpoch;
  const previousInFlight = profileEmailsInFlight;
  const run = async () => {
    if (previousInFlight && force) {
      try { await previousInFlight; } catch {}
    }
    if (epoch !== sessionEpoch || profile?.id !== userId) return profileEmails;
    const rows = await listUserEmails(userId);
    if (epoch !== sessionEpoch || profile?.id !== userId) return profileEmails;
    profileEmails = rows;
    profileEmailsLoaded = true;
    return profileEmails;
  };
  const promise = run().finally(() => {
    if (profileEmailsInFlight === promise) profileEmailsInFlight = null;
  });
  profileEmailsInFlight = promise;
  return promise;
}

async function refreshAuditLogsIfAdmin() {
  if (!canQueryAuditLogs(profile)) {
    auditLogs = [];
    auditLogsLoaded = false;
    auditLogsKey = '';
    return [];
  }
  return ensureAuditLogsLoaded({ force: true });
}

function readSavedOnboardingPosition(userId) {
  if (!userId) return { step: -1, card: 0, hasProgress: false };
  const raw = localStorage.getItem(onboardingStepKey(userId));
  if (!raw) return { step: -1, card: 0, hasProgress: false };
  const [stepPart, cardPart] = String(raw).split(':');
  const parsedStep = Number(stepPart);
  if (Number.isNaN(parsedStep) || parsedStep < 0) return { step: -1, card: 0, hasProgress: false };
  const pos = clampOnboardingPosition(parsedStep, Number(cardPart) || 0);
  return { ...pos, hasProgress: true };
}

function saveOnboardingPosition(userId, step, card) {
  if (!userId || Number(step) < 0) return;
  localStorage.setItem(onboardingStepKey(userId), `${step}:${card}`);
}

function getActiveTimezone() {
  return profile?.timezone || DEFAULT_TIMEZONE;
}

function getShellOptions(activeRoute = getRoute()) {
  const currentUserId = profile?.id ?? null;
  const realRole = profile?.role || 'designer';
  const effectiveRole = getEffectiveRole(profile);
  const effectiveInicioClient = getEffectiveInicioClient();
  const unreadCount = workspace?.notifications?.filter((item) => !item.is_read).length ?? 0;
  const avatarColor = backgroundColors.find((item) => item.id === profile?.background_color_id)
    || backgroundColors[0]
    || { hex_color: '#1E1E1E', text_color: '#F6F3EC' };
  const timezone = getActiveTimezone();
  return {
    route: activeRoute,
    selectedClient: activeRoute === 'inicio' ? effectiveInicioClient : selectedClient,
    clients: workspace?.clients ?? [],
    profile,
    avatarColor,
    unreadCount,
    currentUserId,
    effectiveRole,
    realRole,
    timezone,
  };
}

function syncTaskModalData() {
  if (!taskModalController?.syncData) return;
  const activeProjects = (workspace?.projects ?? []).filter((project) => !project.deleted_at);
  const timeFormat = profile?.time_format === '12h' ? '12h' : '24h';
  taskModalController.syncData({
    projects: activeProjects,
    profiles: workspace?.users ?? [],
    tasks: workspace?.tasks ?? [],
    timeEntries: workspace?.timeEntries ?? [],
    timeFormat,
    timezone: getActiveTimezone(),
  });
}

function renderOnboarding() {
  const host = document.querySelector('#onboarding-host');
  if (!host) return;
  mountOnboardingGuide({
    host,
    open: onboardingOpen,
    step: onboardingStep,
    card: onboardingCard,
    resumed: onboardingResumed,
    onStart: () => navigateOnboardingTo(0, 0),
    onNavigate: navigateOnboardingTo,
    onComplete: () => completeOnboarding({ returnToInicio: true }),
    onSkip: () => completeOnboarding({ returnToInicio: false }),
    onDismiss: () => {
      onboardingOpen = false;
      onboardingDismissedThisVisit = true;
      if (!onboardingManual && profile?.id && onboardingStep >= 0) saveOnboardingPosition(profile.id, onboardingStep, onboardingCard);
      clearOnboardingHighlights();
      renderOnboarding();
    },
  });
}

function navigateOnboardingTo(nextStep, nextCard = 0) {
  const { step, card, cardObj } = getOnboardingCard(nextStep, nextCard);
  onboardingStep = step;
  onboardingCard = card;
  onboardingResumed = false;
  if (!onboardingManual && profile?.id) saveOnboardingPosition(profile.id, step, card);
  if (cardObj.viewState && 'showProspects' in cardObj.viewState) {
    showProspects = Boolean(cardObj.viewState.showProspects);
  }
  const targetRoute = cardObj.route;
  if (targetRoute && getRoute() !== targetRoute) {
    window.history.replaceState(null, '', `#${targetRoute}`);
  }
  render({ reason: 'onboarding' });
  if (targetRoute && session && profile) {
    ensureRouteData(getRoute());
  }
}

function openOnboardingManual() {
  onboardingManual = true;
  onboardingDismissedThisVisit = false;
  onboardingStep = -1;
  onboardingCard = 0;
  onboardingResumed = false;
  onboardingOpen = true;
  renderOnboarding();
}

async function completeOnboarding({ returnToInicio = false } = {}) {
  const userId = profile?.id;
  onboardingOpen = false;
  onboardingResumed = false;
  onboardingDismissedThisVisit = false;
  clearOnboardingHighlights();
  if (userId) localStorage.removeItem(onboardingStepKey(userId));
  if (profile && !profile.onboarding_completed_at) {
    try {
      profile = { ...profile, ...(await updateInternalProfile(profile.id, { onboarding_completed_at: new Date().toISOString() })) };
      if (workspace) updateUserProfileInWorkspace(workspace, profile, { source: 'local' });
    } catch (error) {
      showFeedback(localizeError(error, 'No se pudo guardar el estado del tutorial.'));
    }
  }
  onboardingManual = false;
  if (returnToInicio && getRoute() !== 'inicio') {
    window.history.replaceState(null, '', '#inicio');
    render({ reason: 'onboarding' });
    return;
  }
  renderOnboarding();
}

function parseHashRoute() {
  const raw = window.location.hash.replace(/^#/, '').split('?')[0];
  const [rawBase = '', subParam = ''] = raw.split('/');
  const base = rawBase === 'tiquetera' ? 'ticketera' : rawBase;
  const route = VALID_ROUTES.includes(base) ? base : 'inicio';
  let selectedTicketCode = null;
  if (route === 'ticketera' && subParam) {
    try {
      selectedTicketCode = decodeURIComponent(subParam).trim().toUpperCase() || null;
    } catch {
      selectedTicketCode = subParam.trim().toUpperCase() || null;
    }
  }
  return { route, selectedTicketCode };
}

function getRoute() {
  return parseHashRoute().route;
}

function getSelectedTicketCode() {
  return parseHashRoute().selectedTicketCode;
}

function isTicketImageAttachment(att) {
  const mime = String(att?.mime_type || '').toLowerCase();
  const name = String(att?.file_name || '').toLowerCase();
  return mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(name);
}

function syncRouteParamsFromHash() {
  const currentHash = window.location.hash || '';
  if (currentHash === lastSyncedHash) return;
  lastSyncedHash = currentHash;

  const [rawRoute, rawQuery = ''] = currentHash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(rawQuery);
  const dateParam = params.get('date');
  if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    const parsed = parseLocalDate(dateParam);
    if (!Number.isNaN(parsed.getTime())) {
      if (rawRoute === 'calendario') {
        calendarSelectedDate = dateParam;
        calendarDate = new Date(parsed.getFullYear(), parsed.getMonth(), 1);
      } else if (rawRoute === 'tiempo-dia') {
        selectedDate = dateParam;
      }
    }
  }
  if (rawRoute === 'proyectos') {
    const tabParam = params.get('tab');
    if (['active', 'gantt', 'trash'].includes(tabParam)) projectsTab = tabParam;
  } else if (rawRoute === 'tiempo-dia') {
    const viewParam = params.get('view');
    if (['day', 'week', 'month', 'tasks'].includes(viewParam)) tiempoViewMode = viewParam;
  }
}

function getEffectiveInicioClient() {
  if (!selectedClient || selectedClient === 'all') return 'all';
  const client = (workspace?.clients ?? []).find((item) => item.id === selectedClient);
  if (client && !isClientVisibleOnInicio(client, profile?.id ?? null)) return 'all';
  return selectedClient;
}

function isEmailVerificationRoute() { return window.location.hash.startsWith('#verify-email'); }

function stopRealtimeSubscription() {
  if (realtimeUnsubscribe) {
    try { realtimeUnsubscribe(); } catch {}
    realtimeUnsubscribe = null;
  }
  activeRealtimeUserId = null;
  wasRealtimeDisconnected = false;
}

function resetShellSession() {
  sessionEpoch += 1;
  sessionLoadingFor = null;
  sessionLoadingEpoch = 0;
  cancelIdlePrefetch();
  resetDeferredDomainState();
  shellMounted = false;
  taskModalController = null;
  pendingPageRender = false;
  pendingFacturacionProfitRefresh = false;
  if (pageRenderDebounceTimer) {
    window.clearTimeout(pageRenderDebounceTimer);
    pageRenderDebounceTimer = null;
  }
  stopRealtimeSubscription();
  clearOnboardingHighlights();
}

function renderEmailVerification() {
  resetShellSession();
  const token = new URLSearchParams(window.location.hash.split('?')[1] || '').get('token');
  const state = emailVerificationState;
  app.innerHTML = `<main class="grid min-h-screen place-items-center px-5 py-12"><section class="panel w-full max-w-[480px] p-8 sm:p-10" aria-live="polite"><img class="mb-8 h-10 w-28 object-contain object-left" src="/assets/vune-logo.svg" alt="Vuné"/><p class="mb-2 text-[12px] muted">ERP interno · Estudio Vuné</p><h1 class="page-title mb-4 text-[32px]">${state?.ok ? 'Correo validado' : state?.error ? 'No se pudo validar el correo' : 'Validando correo'}</h1><p class="mb-7 text-[13px] muted">${state?.ok ? 'La dirección de correo quedó confirmada y asociada a tu cuenta.' : state?.error ? escapeHtml(state.error) : 'Estamos confirmando el enlace de validación…'}</p><a class="inline-flex rounded-full bg-[var(--action-primary-bg)] px-5 py-3 text-[13px] text-[var(--action-primary-fg)]" href="#inicio">Volver al ERP</a></section></main>`;
  if (!state && token) verifySecondaryEmailToken(token).then(() => { emailVerificationState = { ok: true }; renderEmailVerification(); }).catch((error) => { emailVerificationState = { error: localizeError(error, 'El enlace puede haber vencido o ya fue utilizado.') }; renderEmailVerification(); });
  else if (!token && !state) { emailVerificationState = { error: 'El enlace no contiene un token de validación.' }; renderEmailVerification(); }
}

let feedbackTimer = null;

function showFeedback(message, type = 'danger') {
  const feedback = document.querySelector('#app-feedback');
  if (!feedback) return;
  if (feedbackTimer) window.clearTimeout(feedbackTimer);
  feedback.textContent = message;
  const toneClass = type === 'danger'
    ? 'border-[var(--status-danger-fg)]/25 text-[var(--status-danger-fg)]'
    : 'border-[var(--status-ok-fg)]/25 text-[var(--status-ok-fg)]';
  feedback.className = `fixed inset-auto bottom-5 right-5 z-[220] m-0 max-w-sm rounded-xl border bg-white px-4 py-3 text-[12px] font-medium shadow-md ${toneClass}`;
  try {
    if (typeof feedback.showPopover === 'function' && !feedback.matches(':popover-open')) {
      feedback.showPopover();
    }
  } catch {}
  feedbackTimer = window.setTimeout(() => {
    if (!feedback.isConnected) return;
    try {
      if (typeof feedback.hidePopover === 'function' && feedback.matches(':popover-open')) {
        feedback.hidePopover();
      }
    } catch {}
    feedback.classList.add('hidden');
  }, 5000);
}

function renderAuthError(error = '', recovery = recoveryMode, disabled = false) {
  resetShellSession();
  clearRuntimeData();
  app.innerHTML = renderLogin({ error, recovery, disabled });
  bindLogin({
    onSignIn: async (email, password) => {
      await establishSession(await signIn(email, password));
    },
    onResetPassword: resetPassword,
    onUpdatePassword: async (password) => { await updatePassword(password); recoveryMode = false; },
  });
}

function openTaskModal(options = {}) {
  taskModalController?.open(options);
  if (options?.mode === 'edit' && workspace && !workspace._allTimeEntriesLoaded) {
    const epoch = sessionEpoch;
    ensureTimeEntriesLoaded(workspace, { full: true })
      .then((changed) => {
        if (!changed || epoch !== sessionEpoch) return;
        syncTaskModalData();
        schedulePageUpdate({ reason: 'background' });
      })
      .catch(() => {});
  }
}

function getInicioCallbacks() {
  return {
    timer,
    onQuickStart: startTrackedTime,
    onTaskToggle: async (taskId, status) => {
      try {
        const updated = await updateTaskStatus(taskId, status);
        if (workspace) upsertTaskInWorkspace(workspace, updated, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Estado de tarea actualizado.', 'ok');
      } catch (error) { showFeedback(localizeError(error)); }
    },
    onNewTask: () => {
      const eff = getEffectiveInicioClient();
      taskModalController?.open({ mode: 'create', clientId: eff === 'all' ? undefined : eff });
    },
    onOpenTask: (task) => openTaskModal({ mode: 'edit', task }),
  };
}

function currentModalClientId() {
  const scope = getRoute() === 'inicio' ? getEffectiveInicioClient() : selectedClient;
  return scope === 'all' ? undefined : scope;
}

function hasDirtyTicketCommentForm(pageContent) {
  const form = pageContent?.querySelector('.ticket-comment-form');
  if (!form) return false;
  const textarea = form.querySelector('.ticket-comment-textarea, textarea[name="body"]');
  if (textarea && textarea.value.trim().length > 0) return true;
  const pendingList = form.querySelector('.ticket-comment-pending-files');
  if (pendingList && !pendingList.classList.contains('hidden') && pendingList.children.length > 0) return true;
  const replyPreview = form.querySelector('#ticket-reply-preview');
  if (replyPreview && !replyPreview.classList.contains('hidden')) return true;
  if (form.dataset.replyToCommentId) return true;
  return false;
}

function isBlockingPageReplace(pageContent) {
  if (!pageContent) return false;
  if (pageContent.querySelector('dialog[open]')) return true;
  if (pageContent.querySelector('.inline-edit-form')) return true;
  if (hasDirtyTicketCommentForm(pageContent)) return true;
  return false;
}

function flushPendingPageRender() {
  if (!pendingPageRender) return;
  const pageContent = document.querySelector('#page-content');
  if (isBlockingPageReplace(pageContent)) return;
  pendingPageRender = false;
  renderPage({ reason: 'flush' });
}

const PURE_LOCAL_FILTER_SELECTORS = [
  '[data-local-filter]',
  '#client-search',
  '#clients-search',
  '#client-industry-filter',
  '#project-search',
  '#project-status-filter',
  '#project-billing-filter',
  '#month-project-filter',
  '#tasks-all-search',
  '#tasks-all-project',
  '#tasks-all-status',
  '#tasks-all-assignee',
  '#quote-search',
  '#quote-filter-status',
  '#quote-filter-recipient',
].join(', ');

const PURE_LOCAL_SELECT_IDS = new Set([
  'client-industry-filter',
  'project-status-filter',
  'project-billing-filter',
  'month-project-filter',
  'tasks-all-project',
  'tasks-all-status',
  'tasks-all-assignee',
  'quote-filter-status',
  'quote-filter-recipient',
]);

function capturePageSnapshot(pageContent, sameRoute) {
  const windowScroll = { x: window.scrollX || 0, y: window.scrollY || 0 };
  const scrollContainers = sameRoute
    ? [...pageContent.querySelectorAll('[data-preserve-scroll]')].map((el, idx) => ({
        key: el.getAttribute('data-preserve-scroll') || '',
        id: el.id || '',
        idx,
        left: el.scrollLeft || 0,
        top: el.scrollTop || 0,
      }))
    : [];

  const localFilters = [];
  if (sameRoute) {
    const seen = new Set();
    pageContent.querySelectorAll(PURE_LOCAL_FILTER_SELECTORS).forEach((el) => {
      if (!el.id || seen.has(el.id)) return;
      seen.add(el.id);
      localFilters.push({
        id: el.id,
        value: el.value,
        isLocalSelect: el.tagName === 'SELECT' && (el.hasAttribute('data-local-filter') || PURE_LOCAL_SELECT_IDS.has(el.id)),
      });
    });
  }

  const activeEl = document.activeElement;
  const activeInPage = activeEl && pageContent.contains(activeEl) && activeEl.id
    ? {
        id: activeEl.id,
        selectionStart: typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null,
        selectionEnd: typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null,
      }
    : null;

  return { windowScroll, scrollContainers, localFilters, activeInPage, sameRoute };
}

function restorePageSnapshot(pageContent, snapshot) {
  if (!snapshot) return;

  if (snapshot.sameRoute && snapshot.localFilters.length) {
    for (const item of snapshot.localFilters) {
      const nextEl = pageContent.querySelector(`#${CSS.escape(item.id)}`);
      if (!nextEl || nextEl.value === item.value) continue;
      nextEl.value = item.value;
      nextEl.dispatchEvent(new Event('input', { bubbles: false }));
      if (item.isLocalSelect) {
        nextEl.dispatchEvent(new Event('change', { bubbles: false }));
      }
    }
  }

  if (snapshot.sameRoute && snapshot.scrollContainers.length) {
    const targets = [...pageContent.querySelectorAll('[data-preserve-scroll]')];
    snapshot.scrollContainers.forEach((snap) => {
      const match = (snap.key && targets.find((el) => el.getAttribute('data-preserve-scroll') === snap.key))
        || (snap.id && targets.find((el) => el.id === snap.id))
        || targets[snap.idx];
      if (match) {
        match.scrollLeft = snap.left;
        match.scrollTop = snap.top;
      }
    });
  }

  if (snapshot.sameRoute && typeof window.scrollTo === 'function') {
    window.scrollTo(snapshot.windowScroll.x, snapshot.windowScroll.y);
  }

  if (snapshot.activeInPage) {
    const nextFocusEl = pageContent.querySelector(`#${CSS.escape(snapshot.activeInPage.id)}`);
    if (nextFocusEl && typeof nextFocusEl.focus === 'function') {
      nextFocusEl.focus({ preventScroll: true });
      if (typeof snapshot.activeInPage.selectionStart === 'number' && typeof nextFocusEl.setSelectionRange === 'function') {
        try {
          nextFocusEl.setSelectionRange(
            snapshot.activeInPage.selectionStart,
            snapshot.activeInPage.selectionEnd ?? snapshot.activeInPage.selectionStart
          );
        } catch {}
      }
    }
  }
}

function mountShellIfNeeded() {
  if (shellMounted && document.querySelector('#page-content')) return;

  const activeRoute = getRoute();
  const options = getShellOptions(activeRoute);
  const activeProjects = (workspace?.projects ?? []).filter((project) => !project.deleted_at);
  const timeFormat = profile?.time_format === '12h' ? '12h' : '24h';
  const timezone = getActiveTimezone();

  app.innerHTML = `${renderShell('', options)}<div id="onboarding-host"></div><div id="app-feedback" popover="manual" class="hidden inset-auto" role="status" aria-live="polite"></div>`;

  taskModalDirty = false;
  projectDetailDirty = false;

  taskModalController = bindNewTaskModal({
    projects: activeProjects,
    profiles: workspace?.users ?? [],
    tasks: workspace?.tasks ?? [],
    timeEntries: workspace?.timeEntries ?? [],
    timeFormat,
    timezone,
    onSubmit: async (input, startNow) => {
      const created = await createTask(input);
      if (workspace) upsertTaskInWorkspace(workspace, created, { source: 'local' });
      taskModalDirty = false;
      if (startNow) {
        const task = workspace?.tasks?.find((item) => item.id === created.id)
          ?? { ...created, title: created.name, project_id: input.project_id, tag: input.tag, is_billable: input.is_billable };
        await startTrackedTime({
          task_id: task.id,
          project_id: task.project_id,
          description: task.title ?? task.name,
          tag: task.tag,
          is_billable: task.is_billable,
        });
      } else {
        renderPage({ reason: 'mutation' });
      }
    },
    onUpdate: async (taskId, changes) => {
      const updated = await updateTask(taskId, changes);
      if (workspace) upsertTaskInWorkspace(workspace, updated, { source: 'local' });
      taskModalDirty = false;
      renderPage({ reason: 'mutation' });
      showFeedback('Cambios guardados.', 'ok');
    },
    onDelete: async (taskId) => {
      await deleteTask(taskId);
      if (workspace) removeTaskInWorkspace(workspace, taskId, { source: 'local' });
      taskModalDirty = false;
      renderPage({ reason: 'mutation' });
      showFeedback('Tarea eliminada.', 'ok');
    },
    onStartTimer: async (task) => {
      taskModalDirty = false;
      await startTrackedTime({
        task_id: task.id,
        project_id: task.project_id,
        description: task.title ?? task.name,
        tag: task.tag,
        is_billable: task.is_billable,
      });
    },
    onSubtaskCreate: async (input) => {
      const created = await createTask(input);
      if (workspace) upsertTaskInWorkspace(workspace, created, { source: 'local' });
      taskModalDirty = true;
      syncTaskModalData();
      return created;
    },
    onSubtaskToggle: async (taskId, status) => {
      const updated = await updateTaskStatus(taskId, status);
      if (workspace) upsertTaskInWorkspace(workspace, updated, { source: 'local' });
      taskModalDirty = true;
      syncTaskModalData();
      return updated;
    },
    onEntryUpdate: async (entryId, changes) => {
      const updated = await updateTimeEntry(entryId, changes);
      if (workspace) upsertTimeEntryInWorkspace(workspace, updated, { source: 'local' });
      taskModalDirty = true;
      syncTaskModalData();
      return updated;
    },
    onEntryDelete: async (entryId) => {
      await deleteTimeEntry(entryId);
      if (workspace) removeTimeEntryInWorkspace(workspace, entryId, { source: 'local' });
      taskModalDirty = true;
      syncTaskModalData();
    },
    onRemoteDelete: () => {
      showFeedback('La tarea abierta fue eliminada.', 'ok');
    },
  });

  document.querySelector('#new-task-dialog')?.addEventListener('close', () => {
    if (taskModalDirty || (projectDetailDirty && !document.querySelector('#project-detail-dialog')?.open && !document.querySelector('#project-dialog')?.open)) {
      taskModalDirty = false;
      projectDetailDirty = false;
      renderPage({ reason: 'flush' });
    } else if (pendingPageRender) {
      flushPendingPageRender();
    }
  });

  const pageContent = document.querySelector('#page-content');
  pageContent?.addEventListener('close', (event) => {
    if (event.target?.id === 'project-detail-dialog' && projectDetailDirty && !document.querySelector('#new-task-dialog')?.open && !document.querySelector('#project-dialog')?.open) {
      projectDetailDirty = false;
      pendingPageRender = false;
      renderPage({ reason: 'flush' });
      return;
    }
    if (pendingPageRender) flushPendingPageRender();
  }, true);

  pageContent?.addEventListener('click', (event) => {
    if (!pendingPageRender) return;
    if (event.target?.closest('.inline-edit-cancel, #ticket-reply-cancel')) {
      queueMicrotask(flushPendingPageRender);
    }
  });

  bindShell({
    timer,
    onClientChange: (clientId) => {
      selectedClient = clientId;
      const activeKpis = userKpis.filter((item) => item.is_active);
      if (getRoute() === 'inicio' && !activeKpis.length && routeModules.inicio) {
        const eff = getEffectiveInicioClient();
        const inicioCb = getInicioCallbacks();
        routeModules.inicio.renderClientFilteredSections({
          selectedClient: eff,
          timer,
          currentUserId: profile?.id ?? null,
          exchangeRate: workspace?.exchangeRate ?? null,
          userTaskColorDots: workspace?.userTaskColorDots ?? {},
          timezone: getActiveTimezone(),
          onQuickStart: inicioCb.onQuickStart,
          onTaskToggle: inicioCb.onTaskToggle,
          onNewTask: inicioCb.onNewTask,
          onOpenTask: inicioCb.onOpenTask,
        });
        routeModules.inicio.updateInicioStats({
          selectedClient: eff,
          timer,
          currentUserId: profile?.id ?? null,
          exchangeRate: workspace?.exchangeRate ?? null,
          timezone: getActiveTimezone(),
        });
        updateShellChrome(getShellOptions('inicio'));
      } else {
        renderPage({ reason: 'client-filter' });
      }
    },
    onTimerTick: () => {
      if (getRoute() === 'tiempo-dia') {
        routeModules['tiempo-dia']?.updateTiempoStats?.({
          selectedDate,
          selectedClient,
          timer,
          exchangeRate: workspace?.exchangeRate ?? null,
          timezone: getActiveTimezone(),
        });
      } else if (getRoute() === 'inicio') {
        routeModules.inicio?.updateInicioStats?.({
          selectedClient: getEffectiveInicioClient(),
          timer,
          currentUserId: profile?.id ?? null,
          exchangeRate: workspace?.exchangeRate ?? null,
          timezone: getActiveTimezone(),
        });
      }
    },
    onTimerStart: () => {
      if (!shellMounted) return;
      updateShellChrome(getShellOptions());
      renderPage({ reason: 'timer' });
    },
    onTimerStop: (entry) => {
      if (suppressTimerStop) return Promise.resolve();
      pendingTimerStop = persistStoppedEntry(entry);
      return pendingTimerStop;
    },
    onTimerStartRequest: () => taskModalController?.open({ mode: 'create', clientId: currentModalClientId() }),
    onNewTask: () => taskModalController?.open({ mode: 'create', clientId: currentModalClientId() }),
    onSignOut: handleSignOut,
    onNotifications: showNotifications,
    onRouteIntent: (route) => prefetchRoute(route),
  });

  shellMounted = true;
}

function render({ reason = 'navigation' } = {}) {
  if (isEmailVerificationRoute()) { renderEmailVerification(); return; }
  if (!isSupabaseConfigured()) { renderAuthError('El sistema no está conectado al servidor de datos. Contactá al administrador.', false, true); return; }
  if (invitationMode) { renderAuthError('', true); return; }
  if (recoveryMode) { renderAuthError('', true); return; }
  if (!session || !session.user?.email_confirmed_at || !profile) { renderAuthError(); return; }

  if (!shellMounted || !document.querySelector('#page-content')) {
    mountShellIfNeeded();
  }
  renderPage({ reason });
}

function renderPage({ reason = 'navigation' } = {}) {
  const pageContent = document.querySelector('#page-content');
  if (!pageContent) return;

  syncRouteParamsFromHash();
  const route = getRoute();
  if (lastRenderedRoute !== 'inicio' && route === 'inicio' && !profile.onboarding_completed_at && !onboardingOpen && !onboardingManual && !onboardingDismissedThisVisit) {
    const saved = readSavedOnboardingPosition(profile.id);
    onboardingStep = saved.step;
    onboardingCard = saved.card;
    onboardingResumed = Boolean(saved.hasProgress);
    onboardingOpen = true;
    onboardingDismissedThisVisit = false;
    if (onboardingStep >= 0) {
      const { cardObj } = getOnboardingCard(onboardingStep, onboardingCard);
      if (cardObj.viewState && 'showProspects' in cardObj.viewState) showProspects = Boolean(cardObj.viewState.showProspects);
      if (cardObj.route && cardObj.route !== 'inicio') {
        window.history.replaceState(null, '', `#${cardObj.route}`);
      }
    }
  }

  const prevRenderedRoute = lastRenderedRoute;
  const activeRoute = getRoute();
  const selectedTicketCode = activeRoute === 'ticketera' ? getSelectedTicketCode() : null;
  const sameRoute = prevRenderedRoute === activeRoute;
  lastRenderedRoute = activeRoute;
  document.title = activeRoute === 'ticketera' && selectedTicketCode
    ? `${selectedTicketCode} — Ticketera — Estudio Vuné ERP`
    : `${routeTitles[activeRoute] || 'Inicio'} — Estudio Vuné ERP`;

  const currentUserId = profile?.id ?? null;
  const realRole = profile?.role || 'designer';
  const effectiveRole = getEffectiveRole(profile);
  const timezone = getActiveTimezone();
  const effectiveCurrentUser = profile ? { ...profile, role: effectiveRole, timezone } : profile;
  const timeFormat = profile?.time_format === '12h' ? '12h' : '24h';
  const exchangeRate = workspace?.exchangeRate ?? null;
  const activeProjects = (workspace?.projects ?? []).filter((project) => !project.deleted_at);
  const effectiveInicioClient = getEffectiveInicioClient();

  updateShellChrome(getShellOptions(activeRoute));
  syncTaskModalData();

  const routeMod = ensureRouteModule(activeRoute);
  if (activeRoute === 'configuracion' && !routeModules.inicio) ensureRouteModule('inicio');

  const isReactiveReason = reason === 'realtime' || reason === 'background' || reason === 'timer';
  if (isReactiveReason && isBlockingPageReplace(pageContent)) {
    if (
      activeRoute === 'ticketera'
      && selectedTicketCode
      && !pageContent.querySelector('dialog[open]')
      && hasDirtyTicketCommentForm(pageContent)
      && typeof routeMod?.updateTiqueteraDetailLive === 'function'
    ) {
      const currentTicket = tickets.find(
        (item) => String(item?.ticket_code || item?.code || '').trim().toUpperCase() === selectedTicketCode
      );
      if (currentTicket) {
        routeMod.updateTiqueteraDetailLive(currentTicket, {
          ticket: currentTicket,
          users: workspace?.users ?? [],
          clients: workspace?.clients ?? [],
          projects: activeProjects,
          tasks: workspace?.tasks ?? [],
          currentUser: effectiveCurrentUser,
          attachmentUrls: ticketAttachmentUrls,
          timezone,
        });
      }
    }
    pendingPageRender = true;
    return;
  }

  pendingPageRender = false;
  const activeKpis = userKpis.filter((item) => item.is_active);
  const kpiData = Object.fromEntries(activeKpis.map((item) => [item.id, calculateInicioKpi(item)]));
  const snapshot = capturePageSnapshot(pageContent, sameRoute);

  let content;
  if (!routeMod) {
    content = '<div class="surface-card p-6 text-[13px] muted">Cargando vista…</div>';
  } else if (activeRoute === 'tiempo-dia') {
    content = routeMod.renderTiempoDia({
      selectedDate,
      selectedClient,
      timer,
      viewMode: tiempoViewMode,
      timeFormat,
      timezone,
      projects: activeProjects,
      tasks: workspace?.tasks ?? [],
      timeEntries: workspace?.timeEntries ?? [],
      exchangeRate,
    });
  } else if (activeRoute === 'proyectos') {
    content = routeMod.renderProyectos({
      projects: activeProjects,
      trashedProjects: workspace?.trashedProjects ?? [],
      clients: workspace?.clients ?? [],
      tasks: workspace?.tasks ?? [],
      timeEntries: workspace?.timeEntries ?? [],
      users: workspace?.users ?? [],
      selectedClient,
      templates: workspace?.projectTemplates ?? [],
      activeTab: projectsTab,
      ganttDate,
      ganttProjectFilter,
      collapsedStages,
      userRole: effectiveRole,
      exchangeRate,
      timezone,
    });
  } else if (activeRoute === 'clientes') {
    content = routeMod.renderClientes({
      clients: workspace?.clients ?? [],
      projects: activeProjects,
      tasks: workspace?.tasks ?? [],
      timeEntries: workspace?.timeEntries ?? [],
      prospects: workspace?.prospects ?? [],
      users: workspace?.users ?? [],
      showProspects,
      exchangeRate,
      currentUserId,
      timezone,
    });
  } else if (activeRoute === 'calendario') {
    content = routeMod.renderCalendario({
      tasks: workspace?.tasks ?? [],
      projects: activeProjects,
      timeEntries: workspace?.timeEntries ?? [],
      users: workspace?.users ?? [],
      selectedClient,
      date: calendarDate,
      selectedDate: calendarSelectedDate,
      timezone,
      ...calendarFilters,
    });
  } else if (activeRoute === 'presupuestos') {
    content = routeMod.renderPresupuestos({
      quotes,
      clients: workspace?.clients ?? [],
      prospects: workspace?.prospects ?? [],
      role: effectiveRole,
      exchangeRate,
      timezone,
    });
  } else if (activeRoute === 'facturacion-reportes') {
    content = routeMod.renderFacturacionReportes({
      projects: activeProjects,
      clients: workspace?.clients ?? [],
      timeEntries: workspace?.timeEntries ?? [],
      documents: billingDocuments,
      quotes,
      ...facturacionState,
      profitabilities: billingProfitabilities,
      exchangeRate,
      timezone,
    });
  } else if (activeRoute === 'ticketera') {
    content = routeMod.renderTiquetera({
      tickets,
      users: workspace?.users ?? [],
      clients: workspace?.clients ?? [],
      projects: activeProjects,
      tasks: workspace?.tasks ?? [],
      currentUser: effectiveCurrentUser,
      filters: ticketFilters,
      selectedTicketCode,
      attachmentUrls: ticketAttachmentUrls,
      timezone,
    });
  } else if (activeRoute === 'perfil') {
    content = routeMod.renderPerfil({
      profile,
      email: session?.user?.email,
      emails: profileEmails,
      backgroundColors,
      timezone,
    });
  } else if (activeRoute === 'configuracion') {
    content = routeMod.renderConfiguracion({
      templates: workspace?.projectTemplates ?? [],
      kpis: userKpis,
      auditLogs: effectiveRole === 'admin' ? auditLogs : [],
      auditTable: auditFilters.table_name,
      auditAction: auditFilters.action,
      data: {
        clients: workspace?.clients ?? [],
        projects: activeProjects,
        tasks: workspace?.tasks ?? [],
        timeEntries: workspace?.timeEntries ?? [],
        users: workspace?.users ?? [],
        quotes,
      },
      inicioLayout: profile?.inicio_layout_json ?? null,
      exchangeRate,
      timeFormat: profile?.time_format || '24h',
      timezone,
      profile,
      realRole,
      effectiveRole,
      renderInicioPreview: (draftLayout) => (routeModules.inicio?.renderInicio
        ? routeModules.inicio.renderInicio({
            selectedClient: effectiveInicioClient,
            timer,
            inicioLayout: draftLayout,
            customKpis: userKpis,
            kpiData,
            previewMode: true,
            currentUserId,
            exchangeRate,
            timezone,
            userTaskColorDots: workspace?.userTaskColorDots ?? {},
          })
        : '<div class="p-4 text-[12px] muted">Cargando vista previa…</div>'),
    });
  } else {
    content = routeMod.renderInicio({
      selectedClient: effectiveInicioClient,
      timer,
      inicioLayout: profile?.inicio_layout_json ?? null,
      customKpis: userKpis,
      kpiData,
      currentUserId,
      exchangeRate,
      timezone,
      userTaskColorDots: workspace?.userTaskColorDots ?? {},
    });
  }

  pageContent.innerHTML = content;
  projectDetailDirty = false;

  if (!sameRoute || reason === 'onboarding' || reason === 'navigation') {
    renderOnboarding();
  }

  if (activeRoute === 'configuracion' && new URLSearchParams(window.location.hash.split('?')[1] || '').get('panel') === 'pizarra') {
    requestAnimationFrame(() => document.querySelector('#inicio-canvas-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  const inicioCallbacks = getInicioCallbacks();

  if (!routeMod) {
    restorePageSnapshot(pageContent, snapshot);
    return;
  }

  if (activeRoute === 'tiempo-dia') {
    routeMod.bindTiempoDia({
      selectedDate,
      selectedClient,
      timer,
      viewMode: tiempoViewMode,
      timeFormat,
      timezone,
      onViewModeChange: (nextMode) => {
        tiempoViewMode = nextMode;
        renderPage({ reason: 'navigation' });
        ensureHistoricalTimeEntriesForRoute('tiempo-dia');
      },
      onRefresh: () => { renderPage({ reason: 'mutation' }); },
      onDateChange: (offset, reset) => {
        if (reset) selectedDate = localDateKey(new Date(), timezone);
        else {
          const date = parseLocalDate(selectedDate);
          if (!Number.isNaN(date.getTime())) {
            date.setDate(date.getDate() + offset);
            selectedDate = localDateKey(date);
          }
        }
        renderPage({ reason: 'navigation' });
        ensureHistoricalTimeEntriesForRoute('tiempo-dia');
      },
      onDateSelect: (isoDate) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
          selectedDate = isoDate;
          renderPage({ reason: 'navigation' });
          ensureHistoricalTimeEntriesForRoute('tiempo-dia');
        }
      },
      onQuickStart: startTrackedTime,
      onManualSave: async (entry) => {
        const res = await createTimeEntry(entry);
        if (workspace) upsertTimeEntryInWorkspace(workspace, res, { source: 'local' });
        showFeedback('Registro guardado.', 'ok');
        return res;
      },
      onEntryUpdate: async (id, changes) => {
        const res = await updateTimeEntry(id, changes);
        if (workspace) upsertTimeEntryInWorkspace(workspace, res, { source: 'local' });
        showFeedback('Cambios guardados.', 'ok');
        return res;
      },
      onEntryDelete: async (id) => {
        await deleteTimeEntry(id);
        if (workspace) removeTimeEntryInWorkspace(workspace, id, { source: 'local' });
        showFeedback('Registro eliminado.', 'ok');
      },
      onOpenTask: (task) => openTaskModal({ mode: 'edit', task }),
      onNewTask: () => taskModalController?.open({ mode: 'create', clientId: currentModalClientId() }),
    });
  } else if (activeRoute === 'proyectos') {
    routeMod.bindProyectos({
      projects: activeProjects,
      trashedProjects: workspace?.trashedProjects ?? [],
      clients: workspace?.clients ?? [],
      tasks: workspace?.tasks ?? [],
      timeEntries: workspace?.timeEntries ?? [],
      users: workspace?.users ?? [],
      templates: workspace?.projectTemplates ?? [],
      selectedClient,
      activeTab: projectsTab,
      ganttDate,
      ganttProjectFilter,
      collapsedStages,
      userRole: effectiveRole,
      exchangeRate,
      timezone,
      onTabChange: (nextTab) => { projectsTab = nextTab; renderPage({ reason: 'navigation' }); },
      onClientChange: (clientId) => { selectedClient = clientId; renderPage({ reason: 'client-filter' }); },
      onGanttStateChange: (next = {}) => {
        if ('ganttDate' in next && next.ganttDate) ganttDate = next.ganttDate;
        if ('ganttProjectFilter' in next) ganttProjectFilter = next.ganttProjectFilter;
        if ('collapsedStages' in next && next.collapsedStages) collapsedStages = next.collapsedStages;
      },
      onCreateProject: async (input) => {
        const project = await createProject(input);
        if (workspace) upsertProjectInWorkspace(workspace, project, { source: 'local' });
        const stages = Array.isArray(input.template_stages) && input.template_stages.length
          ? input.template_stages
          : (Array.isArray(input.initial_stages) ? input.initial_stages.map((name) => ({ name, status: 'todo', subtasks: [] })) : []);
        const baseDate = new Date();
        const addDaysIso = (offset) => {
          if (offset == null || !Number.isFinite(Number(offset))) return null;
          const d = new Date(baseDate);
          d.setDate(d.getDate() + Number(offset));
          return localDateKey(d, timezone);
        };
        const motherInputs = [];
        const stageEntriesBySortOrder = new Map();
        for (const [stageIdx, stage] of stages.entries()) {
          const stageName = String(typeof stage === 'string' ? stage : (stage?.name ?? '')).trim();
          if (!stageName) continue;
          const stageStart = addDaysIso(stage.start_offset_days);
          const stageDue = stage.duration_days != null && stage.start_offset_days != null
            ? addDaysIso(Number(stage.start_offset_days) + Math.max(0, Number(stage.duration_days) - 1))
            : null;
          motherInputs.push({
            project_id: project.id,
            name: stageName,
            is_stage: true,
            parent_task_id: null,
            sort_order: stageIdx,
            color_hex: stage.color_hex || project.color_hex || null,
            status: stage.status || 'todo',
            is_billable: project.default_billable !== false,
            start_date: stageStart,
            due_date: stageDue,
            assignee_id: project.owner_id || null,
          });
          stageEntriesBySortOrder.set(stageIdx, stage);
        }

        const createdMothers = motherInputs.length ? await createTasksBatch(motherInputs) : [];
        const motherBySortOrder = new Map();
        for (const mother of createdMothers) {
          if (workspace) upsertTaskInWorkspace(workspace, mother, { source: 'local' });
          motherBySortOrder.set(Number(mother.sort_order), mother);
        }

        const subtaskInputs = [];
        for (const [sortOrder, stage] of stageEntriesBySortOrder.entries()) {
          const mother = motherBySortOrder.get(sortOrder);
          if (!mother || !Array.isArray(stage?.subtasks) || !stage.subtasks.length) continue;
          for (const [subIdx, sub] of stage.subtasks.entries()) {
            const subTitle = String(typeof sub === 'string' ? sub : (sub?.title ?? sub?.name ?? '')).trim();
            if (!subTitle) continue;
            const subStart = addDaysIso(sub.start_offset_days);
            const subDue = sub.duration_days != null && sub.start_offset_days != null
              ? addDaysIso(Number(sub.start_offset_days) + Math.max(0, Number(sub.duration_days) - 1))
              : null;
            subtaskInputs.push({
              project_id: project.id,
              parent_task_id: mother.id,
              is_stage: false,
              sort_order: subIdx,
              name: subTitle,
              color_hex: sub.color_hex || mother.color_hex || project.color_hex || null,
              status: 'todo',
              is_billable: project.default_billable !== false,
              start_date: subStart,
              due_date: subDue,
              assignee_id: project.owner_id || null,
            });
          }
        }
        const createdSubtasks = subtaskInputs.length ? await createTasksBatch(subtaskInputs) : [];
        for (const createdSub of createdSubtasks) {
          if (workspace) upsertTaskInWorkspace(workspace, createdSub, { source: 'local' });
        }

        renderPage({ reason: 'mutation' });
        showFeedback('Proyecto creado.', 'ok');
      },
      onUpdateProject: async (id, changes) => {
        const updated = await updateProject(id, changes);
        if (workspace) upsertProjectInWorkspace(workspace, updated, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Cambios guardados.', 'ok');
      },
      onSoftDeleteProject: async (id) => {
        const trashed = await softDeleteProject(id);
        if (timer.isRunning() && timer.getActiveEntry()?.project_id === id) {
          timer.stop();
          await pendingTimerStop;
        }
        if (workspace && trashed?.id) upsertProjectInWorkspace(workspace, trashed, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Proyecto enviado a la papelera (45 días).', 'ok');
      },
      onRestoreProject: async (id) => {
        try {
          const restored = await restoreProject(id);
          if (workspace) {
            if (restored?.id) upsertProjectInWorkspace(workspace, restored, { source: 'local' });
            await hydrateRestoredProjectChildren(workspace, id, { source: 'local' });
          }
          renderPage({ reason: 'mutation' });
          showFeedback('Proyecto restaurado.', 'ok');
        } catch (error) {
          showFeedback(localizeError(error, 'No se pudo restaurar el proyecto.'));
        }
      },
      onPurgeExpiredProjects: async () => {
        try {
          const count = await purgeExpiredProjects();
          await refreshWorkspace();
          renderPage({ reason: 'mutation' });
          showFeedback(count ? `Se depuraron ${count} proyectos vencidos.` : 'No había proyectos vencidos para depurar.', 'ok');
        } catch (error) {
          showFeedback(localizeError(error, 'No se pudieron depurar los proyectos vencidos.'));
        }
      },
      onHardDeleteProject: async (id) => {
        await hardDeleteTrashedProject(id);
        if (workspace) removeProjectInWorkspace(workspace, id, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Proyecto eliminado definitivamente.', 'ok');
      },
      onProjectDetail: async (projectId) => ({
        stages: await listProjectStages(projectId),
        profitability: await getProjectProfitability(projectId),
      }),
      onOpenTask: (task) => openTaskModal({ mode: 'edit', task }),
      onCreateStageOrSubtask: async (input) => {
        const created = await createTask(input);
        if (workspace) upsertTaskInWorkspace(workspace, created, { source: 'local' });
        syncTaskModalData();
        projectDetailDirty = true;
        return created;
      },
      onRateSuggestions: (clientId) => getHourlyRateSuggestions(clientId),
    });
  } else if (activeRoute === 'clientes') {
    routeMod.bindClientes({
      clients: workspace?.clients ?? [],
      projects: activeProjects,
      tasks: workspace?.tasks ?? [],
      timeEntries: workspace?.timeEntries ?? [],
      prospects: workspace?.prospects ?? [],
      users: workspace?.users ?? [],
      showProspects,
      currentUserId,
      exchangeRate,
      timezone,
      onProspectsToggle: (next) => { showProspects = next; renderPage({ reason: 'navigation' }); },
      onCreateClient: async (input) => {
        const created = await createClient(input);
        if (workspace) upsertClientInWorkspace(workspace, created, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Cliente guardado.', 'ok');
      },
      onCreateProspect: async (input) => {
        const created = await createProspect(input);
        if (workspace) upsertProspectInWorkspace(workspace, created, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Prospecto guardado.', 'ok');
      },
      onConvertProspect: async (id, input) => {
        const client = await convertProspectToClient(id, input);
        if (workspace) {
          upsertClientInWorkspace(workspace, client, { source: 'local' });
          const existingProspect = workspace.prospects?.find((item) => item.id === id);
          if (existingProspect) {
            upsertProspectInWorkspace(workspace, { ...existingProspect, converted_client_id: client.id }, { source: 'local' });
          }
        }
        renderPage({ reason: 'mutation' });
        showFeedback('Prospecto convertido a cliente.', 'ok');
      },
      onUpdateClient: async (id, input) => {
        const updated = await updateClient(id, input);
        if (workspace) upsertClientInWorkspace(workspace, updated, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Cambios guardados.', 'ok');
      },
      onDeleteClient: async (id) => {
        await deleteClient(id);
        if (workspace) removeClientInWorkspace(workspace, id, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Cliente eliminado.', 'ok');
      },
    });
  } else if (activeRoute === 'calendario') {
    routeMod.bindCalendario({
      date: calendarDate,
      selectedDate: calendarSelectedDate,
      timezone,
      onDateChange: (date, selected) => {
        calendarDate = date;
        calendarSelectedDate = selected;
        renderPage({ reason: 'navigation' });
        ensureHistoricalTimeEntriesForRoute('calendario');
      },
      onFilterChange: (changes) => { calendarFilters = { ...calendarFilters, ...changes }; renderPage({ reason: 'navigation' }); },
      onNewTask: (payload) => {
        const pickedDate = typeof payload === 'string' ? payload : payload?.selectedDate;
        taskModalController?.open({
          mode: 'create',
          clientId: selectedClient === 'all' ? undefined : selectedClient,
          selectedDate: pickedDate || calendarSelectedDate,
        });
      },
      onOpenTask: (task) => openTaskModal({ mode: 'edit', task }),
    });
  } else if (activeRoute === 'presupuestos') {
    routeMod.bindPresupuestos({
      quotes,
      clients: workspace?.clients ?? [],
      prospects: workspace?.prospects ?? [],
      exchangeRate,
      timezone,
      onCreate: async ({ kind, data, items_snapshot, terms_snapshot, total_amount, currency }) => {
        let client_id = null;
        let prospect_id = null;
        if (kind === 'client') client_id = data.get('client_id');
        if (kind === 'new') {
          const client = await createClient({
            name: data.get('new_name'),
            abbreviation: data.get('new_abbreviation'),
            tax_id_cuit: data.get('new_tax_id_cuit'),
            industry: data.get('new_industry'),
            owner_id: profile?.id ?? null,
          });
          if (workspace) upsertClientInWorkspace(workspace, client, { source: 'local' });
          client_id = client.id;
        }
        if (kind === 'prospect') {
          const prospect = await createProspect({
            contact_name: data.get('contact_name'),
            company_name: data.get('company_name'),
            email: data.get('email'),
            phone: data.get('phone'),
          });
          if (workspace) upsertProspectInWorkspace(workspace, prospect, { source: 'local' });
          prospect_id = prospect.id;
        }
        const createdQuote = await createQuote({
          client_id: client_id || null,
          prospect_id,
          items_snapshot,
          terms_snapshot,
          total_amount,
          currency: currency || 'ARS',
          created_by: profile?.id ?? null,
        });
        upsertQuoteInState(createdQuote);
        showFeedback('Presupuesto guardado.', 'ok');
      },
      onStatus: async (id, status) => {
        const res = await updateQuote(id, { status });
        upsertQuoteInState(res);
        showFeedback('Estado del presupuesto actualizado.', 'ok');
        return res;
      },
      onDuplicate: async (id) => {
        const res = await duplicateQuote(id);
        upsertQuoteInState(res);
        showFeedback('Presupuesto duplicado.', 'ok');
        return res;
      },
      onConvert: async (id, prospectId, input) => {
        const client = await convertProspectToClient(prospectId, { ...input, owner_id: profile?.id ?? null });
        if (workspace) {
          upsertClientInWorkspace(workspace, client, { source: 'local' });
          const existingProspect = workspace.prospects?.find((item) => item.id === prospectId);
          if (existingProspect) {
            upsertProspectInWorkspace(workspace, { ...existingProspect, converted_client_id: client.id }, { source: 'local' });
          }
        }
        const updatedQuote = await updateQuote(id, { client_id: client.id, prospect_id: prospectId });
        upsertQuoteInState(updatedQuote);
        showFeedback('Prospecto convertido a cliente.', 'ok');
      },
      onPdf: async (quote) => {
        if (quote?.status === 'approved' && getEffectiveRole(profile) !== 'admin') {
          if (!quote.pdf_url) {
            throw new Error('Solo un administrador puede generar el PDF de un presupuesto aprobado.');
          }
          const signed_url = await createDocumentSignedUrl(quote.pdf_url);
          return { signed_url };
        }
        return generateQuotePdf(quote.id);
      },
      onRefresh: () => { renderPage({ reason: 'mutation' }); },
    });
  } else if (activeRoute === 'facturacion-reportes') {
    routeMod.bindFacturacionReportes({
      projects: activeProjects,
      clients: workspace?.clients ?? [],
      timeEntries: workspace?.timeEntries ?? [],
      quotes,
      ...facturacionState,
      profitabilities: billingProfitabilities,
      exchangeRate,
      timezone,
      onStateChange: (changes) => {
        facturacionState = { ...facturacionState, ...changes };
        renderPage({ reason: 'navigation' });
        if ('month' in changes) ensureHistoricalTimeEntriesForRoute('facturacion-reportes');
      },
      onRefresh: async () => {
        await refreshWorkspace();
        if (getRoute() !== 'facturacion-reportes') {
          const epoch = sessionEpoch;
          const [docs, profits] = await Promise.all([
            listBillingDocuments(),
            routeMod.loadFacturacionProfitabilities(workspace?.projects ?? []),
          ]);
          if (epoch === sessionEpoch) {
            billingDocuments = docs;
            billingProfitabilities = profits;
            facturacionDataLoaded = true;
          }
        }
        render();
      },
      onError: (message) => showFeedback(message),
    });
  } else if (activeRoute === 'ticketera') {
    routeMod.bindTiquetera({
      tickets,
      users: workspace?.users ?? [],
      clients: workspace?.clients ?? [],
      projects: activeProjects,
      tasks: workspace?.tasks ?? [],
      currentUser: effectiveCurrentUser,
      selectedTicketCode,
      timezone,
      onCreate: async (input) => {
        const { files = [], ...ticketInput } = input;
        const fileList = Array.from(files || []).filter(Boolean);
        for (const file of fileList) validateTicketAttachment(file);
        const ticketContext = { projects: activeProjects, tasks: workspace?.tasks ?? [] };
        const created = await createTicket(ticketInput, ticketContext);
        let uploadError = null;
        if (created?.id && fileList.length) {
          try {
            await uploadTicketAttachments(created.id, fileList);
          } catch (error) {
            uploadError = error;
          }
        }
        const reconciled = created?.id ? await getTicketById(created.id).catch(() => created) : created;
        upsertTicketInState(reconciled);
        if (uploadError) {
          const dialog = document.querySelector('#new-ticket-dialog');
          document.querySelector('#new-ticket-form')?.reset();
          if (typeof dialog?.close === 'function' && dialog.open) dialog.close();
          else dialog?.removeAttribute('open');
          const targetHash = reconciled?.ticket_code ? `#ticketera/${reconciled.ticket_code}` : '#ticketera';
          if (window.location.hash !== targetHash) window.location.hash = targetHash;
          renderPage({ reason: 'mutation' });
          showFeedback(
            `Se creó ${reconciled?.ticket_code || 'el ticket'}, pero falló la subida de adjuntos: ${localizeError(uploadError)}`,
            'danger'
          );
          return;
        }
        renderPage({ reason: 'mutation' });
        showFeedback('Ticket creado correctamente.', 'ok');
      },
      onUpdate: async (id, changes) => {
        const ticketContext = { projects: activeProjects, tasks: workspace?.tasks ?? [] };
        const updated = await updateTicket(id, changes, ticketContext);
        const reconciled = await getTicketById(id).catch(() => updated);
        upsertTicketInState(reconciled);
        renderPage({ reason: 'mutation' });
        showFeedback('Cambios guardados en el ticket.', 'ok');
      },
      onDelete: async (id) => {
        await deleteTicket(id);
        removeTicketInState(id);
        if (window.location.hash !== '#ticketera') window.location.hash = '#ticketera';
        renderPage({ reason: 'mutation' });
        showFeedback('Ticket eliminado.', 'ok');
      },
      onAddComment: async (ticketId, body, files = [], options = {}) => {
        const cleanBody = String(body ?? '').trim();
        const fileList = Array.from(files || []).filter(Boolean);
        for (const file of fileList) validateTicketAttachment(file);
        if (!cleanBody && !fileList.length) {
          throw new Error('Escribí un comentario o adjuntá un archivo antes de enviarlo.');
        }

        if (cleanBody) {
          const comment = await createTicketComment({
            ticket_id: ticketId,
            body: cleanBody,
            reply_to_comment_id: options?.replyToCommentId || null,
            users: workspace?.users ?? [],
          });
          let uploadError = null;
          if (fileList.length) {
            try {
              await uploadTicketAttachments(ticketId, fileList, { commentId: comment.id });
            } catch (error) {
              uploadError = error;
            }
          }
          const reconciled = await getTicketById(ticketId).catch(() => null);
          if (reconciled) upsertTicketInState(reconciled);
          renderPage({ reason: 'mutation' });
          if (uploadError) {
            showFeedback(`El comentario se publicó, pero falló la subida de adjuntos: ${localizeError(uploadError)}`, 'danger');
            return;
          }
          showFeedback('Comentario publicado.', 'ok');
          return;
        }

        await uploadTicketAttachments(ticketId, fileList);
        const reconciled = await getTicketById(ticketId).catch(() => null);
        if (reconciled) upsertTicketInState(reconciled);
        renderPage({ reason: 'mutation' });
        showFeedback('Adjuntos subidos correctamente.', 'ok');
      },
      onDeleteComment: async (commentId, ticketId = null) => {
        await deleteTicketComment(commentId);
        if (ticketId) {
          const reconciled = await getTicketById(ticketId).catch(() => null);
          if (reconciled) upsertTicketInState(reconciled);
          else removeTicketChildById('comments', commentId);
        } else {
          removeTicketChildById('comments', commentId);
        }
        renderPage({ reason: 'mutation' });
        showFeedback('Comentario eliminado.', 'ok');
      },
      onUploadAttachments: async (ticketId, files) => {
        const fileList = Array.from(files || []).filter(Boolean);
        for (const file of fileList) validateTicketAttachment(file);
        await uploadTicketAttachments(ticketId, fileList);
        const reconciled = await getTicketById(ticketId).catch(() => null);
        if (reconciled) upsertTicketInState(reconciled);
        renderPage({ reason: 'mutation' });
        showFeedback('Adjuntos subidos correctamente.', 'ok');
      },
      onOpenAttachment: async (filePath) => {
        const url = await getTicketAttachmentUrl(filePath);
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
      },
      onDownloadAttachment: async (filePath, fileName) => {
        const url = await getTicketAttachmentUrl(filePath, { downloadName: fileName || 'archivo' });
        if (!url) return;
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName || 'archivo';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
      },
      onDeleteAttachment: async (attachment) => {
        await deleteTicketAttachment(attachment);
        if (attachment?.file_path) {
          ticketAttachmentUrls.delete(attachment.file_path);
          ticketAttachmentInFlight.delete(attachment.file_path);
        }
        if (attachment?.ticket_id) {
          const reconciled = await getTicketById(attachment.ticket_id).catch(() => null);
          if (reconciled) upsertTicketInState(reconciled);
          else removeTicketChildById('attachments', attachment.id);
        } else {
          removeTicketChildById('attachments', attachment?.id);
        }
        renderPage({ reason: 'mutation' });
        showFeedback('Adjunto eliminado.', 'ok');
      },
      onFilterChange: (nextFilters) => {
        ticketFilters = { ...ticketFilters, ...nextFilters };
        renderPage({ reason: 'navigation' });
      },
      onResolveAttachmentUrls: async (attachments = []) => {
        const pending = (Array.isArray(attachments) ? attachments : []).filter((att) => (
          att?.file_path
          && isTicketImageAttachment(att)
          && !ticketAttachmentUrls.has(att.file_path)
          && !ticketAttachmentInFlight.has(att.file_path)
        ));
        if (!pending.length) return;
        await Promise.all(pending.map(async (att) => {
          const filePath = att.file_path;
          ticketAttachmentInFlight.add(filePath);
          let url = null;
          try {
            url = (await getTicketAttachmentUrl(filePath)) || null;
          } catch {
            url = null;
          } finally {
            ticketAttachmentInFlight.delete(filePath);
          }
          ticketAttachmentUrls.set(filePath, url);
          document.querySelectorAll('img[data-attachment-preview-path]').forEach((img) => {
            if (img.dataset.attachmentPreviewPath !== filePath) return;
            if (url) {
              img.src = url;
              img.classList.remove('hidden');
            } else {
              img.removeAttribute('src');
              img.classList.add('hidden');
            }
          });
        }));
      },
    });
  } else if (activeRoute === 'perfil') {
    routeMod.bindPerfil({
      profile,
      timezone,
      onSignOut: handleSignOut,
      onOpenOnboarding: openOnboardingManual,
      onSave: async (changes) => {
        profile = { ...profile, ...(await updateInternalProfile(profile.id, changes)) };
        if (workspace) updateUserProfileInWorkspace(workspace, profile, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Cambios guardados en tu perfil.', 'ok');
      },
      onSelectBackgroundColor: async (id) => {
        profile = { ...profile, ...(await updateInternalProfile(profile.id, { background_color_id: id })) };
        if (workspace) updateUserProfileInWorkspace(workspace, profile, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Color actualizado.', 'ok');
      },
      onUploadAvatar: async (file) => {
        const result = await uploadProfileAvatar(profile.id, file);
        profile = { ...profile, ...result.profile, avatar_url: result.avatar_url };
        if (workspace) updateUserProfileInWorkspace(workspace, profile, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Avatar actualizado.', 'ok');
      },
      onRemoveAvatar: async () => {
        profile = { ...profile, ...(await removeProfileAvatar(profile.id)) };
        if (workspace) updateUserProfileInWorkspace(workspace, profile, { source: 'local' });
        renderPage({ reason: 'mutation' });
        showFeedback('Avatar quitado.', 'ok');
      },
      onAddEmail: async (email) => { await addSecondaryEmail(email); await ensureProfileEmailsLoaded({ force: true }); renderPage({ reason: 'mutation' }); showFeedback('Correo agregado.', 'ok'); },
      onResendEmail: resendEmailVerification,
      onRemoveEmail: async (id) => { await removeSecondaryEmail(id); await ensureProfileEmailsLoaded({ force: true }); renderPage({ reason: 'mutation' }); showFeedback('Correo eliminado.', 'ok'); },
      onTestEod: async () => {
        const { data, error } = await supabase.functions.invoke('daily-workday-alerts', { body: { mode: 'eod_report', send_email: true } });
        if (error) throw new Error(localizeError(error));
        return typeof data === 'string' ? data : 'Reporte diario enviado correctamente a tu correo.';
      },
    });
  } else if (activeRoute === 'configuracion') {
    routeMod.bindConfiguracion({
      templates: workspace?.projectTemplates ?? [],
      inicioLayout: profile?.inicio_layout_json ?? null,
      exchangeRate,
      timezone,
      profile,
      realRole,
      effectiveRole,
      onOpenOnboarding: openOnboardingManual,
      renderInicioPreview: (draftLayout) => (routeModules.inicio?.renderInicio
        ? routeModules.inicio.renderInicio({
            selectedClient: effectiveInicioClient,
            timer,
            inicioLayout: draftLayout,
            customKpis: userKpis,
            kpiData,
            previewMode: true,
            currentUserId,
            exchangeRate,
            timezone,
            userTaskColorDots: workspace?.userTaskColorDots ?? {},
          })
        : '<div class="p-4 text-[12px] muted">Cargando vista previa…</div>'),
      onSaveInicioLayout: async (layoutJson) => { profile = { ...profile, ...(await updateInternalProfile(profile.id, { inicio_layout_json: layoutJson })) }; renderPage({ reason: 'mutation' }); showFeedback('Diseño de Inicio guardado.', 'ok'); },
      onResetInicioLayout: async () => { profile = { ...profile, ...(await updateInternalProfile(profile.id, { inicio_layout_json: null })) }; renderPage({ reason: 'mutation' }); showFeedback('Diseño de Inicio restablecido.', 'ok'); },
      onRoleModeChange: async (nextMode) => {
        if (profile?.role !== 'admin') return;
        const resolved = setUiRoleMode(profile, nextMode);
        if (resolved === 'admin') {
          await refreshAuditLogsIfAdmin();
        } else {
          auditLogs = [];
          auditLogsLoaded = false;
          auditLogsKey = '';
        }
        renderPage({ reason: 'navigation' });
        showFeedback(
          resolved === 'designer'
            ? 'Vista cambiada a Diseñador (simulación de interfaz).'
            : 'Vista restaurada a Administrador.',
          'ok'
        );
      },
      onSaveExchangeRate: async (rate) => {
        await setExchangeRate(rate);
        if (workspace) setExchangeRateInWorkspace(workspace, rate, { source: 'local' });
        await refreshAuditLogsIfAdmin();
        renderPage({ reason: 'mutation' });
        showFeedback('Cotización guardada.', 'ok');
      },
      data: {
        clients: workspace?.clients ?? [],
        projects: activeProjects,
        tasks: workspace?.tasks ?? [],
        timeEntries: workspace?.timeEntries ?? [],
        users: workspace?.users ?? [],
        quotes,
      },
      onCreateTemplate: async (input) => {
        const created = await createProjectTemplate(input);
        if (workspace) upsertTemplateInWorkspace(workspace, created, { source: 'local' });
        await refreshAuditLogsIfAdmin();
        renderPage({ reason: 'mutation' });
        showFeedback('Plantilla guardada.', 'ok');
      },
      onUpdateTemplate: async (id, changes) => {
        const updated = await updateProjectTemplate(id, changes);
        if (workspace) upsertTemplateInWorkspace(workspace, updated, { source: 'local' });
        await refreshAuditLogsIfAdmin();
        renderPage({ reason: 'mutation' });
        showFeedback('Cambios guardados en la plantilla.', 'ok');
      },
      onDeleteTemplate: async (id) => {
        await deleteProjectTemplate(id);
        if (workspace) removeTemplateInWorkspace(workspace, id, { source: 'local' });
        await refreshAuditLogsIfAdmin();
        renderPage({ reason: 'mutation' });
        showFeedback('Plantilla eliminada.', 'ok');
      },
      onCreateKpi: async (input) => { await createUserKpi({ ...input, user_id: profile?.id, is_active: true }); userKpis = await listUserKpis(); await refreshAuditLogsIfAdmin(); renderPage({ reason: 'mutation' }); showFeedback('KPI guardado.', 'ok'); },
      onDeleteKpi: async (id) => { await deleteUserKpi(id); userKpis = await listUserKpis(); await refreshAuditLogsIfAdmin(); renderPage({ reason: 'mutation' }); showFeedback('KPI eliminado.', 'ok'); },
      onToggleKpi: async (id, is_active) => { await updateUserKpi(id, { is_active }); userKpis = await listUserKpis(); await refreshAuditLogsIfAdmin(); renderPage({ reason: 'mutation' }); showFeedback('KPI actualizado.', 'ok'); },
      onAuditFilter: async (filters) => {
        if (!canQueryAuditLogs(profile)) return;
        auditFilters = {
          table_name: filters?.table_name || '',
          action: filters?.action || '',
        };
        await refreshAuditLogsIfAdmin();
        renderPage({ reason: 'navigation' });
      },
    });
  } else {
    routeMod.bindInicio({ ...inicioCallbacks, timezone });
  }

  restorePageSnapshot(pageContent, snapshot);
}

function entryDurationSeconds(entry) {
  if (entry?.duration_seconds != null) return Math.max(0, Number(entry.duration_seconds) || 0);
  if (entry?.started_at) {
    const startMs = new Date(entry.started_at).getTime();
    const endMs = entry.ended_at ? new Date(entry.ended_at).getTime() : Date.now();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) return Math.max(0, (endMs - startMs) / 1000);
  }
  return 0;
}

function calculateInicioKpi(kpi) {
  const filters = kpi.filters_json || {};
  const data = workspace || {};
  const currentUserId = profile?.id ?? null;
  const effectiveClient = getEffectiveInicioClient();
  const clientsList = data.clients || [];
  const rate = data.exchangeRate ?? null;

  const now = new Date();
  const periodStart = filters.period === 'today'
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
    : filters.period === 'week'
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
      : filters.period === 'month'
        ? new Date(now.getFullYear(), now.getMonth(), 1)
        : null;
  const inPeriod = (entry) => !periodStart || !entry.started_at || new Date(entry.started_at) >= periodStart;

  const visibleProjects = (data.projects || [])
    .filter((p) => !p.deleted_at && isProjectVisibleOnInicio(p, clientsList, currentUserId))
    .filter((p) => effectiveClient === 'all' || (p.client_id ?? p.clientId ?? p.client?.id) === effectiveClient)
    .filter((p) => !filters.client_id || (p.client_id ?? p.clientId ?? p.client?.id) === filters.client_id)
    .filter((p) => !filters.project_id || p.id === filters.project_id);
  const projectMap = new Map(visibleProjects.map((p) => [p.id, p]));

  const visibleTasks = (data.tasks || [])
    .filter((t) => !t._legacyStage && isTaskVisibleOnInicio(t, data.projects || [], clientsList, currentUserId))
    .filter((t) => effectiveClient === 'all' || t.clientId === effectiveClient)
    .filter((t) => !filters.client_id || t.clientId === filters.client_id)
    .filter((t) => !filters.project_id || t.project_id === filters.project_id)
    .filter((t) => !filters.user_id || t.assignee_id === filters.user_id);

  const visibleEntries = (data.timeEntries || [])
    .filter((e) => {
      const proj = e.project_id ? (data.projects || []).find((p) => p.id === e.project_id) : null;
      if (proj) {
        if (proj.deleted_at || !isProjectVisibleOnInicio(proj, clientsList, currentUserId)) return false;
        if ((filters.project_id || filters.client_id || effectiveClient !== 'all') && !projectMap.has(e.project_id)) return false;
      } else {
        const fallbackClientId = e.clientId ?? e.client_id ?? null;
        if (fallbackClientId) {
          const client = clientsList.find((c) => c.id === fallbackClientId);
          if (client && !isClientVisibleOnInicio(client, currentUserId)) return false;
        }
        if (e.task_id) {
          const task = (data.tasks || []).find((t) => t.id === e.task_id);
          if (task && !isTaskVisibleOnInicio(task, data.projects || [], clientsList, currentUserId)) return false;
        }
        if (filters.project_id || filters.client_id || effectiveClient !== 'all') {
          if (!e.project_id || !projectMap.has(e.project_id)) return false;
        }
      }
      if (filters.user_id && e.user_id !== filters.user_id) return false;
      return inPeriod(e);
    });

  if (kpi.metric_key === 'hours_total') {
    const secs = visibleEntries.reduce((sum, e) => sum + entryDurationSeconds(e), 0);
    return `${(secs / 3600).toFixed(1)} h`;
  }
  if (kpi.metric_key === 'hours_billable') {
    const secs = visibleEntries.filter((e) => e.is_billable).reduce((sum, e) => sum + entryDurationSeconds(e), 0);
    return `${(secs / 3600).toFixed(1)} h`;
  }

  const sumBillableArs = () => visibleProjects.reduce((sum, p) => {
    const billableHours = visibleEntries
      .filter((e) => e.project_id === p.id && e.is_billable)
      .reduce((acc, e) => acc + entryDurationSeconds(e), 0) / 3600;
    const raw = p.billing_type === 'fixed'
      ? Number(p.fixed_amount || 0)
      : Number(p.hourly_rate || 0) * billableHours;
    const ars = toArs(raw, p.currency || 'ARS', rate);
    return sum + (ars ?? 0);
  }, 0);

  if (kpi.metric_key === 'billable_amount') {
    return formatMoney(sumBillableArs(), 'ARS');
  }
  if (kpi.metric_key === 'effective_hourly_rate') {
    const totalHours = visibleEntries.reduce((sum, e) => sum + entryDurationSeconds(e), 0) / 3600;
    const amountArs = sumBillableArs();
    return `${formatMoney(totalHours > 0 ? amountArs / totalHours : 0, 'ARS')}/h`;
  }
  if (kpi.metric_key === 'tasks_open') {
    return String(visibleTasks.filter((item) => !['done', 'completed'].includes(item.status) && !item.done).length);
  }
  if (kpi.metric_key === 'tasks_completed') {
    return String(visibleTasks.filter((item) => ['done', 'completed'].includes(item.status) || item.done).length);
  }
  if (kpi.metric_key === 'active_projects') {
    return String(visibleProjects.filter((item) => !['completed', 'archived', 'cancelled'].includes(item.status)).length);
  }
  if (kpi.metric_key === 'quotes_conversion') {
    const scopedQuotes = (data.quotes || quotes).filter((q) => {
      if (!q.client_id) return effectiveClient === 'all' && !filters.client_id;
      const client = clientsList.find((c) => c.id === q.client_id);
      if (!isClientVisibleOnInicio(client, currentUserId)) return false;
      if (effectiveClient !== 'all' && q.client_id !== effectiveClient) return false;
      if (filters.client_id && q.client_id !== filters.client_id) return false;
      return true;
    });
    const approved = scopedQuotes.filter((item) => item.status === 'approved').length;
    return `${scopedQuotes.length ? Math.round((approved / scopedQuotes.length) * 100) : 0}%`;
  }
  return '—';
}

function isSameRowSnapshot(a, b) {
  if (!a || !b) return false;
  return Object.keys(b).every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));
}

function upsertQuoteInState(row) {
  if (!row?.id) return false;
  const idx = quotes.findIndex((item) => item?.id === row.id);
  if (idx >= 0) {
    if (isSameRowSnapshot(quotes[idx], row)) return false;
    quotes[idx] = { ...quotes[idx], ...row };
  } else {
    quotes = [row, ...quotes];
  }
  quotes.sort((a, b) => new Date(b?.created_at || 0) - new Date(a?.created_at || 0));
  if (workspace) workspace.quotes = quotes;
  workspaceEvents.emit('domain:quotes', { domain: 'quotes', action: 'upsert', id: row.id, row });
  return true;
}

function removeQuoteInState(id) {
  if (!id) return false;
  const next = quotes.filter((item) => item?.id !== id);
  if (next.length === quotes.length) return false;
  quotes = next;
  if (workspace) workspace.quotes = quotes;
  workspaceEvents.emit('domain:quotes', { domain: 'quotes', action: 'remove', id });
  return true;
}

function upsertBillingDocumentInState(row) {
  if (!row?.id) return false;
  const idx = billingDocuments.findIndex((item) => item?.id === row.id);
  if (idx >= 0) {
    if (isSameRowSnapshot(billingDocuments[idx], row)) return false;
    billingDocuments[idx] = { ...billingDocuments[idx], ...row };
  } else {
    billingDocuments = [row, ...billingDocuments];
  }
  billingDocuments.sort((a, b) => new Date(b?.created_at || 0) - new Date(a?.created_at || 0));
  workspaceEvents.emit('domain:documents', { domain: 'documents', action: 'upsert', id: row.id, row });
  return true;
}

function removeBillingDocumentInState(id) {
  if (!id) return false;
  const next = billingDocuments.filter((item) => item?.id !== id);
  if (next.length === billingDocuments.length) return false;
  billingDocuments = next;
  workspaceEvents.emit('domain:documents', { domain: 'documents', action: 'remove', id });
  return true;
}

function toTicketPerson(user, fallback = null) {
  if (!user) return fallback;
  return {
    id: user.id,
    full_name: user.name ?? user.full_name ?? 'Equipo',
    avatar_initials: user.initials ?? user.avatar_initials ?? 'EV',
    avatar_url: user.avatar_url ?? null,
    background_color_id: user.background_color_id ?? null,
  };
}

function upsertTicketInState(ticketObj) {
  if (!ticketObj?.id) return false;
  const normalized = sortTicketRelations(ticketObj);
  const idx = tickets.findIndex((item) => item?.id === normalized.id);
  if (idx >= 0) {
    const existing = tickets[idx];
    if (
      existing.updated_at
      && normalized.updated_at
      && existing.updated_at === normalized.updated_at
      && JSON.stringify(existing) === JSON.stringify(normalized)
    ) {
      return false;
    }
    tickets[idx] = normalized;
  } else {
    tickets = [normalized, ...tickets];
  }
  tickets.sort((a, b) => new Date(b?.created_at || 0) - new Date(a?.created_at || 0));
  workspaceEvents.emit('domain:tickets', { domain: 'tickets', action: 'upsert', id: normalized.id, row: normalized });
  return true;
}

function removeTicketInState(ticketId) {
  if (!ticketId) return false;
  const next = tickets.filter((item) => item?.id !== ticketId);
  if (next.length === tickets.length) return false;
  tickets = next;
  workspaceEvents.emit('domain:tickets', { domain: 'tickets', action: 'remove', id: ticketId });
  return true;
}

function removeTicketChildById(relationKey, childId) {
  if (!childId) return false;
  let changed = false;
  tickets = tickets.map((ticket) => {
    const list = Array.isArray(ticket?.[relationKey]) ? ticket[relationKey] : [];
    const target = list.find((item) => item?.id === childId);
    if (!target) return ticket;
    changed = true;
    if (relationKey === 'attachments' && target.file_path) {
      ticketAttachmentUrls.delete(target.file_path);
      ticketAttachmentInFlight.delete(target.file_path);
    }
    return sortTicketRelations({
      ...ticket,
      [relationKey]: list.filter((item) => item?.id !== childId),
    });
  });
  if (changed) {
    workspaceEvents.emit('domain:tickets', { domain: 'tickets', action: 'remove-child', relationKey, id: childId });
  }
  return changed;
}

function upsertTicketChildInState(relationKey, row) {
  if (!row?.id || !row?.ticket_id) return false;
  const idx = tickets.findIndex((item) => item?.id === row.ticket_id);
  if (idx < 0) {
    const epoch = sessionEpoch;
    getTicketById(row.ticket_id)
      .then((fresh) => {
        if (epoch !== sessionEpoch || !ticketsLoaded) return;
        if (upsertTicketInState(fresh)) schedulePageUpdate({ reason: 'realtime' });
      })
      .catch(() => {});
    return false;
  }

  const ticket = tickets[idx];
  const users = workspace?.users ?? [];
  const list = Array.isArray(ticket[relationKey]) ? [...ticket[relationKey]] : [];
  const childIdx = list.findIndex((item) => item?.id === row.id);
  const existingChild = childIdx >= 0 ? list[childIdx] : null;

  let enriched = { ...existingChild, ...row };
  if (relationKey === 'comments') {
    const authorUser = users.find((u) => u.id === row.created_by);
    enriched.author = toTicketPerson(authorUser, existingChild?.author ?? null);
  } else if (relationKey === 'activities') {
    const actorUser = users.find((u) => u.id === row.actor_id);
    enriched.actor = toTicketPerson(actorUser, existingChild?.actor ?? null);
  }

  if (existingChild && isSameRowSnapshot(existingChild, enriched)) {
    return false;
  }

  if (childIdx >= 0) list[childIdx] = enriched;
  else list.push(enriched);

  tickets[idx] = sortTicketRelations({ ...ticket, [relationKey]: list });
  workspaceEvents.emit('domain:tickets', { domain: 'tickets', action: 'upsert-child', relationKey, id: row.id, row: enriched });
  return true;
}

function reconcileRealtimeTicketRow(row) {
  if (!row?.id) return false;
  const existing = tickets.find((item) => item?.id === row.id);
  if (!existing) {
    const epoch = sessionEpoch;
    getTicketById(row.id)
      .then((fresh) => {
        if (epoch !== sessionEpoch || !ticketsLoaded) return;
        if (upsertTicketInState(fresh)) schedulePageUpdate({ reason: 'realtime' });
      })
      .catch(() => {});
    return false;
  }

  const users = workspace?.users ?? [];
  const clients = workspace?.clients ?? [];
  const projects = workspace?.projects ?? [];
  const tasks = workspace?.tasks ?? [];

  const resolveUserRef = (userId, currentVal) => {
    if (!userId) return null;
    const found = users.find((u) => u.id === userId);
    if (found) return toTicketPerson(found, currentVal);
    return currentVal?.id === userId ? currentVal : undefined;
  };
  const resolveClientRef = (clientId, currentVal) => {
    if (!clientId) return null;
    const found = clients.find((c) => c.id === clientId);
    if (found) return { id: found.id, client_code: found.client_code ?? null, name: found.name, abbreviation: found.abbreviation ?? '', color_hex: found.color_hex ?? null };
    return currentVal?.id === clientId ? currentVal : undefined;
  };
  const resolveProjectRef = (projectId, currentVal) => {
    if (!projectId) return null;
    const found = projects.find((p) => p.id === projectId);
    if (found) return { id: found.id, project_code: found.project_code ?? null, name: found.name ?? found.title, abbreviation: found.abbreviation ?? '', client_id: found.client_id ?? found.clientId ?? null, color_hex: found.color_hex ?? null };
    return currentVal?.id === projectId ? currentVal : undefined;
  };
  const resolveTaskRef = (taskId, currentVal) => {
    if (!taskId) return null;
    const found = tasks.find((t) => t.id === taskId);
    if (found) return { id: found.id, task_code: found.task_code ?? null, name: found.name ?? found.title, project_id: found.project_id ?? null, status: found.status, color_hex: found.color_hex ?? null };
    return currentVal?.id === taskId ? currentVal : undefined;
  };

  const creator = resolveUserRef(row.created_by, existing.creator);
  const assignee = resolveUserRef(row.assignee_id, existing.assignee);
  const client = resolveClientRef(row.client_id, existing.client);
  const project = resolveProjectRef(row.project_id, existing.project);
  const task = resolveTaskRef(row.task_id, existing.task);

  if ([creator, assignee, client, project, task].some((ref) => ref === undefined)) {
    const epoch = sessionEpoch;
    getTicketById(row.id)
      .then((fresh) => {
        if (epoch !== sessionEpoch || !ticketsLoaded) return;
        if (upsertTicketInState(fresh)) schedulePageUpdate({ reason: 'realtime' });
      })
      .catch(() => {});
    return false;
  }

  return upsertTicketInState({
    ...existing,
    ...row,
    creator,
    assignee,
    client,
    project,
    task,
  });
}

function schedulePageUpdate({ reason = 'realtime', delay = 120 } = {}) {
  const epoch = sessionEpoch;
  const flush = async () => {
    pageRenderDebounceTimer = null;
    if (epoch !== sessionEpoch || !session || !profile) return;
    if (pendingFacturacionProfitRefresh && getRoute() === 'facturacion-reportes') {
      pendingFacturacionProfitRefresh = false;
      try {
        const mod = await ensureRouteModuleAsync('facturacion-reportes');
        const profits = await mod.loadFacturacionProfitabilities(workspace?.projects ?? []);
        if (epoch !== sessionEpoch) return;
        billingProfitabilities = profits;
      } catch {}
    }
    if (getRoute() === 'facturacion-reportes' || pendingFacturacionProfitRefresh) {
      pendingFacturacionProfitRefresh = false;
    }
    if (epoch === sessionEpoch && session && profile) {
      render({ reason });
    }
  };

  if (pageRenderDebounceTimer) {
    window.clearTimeout(pageRenderDebounceTimer);
    pageRenderDebounceTimer = null;
  }
  if (delay <= 0) {
    flush();
    return;
  }
  pageRenderDebounceTimer = window.setTimeout(flush, delay);
}

function syncTimerFromRealtimeEntry(eventType, row, oldRow) {
  if (eventType === 'DELETE') {
    const active = timer.getActiveEntry?.();
    if (active?.id && oldRow?.id && active.id === oldRow.id) {
      suppressTimerStop = true;
      try { timer.stop(); } finally { suppressTimerStop = false; }
      updateShellChrome(getShellOptions());
    }
    return;
  }

  if (!row || row.user_id !== profile?.id) return;
  const active = timer.getActiveEntry?.();

  if (eventType === 'UPDATE' && row.ended_at && active?.id === row.id) {
    suppressTimerStop = true;
    try { timer.stop(); } finally { suppressTimerStop = false; }
    updateShellChrome(getShellOptions());
    return;
  }

  if (eventType === 'INSERT' && !row.ended_at) {
    if (active?.id === row.id) return;
    if (timer.isRunning()) {
      suppressTimerStop = true;
      try { timer.stop(); } finally { suppressTimerStop = false; }
    }
    const mapped = workspace?.timeEntries?.find((item) => item.id === row.id) || row;
    timer.start(mapped);
  }
}

function handleRealtimeTableChange(change) {
  if (!session || !profile || !workspace || !change) return;
  const { table, eventType, new: nextRow, old: oldRow } = change;
  let changed = false;

  if (table === 'clients') {
    changed = eventType === 'DELETE'
      ? removeClientInWorkspace(workspace, oldRow?.id, { source: 'realtime' }).changed
      : upsertClientInWorkspace(workspace, nextRow, { source: 'realtime' }).changed;
  } else if (table === 'prospects') {
    changed = eventType === 'DELETE'
      ? removeProspectInWorkspace(workspace, oldRow?.id, { source: 'realtime' }).changed
      : upsertProspectInWorkspace(workspace, nextRow, { source: 'realtime' }).changed;
  } else if (table === 'projects') {
    if (eventType === 'DELETE') {
      changed = removeProjectInWorkspace(workspace, oldRow?.id, { source: 'realtime' }).changed;
    } else {
      const wasTrashed = workspace?._raw?.trashedProjects?.some((p) => p.id === nextRow?.id);
      changed = upsertProjectInWorkspace(workspace, nextRow, { source: 'realtime' }).changed;
      if (wasTrashed && nextRow && !nextRow.deleted_at) {
        const epoch = sessionEpoch;
        hydrateRestoredProjectChildren(workspace, nextRow.id, { source: 'realtime' })
          .then((res) => {
            if (epoch !== sessionEpoch) return;
            if (res?.changed) {
              if (getRoute() === 'facturacion-reportes') pendingFacturacionProfitRefresh = true;
              schedulePageUpdate({ reason: 'realtime' });
            }
          })
          .catch(() => {});
      }
    }
    if (changed && getRoute() === 'facturacion-reportes') pendingFacturacionProfitRefresh = true;
  } else if (table === 'project_stages') {
    changed = eventType === 'DELETE'
      ? removeStageInWorkspace(workspace, oldRow?.id, { source: 'realtime' }).changed
      : upsertStageInWorkspace(workspace, nextRow, { source: 'realtime' }).changed;
  } else if (table === 'tasks') {
    changed = eventType === 'DELETE'
      ? removeTaskInWorkspace(workspace, oldRow?.id, { source: 'realtime' }).changed
      : upsertTaskInWorkspace(workspace, nextRow, { source: 'realtime' }).changed;
  } else if (table === 'time_entries') {
    changed = eventType === 'DELETE'
      ? removeTimeEntryInWorkspace(workspace, oldRow?.id, { source: 'realtime' }).changed
      : upsertTimeEntryInWorkspace(workspace, nextRow, { source: 'realtime' }).changed;
    syncTimerFromRealtimeEntry(eventType, nextRow, oldRow);
    if (changed && getRoute() === 'facturacion-reportes') pendingFacturacionProfitRefresh = true;
  } else if (table === 'quotes') {
    if (quotesLoaded) {
      changed = eventType === 'DELETE'
        ? removeQuoteInState(oldRow?.id)
        : upsertQuoteInState(nextRow);
    }
  } else if (table === 'documents') {
    if (facturacionDataLoaded) {
      changed = eventType === 'DELETE'
        ? removeBillingDocumentInState(oldRow?.id)
        : upsertBillingDocumentInState(nextRow);
    }
  } else if (table === 'notifications') {
    changed = eventType === 'DELETE'
      ? removeNotificationInWorkspace(workspace, oldRow?.id, { source: 'realtime' }).changed
      : upsertNotificationInWorkspace(workspace, nextRow, { source: 'realtime' }).changed;
    if (changed) syncTopbarUnreadIndicator();
  } else if (table === 'tickets') {
    if (ticketsLoaded) {
      changed = eventType === 'DELETE'
        ? removeTicketInState(oldRow?.id)
        : reconcileRealtimeTicketRow(nextRow);
    }
  } else if (table === 'ticket_comments') {
    if (ticketsLoaded) {
      changed = eventType === 'DELETE'
        ? removeTicketChildById('comments', oldRow?.id)
        : upsertTicketChildInState('comments', nextRow);
    }
  } else if (table === 'ticket_attachments') {
    if (ticketsLoaded) {
      changed = eventType === 'DELETE'
        ? removeTicketChildById('attachments', oldRow?.id)
        : upsertTicketChildInState('attachments', nextRow);
    }
  } else if (table === 'ticket_activities') {
    if (ticketsLoaded) {
      changed = eventType === 'DELETE'
        ? removeTicketChildById('activities', oldRow?.id)
        : upsertTicketChildInState('activities', nextRow);
    }
  }

  if (changed) {
    schedulePageUpdate({ reason: 'realtime' });
  }
}

function ensureRealtimeSubscription(userId, accessToken) {
  if (!userId) return;
  if (activeRealtimeUserId === userId && realtimeUnsubscribe) {
    if (accessToken) syncRealtimeAuth(accessToken);
    return;
  }
  stopRealtimeSubscription();
  activeRealtimeUserId = userId;
  realtimeUnsubscribe = subscribeWorkspaceRealtime({
    userId,
    sessionToken: accessToken,
    onTableChange: handleRealtimeTableChange,
    onStatus: (status) => {
      workspaceEvents.emit('realtime:status', { status });
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        wasRealtimeDisconnected = true;
      } else if (status === 'SUBSCRIBED' && wasRealtimeDisconnected) {
        wasRealtimeDisconnected = false;
        const epoch = sessionEpoch;
        const workspaceRefreshPromise = refreshWorkspace({ refreshRouteDomain: false });
        const reconnectTasks = [workspaceRefreshPromise];
        if (quotesLoaded) reconnectTasks.push(ensureQuotesLoaded({ force: true }).catch(() => {}));
        if (ticketsLoaded) reconnectTasks.push(ensureTicketsLoaded({ force: true }).catch(() => {}));
        if (facturacionDataLoaded) {
          reconnectTasks.push(
            ensureFacturacionDataLoaded({
              force: true,
              projectsPromise: workspaceRefreshPromise.then(() => workspace?.projects ?? []),
            }).catch(() => {})
          );
        }
        Promise.all(reconnectTasks)
          .then(() => {
            if (epoch === sessionEpoch && session && profile) {
              schedulePageUpdate({ reason: 'realtime', delay: 0 });
            }
          })
          .catch(() => {});
      }
    },
  });
}

async function startTrackedTime(entry) {
  if (!entry.project_id) throw new Error('Elegí un proyecto para iniciar el cronómetro.');
  if (timer.isRunning()) { timer.stop(); await pendingTimerStop; }
  const persisted = await startTimeEntry(entry, profile?.id);
  if (workspace) upsertTimeEntryInWorkspace(workspace, persisted, { source: 'local' });
  timer.start(persisted);
  return persisted;
}

async function persistStoppedEntry(entry) {
  try {
    const closed = await stopTimeEntry(entry.id, entry.ended_at);
    const merged = { ...entry, ...closed };
    routeModules['tiempo-dia']?.addStoppedTimeEntry?.(merged);
    if (workspace) upsertTimeEntryInWorkspace(workspace, merged, { source: 'local' });
    schedulePageUpdate({ reason: 'timer', delay: 0 });
  } catch (error) {
    showFeedback(`El cronómetro se detuvo, pero no se pudo guardar el cierre: ${localizeError(error)}`);
  }
}

async function refreshWorkspace({ refreshRouteDomain = true } = {}) {
  const epoch = sessionEpoch;
  const includeTrashedProjects = Boolean(workspace?._trashedProjectsLoaded);
  const timeEntriesFrom = workspace?._allTimeEntriesLoaded
    ? null
    : (workspace?._timeEntriesFrom ?? getDefaultTimeEntriesWindowStart());
  const nextWorkspace = await loadWorkspaceData({
    includeTrashedProjects,
    timeEntriesFrom,
  });
  if (epoch !== sessionEpoch) return workspace;
  workspace = nextWorkspace;
  if (quotesLoaded) workspace.quotes = quotes;
  if (refreshRouteDomain) {
    const route = getRoute();
    if (route === 'presupuestos') await ensureQuotesLoaded({ force: true });
    else if (route === 'ticketera') await ensureTicketsLoaded({ force: true });
    else if (route === 'facturacion-reportes') await ensureFacturacionDataLoaded({ force: true });
  }
  return workspace;
}

function getRequiredTimeEntriesParams(route) {
  if (!workspace) return null;
  if (['proyectos', 'clientes', 'configuracion'].includes(route)) {
    return { full: true };
  }
  if (route === 'tiempo-dia') {
    if (tiempoViewMode === 'tasks') return { full: true };
    const parsed = parseLocalDate(selectedDate);
    if (Number.isNaN(parsed.getTime())) return null;
    const monday = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate() - ((parsed.getDay() + 6) % 7), 12, 0, 0);
    const firstOfMonth = new Date(parsed.getFullYear(), parsed.getMonth(), 1, 12, 0, 0);
    const earliest = monday < firstOfMonth ? monday : firstOfMonth;
    const requiredFromIso = new Date(Date.UTC(earliest.getFullYear(), earliest.getMonth(), earliest.getDate()) - 86400000).toISOString();
    return { requiredFromIso };
  }
  if (route === 'calendario') {
    const d = calendarDate instanceof Date && !Number.isNaN(calendarDate.getTime()) ? calendarDate : new Date();
    const requiredFromIso = new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1) - 7 * 86400000).toISOString();
    return { requiredFromIso };
  }
  if (route === 'facturacion-reportes') {
    const [year, month] = String(facturacionState.month || '').split('-').map(Number);
    if (!year || !month) return null;
    const requiredFromIso = new Date(Date.UTC(year, month - 1, 1) - 86400000).toISOString();
    return { requiredFromIso };
  }
  return null;
}

function ensureHistoricalTimeEntriesForRoute(route) {
  if (!session || !profile || !workspace) return Promise.resolve(false);
  const params = getRequiredTimeEntriesParams(route);
  if (!params) return Promise.resolve(false);
  const epoch = sessionEpoch;
  return ensureTimeEntriesLoaded(workspace, params)
    .then((changed) => {
      if (changed && epoch === sessionEpoch && getRoute() === route) {
        schedulePageUpdate({ reason: 'background', delay: 0 });
      }
      return changed;
    })
    .catch(() => false);
}

function ensureRouteData(route) {
  if (!session || !profile || !workspace) return Promise.resolve();
  const epoch = sessionEpoch;
  const tasks = [];

  if (route === 'proyectos') {
    if (!workspace._trashedProjectsLoaded) {
      tasks.push(
        ensureTrashedProjectsLoaded(workspace)
          .then((changed) => {
            if (changed && epoch === sessionEpoch && getRoute() === 'proyectos') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {})
      );
    }
    tasks.push(ensureHistoricalTimeEntriesForRoute('proyectos'));
  } else if (route === 'clientes') {
    tasks.push(ensureHistoricalTimeEntriesForRoute('clientes'));
  } else if (route === 'tiempo-dia' || route === 'calendario') {
    tasks.push(ensureHistoricalTimeEntriesForRoute(route));
  } else if (route === 'presupuestos') {
    if (!quotesLoaded) {
      tasks.push(
        ensureQuotesLoaded()
          .then(() => {
            if (epoch === sessionEpoch && getRoute() === 'presupuestos') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {})
      );
    }
  } else if (route === 'facturacion-reportes') {
    if (!quotesLoaded) {
      tasks.push(
        ensureQuotesLoaded()
          .then(() => {
            if (epoch === sessionEpoch && getRoute() === 'facturacion-reportes') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {})
      );
    }
    if (!facturacionDataLoaded) {
      tasks.push(
        ensureFacturacionDataLoaded()
          .then(() => {
            if (epoch === sessionEpoch && getRoute() === 'facturacion-reportes') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {})
      );
    }
    tasks.push(ensureHistoricalTimeEntriesForRoute('facturacion-reportes'));
  } else if (route === 'ticketera') {
    const selectedTicketCode = getSelectedTicketCode();
    const missingSelectedTicket = Boolean(
      selectedTicketCode
      && !tickets.some((item) => String(item?.ticket_code || item?.code || '').trim().toUpperCase() === selectedTicketCode)
    );
    if (!ticketsLoaded || missingSelectedTicket) {
      tasks.push(
        ensureTicketsLoaded({ force: missingSelectedTicket && ticketsLoaded })
          .then(() => {
            if (epoch === sessionEpoch && getRoute() === 'ticketera') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {})
      );
    }
  } else if (route === 'perfil') {
    if (!profileEmailsLoaded) {
      tasks.push(
        ensureProfileEmailsLoaded()
          .then(() => {
            if (epoch === sessionEpoch && getRoute() === 'perfil') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {})
      );
    }
  } else if (route === 'configuracion') {
    if (!quotesLoaded) {
      tasks.push(
        ensureQuotesLoaded()
          .then(() => {
            if (epoch === sessionEpoch && getRoute() === 'configuracion') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {})
      );
    }
    if (canQueryAuditLogs(profile) && !auditLogsLoaded) {
      tasks.push(
        ensureAuditLogsLoaded()
          .then(() => {
            if (epoch === sessionEpoch && getRoute() === 'configuracion') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {})
      );
    }
    tasks.push(ensureHistoricalTimeEntriesForRoute('configuracion'));
  }

  return Promise.all(tasks);
}

function prefetchRoute(route) {
  if (!session || !profile || !workspace) return;
  const targetRoute = VALID_ROUTES.includes(route) ? route : 'inicio';
  ensureRouteModuleAsync(targetRoute).catch(() => {});

  if (targetRoute === 'proyectos') {
    ensureTrashedProjectsLoaded(workspace).catch(() => {});
    ensureTimeEntriesLoaded(workspace, { full: true }).catch(() => {});
  } else if (targetRoute === 'clientes') {
    ensureTimeEntriesLoaded(workspace, { full: true }).catch(() => {});
  } else if (targetRoute === 'presupuestos') {
    ensureQuotesLoaded().catch(() => {});
  } else if (targetRoute === 'facturacion-reportes') {
    ensureQuotesLoaded().catch(() => {});
    ensureFacturacionDataLoaded().catch(() => {});
  } else if (targetRoute === 'ticketera') {
    ensureTicketsLoaded().catch(() => {});
  } else if (targetRoute === 'perfil') {
    ensureProfileEmailsLoaded().catch(() => {});
  } else if (targetRoute === 'configuracion') {
    ensureQuotesLoaded().catch(() => {});
    ensureTimeEntriesLoaded(workspace, { full: true }).catch(() => {});
    if (canQueryAuditLogs(profile)) {
      ensureAuditLogsLoaded().catch(() => {});
    }
  }
}

function scheduleIdlePrefetch() {
  cancelIdlePrefetch();
  if (!session || !profile || !workspace || getRoute() !== 'inicio') return;
  const epoch = sessionEpoch;
  const runPrefetch = () => {
    idlePrefetchHandle = null;
    idlePrefetchMode = null;
    if (epoch !== sessionEpoch || !session || !profile || !workspace) return;

    for (const modRoute of ['tiempo-dia', 'proyectos', 'clientes', 'ticketera']) {
      ensureRouteModuleAsync(modRoute).catch(() => {});
    }
    ensureTrashedProjectsLoaded(workspace).catch(() => {});
    ensureTicketsLoaded().catch(() => {});
    ensureQuotesLoaded().catch(() => {});
    ensureProfileEmailsLoaded().catch(() => {});
  };

  if (typeof window.requestIdleCallback === 'function') {
    idlePrefetchMode = 'idle';
    idlePrefetchHandle = window.requestIdleCallback(runPrefetch, { timeout: 2500 });
  } else {
    idlePrefetchMode = 'timeout';
    idlePrefetchHandle = window.setTimeout(runPrefetch, 1200);
  }
}

async function establishSession(nextSession) {
  if (!nextSession) {
    resetShellSession();
    session = null; profile = null; workspace = null; clearRuntimeData();
    document.documentElement.style.setProperty('--bg-app', '#F6F3EC');
    renderAuthError();
    return;
  }
  if (!nextSession.user?.email_confirmed_at) {
    resetShellSession();
    try { await signOut(); } catch {}
    session = null; profile = null; workspace = null; clearRuntimeData();
    renderAuthError('Tu cuenta todavía no fue verificada. Revisá tu correo para activarla.');
    return;
  }
  syncRealtimeAuth(nextSession.access_token);
  if (session?.user?.id === nextSession.user.id && profile && workspace) {
    session = nextSession;
    ensureRealtimeSubscription(nextSession.user.id, nextSession.access_token);
    return;
  }
  if (sessionLoadingFor === nextSession.user.id && sessionLoadingEpoch === sessionEpoch) return;
  sessionEpoch += 1;
  const epoch = sessionEpoch;
  sessionLoadingFor = nextSession.user.id;
  sessionLoadingEpoch = epoch;
  cancelIdlePrefetch();
  resetDeferredDomainState();
  try {
    // Oleada 1: validación mínima de perfil interno + defaults inmediatos
    const loadedProfile = await getInternalProfile(nextSession.user.id);
    if (epoch !== sessionEpoch) return;
    profile = loadedProfile;
    backgroundColors = [...DEFAULT_BACKGROUND_COLORS];
    document.documentElement.style.setProperty('--bg-app', '#F6F3EC');
    if (!profile.workday_start_time) profile.workday_start_time = '09:00';
    if (!profile.workday_end_time) profile.workday_end_time = '18:30';
    if (!profile.timezone) profile.timezone = DEFAULT_TIMEZONE;
    if (!profile.time_format) profile.time_format = '24h';
    selectedDate = localDateKey(new Date(), profile.timezone);
    calendarSelectedDate = localDateKey(new Date(), profile.timezone);
    facturacionState.month = localMonth(new Date(), profile.timezone);
    quotes = [];
    tickets = [];
    billingDocuments = [];
    billingProfitabilities = {};
    profileEmails = [];
    auditLogs = [];

    // Oleada 2: carga crítica paralela en 1 sola oleada + datos de ruta inicial únicamente si aplica
    const initialRoute = getRoute();
    const fullHistoryOnInit = ['proyectos', 'clientes', 'configuracion'].includes(initialRoute);
    const workspacePromise = loadWorkspaceData({
      includeTrashedProjects: initialRoute === 'proyectos',
      timeEntriesFrom: fullHistoryOnInit ? null : getDefaultTimeEntriesWindowStart(),
    });

    const routeSpecificPromise = initialRoute === 'presupuestos'
      ? ensureQuotesLoaded()
      : initialRoute === 'facturacion-reportes'
        ? Promise.all([
            ensureQuotesLoaded(),
            ensureFacturacionDataLoaded({
              projectsPromise: workspacePromise.then((ws) => ws?.projects ?? []),
            }),
          ])
        : initialRoute === 'ticketera'
          ? ensureTicketsLoaded().catch(() => [])
          : initialRoute === 'configuracion'
            ? Promise.all([
                ensureQuotesLoaded(),
                canQueryAuditLogs(profile) ? ensureAuditLogsLoaded() : Promise.resolve([]),
                ensureRouteModuleAsync('inicio').catch(() => null),
              ])
            : initialRoute === 'perfil'
              ? ensureProfileEmailsLoaded()
              : Promise.resolve();

    const [loadedWorkspace, loadedColors, loadedKpis, active] = await Promise.all([
      workspacePromise,
      listBackgroundColors().catch(() => DEFAULT_BACKGROUND_COLORS),
      listUserKpis(),
      getActiveTimeEntry(nextSession.user.id),
      ensureRouteModuleAsync(initialRoute).catch(() => null),
      routeSpecificPromise,
    ]);
    if (epoch !== sessionEpoch) return;

    session = nextSession;
    workspace = loadedWorkspace;
    backgroundColors = loadedColors?.length ? loadedColors : [...DEFAULT_BACKGROUND_COLORS];
    userKpis = loadedKpis;
    if (quotesLoaded && workspace) workspace.quotes = quotes;

    if (active) {
      if (!workspace?._raw?.entries?.some((item) => item.id === active.id)) {
        upsertTimeEntryInWorkspace(workspace, active, { source: 'local' });
      }
      if (!timer.isRunning()) {
        const task = workspace.tasks.find((item) => item.id === active.task_id);
        const project = workspace.projects.find((item) => item.id === active.project_id);
        timer.start({
          ...active,
          tag: active.tag ?? task?.tag ?? 'General',
          description: active.description || task?.title || 'Trabajo general',
          project: project?.title ?? '',
          status: 'running',
        });
      }
    }
    if (!window.location.hash || window.location.hash === '#login') window.history.replaceState(null, '', '#inicio');
    if (!profile.onboarding_completed_at) {
      const saved = readSavedOnboardingPosition(profile.id);
      onboardingStep = saved.step;
      onboardingCard = saved.card;
      onboardingResumed = saved.hasProgress;
      onboardingManual = false;
      onboardingDismissedThisVisit = false;
      onboardingOpen = getRoute() === 'inicio';
    } else {
      onboardingOpen = false;
      onboardingManual = false;
    }
    lastRenderedRoute = null;
    lastSyncedHash = '';
    ensureRealtimeSubscription(nextSession.user.id, nextSession.access_token);
    render({ reason: 'navigation' });

    const renderedRoute = getRoute();
    if (renderedRoute === 'inicio') {
      const activeKpis = userKpis.filter((item) => item.is_active);
      if (activeKpis.some((kpi) => kpi.metric_key === 'quotes_conversion')) {
        ensureQuotesLoaded()
          .then(() => {
            if (epoch === sessionEpoch && getRoute() === 'inicio') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {});
      }
      const needsFullHistoryForKpi = activeKpis.some((kpi) => (
        ['hours_total', 'hours_billable', 'billable_amount', 'effective_hourly_rate'].includes(kpi.metric_key)
        && (!kpi.filters_json?.period || kpi.filters_json.period === 'all')
      ));
      if (needsFullHistoryForKpi && workspace && !workspace._allTimeEntriesLoaded) {
        ensureTimeEntriesLoaded(workspace, { full: true })
          .then((changed) => {
            if (changed && epoch === sessionEpoch && getRoute() === 'inicio') {
              schedulePageUpdate({ reason: 'background', delay: 0 });
            }
          })
          .catch(() => {});
      }
      scheduleIdlePrefetch();
    } else {
      ensureHistoricalTimeEntriesForRoute(renderedRoute);
    }
  } catch (error) {
    if (epoch === sessionEpoch) {
      resetShellSession();
      session = null; profile = null; workspace = null; clearRuntimeData();
      renderAuthError(localizeError(error, 'No se pudo validar tu perfil interno. Revisá tu cuenta o contactá al administrador.'));
    }
  } finally {
    if (sessionLoadingEpoch === epoch) {
      sessionLoadingFor = null;
      sessionLoadingEpoch = 0;
    }
  }
}

async function handleSignOut() {
  try {
    if (timer.isRunning()) { timer.stop(); await pendingTimerStop; }
    resetShellSession();
    if (isSupabaseConfigured()) await signOut();
    sessionStorage.removeItem('vune_demo_session');
    session = null; profile = null; workspace = null; quotes = []; tickets = []; ticketFilters = { ...INITIAL_TICKET_FILTERS };
    ticketAttachmentUrls.clear();
    ticketAttachmentInFlight.clear();
    projectsTab = 'active'; ganttDate = new Date(); ganttProjectFilter = 'all'; collapsedStages = new Set();
    tiempoViewMode = 'day'; billingDocuments = []; billingProfitabilities = {};
    userKpis = []; profileEmails = []; auditLogs = []; recoveryMode = false;
    onboardingOpen = false; onboardingStep = -1; onboardingCard = 0; onboardingManual = false; onboardingResumed = false; onboardingDismissedThisVisit = false; lastRenderedRoute = null;
    lastSyncedHash = '';
    clearAvatarUrlCache();
    clearRuntimeData();
    document.documentElement.style.setProperty('--bg-app', '#F6F3EC');
    window.history.replaceState(null, '', '#login');
    renderAuthError();
  } catch (error) { showFeedback(localizeError(error, 'No se pudo cerrar la sesión.')); }
}

function closeNotificationsPanel(panel) {
  panel?.classList.add('hidden');
  document.querySelector('.topbar-notifications')?.setAttribute('aria-expanded', 'false');
  document.querySelector('#sidebar-notifications')?.setAttribute('aria-expanded', 'false');
}

function syncTopbarUnreadIndicator() {
  const unreadCount = workspace?.notifications?.filter((item) => !item.is_read).length ?? 0;
  updateShellChrome(getShellOptions());
  const panelCount = document.querySelector('#notifications-panel-unread-count');
  if (panelCount) panelCount.textContent = `${unreadCount} sin leer`;
}

async function showNotifications(panel) {
  const epoch = sessionEpoch;
  try {
    const [notifications] = await Promise.all([
      listNotifications({ unreadOnly: false }),
      ensureTicketsLoaded().catch(() => tickets),
    ]);
    if (epoch !== sessionEpoch) return;
    if (workspace) {
      workspace.notifications = notifications;
      syncTopbarUnreadIndicator();
    }
    const liveAlerts = buildLiveWorkspaceAlerts({
      workspace,
      tickets,
      timer,
      currentUserId: profile?.id ?? null,
    });
    const unreadCount = notifications.filter((item) => !item.is_read).length;
    const liveHtml = liveAlerts.length
      ? `<div class="mb-2 rounded-lg border border-[var(--border-default)] bg-[var(--vune-cream)]/60 p-2"><p class="mb-1 text-[10px] font-semibold uppercase tracking-wide muted">Resumen en vivo</p><ul class="space-y-1">${liveAlerts.map((alert) => `<li><a class="live-alert-link block rounded-md px-1.5 py-1 text-left hover:bg-white" href="${escapeHtml(alert.route)}"><strong class="block text-[11px] font-semibold">${escapeHtml(alert.title)}</strong>${alert.detail ? `<small class="block text-[10px] muted">${escapeHtml(alert.detail)}</small>` : ''}</a></li>`).join('')}</ul></div>`
      : '';
    const listHtml = notifications.length
      ? `<ul class="max-h-72 space-y-1 overflow-y-auto">${notifications.map((item) => {
          const summary = formatNotificationSummary(item);
          const route = getNotificationRoute(item);
          const innerHtml = `<span class="mt-1 h-2 w-2 shrink-0 rounded-full ${item.is_read ? 'bg-transparent' : 'bg-[var(--vune-cyan)]'}"></span><span><strong class="block text-[12px]">${escapeHtml(item.title)}</strong>${summary ? `<span class="block text-[11px] text-[var(--text-secondary)]">${escapeHtml(summary)}</span>` : ''}<small class="muted">${escapeHtml(getNotificationTypeLabel(item.type))}</small></span>`;
          const triggerHtml = route
            ? `<a class="notification-read flex flex-1 items-start gap-2 rounded-lg p-2 text-left text-inherit no-underline hover:bg-[var(--surface-hover)]" href="${escapeHtml(route)}" data-notification-id="${escapeHtml(item.id)}" data-notification-route="${escapeHtml(route)}">${innerHtml}</a>`
            : `<button class="notification-read flex flex-1 items-start gap-2 rounded-lg p-2 text-left hover:bg-[var(--surface-hover)]" type="button" data-notification-id="${escapeHtml(item.id)}">${innerHtml}</button>`;
          return `<li class="flex items-start">${triggerHtml}${item.dismissed_at ? '' : `<button class="notification-dismiss px-2 py-2 text-[11px] muted" data-notification-id="${escapeHtml(item.id)}" type="button" aria-label="Descartar">×</button>`}</li>`;
        }).join('')}</ul>`
      : '<div class="p-2 text-[12px] muted">No hay notificaciones registradas.</div>';

    panel.innerHTML = `<div class="mb-2 flex items-center justify-between px-1"><h2 class="text-[13px] font-semibold">Notificaciones</h2><span id="notifications-panel-unread-count" class="text-[10px] muted">${unreadCount} sin leer</span></div>${liveHtml}${listHtml}`;
    panel.querySelectorAll('.live-alert-link').forEach((link) => link.addEventListener('click', () => {
      closeNotificationsPanel(panel);
    }));
    panel.querySelectorAll('.notification-read').forEach((el) => el.addEventListener('click', async (event) => {
      const targetRoute = el.dataset.notificationRoute || '';
      if (targetRoute) event.preventDefault();
      try {
        const updated = await markNotificationRead(el.dataset.notificationId);
        if (workspace && updated) upsertNotificationInWorkspace(workspace, updated, { source: 'local' });
        if (targetRoute) {
          closeNotificationsPanel(panel);
          if (window.location.hash !== targetRoute) window.location.hash = targetRoute;
          render({ reason: 'navigation' });
          await ensureRouteData(getRoute());
        } else {
          el.querySelector('span')?.classList.remove('bg-[var(--vune-cyan)]');
          syncTopbarUnreadIndicator();
        }
      } catch (error) { showFeedback(localizeError(error)); }
    }));
    panel.querySelectorAll('.notification-dismiss').forEach((button) => button.addEventListener('click', async () => {
      try {
        const updated = await dismissNotification(button.dataset.notificationId);
        if (workspace && updated) upsertNotificationInWorkspace(workspace, updated, { source: 'local' });
        syncTopbarUnreadIndicator();
        await showNotifications(panel);
      } catch (error) { showFeedback(localizeError(error)); }
    }));
  } catch (error) { panel.innerHTML = `<p class="p-3 text-[12px] text-[var(--status-danger-fg)]">${escapeHtml(localizeError(error, 'No se pudieron cargar las notificaciones.'))}</p>`; }
}

async function handleHashChange() {
  if (session && profile && window.location.hash === lastSyncedHash) return;
  const { route } = parseHashRoute();
  render({ reason: 'navigation' });
  if (session && profile) {
    await ensureRouteData(route);
  }
}

window.addEventListener('hashchange', handleHashChange);
if (!window.location.hash) window.history.replaceState(null, '', isSupabaseConfigured() ? '#login' : '#inicio');

if (window.location.hash.includes('type=invite') || window.location.hash.includes('type=recovery')) {
  recoveryMode = true;
  invitationMode = window.location.hash.includes('type=invite');
}

async function bootstrap() {
  sessionStorage.removeItem('vune_demo_session');
  if (!isSupabaseConfigured()) {
    renderAuthError('El sistema no está conectado al servidor de datos. Contactá al administrador.', false, true);
    return;
  }
  authSubscription = onAuthStateChange((event, nextSession) => {
    window.setTimeout(() => {
      if (event === 'SIGNED_OUT') {
        if (timer.isRunning()) {
          suppressTimerStop = true;
          try { timer.stop(); } finally { suppressTimerStop = false; }
        }
        resetShellSession();
        session = null; profile = null; workspace = null; quotes = []; tickets = []; ticketFilters = { ...INITIAL_TICKET_FILTERS };
        ticketAttachmentUrls.clear(); ticketAttachmentInFlight.clear();
        billingDocuments = []; billingProfitabilities = {}; userKpis = []; profileEmails = []; auditLogs = [];
        projectsTab = 'active'; ganttDate = new Date(); ganttProjectFilter = 'all'; collapsedStages = new Set();
        clearAvatarUrlCache();
        clearRuntimeData();
        window.history.replaceState(null, '', '#login');
        renderAuthError();
      } else if (event === 'PASSWORD_RECOVERY' && nextSession) {
        resetShellSession();
        session = nextSession; recoveryMode = true; invitationMode = false; renderAuthError('', true);
      } else if (event === 'SIGNED_IN' && nextSession && invitationMode) {
        resetShellSession();
        session = nextSession; recoveryMode = true; invitationMode = false; renderAuthError('', true);
      } else if (event === 'TOKEN_REFRESHED' && nextSession) {
        syncRealtimeAuth(nextSession.access_token);
        if (session?.user?.id === nextSession.user?.id && profile && workspace) {
          session = nextSession;
          ensureRealtimeSubscription(nextSession.user.id, nextSession.access_token);
        } else {
          establishSession(nextSession);
        }
      } else if (nextSession && ['SIGNED_IN', 'USER_UPDATED'].includes(event)) {
        syncRealtimeAuth(nextSession.access_token);
        establishSession(nextSession);
      }
    }, 0);
  });
  try {
    const activeSession = await getSession();
    if (invitationMode) {
      if (activeSession) { session = activeSession; invitationMode = false; recoveryMode = true; renderAuthError('', true); }
      else renderAuthError('El enlace de invitación no pudo iniciar sesión. Pedí que te envíen uno nuevo.');
    } else if (recoveryMode && activeSession) { session = activeSession; renderAuthError('', true); }
    else if (activeSession) await establishSession(activeSession);
    else renderAuthError();
  } catch (error) { renderAuthError(localizeError(error, 'No se pudo verificar la sesión.')); }
}

bootstrap();
window.addEventListener('beforeunload', () => { stopRealtimeSubscription(); authSubscription?.(); });
