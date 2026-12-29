import { escapeHtml } from '../utils/html.js';

// Cada paso admite entre 1 y 4 tarjetas breves (solo cuando es indispensable diferenciar un foco específico).
// Al avanzar o elegir un paso, el sistema navega automáticamente a `route` (y aplica `viewState` si corresponde)
// y muestra una capa gris semitransparente que deja descubierta únicamente la zona de interés (`selectors`).
export const ONBOARDING_STEPS = [
  {
    id: 'inicio',
    tab: '1. Inicio',
    section: 'Inicio',
    cards: [
      {
        title: 'Empezá desde Inicio',
        text: 'En Inicio encontrás el resumen de tus tareas, avances y actividad diaria. Desde acá también podés abrir el editor para ordenar los bloques a tu manera.',
        selectors: ['[data-route="inicio"]', 'a[href="#configuracion?panel=pizarra"]', 'section[aria-label="Indicadores clave"]'],
        route: 'inicio',
      },
      {
        title: 'Usá la barra superior desde cualquier pantalla',
        text: 'La barra superior queda siempre fija para filtrar por cliente, crear una tarea rápida o iniciar el cronómetro sin cambiar de pestaña.',
        selectors: ['#client-filter', '.topbar-new-task', '#timer-toggle'],
        route: 'inicio',
      },
    ],
  },
  {
    id: 'clientes',
    tab: '2. Clientes',
    section: 'Clientes y prospectos',
    cards: [
      {
        title: 'Registrá tus clientes activos',
        text: 'En Clientes guardás las cuentas activas del estudio. Usá + Nuevo cliente para dar de alta una cuenta con su abreviatura, rubro y CUIT.',
        selectors: ['[data-route="clientes"]', '#active-clients-tab', '#open-client-create'],
        route: 'clientes',
        viewState: { showProspects: false },
      },
      {
        title: 'Cargá prospectos antes de confirmar el trabajo',
        text: 'Si el contacto todavía está en evaluación, cargalo en Prospectos. Cuando avance, podés convertirlo en cliente activo o cotizarle desde Presupuestos.',
        note: 'Para preparar una cotización antes de confirmar el trabajo, podés usar Presupuestos.',
        selectors: ['#prospects-tab', '#open-client-create', '[data-route="presupuestos"]'],
        route: 'clientes',
        viewState: { showProspects: true },
      },
    ],
  },
  {
    id: 'proyectos',
    tab: '3. Proyectos',
    section: 'Proyectos y tareas',
    cards: [
      {
        title: 'Creá un proyecto dentro del cliente',
        text: 'En Proyectos organizás cada trabajo asociado a su cliente. Al crearlo podés definir modalidad de cobro (valor por hora o valor fijo) y plantilla de etapas.',
        note: 'Si corresponde, elegí cómo se cobrará el proyecto. Podés usar un valor por hora o un valor fijo.',
        selectors: ['[data-route="proyectos"]', '#open-project-dialog'],
        route: 'proyectos',
      },
      {
        title: 'Dividí el proyecto en tareas y consultá su ficha',
        text: 'Agregá tareas con + Nueva tarea para dividir el trabajo en actividades concretas. En cada proyecto, Ver ficha muestra etapas, tareas y avance.',
        selectors: ['.topbar-new-task', '.project-detail-button', 'section[aria-label="Listado de proyectos"]'],
        route: 'proyectos',
      },
    ],
  },
  {
    id: 'tiempo',
    tab: '4. Tiempo',
    section: 'Registro de tiempo',
    cards: [
      {
        title: 'Registrá horas con el cronómetro',
        text: 'En Tiempo día podés iniciar el cronómetro desde la barra rápida o desde la barra superior, e indicar con $ si el tiempo es facturable o interno.',
        note: 'Si cerrás el navegador con el cronómetro activo, el registro sigue en curso. Detenelo cuando termines.',
        selectors: ['[data-route="tiempo-dia"]', '#timer-toggle', '#quick-time-form'],
        route: 'tiempo-dia',
      },
      {
        title: 'Cargá horas después con Carga manual',
        text: 'Si trabajaste sin el cronómetro encendido o necesitás ajustar un bloque de otro día, usá + Carga manual y el selector de fecha.',
        selectors: ['#open-manual-time', '#date-today'],
        route: 'tiempo-dia',
      },
    ],
  },
  {
    id: 'cuenta',
    tab: '5. Cuenta',
    section: 'Seguimiento, soporte y cuenta',
    cards: [
      {
        title: 'Revisá fechas y entregas en Calendario',
        text: 'En Calendario ves las entregas del mes, hitos próximos y bloqueos en una grilla mensual filtrable por responsable o proyecto.',
        selectors: ['[data-route="calendario"]', '#calendar-new-task', '#calendar-assignee', '#calendar-project'],
        route: 'calendario',
      },
      {
        title: 'Consultá horas y reportes',
        text: 'En Facturación/reportes podés revisar horas facturables, rentabilidad mensual por proyecto o cliente y los comprobantes del legajo.',
        selectors: ['[data-route="facturacion-reportes"]', '#report-month', '[aria-label="Agrupación del resumen"]', '#export-report', 'section[aria-label="Indicadores clave de facturación"]'],
        route: 'facturacion-reportes',
      },
      {
        title: 'Tu perfil, Ticketera y esta guía',
        text: 'Tocá tu avatar en la barra lateral para entrar a Perfil (foto, color y formato horario). Usá Ticketera para registrar y conversar sobre errores, ideas o sugerencias, y Configuración para ordenar tu pizarra.',
        note: 'Para volver a esta guía: abrí Perfil o Configuración y seleccioná Ver tutorial de primeros pasos.',
        selectors: ['.sidebar-avatar-card', '[data-route="ticketera"]', '[data-route="perfil"]', '[data-route="configuracion"]', '#open-onboarding-perfil'],
        route: 'perfil',
      },
    ],
  },
];

