import './styles/vune-tokens.css';
import { bindShell, renderShell } from './components/Shell.js';
import { bindNewTaskModal } from './components/TaskModal.js';
import { bindOnboardingGuide, clampOnboardingPosition, clearOnboardingHighlights, getOnboardingCard, renderOnboardingGuide } from './components/OnboardingGuide.js';
import { createDocumentSignedUrl, listDocuments as listBillingDocuments } from './services/documents.js';
import { bindLogin, renderLogin } from './pages/Login.js';
import { isSupabaseConfigured, supabase } from './lib/supabase.js';
import { clearRuntimeData } from './data/mock-data.js';
import { clearAvatarUrlCache, getInternalProfile, getSession, listBackgroundColors, onAuthStateChange, removeProfileAvatar, resetPassword, signIn, signOut, updateInternalProfile, updatePassword, uploadProfileAvatar } from './services/auth.js';
import { convertProspectToClient, createClient, createProspect, deleteClient, updateClient } from './services/clients.js';
import { createProject, createProjectTemplate, createUserKpi, deleteProjectTemplate, deleteUserKpi, getHourlyRateSuggestions, getProjectProfitability, hardDeleteTrashedProject, listProjectStages, listUserKpis, purgeExpiredProjects, restoreProject, softDeleteProject, updateProject, updateProjectTemplate, updateUserKpi } from './services/projects.js';
import { createTask, deleteTask, updateTask, updateTaskStatus } from './services/tasks.js';
import { createTimeEntry, deleteTimeEntry, getActiveTimeEntry, startTimeEntry, stopTimeEntry, updateTimeEntry } from './services/timeEntries.js';
import { createTicket, createTicketComment, deleteTicket, deleteTicketAttachment, deleteTicketComment, getTicketAttachmentUrl, listTickets, updateTicket, uploadTicketAttachments, validateTicketAttachment } from './services/tickets.js';
import { setExchangeRate } from './services/settings.js';
import { buildLiveWorkspaceAlerts, dismissNotification, formatNotificationSummary, getNotificationRoute, getNotificationTypeLabel, listNotifications, markNotificationRead } from './services/notifications.js';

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
    .then(async (mod) => {
      routeModules[key] = mod;
      if (key === 'perfil' || key === 'configuracion') {
        routeModules.perfil = mod;
        routeModules.configuracion = mod;
      }
      if (key === 'facturacion-reportes' && session && workspace) {
        const [docs, profits] = await Promise.all([
          listBillingDocuments().catch(() => []),
          mod.loadFacturacionProfitabilities(workspace?.projects ?? []).catch(() => ({})),
        ]);
        billingDocuments = docs;
        billingProfitabilities = profits;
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
import { dataStore } from './services/dataStore.js';
import { listAuditLogs } from './services/auditLogs.js';
import { addSecondaryEmail, listUserEmails, removeSecondaryEmail, resendEmailVerification, verifySecondaryEmailToken } from './services/userEmails.js';
import { escapeHtml } from './utils/html.js';
import { formatMoney, localDateKey, toArs } from './utils/formatters.js';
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

const localMonth = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

const app = document.querySelector('#app');
const timer = createTimer();
let selectedClient = 'all';
let selectedDate = localDateKey(new Date());
let tiempoViewMode = 'day';
let projectsTab = 'active';
let calendarDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let calendarSelectedDate = localDateKey(new Date());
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

async function refreshAuditLogsIfAdmin() {
  auditLogs = canQueryAuditLogs(profile) ? await listAuditLogs(auditFilters) : [];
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
  render();
}

function openOnboardingManual() {
  onboardingManual = true;
  onboardingDismissedThisVisit = false;
  onboardingStep = -1;
  onboardingCard = 0;
  onboardingResumed = false;
  onboardingOpen = true;
  render();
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
    } catch (error) {
      showFeedback(localizeError(error, 'No se pudo guardar el estado del tutorial.'));
    }
  }
  onboardingManual = false;
  if (returnToInicio && getRoute() !== 'inicio') {
    window.history.replaceState(null, '', '#inicio');
  }
  render();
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
    const parsed = new Date(`${dateParam}T12:00:00`);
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

function renderEmailVerification() {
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

function render() {
  if (isEmailVerificationRoute()) { renderEmailVerification(); return; }
  if (!isSupabaseConfigured()) { renderAuthError('El sistema no está conectado al servidor de datos. Contactá al administrador.', false, true); return; }
  if (invitationMode) { renderAuthError('', true); return; }
  if (recoveryMode) { renderAuthError('', true); return; }
  if (!session || !session.user?.email_confirmed_at || !profile) { renderAuthError(); return; }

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

  const activeRoute = getRoute();
  const selectedTicketCode = activeRoute === 'ticketera' ? getSelectedTicketCode() : null;
  lastRenderedRoute = activeRoute;
  document.title = activeRoute === 'ticketera' && selectedTicketCode
    ? `${selectedTicketCode} — Ticketera — Estudio Vuné ERP`
    : `${routeTitles[activeRoute] || 'Inicio'} — Estudio Vuné ERP`;

  const currentUserId = profile?.id ?? null;
  const realRole = profile?.role || 'designer';
  const effectiveRole = getEffectiveRole(profile);
  const effectiveCurrentUser = profile ? { ...profile, role: effectiveRole } : profile;
  const timeFormat = profile?.time_format === '12h' ? '12h' : '24h';
  const exchangeRate = workspace?.exchangeRate ?? null;
  const activeProjects = (workspace?.projects ?? []).filter((project) => !project.deleted_at);
  const effectiveInicioClient = getEffectiveInicioClient();

  const activeKpis = userKpis.filter((item) => item.is_active);
  const kpiData = Object.fromEntries(activeKpis.map((item) => [item.id, calculateInicioKpi(item)]));

  const routeMod = ensureRouteModule(activeRoute);
  if (activeRoute === 'configuracion' && !routeModules.inicio) ensureRouteModule('inicio');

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
      userRole: effectiveRole,
      exchangeRate,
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
      ...calendarFilters,
    });
  } else if (activeRoute === 'presupuestos') {
    content = routeMod.renderPresupuestos({
      quotes,
      clients: workspace?.clients ?? [],
      prospects: workspace?.prospects ?? [],
      role: effectiveRole,
      exchangeRate,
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
    });
  } else if (activeRoute === 'ticketera') {
    content = routeMod.renderTiquetera({
      tickets,
      users: workspace?.users ?? [],
      currentUser: effectiveCurrentUser,
      filters: ticketFilters,
      selectedTicketCode,
      attachmentUrls: ticketAttachmentUrls,
    });
  } else if (activeRoute === 'perfil') {
    content = routeMod.renderPerfil({
      profile,
      email: session?.user?.email,
      emails: profileEmails,
      backgroundColors,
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
      userTaskColorDots: workspace?.userTaskColorDots ?? {},
    });
  }

  const unreadCount = workspace?.notifications?.filter((item) => !item.is_read).length ?? 0;
  const avatarColor = backgroundColors.find((item) => item.id === profile?.background_color_id) || backgroundColors[0] || { hex_color: '#1E1E1E', text_color: '#F6F3EC' };
  const onboardingHtml = renderOnboardingGuide({ open: onboardingOpen, step: onboardingStep, card: onboardingCard, resumed: onboardingResumed });

  const activeEl = document.activeElement;
  const preserveTicketSearchFocus = activeEl?.id === 'ticket-search-input';
  const searchSelectionStart = preserveTicketSearchFocus ? activeEl.selectionStart : null;
  const searchSelectionEnd = preserveTicketSearchFocus ? activeEl.selectionEnd : null;

  app.innerHTML = `${renderShell(content, {
    route: activeRoute,
    selectedClient: activeRoute === 'inicio' ? effectiveInicioClient : selectedClient,
    clients: workspace?.clients ?? [],
    profile,
    avatarColor,
    unreadCount,
    currentUserId,
    effectiveRole,
    realRole,
  })}${onboardingHtml}<div id="app-feedback" popover="manual" class="hidden inset-auto" role="status" aria-live="polite"></div>`;

  taskModalDirty = false;
  projectDetailDirty = false;

  bindOnboardingGuide({
    open: onboardingOpen,
    step: onboardingStep,
    card: onboardingCard,
    onStart: () => navigateOnboardingTo(0, 0),
    onNavigate: navigateOnboardingTo,
    onComplete: () => completeOnboarding({ returnToInicio: true }),
    onSkip: () => completeOnboarding({ returnToInicio: false }),
    onDismiss: () => {
      onboardingOpen = false;
      onboardingDismissedThisVisit = true;
      if (!onboardingManual && profile?.id && onboardingStep >= 0) saveOnboardingPosition(profile.id, onboardingStep, onboardingCard);
      clearOnboardingHighlights();
      render();
    },
  });

  if (activeRoute === 'configuracion' && new URLSearchParams(window.location.hash.split('?')[1] || '').get('panel') === 'pizarra') {
    requestAnimationFrame(() => document.querySelector('#inicio-canvas-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  const taskModal = bindNewTaskModal({
    projects: activeProjects,
    tasks: workspace?.tasks ?? [],
    timeEntries: workspace?.timeEntries ?? [],
    timeFormat,
    onSubmit: async (input, startNow) => {
      const created = await createTask(input);
      await refreshWorkspace();
      taskModalDirty = false;
      if (startNow) {
        const task = workspace.tasks.find((item) => item.id === created.id) ?? { ...created, title: created.name, project_id: input.project_id, tag: input.tag, is_billable: input.is_billable };
        await startTrackedTime({ task_id: task.id, project_id: task.project_id, description: task.title ?? task.name, tag: task.tag, is_billable: task.is_billable });
      } else {
        render();
      }
    },
    onUpdate: async (taskId, changes) => {
      await updateTask(taskId, changes);
      await refreshWorkspace();
      taskModalDirty = false;
      render();
      showFeedback('Cambios guardados.', 'ok');
    },
    onDelete: async (taskId) => {
      await deleteTask(taskId);
      await refreshWorkspace();
      taskModalDirty = false;
      render();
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
      await refreshWorkspace();
      taskModalDirty = true;
      return created;
    },
    onSubtaskToggle: async (taskId, status) => {
      const updated = await updateTaskStatus(taskId, status);
      await refreshWorkspace();
      taskModalDirty = true;
      return updated;
    },
    onEntryUpdate: async (entryId, changes) => {
      const updated = await updateTimeEntry(entryId, changes);
      await refreshWorkspace();
      taskModalDirty = true;
      return updated;
    },
    onEntryDelete: async (entryId) => {
      await deleteTimeEntry(entryId);
      await refreshWorkspace();
      taskModalDirty = true;
    },
  });

  document.querySelector('#new-task-dialog')?.addEventListener('close', () => {
    if (taskModalDirty || (projectDetailDirty && !document.querySelector('#project-detail-dialog')?.open && !document.querySelector('#project-dialog')?.open)) {
      taskModalDirty = false;
      projectDetailDirty = false;
      render();
    }
  });

  const inicioCallbacks = {
    timer,
    onQuickStart: startTrackedTime,
    onTaskToggle: async (taskId, status) => {
      try {
        await updateTaskStatus(taskId, status);
        await refreshWorkspace();
        render();
        showFeedback('Estado de tarea actualizado.', 'ok');
      } catch (error) { showFeedback(localizeError(error)); }
    },
    onNewTask: () => {
      const eff = getEffectiveInicioClient();
      taskModal?.open({ mode: 'create', clientId: eff === 'all' ? undefined : eff });
    },
    onOpenTask: (task) => taskModal?.open({ mode: 'edit', task }),
  };

  const currentModalClientId = () => {
    const scope = getRoute() === 'inicio' ? getEffectiveInicioClient() : selectedClient;
    return scope === 'all' ? undefined : scope;
  };
  bindShell({
    timer,
    onClientChange: (clientId) => {
      selectedClient = clientId;
      if (getRoute() === 'inicio' && !activeKpis.length && routeModules.inicio) {
        const eff = getEffectiveInicioClient();
        routeModules.inicio.renderClientFilteredSections({
          selectedClient: eff,
          timer,
          currentUserId,
          exchangeRate,
          userTaskColorDots: workspace?.userTaskColorDots ?? {},
          onQuickStart: inicioCallbacks.onQuickStart,
          onTaskToggle: inicioCallbacks.onTaskToggle,
          onNewTask: inicioCallbacks.onNewTask,
          onOpenTask: inicioCallbacks.onOpenTask,
        });
        routeModules.inicio.updateInicioStats({ selectedClient: eff, timer, currentUserId, exchangeRate });
      } else {
        render();
      }
    },
    onTimerTick: () => {
      if (getRoute() === 'tiempo-dia') routeModules['tiempo-dia']?.updateTiempoStats?.({ selectedDate, selectedClient, timer, exchangeRate });
      else if (getRoute() === 'inicio') routeModules.inicio?.updateInicioStats?.({ selectedClient: getEffectiveInicioClient(), timer, currentUserId, exchangeRate });
    },
    onTimerStart: render,
    onTimerStop: (entry) => { pendingTimerStop = persistStoppedEntry(entry); return pendingTimerStop; },
    onTimerStartRequest: () => taskModal?.open({ mode: 'create', clientId: currentModalClientId() }),
    onNewTask: () => taskModal?.open({ mode: 'create', clientId: currentModalClientId() }),
    onSignOut: handleSignOut,
    onNotifications: showNotifications,
  });

  if (!routeMod) return;
  if (activeRoute === 'tiempo-dia') {
    routeMod.bindTiempoDia({
      selectedDate,
      selectedClient,
      timer,
      viewMode: tiempoViewMode,
      timeFormat,
      onViewModeChange: (nextMode) => { tiempoViewMode = nextMode; render(); },
      onRefresh: async () => { await refreshWorkspace(); render(); },
      onDateChange: (offset, reset) => {
        if (reset) selectedDate = localDateKey(new Date());
        else { const date = new Date(`${selectedDate}T12:00:00`); date.setDate(date.getDate() + offset); selectedDate = localDateKey(date); }
        render();
      },
      onDateSelect: (isoDate) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
          selectedDate = isoDate;
          render();
        }
      },
      onQuickStart: startTrackedTime,
      onManualSave: async (entry) => { const res = await createTimeEntry(entry); showFeedback('Registro guardado.', 'ok'); return res; },
      onEntryUpdate: async (id, changes) => { const res = await updateTimeEntry(id, changes); showFeedback('Cambios guardados.', 'ok'); return res; },
      onEntryDelete: async (id) => { await deleteTimeEntry(id); showFeedback('Registro eliminado.', 'ok'); },
      onOpenTask: (task) => taskModal?.open({ mode: 'edit', task }),
      onNewTask: () => taskModal?.open({ mode: 'create', clientId: currentModalClientId() }),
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
      userRole: effectiveRole,
      exchangeRate,
      onTabChange: (nextTab) => { projectsTab = nextTab; render(); },
      onClientChange: (clientId) => { selectedClient = clientId; render(); },
      onCreateProject: async (input) => {
        const project = await createProject(input);
        const stages = Array.isArray(input.template_stages) && input.template_stages.length
          ? input.template_stages
          : (Array.isArray(input.initial_stages) ? input.initial_stages.map((name) => ({ name, status: 'todo', subtasks: [] })) : []);
        const baseDate = new Date();
        const addDaysIso = (offset) => {
          if (offset == null || !Number.isFinite(Number(offset))) return null;
          const d = new Date(baseDate);
          d.setDate(d.getDate() + Number(offset));
          return localDateKey(d);
        };
        for (const [stageIdx, stage] of stages.entries()) {
          const stageName = typeof stage === 'string' ? stage : stage.name;
          if (!stageName) continue;
          const stageStart = addDaysIso(stage.start_offset_days);
          const stageDue = stage.duration_days != null && stage.start_offset_days != null
            ? addDaysIso(Number(stage.start_offset_days) + Math.max(0, Number(stage.duration_days) - 1))
            : null;
          const mother = await createTask({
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
          if (Array.isArray(stage.subtasks) && stage.subtasks.length) {
            for (const [subIdx, sub] of stage.subtasks.entries()) {
              const subTitle = typeof sub === 'string' ? sub : (sub.title ?? sub.name);
              if (!subTitle) continue;
              const subStart = addDaysIso(sub.start_offset_days);
              const subDue = sub.duration_days != null && sub.start_offset_days != null
                ? addDaysIso(Number(sub.start_offset_days) + Math.max(0, Number(sub.duration_days) - 1))
                : null;
              await createTask({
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
        }
        await refreshWorkspace();
        render();
        showFeedback('Proyecto creado.', 'ok');
      },
      onUpdateProject: async (id, changes) => {
        await updateProject(id, changes);
        await refreshWorkspace();
        render();
        showFeedback('Cambios guardados.', 'ok');
      },
      onSoftDeleteProject: async (id) => {
        await softDeleteProject(id);
        if (timer.isRunning() && timer.getActiveEntry()?.project_id === id) {
          timer.stop();
          await pendingTimerStop;
        }
        await refreshWorkspace();
        render();
        showFeedback('Proyecto enviado a la papelera (45 días).', 'ok');
      },
      onRestoreProject: async (id) => {
        try {
          await restoreProject(id);
          await refreshWorkspace();
          render();
          showFeedback('Proyecto restaurado.', 'ok');
        } catch (error) {
          showFeedback(localizeError(error, 'No se pudo restaurar el proyecto.'));
        }
      },
      onPurgeExpiredProjects: async () => {
        try {
          const count = await purgeExpiredProjects();
          await refreshWorkspace();
          render();
          showFeedback(count ? `Se depuraron ${count} proyectos vencidos.` : 'No había proyectos vencidos para depurar.', 'ok');
        } catch (error) {
          showFeedback(localizeError(error, 'No se pudieron depurar los proyectos vencidos.'));
        }
      },
      onHardDeleteProject: async (id) => {
        await hardDeleteTrashedProject(id);
        await refreshWorkspace();
        render();
        showFeedback('Proyecto eliminado definitivamente.', 'ok');
      },
      onProjectDetail: async (projectId) => ({
        stages: await listProjectStages(projectId),
        profitability: await getProjectProfitability(projectId),
      }),
      onOpenTask: (task) => taskModal?.open({ mode: 'edit', task }),
      onCreateStageOrSubtask: async (input) => {
        const created = await createTask(input);
        await refreshWorkspace();
        projectDetailDirty = true;
        return created;
      },
      onRateSuggestions: (clientId) => getHourlyRateSuggestions(clientId),
    });
    document.querySelector('#project-detail-dialog')?.addEventListener('close', () => {
      if (projectDetailDirty && !document.querySelector('#new-task-dialog')?.open && !document.querySelector('#project-dialog')?.open) {
        projectDetailDirty = false;
        render();
      }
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
      onProspectsToggle: (next) => { showProspects = next; render(); },
      onCreateClient: async (input) => { await createClient(input); await refreshWorkspace(); render(); showFeedback('Cliente guardado.', 'ok'); },
      onCreateProspect: async (input) => { await createProspect(input); await refreshWorkspace(); render(); showFeedback('Prospecto guardado.', 'ok'); },
      onConvertProspect: async (id, input) => { await convertProspectToClient(id, input); await refreshWorkspace(); render(); showFeedback('Prospecto convertido a cliente.', 'ok'); },
      onUpdateClient: async (id, input) => { await updateClient(id, input); await refreshWorkspace(); render(); showFeedback('Cambios guardados.', 'ok'); },
      onDeleteClient: async (id) => { await deleteClient(id); await refreshWorkspace(); render(); showFeedback('Cliente eliminado.', 'ok'); },
    });
  } else if (activeRoute === 'calendario') {
    routeMod.bindCalendario({
      date: calendarDate,
      selectedDate: calendarSelectedDate,
      onDateChange: (date, selected) => { calendarDate = date; calendarSelectedDate = selected; render(); },
      onFilterChange: (changes) => { calendarFilters = { ...calendarFilters, ...changes }; render(); },
      onNewTask: (payload) => {
        const pickedDate = typeof payload === 'string' ? payload : payload?.selectedDate;
        taskModal?.open({
          mode: 'create',
          clientId: selectedClient === 'all' ? undefined : selectedClient,
          selectedDate: pickedDate || calendarSelectedDate,
        });
      },
      onOpenTask: (task) => taskModal?.open({ mode: 'edit', task }),
    });
  } else if (activeRoute === 'presupuestos') {
    routeMod.bindPresupuestos({
      quotes,
      clients: workspace?.clients ?? [],
      prospects: workspace?.prospects ?? [],
      exchangeRate,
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
          client_id = client.id;
        }
        if (kind === 'prospect') {
          const prospect = await createProspect({
            contact_name: data.get('contact_name'),
            company_name: data.get('company_name'),
            email: data.get('email'),
            phone: data.get('phone'),
          });
          prospect_id = prospect.id;
        }
        await createQuote({
          client_id: client_id || null,
          prospect_id,
          items_snapshot,
          terms_snapshot,
          total_amount,
          currency: currency || 'ARS',
          created_by: profile?.id ?? null,
        });
        showFeedback('Presupuesto guardado.', 'ok');
      },
      onStatus: async (id, status) => { const res = await updateQuote(id, { status }); showFeedback('Estado del presupuesto actualizado.', 'ok'); return res; },
      onDuplicate: async (id) => { const res = await duplicateQuote(id); showFeedback('Presupuesto duplicado.', 'ok'); return res; },
      onConvert: async (id, prospectId, input) => {
        const client = await convertProspectToClient(prospectId, { ...input, owner_id: profile?.id ?? null });
        await updateQuote(id, { client_id: client.id, prospect_id: prospectId });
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
      onRefresh: async () => { await refreshWorkspace(); quotes = await listQuotes(); render(); },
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
      onStateChange: (changes) => { facturacionState = { ...facturacionState, ...changes }; render(); },
      onRefresh: async () => {
        await refreshWorkspace();
        if (getRoute() !== 'facturacion-reportes') {
          billingDocuments = await listBillingDocuments();
          billingProfitabilities = await routeMod.loadFacturacionProfitabilities(workspace?.projects ?? []);
        }
        render();
      },
      onError: (message) => showFeedback(message),
    });
  } else if (activeRoute === 'ticketera') {
    routeMod.bindTiquetera({
      tickets,
      users: workspace?.users ?? [],
      currentUser: effectiveCurrentUser,
      selectedTicketCode,
      onCreate: async (input) => {
        const { files = [], ...ticketInput } = input;
        const fileList = Array.from(files || []).filter(Boolean);
        for (const file of fileList) validateTicketAttachment(file);
        const created = await createTicket(ticketInput);
        let uploadError = null;
        if (created?.id && fileList.length) {
          try {
            await uploadTicketAttachments(created.id, fileList);
          } catch (error) {
            uploadError = error;
          }
        }
        tickets = await listTickets();
        if (uploadError) {
          const dialog = document.querySelector('#new-ticket-dialog');
          document.querySelector('#new-ticket-form')?.reset();
          if (typeof dialog?.close === 'function' && dialog.open) dialog.close();
          else dialog?.removeAttribute('open');
          const targetHash = created?.ticket_code ? `#ticketera/${created.ticket_code}` : '#ticketera';
          if (window.location.hash !== targetHash) window.location.hash = targetHash;
          render();
          showFeedback(
            `Se creó ${created?.ticket_code || 'el ticket'}, pero falló la subida de adjuntos: ${localizeError(uploadError)}`,
            'danger'
          );
          return;
        }
        render();
        showFeedback('Ticket creado correctamente.', 'ok');
      },
      onUpdate: async (id, changes) => {
        await updateTicket(id, changes);
        tickets = await listTickets();
        render();
        showFeedback('Cambios guardados en el ticket.', 'ok');
      },
      onDelete: async (id) => {
        await deleteTicket(id);
        tickets = await listTickets();
        if (window.location.hash !== '#ticketera') window.location.hash = '#ticketera';
        render();
        showFeedback('Ticket eliminado.', 'ok');
      },
      onAddComment: async (ticketId, body, files = []) => {
        const cleanBody = String(body ?? '').trim();
        const fileList = Array.from(files || []).filter(Boolean);
        for (const file of fileList) validateTicketAttachment(file);
        if (!cleanBody && !fileList.length) {
          throw new Error('Escribí un comentario o adjuntá un archivo antes de enviarlo.');
        }

        if (cleanBody) {
          const comment = await createTicketComment({ ticket_id: ticketId, body: cleanBody });
          let uploadError = null;
          if (fileList.length) {
            try {
              await uploadTicketAttachments(ticketId, fileList, { commentId: comment.id });
            } catch (error) {
              uploadError = error;
            }
          }
          tickets = await listTickets();
          render();
          if (uploadError) {
            showFeedback(`El comentario se publicó, pero falló la subida de adjuntos: ${localizeError(uploadError)}`, 'danger');
            return;
          }
          showFeedback('Comentario publicado.', 'ok');
          return;
        }

        await uploadTicketAttachments(ticketId, fileList);
        tickets = await listTickets();
        render();
        showFeedback('Adjuntos subidos correctamente.', 'ok');
      },
      onDeleteComment: async (commentId) => {
        await deleteTicketComment(commentId);
        tickets = await listTickets();
        render();
        showFeedback('Comentario eliminado.', 'ok');
      },
      onUploadAttachments: async (ticketId, files) => {
        const fileList = Array.from(files || []).filter(Boolean);
        for (const file of fileList) validateTicketAttachment(file);
        await uploadTicketAttachments(ticketId, fileList);
        tickets = await listTickets();
        render();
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
        tickets = await listTickets();
        render();
        showFeedback('Adjunto eliminado.', 'ok');
      },
      onFilterChange: (nextFilters) => {
        ticketFilters = { ...ticketFilters, ...nextFilters };
        render();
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
      onSignOut: handleSignOut,
      onOpenOnboarding: openOnboardingManual,
      onSave: async (changes) => { profile = { ...profile, ...(await updateInternalProfile(profile.id, changes)) }; render(); showFeedback('Cambios guardados en tu perfil.', 'ok'); },
      onSelectBackgroundColor: async (id) => { profile = { ...profile, ...(await updateInternalProfile(profile.id, { background_color_id: id })) }; render(); showFeedback('Color actualizado.', 'ok'); },
      onUploadAvatar: async (file) => { const result = await uploadProfileAvatar(profile.id, file); profile = { ...profile, ...result.profile, avatar_url: result.avatar_url }; render(); showFeedback('Avatar actualizado.', 'ok'); },
      onRemoveAvatar: async () => { profile = { ...profile, ...(await removeProfileAvatar(profile.id)) }; render(); showFeedback('Avatar quitado.', 'ok'); },
      onAddEmail: async (email) => { await addSecondaryEmail(email); profileEmails = await listUserEmails(profile?.id); render(); showFeedback('Correo agregado.', 'ok'); },
      onResendEmail: resendEmailVerification,
      onRemoveEmail: async (id) => { await removeSecondaryEmail(id); profileEmails = await listUserEmails(profile?.id); render(); showFeedback('Correo eliminado.', 'ok'); },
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
            userTaskColorDots: workspace?.userTaskColorDots ?? {},
          })
        : '<div class="p-4 text-[12px] muted">Cargando vista previa…</div>'),
      onSaveInicioLayout: async (layoutJson) => { profile = { ...profile, ...(await updateInternalProfile(profile.id, { inicio_layout_json: layoutJson })) }; render(); showFeedback('Diseño de Inicio guardado.', 'ok'); },
      onResetInicioLayout: async () => { profile = { ...profile, ...(await updateInternalProfile(profile.id, { inicio_layout_json: null })) }; render(); showFeedback('Diseño de Inicio restablecido.', 'ok'); },
      onRoleModeChange: async (nextMode) => {
        if (profile?.role !== 'admin') return;
        const resolved = setUiRoleMode(profile, nextMode);
        if (resolved === 'admin') {
          await refreshAuditLogsIfAdmin();
        } else {
          auditLogs = [];
        }
        render();
        showFeedback(
          resolved === 'designer'
            ? 'Vista cambiada a Diseñador (simulación de interfaz).'
            : 'Vista restaurada a Administrador.',
          'ok'
        );
      },
      onSaveExchangeRate: async (rate) => {
        await setExchangeRate(rate);
        await refreshWorkspace();
        await refreshAuditLogsIfAdmin();
        render();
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
      onCreateTemplate: async (input) => { await createProjectTemplate(input); await refreshWorkspace(); await refreshAuditLogsIfAdmin(); render(); showFeedback('Plantilla guardada.', 'ok'); },
      onUpdateTemplate: async (id, changes) => { await updateProjectTemplate(id, changes); await refreshWorkspace(); await refreshAuditLogsIfAdmin(); render(); showFeedback('Cambios guardados en la plantilla.', 'ok'); },
      onDeleteTemplate: async (id) => { await deleteProjectTemplate(id); await refreshWorkspace(); await refreshAuditLogsIfAdmin(); render(); showFeedback('Plantilla eliminada.', 'ok'); },
      onCreateKpi: async (input) => { await createUserKpi({ ...input, user_id: profile?.id, is_active: true }); userKpis = await listUserKpis(); await refreshAuditLogsIfAdmin(); render(); showFeedback('KPI guardado.', 'ok'); },
      onDeleteKpi: async (id) => { await deleteUserKpi(id); userKpis = await listUserKpis(); await refreshAuditLogsIfAdmin(); render(); showFeedback('KPI eliminado.', 'ok'); },
      onToggleKpi: async (id, is_active) => { await updateUserKpi(id, { is_active }); userKpis = await listUserKpis(); await refreshAuditLogsIfAdmin(); render(); showFeedback('KPI actualizado.', 'ok'); },
      onAuditFilter: async (filters) => {
        if (!canQueryAuditLogs(profile)) return;
        auditFilters = {
          table_name: filters?.table_name || '',
          action: filters?.action || '',
        };
        await refreshAuditLogsIfAdmin();
        render();
      },
    });
  } else {
    routeMod.bindInicio(inicioCallbacks);
  }

  if (preserveTicketSearchFocus) {
    const nextSearchInput = document.querySelector('#ticket-search-input');
    if (nextSearchInput) {
      nextSearchInput.focus({ preventScroll: true });
      if (typeof searchSelectionStart === 'number' && typeof searchSelectionEnd === 'number') {
        try {
          nextSearchInput.setSelectionRange(searchSelectionStart, searchSelectionEnd);
        } catch {}
      }
    }
  }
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

async function startTrackedTime(entry) {
  if (!entry.project_id) throw new Error('Elegí un proyecto para iniciar el cronómetro.');
  if (timer.isRunning()) { timer.stop(); await pendingTimerStop; }
  const persisted = await startTimeEntry(entry, profile?.id);
  timer.start(persisted);
  return persisted;
}

async function persistStoppedEntry(entry) {
  try {
    const closed = await stopTimeEntry(entry.id, entry.ended_at);
    routeModules['tiempo-dia']?.addStoppedTimeEntry?.({ ...entry, ...closed });
    await refreshWorkspace();
    render();
  } catch (error) {
    showFeedback(`El cronómetro se detuvo, pero no se pudo guardar el cierre: ${localizeError(error)}`);
  }
}

async function refreshWorkspace() {
  workspace = await dataStore.refresh();
  const route = getRoute();
  if (route === 'presupuestos') quotes = await listQuotes();
  else if (route === 'ticketera') tickets = await listTickets();
  else if (route === 'facturacion-reportes') {
    const mod = await ensureRouteModuleAsync('facturacion-reportes');
    billingDocuments = await listBillingDocuments();
    billingProfitabilities = await mod.loadFacturacionProfitabilities(workspace?.projects ?? []);
  }
}

async function establishSession(nextSession) {
  if (!nextSession) { session = null; profile = null; workspace = null; clearRuntimeData(); document.documentElement.style.setProperty('--bg-app', '#F6F3EC'); renderAuthError(); return; }
  if (!nextSession.user?.email_confirmed_at) {
    try { await signOut(); } catch {}
    session = null; profile = null; workspace = null; clearRuntimeData();
    renderAuthError('Tu cuenta todavía no fue verificada. Revisá tu correo para activarla.');
    return;
  }
  if (session?.user?.id === nextSession.user.id && profile && workspace) {
    session = nextSession;
    return;
  }
  if (sessionLoadingFor === nextSession.user.id) return;
  sessionLoadingFor = nextSession.user.id;
  try {
    profile = await getInternalProfile(nextSession.user.id);
    backgroundColors = await listBackgroundColors();
    document.documentElement.style.setProperty('--bg-app', '#F6F3EC');
    profileEmails = await listUserEmails(nextSession.user.id);
    if (!profile.workday_start_time) profile.workday_start_time = '09:00';
    if (!profile.workday_end_time) profile.workday_end_time = '18:30';
    if (!profile.timezone) profile.timezone = 'America/Argentina/Buenos_Aires';
    if (!profile.time_format) profile.time_format = '24h';
    userKpis = await listUserKpis();
    await refreshAuditLogsIfAdmin();
    session = nextSession;
    workspace = await dataStore.initialize();
    const initialRoute = getRoute();
    const [loadedQuotes, loadedTickets] = await Promise.all([
      listQuotes(),
      listTickets().catch(() => []),
      ensureRouteModuleAsync(initialRoute).catch(() => null),
    ]);
    const loadedDocs = initialRoute === 'facturacion-reportes' ? billingDocuments : [];
    const loadedProfits = initialRoute === 'facturacion-reportes' ? billingProfitabilities : {};
    quotes = loadedQuotes;
    tickets = loadedTickets;
    billingDocuments = loadedDocs;
    billingProfitabilities = loadedProfits;

    const active = await getActiveTimeEntry(nextSession.user.id);
    if (active && !timer.isRunning()) {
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
    render();
  } catch (error) {
    session = null; profile = null; workspace = null; clearRuntimeData();
    renderAuthError(localizeError(error, 'No se pudo validar tu perfil interno. Revisá tu cuenta o contactá al administrador.'));
  } finally { sessionLoadingFor = null; }
}

async function handleSignOut() {
  try {
    if (timer.isRunning()) { timer.stop(); await pendingTimerStop; }
    if (isSupabaseConfigured()) await signOut();
    sessionStorage.removeItem('vune_demo_session');
    session = null; profile = null; workspace = null; quotes = []; tickets = []; ticketFilters = { ...INITIAL_TICKET_FILTERS };
    ticketAttachmentUrls.clear();
    ticketAttachmentInFlight.clear();
    projectsTab = 'active'; tiempoViewMode = 'day'; billingDocuments = []; billingProfitabilities = {};
    userKpis = []; profileEmails = []; auditLogs = []; recoveryMode = false;
    onboardingOpen = false; onboardingStep = -1; onboardingCard = 0; onboardingManual = false; onboardingResumed = false; onboardingDismissedThisVisit = false; lastRenderedRoute = null;
    lastSyncedHash = '';
    clearOnboardingHighlights();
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
}

function syncTopbarUnreadIndicator() {
  const unreadCount = workspace?.notifications?.filter((item) => !item.is_read).length ?? 0;
  const bellBtn = document.querySelector('.topbar-notifications');
  if (bellBtn) {
    bellBtn.setAttribute('aria-label', `Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}`);
    let dot = bellBtn.querySelector('span.rounded-full');
    if (unreadCount > 0 && !dot) {
      dot = document.createElement('span');
      dot.className = 'absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--vune-burgundy)]';
      bellBtn.appendChild(dot);
    } else if (unreadCount === 0 && dot) {
      dot.remove();
    }
  }
  const panelCount = document.querySelector('#notifications-panel-unread-count');
  if (panelCount) panelCount.textContent = `${unreadCount} sin leer`;
}

async function showNotifications(panel) {
  try {
    const notifications = await listNotifications({ unreadOnly: false });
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
        await markNotificationRead(el.dataset.notificationId);
        await refreshWorkspace();
        if (targetRoute) {
          if (getRoute() !== 'ticketera') tickets = await listTickets();
          closeNotificationsPanel(panel);
          if (window.location.hash !== targetRoute) window.location.hash = targetRoute;
          render();
        } else {
          el.querySelector('span')?.classList.remove('bg-[var(--vune-cyan)]');
          syncTopbarUnreadIndicator();
        }
      } catch (error) { showFeedback(localizeError(error)); }
    }));
    panel.querySelectorAll('.notification-dismiss').forEach((button) => button.addEventListener('click', async () => {
      try {
        await dismissNotification(button.dataset.notificationId);
        await refreshWorkspace();
        syncTopbarUnreadIndicator();
        await showNotifications(panel);
      } catch (error) { showFeedback(localizeError(error)); }
    }));
  } catch (error) { panel.innerHTML = `<p class="p-3 text-[12px] text-[var(--status-danger-fg)]">${escapeHtml(localizeError(error, 'No se pudieron cargar las notificaciones.'))}</p>`; }
}

async function handleHashChange() {
  if (session && profile && window.location.hash === lastSyncedHash) return;
  const previousRoute = lastRenderedRoute;
  const { route, selectedTicketCode } = parseHashRoute();
  render();
  if (session && profile && route === 'ticketera') {
    const enteringTicketera = previousRoute !== 'ticketera';
    const missingSelectedTicket = Boolean(
      selectedTicketCode
      && !tickets.some((item) => String(item?.ticket_code || item?.code || '').trim().toUpperCase() === selectedTicketCode)
    );
    if (enteringTicketera || missingSelectedTicket) {
      try {
        tickets = await listTickets();
        if (getRoute() === 'ticketera') render();
      } catch {}
    }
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
        session = null; profile = null; workspace = null; quotes = []; tickets = []; ticketFilters = { ...INITIAL_TICKET_FILTERS };
        ticketAttachmentUrls.clear(); ticketAttachmentInFlight.clear();
        billingDocuments = []; billingProfitabilities = {}; userKpis = []; profileEmails = []; auditLogs = [];
        clearAvatarUrlCache();
        clearRuntimeData();
        if (timer.isRunning()) timer.stop();
        window.history.replaceState(null, '', '#login');
        renderAuthError();
      } else if (event === 'PASSWORD_RECOVERY' && nextSession) {
        session = nextSession; recoveryMode = true; invitationMode = false; renderAuthError('', true);
      } else if (event === 'SIGNED_IN' && nextSession && invitationMode) {
        session = nextSession; recoveryMode = true; invitationMode = false; renderAuthError('', true);
      } else if (event === 'TOKEN_REFRESHED' && nextSession) {
        if (session?.user?.id === nextSession.user?.id && profile && workspace) {
          session = nextSession;
        } else {
          establishSession(nextSession);
        }
      } else if (nextSession && ['SIGNED_IN', 'USER_UPDATED'].includes(event)) {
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
window.addEventListener('beforeunload', () => { authSubscription?.(); });
