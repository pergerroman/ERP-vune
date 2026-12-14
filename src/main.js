import './styles/vune-tokens.css';
import { bindShell, renderShell } from './components/Shell.js';
import { bindNewTaskModal } from './components/TaskModal.js';
import { bindOnboardingGuide, clampOnboardingPosition, clearOnboardingHighlights, getOnboardingCard, renderOnboardingGuide } from './components/OnboardingGuide.js';
import { bindInicio, renderInicio, updateInicioStats } from './pages/Inicio.js';
import { bindTiempoDia, addStoppedTimeEntry, renderTiempoDia, updateTiempoStats } from './pages/TiempoDia.js';
import { bindProyectos, renderProyectos } from './pages/Proyectos.js';
import { bindClientes, renderClientes } from './pages/Clientes.js';
import { bindCalendario, renderCalendario } from './pages/Calendario.js';
import { bindPresupuestos, renderPresupuestos } from './pages/Presupuestos.js';
import { bindLogin, renderLogin } from './pages/Login.js';
import { bindConfiguracion, bindPerfil, renderConfiguracion, renderPerfil } from './pages/PerfilConfig.js';
import { isSupabaseConfigured, supabase } from './lib/supabase.js';
import { clearRuntimeData } from './data/mock-data.js';
import { getInternalProfile, getSession, listBackgroundColors, onAuthStateChange, removeProfileAvatar, resetPassword, signIn, signOut, updateInternalProfile, updatePassword, uploadProfileAvatar } from './services/auth.js';
import { convertProspectToClient, createClient, createProspect, updateClient } from './services/clients.js';
import { createProject, createProjectStage, createProjectTemplate, createUserKpi, deleteProjectTemplate, deleteUserKpi, getProjectProfitability, listProjectStages, listProjectTemplates, listUserKpis, updateProjectTemplate, updateUserKpi } from './services/projects.js';
import { createTask, updateTaskStatus } from './services/tasks.js';
import { createTimeEntry, getActiveTimeEntry, startTimeEntry, stopTimeEntry, updateTimeEntry } from './services/timeEntries.js';
import { listNotifications, markNotificationRead, dismissNotification } from './services/notifications.js';
import { createQuote, duplicateQuote, listQuotes, updateQuote, generateQuotePdf } from './services/quotes.js';
import { dataStore } from './services/dataStore.js';
import { escapeHtml } from './utils/html.js';
import { listAuditLogs } from './services/auditLogs.js';
import { renderFacturacionReportes, bindFacturacionReportes, listDocuments as listBillingDocuments, loadFacturacionProfitabilities } from './pages/FacturacionReportes.js';
import { createTimer } from './utils/timer.js';
import { addSecondaryEmail, listUserEmails, removeSecondaryEmail, resendEmailVerification, verifySecondaryEmailToken } from './services/userEmails.js';
import { localizeError } from './utils/errors.js';
import { resolveInicioLayout } from './utils/inicioLayout.js';

const app = document.querySelector('#app');
const timer = createTimer();
let selectedClient = 'all';
let selectedDate = localDateKey(new Date());
let calendarDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let calendarSelectedDate = localDateKey(new Date());
let calendarFilters = { assigneeId: '', projectId: '' };
let showProspects = false;
let quotes = [];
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
let onboardingOpen = false;
let onboardingStep = -1;
let onboardingCard = 0;
let onboardingManual = false;
let onboardingResumed = false;
let onboardingDismissedThisVisit = false;
let lastRenderedRoute = null;

const onboardingStepKey = (userId) => `vune_onboarding_step_${userId}`;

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