let spotlightCleanup = null;

export function clampOnboardingPosition(step = 0, card = 0) {
  const safeStep = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, Number(step) || 0));
  const cards = ONBOARDING_STEPS[safeStep].cards;
  const safeCard = Math.max(0, Math.min(cards.length - 1, Number(card) || 0));
  return { step: safeStep, card: safeCard };
}

export function getOnboardingCard(step = 0, card = 0) {
  const pos = clampOnboardingPosition(step, card);
  return {
    ...pos,
    stepObj: ONBOARDING_STEPS[pos.step],
    cardObj: ONBOARDING_STEPS[pos.step].cards[pos.card],
  };
}

export function getNextOnboardingPosition(step = 0, card = 0) {
  const pos = clampOnboardingPosition(step, card);
  const cards = ONBOARDING_STEPS[pos.step].cards;
  if (pos.card < cards.length - 1) return { step: pos.step, card: pos.card + 1 };
  if (pos.step < ONBOARDING_STEPS.length - 1) return { step: pos.step + 1, card: 0 };
  return null;
}

export function getPrevOnboardingPosition(step = 0, card = 0) {
  const pos = clampOnboardingPosition(step, card);
  if (pos.card > 0) return { step: pos.step, card: pos.card - 1 };
  if (pos.step > 0) {
    const prevStep = pos.step - 1;
    return { step: prevStep, card: ONBOARDING_STEPS[prevStep].cards.length - 1 };
  }
  return null;
}

export function clearOnboardingHighlights() {
  if (spotlightCleanup) {
    spotlightCleanup();
    spotlightCleanup = null;
  }
  document.querySelectorAll('.onboarding-target-highlight').forEach((el) => {
    el.classList.remove('onboarding-target-highlight');
  });
  const overlay = document.querySelector('#onboarding-spotlight');
  if (overlay) overlay.innerHTML = '';
}

function renderSpotlightSvg(selectors) {
  const overlay = document.querySelector('#onboarding-spotlight');
  if (!overlay) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 8;
  const rects = [];
  const seen = new Set();

  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (!el || seen.has(el) || el.offsetParent === null) continue;
    seen.add(el);
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const x = Math.max(2, r.left - pad);
    const y = Math.max(2, r.top - pad);
    const width = Math.min(vw - x - 2, r.width + pad * 2);
    const height = Math.min(vh - y - 2, r.height + pad * 2);
    const radius = Math.min(14, Math.round(Math.min(width, height) / 2));
    rects.push({ x, y, width, height, radius });
  }

  const maskCutouts = rects
    .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" rx="${r.radius}" ry="${r.radius}" fill="black" />`)
    .join('');

  const borderStrokes = rects
    .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" rx="${r.radius}" ry="${r.radius}" fill="none" stroke="#32C8E1" stroke-width="2" />`)
    .join('');

  overlay.innerHTML = `<svg width="${vw}" height="${vh}" viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none" class="block h-full w-full">
    <defs>
      <mask id="onboarding-spotlight-mask">
        <rect x="0" y="0" width="${vw}" height="${vh}" fill="white" />
        ${maskCutouts}
      </mask>
    </defs>
    <rect x="0" y="0" width="${vw}" height="${vh}" fill="rgba(30, 30, 30, 0.45)" mask="url(#onboarding-spotlight-mask)" />
    ${borderStrokes}
  </svg>`;
}

export function applyOnboardingHighlights(stepIndex = -1, cardIndex = 0) {
  clearOnboardingHighlights();
  if (Number(stepIndex) < 0) {
    renderSpotlightSvg([]);
    return;
  }
  const { cardObj } = getOnboardingCard(stepIndex, cardIndex);
  const selectors = cardObj?.selectors || [];
  if (!selectors.length) return;

  let firstVisible = null;
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el && el.offsetParent !== null) {
      if (!firstVisible) firstVisible = el;
    }
  }

  if (firstVisible && typeof window !== 'undefined' && window.innerWidth >= 768) {
    const rect = firstVisible.getBoundingClientRect();
    if (rect.top < 64 || rect.bottom > window.innerHeight - 24) {
      firstVisible.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  let rafId = 0;
  const scheduleDraw = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => renderSpotlightSvg(selectors));
  };

  renderSpotlightSvg(selectors);
  // Redibujar tras posible scroll suave o ajuste de layout
  const settleTimer = window.setTimeout(() => renderSpotlightSvg(selectors), 320);

  window.addEventListener('resize', scheduleDraw);
  window.addEventListener('scroll', scheduleDraw, true);

  spotlightCleanup = () => {
    window.clearTimeout(settleTimer);
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', scheduleDraw);
    window.removeEventListener('scroll', scheduleDraw, true);
  };
}