const routeTitles = { inicio: 'Inicio', 'tiempo-dia': 'Tiempo día', proyectos: 'Proyectos', clientes: 'Clientes', calendario: 'Calendario', presupuestos: 'Presupuestos', 'facturacion-reportes': 'Facturación/reportes', perfil: 'Perfil', configuracion: 'Configuración' };

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getRoute() {
  const route = window.location.hash.replace(/^#/, '').split('?')[0];
  return ['inicio', 'tiempo-dia', 'proyectos', 'clientes', 'calendario', 'presupuestos', 'facturacion-reportes', 'perfil', 'configuracion'].includes(route) ? route : 'inicio';
}

function isEmailVerificationRoute() { return window.location.hash.startsWith('#verify-email'); }
function renderEmailVerification() {
  const token = new URLSearchParams(window.location.hash.split('?')[1] || '').get('token');
  const state = emailVerificationState;
  app.innerHTML = `<main class="grid min-h-screen place-items-center px-5 py-12"><section class="panel w-full max-w-[480px] p-8 sm:p-10" aria-live="polite"><img class="mb-8 h-10 w-28 object-contain object-left" src="/assets/vune-logo.svg" alt="Vuné"/><p class="mb-2 text-[12px] muted">ERP interno · Estudio Vuné</p><h1 class="page-title mb-4 text-[32px]">${state?.ok ? 'Correo validado' : state?.error ? 'No se pudo validar el correo' : 'Validando correo'}</h1><p class="mb-7 text-[13px] muted">${state?.ok ? 'La dirección de correo quedó confirmada y asociada a tu cuenta.' : state?.error ? escapeHtml(state.error) : 'Estamos confirmando el enlace de validación…'}</p><a class="inline-flex rounded-full bg-[var(--action-primary-bg)] px-5 py-3 text-[13px] text-[var(--action-primary-fg)]" href="#inicio">Volver al ERP</a></section></main>`;
  if (!state && token) verifySecondaryEmailToken(token).then(() => { emailVerificationState = { ok: true }; renderEmailVerification(); }).catch((error) => { emailVerificationState = { error: localizeError(error, 'El enlace puede haber vencido o ya fue utilizado.') }; renderEmailVerification(); });
  else if (!token && !state) { emailVerificationState = { error: 'El enlace no contiene un token de validación.' }; renderEmailVerification(); }
}

function showFeedback(message, type = 'danger') {
  const feedback = document.querySelector('#app-feedback');
  if (!feedback) return;
  feedback.textContent = message;
  feedback.className = `fixed bottom-5 right-5 z-[100] max-w-sm rounded-xl border border-[var(--border-default)] bg-white px-4 py-3 text-[12px] shadow-sm ${type === 'danger' ? 'text-[var(--status-danger-fg)]' : 'text-[var(--status-ok-fg)]'}`;
  window.setTimeout(() => { if (feedback.isConnected) feedback.classList.add('hidden'); }, 5000);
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
  const route = getRoute();
  if (lastRenderedRoute !== 'inicio' && route === 'inicio' && !profile.onboarding_completed_at && !onboardingOpen && !onboardingManual) {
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
  lastRenderedRoute = activeRoute;
  document.title = `${routeTitles[activeRoute] || 'Inicio'} — Estudio Vuné ERP`;
  const activeKpis = userKpis.filter((item) => item.is_active);
  const kpiData = Object.fromEntries(activeKpis.map((item) => [item.id, calculateInicioKpi(item)]));
  const pageProps = { selectedClient, timer };
  let content;
  if (activeRoute === 'tiempo-dia') content = renderTiempoDia({ ...pageProps, selectedDate });
  else if (activeRoute === 'proyectos') content = renderProyectos({
    projects: workspace?.projects ?? [], clients: workspace?.clients ?? [], tasks: workspace?.tasks ?? [], timeEntries: workspace?.timeEntries ?? [],
    selectedClient, templates: workspace?.projectTemplates ?? [],
  });
  else if (activeRoute === 'clientes') content = renderClientes({
    clients: workspace?.clients ?? [], projects: workspace?.projects ?? [], tasks: workspace?.tasks ?? [], timeEntries: workspace?.timeEntries ?? [],
    prospects: workspace?.prospects ?? [], showProspects,
  });
  else if (activeRoute === 'calendario') content = renderCalendario({
    tasks: workspace?.tasks ?? [], projects: workspace?.projects ?? [], users: workspace?.users ?? [], selectedClient,
    date: calendarDate, selectedDate: calendarSelectedDate, ...calendarFilters,
  });
  else if (activeRoute === 'presupuestos') content = renderPresupuestos({ quotes, clients: workspace?.clients ?? [], prospects: workspace?.prospects ?? [], role: profile?.role });
  else if (activeRoute === 'facturacion-reportes') content = renderFacturacionReportes({ projects: workspace?.projects ?? [], clients: workspace?.clients ?? [], timeEntries: workspace?.timeEntries ?? [], documents: billingDocuments, quotes, profitabilities: billingProfitabilities });
  else if (activeRoute === 'perfil') content = renderPerfil({ profile, email: session?.user?.email, emails: profileEmails, backgroundColors });
  else if (activeRoute === 'configuracion') content = renderConfiguracion({ templates: workspace?.projectTemplates ?? [], kpis: userKpis, auditLogs, inicioLayout: profile?.inicio_layout_json ?? null, renderInicioPreview: (draftLayout) => renderInicio({ ...pageProps, inicioLayout: draftLayout, customKpis: userKpis, kpiData, previewMode: true }), data: { clients: workspace?.clients ?? [], projects: workspace?.projects ?? [], tasks: workspace?.tasks ?? [], timeEntries: workspace?.timeEntries ?? [], users: workspace?.users ?? [], quotes }, ...auditFilters });
  else content = renderInicio({ ...pageProps, inicioLayout: profile?.inicio_layout_json ?? null, customKpis: userKpis, kpiData });

  const unreadCount = workspace?.notifications?.filter((item) => !item.is_read).length ?? 0;
  const avatarColor = backgroundColors.find((item) => item.id === profile?.background_color_id) || backgroundColors[0] || { hex_color: '#1E1E1E', text_color: '#F6F3EC' };
  const onboardingHtml = renderOnboardingGuide({ open: onboardingOpen, step: onboardingStep, card: onboardingCard, resumed: onboardingResumed });
  app.innerHTML = `${renderShell(content, { route: activeRoute, selectedClient, profile, avatarColor, unreadCount })}${onboardingHtml}<div id="app-feedback" class="hidden" role="status" aria-live="polite"></div>`;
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
  if (activeRoute === 'configuracion' && new URLSearchParams(window.location.hash.split('?')[1] || '').get('panel') === 'pizarra') requestAnimationFrame(() => document.querySelector('#inicio-canvas-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  bindShell({
    timer,
    onClientChange: (clientId) => { selectedClient = clientId; render(); },
    onTimerTick: () => {
      if (getRoute() === 'tiempo-dia') updateTiempoStats({ selectedDate, selectedClient, timer });
      else if (getRoute() === 'inicio') updateInicioStats({ selectedClient, timer });
    },
    onTimerStart: render,
    onTimerStop: (entry) => { pendingTimerStop = persistStoppedEntry(entry); return pendingTimerStop; },
    onTimerStartRequest: () => taskModal?.open({ clientId: selectedClient === 'all' ? undefined : selectedClient }),
    onNewTask: () => taskModal?.open({ clientId: selectedClient === 'all' ? undefined : selectedClient }),
    onSignOut: handleSignOut,
    onNotifications: showNotifications,
  });
  const taskModal = bindNewTaskModal({
    onSubmit: async (input, startNow) => {
      const created = await createTask(input);
      await refreshWorkspace();
      if (startNow) {
        const task = workspace.tasks.find((item) => item.id === created.id) ?? { ...created, title: created.name, project_id: input.project_id, tag: input.tag, is_billable: input.is_billable };
        await startTrackedTime({ task_id: task.id, project_id: task.project_id, description: task.title ?? task.name, tag: task.tag, is_billable: task.is_billable });
      } else render();
    },
  });

  if (activeRoute === 'tiempo-dia') {
    bindTiempoDia({
      selectedDate, selectedClient, timer, onRefresh: render,
      onDateChange: (offset, reset) => {
        if (reset) selectedDate = localDateKey(new Date());
        else { const date = new Date(`${selectedDate}T12:00:00`); date.setDate(date.getDate() + offset); selectedDate = localDateKey(date); }
        render();
      },
      onQuickStart: startTrackedTime,
      onManualSave: (entry) => createTimeEntry(entry),
      onEntryUpdate: (id, changes) => updateTimeEntry(id, changes),
    });
  } else if (activeRoute === 'proyectos') {
    bindProyectos({
      projects: workspace?.projects ?? [], clients: workspace?.clients ?? [], tasks: workspace?.tasks ?? [], timeEntries: workspace?.timeEntries ?? [],
      templates: workspace?.projectTemplates ?? [], selectedClient,
      onClientChange: (clientId) => { selectedClient = clientId; render(); },
      onCreateProject: async (input) => {
        const project = await createProject(input);
        if (input.initial_stages?.length) {
          for (const [position, name] of input.initial_stages.entries()) await createProjectStage({ project_id: project.id, name, position, status: 'pending' });
        }
        await refreshWorkspace(); render();
      },
      onProjectDetail: async (projectId) => ({ stages: await listProjectStages(projectId), profitability: await getProjectProfitability(projectId) }),
    });
  } else if (activeRoute === 'clientes') {
    bindClientes({
      clients: workspace?.clients ?? [],
      projects: workspace?.projects ?? [],
      tasks: workspace?.tasks ?? [],
      timeEntries: workspace?.timeEntries ?? [],
      prospects: workspace?.prospects ?? [],
      showProspects,
      onProspectsToggle: (next) => { showProspects = next; render(); },
      onCreateClient: async (input) => { await createClient(input); await refreshWorkspace(); render(); },
      onCreateProspect: async (input) => { await createProspect(input); await refreshWorkspace(); render(); },
      onConvertProspect: async (id, input) => { await convertProspectToClient(id, input); await refreshWorkspace(); render(); },
      onUpdateClient: async (id, input) => { await updateClient(id, input); await refreshWorkspace(); render(); },
    });
  } else if (activeRoute === 'calendario') {
    bindCalendario({
      date: calendarDate, selectedDate: calendarSelectedDate,
      onDateChange: (date, selected) => { calendarDate = date; calendarSelectedDate = selected; render(); },
      onFilterChange: (changes) => { calendarFilters = { ...calendarFilters, ...changes }; render(); },
      onNewTask: (date) => taskModal?.open({ clientId: selectedClient === 'all' ? undefined : selectedClient, selectedDate: date }),
    });
  } else if (activeRoute === 'presupuestos') {
    bindPresupuestos({
      quotes, clients: workspace?.clients ?? [], prospects: workspace?.prospects ?? [],
      onCreate: async ({ kind, data, items_snapshot, terms_snapshot, total_amount }) => {
        let client_id = null; let prospect_id = null;
        if (kind === 'client') client_id = data.get('client_id');
        if (kind === 'new') {
          const client = await createClient({ name: data.get('new_name'), abbreviation: data.get('new_abbreviation'), tax_id_cuit: data.get('new_tax_id_cuit'), industry: data.get('new_industry') });
          client_id = client.id;
        }
        if (kind === 'prospect') {
          const prospect = await createProspect({ contact_name: data.get('contact_name'), company_name: data.get('company_name'), email: data.get('email'), phone: data.get('phone') });
          prospect_id = prospect.id;
        }
        await createQuote({ client_id: client_id || null, prospect_id, items_snapshot, terms_snapshot, total_amount, currency: 'ARS', created_by: profile?.id ?? null });
      },
      onStatus: (id, status) => updateQuote(id, { status }),
      onDuplicate: (id) => duplicateQuote(id),
      onConvert: async (id, prospectId, input) => {
        const client = await convertProspectToClient(prospectId, input);
        await updateQuote(id, { client_id: client.id, prospect_id: prospectId });
      },
      onPdf: (quote) => generateQuotePdf(quote.id),
      onRefresh: async () => { await refreshWorkspace(); quotes = await listQuotes(); render(); },
    });
  } else if (activeRoute === 'facturacion-reportes') {
    bindFacturacionReportes({ projects: workspace?.projects ?? [], clients: workspace?.clients ?? [], timeEntries: workspace?.timeEntries ?? [], documents: billingDocuments, quotes, profitabilities: billingProfitabilities, onStateChange: () => render(), onRefresh: async () => { billingDocuments = await listBillingDocuments(); render(); } });
  } else if (activeRoute === 'perfil') {
    bindPerfil({ profile, onSignOut: handleSignOut, onOpenOnboarding: openOnboardingManual, onSave: async (changes) => { profile = { ...profile, ...(await updateInternalProfile(profile.id, changes)) }; render(); }, onSelectBackgroundColor: async (id) => { profile = { ...profile, ...(await updateInternalProfile(profile.id, { background_color_id: id })) }; render(); }, onUploadAvatar: async (file) => { const result = await uploadProfileAvatar(profile.id, file); profile = { ...profile, ...result.profile, avatar_url: result.avatar_url }; render(); }, onRemoveAvatar: async () => { profile = { ...profile, ...(await removeProfileAvatar(profile.id)) }; render(); }, onAddEmail: async (email) => { await addSecondaryEmail(email); profileEmails = await listUserEmails(profile?.id); render(); }, onResendEmail: resendEmailVerification, onRemoveEmail: async (id) => { await removeSecondaryEmail(id); profileEmails = await listUserEmails(profile?.id); render(); }, onTestEod: async () => {
      const { data, error } = await supabase.functions.invoke('daily-workday-alerts', { body: { mode: 'eod_report', send_email: true } });
      if (error) throw new Error(localizeError(error));
      return typeof data === 'string' ? data : 'Reporte diario enviado correctamente a tu correo.';
    } });
  } else if (activeRoute === 'configuracion') {
    bindConfiguracion({
      templates: workspace?.projectTemplates ?? [],
      inicioLayout: profile?.inicio_layout_json ?? null,
      onOpenOnboarding: openOnboardingManual,
      renderInicioPreview: (draftLayout) => renderInicio({ ...pageProps, inicioLayout: draftLayout, customKpis: userKpis, kpiData, previewMode: true }),
      onSaveInicioLayout: async (layoutJson) => { profile = { ...profile, ...(await updateInternalProfile(profile.id, { inicio_layout_json: layoutJson })) }; render(); },
      onResetInicioLayout: async () => { profile = { ...profile, ...(await updateInternalProfile(profile.id, { inicio_layout_json: null })) }; render(); },
      data: { clients: workspace?.clients ?? [], projects: workspace?.projects ?? [], tasks: workspace?.tasks ?? [], timeEntries: workspace?.timeEntries ?? [], users: workspace?.users ?? [], quotes },
      onCreateTemplate: async (input) => { await createProjectTemplate(input); await refreshWorkspace(); auditLogs = await listAuditLogs(auditFilters); render(); },
      onUpdateTemplate: async (id, changes) => { await updateProjectTemplate(id, changes); await refreshWorkspace(); auditLogs = await listAuditLogs(auditFilters); render(); },
      onDeleteTemplate: async (id) => { await deleteProjectTemplate(id); await refreshWorkspace(); auditLogs = await listAuditLogs(auditFilters); render(); },
      onCreateKpi: async (input) => { await createUserKpi({ ...input, user_id: profile?.id ?? 'roman', is_active: true }); userKpis = await listUserKpis(); auditLogs = await listAuditLogs(auditFilters); render(); },
      onDeleteKpi: async (id) => { await deleteUserKpi(id); userKpis = await listUserKpis(); auditLogs = await listAuditLogs(auditFilters); render(); },
      onToggleKpi: async (id, is_active) => { await updateUserKpi(id, { is_active }); userKpis = await listUserKpis(); auditLogs = await listAuditLogs(auditFilters); render(); },
      onAuditFilter: async (filters) => { auditFilters = filters; auditLogs = await listAuditLogs(auditFilters); render(); },
    });
  } else {
    bindInicio({
      timer,
      onQuickStart: startTrackedTime,
      onTaskToggle: async (taskId, status) => {
        try { await updateTaskStatus(taskId, status); await refreshWorkspace(); render(); }
        catch (error) { showFeedback(localizeError(error)); }
      },
    });
  }
}

function calculateInicioKpi(kpi) {
  const filters = kpi.filters_json || {};
  const data = workspace || {};
  if (kpi.metric_key === 'tasks_open') return String((data.tasks || []).filter((item) => !['done', 'completed'].includes(item.status) && !item.done).length);
  if (kpi.metric_key === 'tasks_completed') return String((data.tasks || []).filter((item) => ['done', 'completed'].includes(item.status) || item.done).length);
  if (kpi.metric_key === 'active_projects') return String((data.projects || []).filter((item) => !['completed', 'archived', 'cancelled'].includes(item.status)).length);
  if (kpi.metric_key === 'quotes_conversion') { const quotesForKpi = (workspace?.quotes || quotes).filter((item) => item.status === 'approved'); return `${(workspace?.quotes || quotes).length ? Math.round(quotesForKpi.length / (workspace?.quotes || quotes).length * 100) : 0}%`; }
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
    addStoppedTimeEntry({ ...entry, ...closed });
    render();
  } catch (error) { showFeedback(`El cronómetro se detuvo, pero no se pudo guardar el cierre: ${localizeError(error)}`); }
}

async function refreshWorkspace() { workspace = await dataStore.refresh(); if (getRoute() === 'presupuestos') quotes = await listQuotes(); }

async function establishSession(nextSession) {
  if (!nextSession) { session = null; profile = null; workspace = null; clearRuntimeData(); document.documentElement.style.setProperty('--bg-app', '#F6F3EC'); renderAuthError(); return; }
  if (!nextSession.user?.email_confirmed_at) {
    try { await signOut(); } catch {}
    session = null; profile = null; workspace = null; clearRuntimeData();
    renderAuthError('Tu cuenta todavía no fue verificada. Revisá tu correo para activarla.');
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
    userKpis = await listUserKpis();
    auditLogs = await listAuditLogs(auditFilters);
    session = nextSession;
    workspace = await dataStore.initialize();
    quotes = await listQuotes();
    const active = await getActiveTimeEntry(nextSession.user.id);
    if (active && !timer.isRunning()) {
      const task = workspace.tasks.find((item) => item.id === active.task_id);
      const project = workspace.projects.find((item) => item.id === active.project_id);
      timer.start({ ...active, tag: task?.tag ?? 'General', description: active.description || task?.title || 'Trabajo general', project: project?.title ?? '', status: 'running' });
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
    session = null; profile = null; workspace = null; quotes = []; userKpis = []; profileEmails = []; auditLogs = []; recoveryMode = false;
    onboardingOpen = false; onboardingStep = -1; onboardingCard = 0; onboardingManual = false; onboardingResumed = false; onboardingDismissedThisVisit = false; lastRenderedRoute = null;
    clearOnboardingHighlights();
    clearRuntimeData();
    document.documentElement.style.setProperty('--bg-app', '#F6F3EC');
    window.history.replaceState(null, '', '#login');
    renderAuthError();
  } catch (error) { showFeedback(localizeError(error, 'No se pudo cerrar la sesión.')); }
}

async function showNotifications(panel) {
  try {
    const notifications = await listNotifications({ unreadOnly: false });
    panel.innerHTML = notifications.length
      ? `<div class="mb-2 flex items-center justify-between px-1"><h2 class="text-[13px] font-semibold">Notificaciones</h2><span class="text-[10px] muted">${notifications.filter((item) => !item.is_read).length} sin leer</span></div><ul class="max-h-80 space-y-1 overflow-y-auto">${notifications.map((item) => `<li class="flex items-center"><button class="notification-read flex flex-1 items-start gap-2 rounded-lg p-2 text-left hover:bg-[var(--surface-hover)]" type="button" data-notification-id="${escapeHtml(item.id)}"><span class="mt-1 h-2 w-2 shrink-0 rounded-full ${item.is_read ? 'bg-transparent' : 'bg-[var(--vune-cyan)]'}"></span><span><strong class="block text-[12px]">${escapeHtml(item.title)}</strong><small class="muted">${escapeHtml(item.type.replaceAll('_', ' '))}</small></span></button>${item.dismissed_at ? '' : `<button class="notification-dismiss px-2 text-[11px] muted" data-notification-id="${escapeHtml(item.id)}" type="button" aria-label="Descartar">×</button>`}</li>`).join('')}</ul>`
      : '<div class="p-3 text-[12px] muted">No hay notificaciones.</div>';
    panel.querySelectorAll('.notification-read').forEach((button) => button.addEventListener('click', async () => {
      try { await markNotificationRead(button.dataset.notificationId); await refreshWorkspace(); button.querySelector('span').classList.remove('bg-[var(--vune-cyan)]'); }
      catch (error) { showFeedback(localizeError(error)); }
    }));
    panel.querySelectorAll('.notification-dismiss').forEach((button) => button.addEventListener('click', async () => {
      try { await dismissNotification(button.dataset.notificationId); await refreshWorkspace(); await showNotifications(panel); }
      catch (error) { showFeedback(localizeError(error)); }
    }));
  } catch (error) { panel.innerHTML = `<p class="p-3 text-[12px] text-[var(--status-danger-fg)]">${escapeHtml(localizeError(error, 'No se pudieron cargar las notificaciones.'))}</p>`; }
}

window.addEventListener('hashchange', render);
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
        session = null; profile = null; workspace = null; quotes = []; userKpis = []; profileEmails = []; auditLogs = [];
        clearRuntimeData();
        if (timer.isRunning()) timer.stop();
        window.history.replaceState(null, '', '#login');
        renderAuthError();
      } else if (event === 'PASSWORD_RECOVERY' && nextSession) {
        session = nextSession; recoveryMode = true; invitationMode = false; renderAuthError('', true);
      } else if (event === 'SIGNED_IN' && nextSession && invitationMode) {
        session = nextSession; recoveryMode = true; invitationMode = false; renderAuthError('', true);
      } else if (nextSession && ['SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event)) establishSession(nextSession);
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