export function renderOnboardingGuide({ open = false, step = -1, card = 0, resumed = false } = {}) {
  if (!open) return '';

  if (Number(step) < 0) {
    const stepBadges = ONBOARDING_STEPS.map((item) => `<span class="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] muted">${escapeHtml(item.tab)}</span>`).join('');
    return `<div id="onboarding-spotlight" class="pointer-events-none fixed inset-0 z-[55]" aria-hidden="true"></div>
    <aside id="onboarding-guide" class="onboarding-card fixed left-1/2 top-1/2 z-[60] w-[min(480px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[20px] border border-[var(--border-strong)] bg-white p-6 shadow-lg sm:p-7" role="region" aria-label="Bienvenida a la guía de primeros pasos">
      <div class="flex items-start justify-between gap-3">
        <img class="h-8 w-24 object-contain object-left" src="/assets/vune-logo.svg" alt="Estudio Vuné" />
        <button id="onboarding-dismiss" type="button" class="grid h-7 w-7 place-items-center rounded-full muted hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]" aria-label="Cerrar por ahora">×</button>
      </div>
      <div class="mt-4 space-y-3">
        <p class="text-[10px] font-semibold uppercase tracking-[.14em]" style="color:var(--vune-brown)">Primeros pasos · ERP Estudio Vuné</p>
        <h2 class="page-title text-[26px] leading-snug">Guía de primeros pasos</h2>
        <p class="text-[13px] leading-relaxed muted">Recorrido rápido de 5 pasos por las secciones y botones principales para empezar a cargar clientes, proyectos, tareas y registro de tiempo.</p>
        <div class="flex flex-wrap gap-1.5 pt-1">${stepBadges}</div>
      </div>
      <footer class="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-4">
        <button id="onboarding-skip" type="button" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px] font-medium hover:bg-[var(--surface-hover)]">Saltar tutorial</button>
        <button id="onboarding-start" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]">Iniciar guía</button>
      </footer>
    </aside>`;
  }

  const { step: safeStep, card: safeCard, stepObj, cardObj } = getOnboardingCard(step, card);
  const isFirst = !getPrevOnboardingPosition(safeStep, safeCard);
  const isLast = !getNextOnboardingPosition(safeStep, safeCard);
  const cardCount = stepObj.cards.length;

  const tabs = ONBOARDING_STEPS.map((item, index) => {
    const active = index === safeStep;
    return `<button type="button" class="onboarding-tab rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${active ? 'bg-[var(--vune-ink)] text-[var(--vune-cream)]' : 'bg-[var(--surface-subtle)] muted hover:text-[var(--text-primary)]'}" data-step="${index}" aria-pressed="${active}">${escapeHtml(item.tab)}</button>`;
  }).join('');

  const cardDots = cardCount > 1
    ? `<div class="flex items-center gap-1.5" role="group" aria-label="Tarjetas del paso ${safeStep + 1}">${stepObj.cards.map((_, idx) => `<button type="button" class="onboarding-subcard-dot h-2 rounded-full transition-all ${idx === safeCard ? 'w-5 bg-[var(--vune-ink)]' : 'w-2 bg-[var(--border-strong)] hover:bg-[var(--vune-ink)]/60'}" data-card="${idx}" aria-label="Tarjeta ${idx + 1} de ${cardCount}" aria-pressed="${idx === safeCard}"></button>`).join('')}<span class="ml-1 text-[10px] tabular-nums muted">${safeCard + 1}/${cardCount}</span></div>`
    : '';

  return `<div id="onboarding-spotlight" class="pointer-events-none fixed inset-0 z-[55]" aria-hidden="true"></div>
  <aside id="onboarding-guide" class="onboarding-card fixed bottom-4 right-4 z-[60] w-[min(460px,calc(100vw-2rem))] rounded-[20px] border border-[var(--border-strong)] bg-white p-5 shadow-lg sm:bottom-6 sm:right-6 sm:p-6" role="region" aria-label="Guía de primeros pasos">
    <div class="flex items-center justify-between gap-2">
      <p class="text-[10px] font-semibold uppercase tracking-[.14em]" style="color:var(--vune-brown)">Primeros pasos · Paso ${safeStep + 1} de ${ONBOARDING_STEPS.length}</p>
      <div class="flex items-center gap-2">
        <button id="onboarding-skip" type="button" class="rounded-full px-2.5 py-1 text-[11px] muted underline underline-offset-4 hover:text-[var(--text-primary)]">Saltar guía</button>
        <button id="onboarding-dismiss" type="button" class="grid h-7 w-7 place-items-center rounded-full muted hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]" aria-label="Cerrar por ahora">×</button>
      </div>
    </div>
    <nav class="mt-3 flex flex-wrap gap-1.5" aria-label="Pasos del tutorial">${tabs}</nav>
    <div class="mt-4 space-y-3">
      ${resumed ? '<p class="text-[11px] font-medium" style="color:var(--status-ok-fg)">Retomaste la guía donde la dejaste.</p>' : ''}
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="status-info inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-medium">${escapeHtml(stepObj.section)}</span>
        ${cardDots}
      </div>
      <h2 class="page-title text-[23px] leading-snug">${escapeHtml(cardObj.title)}</h2>
      <p class="text-[13px] leading-relaxed muted">${escapeHtml(cardObj.text)}</p>
      ${cardObj.note ? `<div class="rounded-xl border-l-[3px] border-[var(--vune-cyan)] bg-[var(--bg-app)] px-3.5 py-2.5 text-[12px] leading-relaxed">${escapeHtml(cardObj.note)}</div>` : ''}
    </div>
    <footer class="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-4">
      <button id="onboarding-prev" type="button" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px] font-medium disabled:opacity-40" ${isFirst ? 'disabled' : ''}>Anterior</button>
      <div class="flex items-center gap-2">
        ${isLast
          ? '<button id="onboarding-finish" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]">Finalizar</button>'
          : '<button id="onboarding-next" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]">Siguiente</button>'
        }
      </div>
    </footer>
  </aside>`;
}

export function bindOnboardingGuide({
  host = null,
  open = false,
  step = -1,
  card = 0,
  onStart = () => {},
  onNavigate = () => {},
  onComplete = async () => {},
  onSkip = async () => {},
  onDismiss = () => {},
} = {}) {
  const root = host || document;
  if (!open) {
    clearOnboardingHighlights();
    if (host) host.innerHTML = '';
    return;
  }
  if (Number(step) < 0) {
    applyOnboardingHighlights(-1, 0);
    root.querySelector('#onboarding-start')?.addEventListener('click', onStart);
    root.querySelector('#onboarding-skip')?.addEventListener('click', onSkip);
    root.querySelector('#onboarding-dismiss')?.addEventListener('click', onDismiss);
    return;
  }
  const pos = clampOnboardingPosition(step, card);
  applyOnboardingHighlights(pos.step, pos.card);

  root.querySelectorAll('.onboarding-tab').forEach((button) => {
    button.addEventListener('click', () => onNavigate(Number(button.dataset.step), 0));
  });
  root.querySelectorAll('.onboarding-subcard-dot').forEach((button) => {
    button.addEventListener('click', () => onNavigate(pos.step, Number(button.dataset.card)));
  });
  root.querySelector('#onboarding-prev')?.addEventListener('click', () => {
    const prev = getPrevOnboardingPosition(pos.step, pos.card);
    if (prev) onNavigate(prev.step, prev.card);
  });
  root.querySelector('#onboarding-next')?.addEventListener('click', () => {
    const next = getNextOnboardingPosition(pos.step, pos.card);
    if (next) onNavigate(next.step, next.card);
  });
  root.querySelector('#onboarding-finish')?.addEventListener('click', onComplete);
  root.querySelector('#onboarding-skip')?.addEventListener('click', onSkip);
  root.querySelector('#onboarding-dismiss')?.addEventListener('click', onDismiss);
}

export function mountOnboardingGuide({
  host = typeof document !== 'undefined' ? document.querySelector('#onboarding-host') : null,
  open = false,
  step = -1,
  card = 0,
  resumed = false,
  onStart = () => {},
  onNavigate = () => {},
  onComplete = async () => {},
  onSkip = async () => {},
  onDismiss = () => {},
} = {}) {
  if (!host) return false;
  if (!open) {
    clearOnboardingHighlights();
    host.innerHTML = '';
    return false;
  }
  host.innerHTML = renderOnboardingGuide({ open, step, card, resumed });
  bindOnboardingGuide({
    host,
    open,
    step,
    card,
    onStart,
    onNavigate,
    onComplete,
    onSkip,
    onDismiss,
  });
  return true;
}
