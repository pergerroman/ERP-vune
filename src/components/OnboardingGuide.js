import { escapeHtml } from '../utils/html.js';

export const ONBOARDING_STEPS = [
  {
    id: 'inicio',
    tab: '1. Inicio',
    section: 'Inicio',
    title: 'Empezá desde Inicio',
    text: 'En Inicio encontrás un resumen de tus tareas y actividad. Desde la barra superior podés filtrar por cliente, crear una tarea y acceder al cronómetro.',
    highlights: ['Todos los clientes', '+ Nueva tarea', 'Cronómetro'],
    selectors: ['#client-filter', '.topbar-new-task', '#timer-toggle'],
    route: 'inicio',
  },
  {
    id: 'clientes',
    tab: '2. Clientes',
    section: 'Clientes y prospectos',
    title: 'Registrá a quién corresponde el trabajo',
    text: 'En Clientes guardás las cuentas activas. Si todavía es un contacto en evaluación, cargalo como Prospecto. Podés convertirlo en cliente cuando el trabajo avance.',
    highlights: ['+ Nuevo cliente', 'Prospectos'],
    note: 'Para preparar una cotización antes de confirmar el trabajo, podés usar Presupuestos.',
    selectors: ['[data-route="clientes"]', '[data-route="presupuestos"]', '#open-client-create', '#prospects-tab'],
    route: 'clientes',
  },
  {
    id: 'proyectos',
    tab: '3. Proyectos',
    section: 'Proyectos y tareas',
    title: 'Organizá el trabajo',
    text: 'Creá un proyecto dentro del cliente correspondiente. Después, agregá tareas para dividir el trabajo en actividades concretas.',
    highlights: ['+ Nuevo proyecto', 'Ver ficha', '+ Nueva tarea'],
    note: 'Si corresponde, elegí cómo se cobrará el proyecto. Podés usar un valor por hora o un valor fijo.',
    selectors: ['[data-route="proyectos"]', '#open-project-dialog', '.project-detail-button', '.topbar-new-task'],
    route: 'proyectos',
  },
  {
    id: 'tiempo',
    tab: '4. Tiempo',
    section: 'Registro de tiempo',
    title: 'Registrá las horas trabajadas',
    text: 'Iniciá el cronómetro desde una tarea para registrar el tiempo. Si necesitás cargar horas después, usá + Carga manual. Indicá si el tiempo es facturable o interno.',
    highlights: ['Play / Stop', '+ Carga manual', 'Facturable / Interno'],
    note: 'Si cerrás el navegador con el cronómetro activo, el registro sigue en curso. Detenelo cuando termines.',
    selectors: ['[data-route="tiempo-dia"]', '#timer-toggle', '#open-manual-time', '#quick-billable'],
    route: 'tiempo-dia',
  },
  {
    id: 'cuenta',
    tab: '5. Cuenta',
    section: 'Seguimiento y cuenta',
    title: 'Consultá avances y ajustá tu cuenta',
    text: 'Usá Calendario para revisar fechas e hitos. En Facturación/reportes podés consultar las horas registradas y los reportes. Desde Perfil ajustás tus datos; en Configuración podés personalizar Inicio.',
    highlights: ['Calendario', 'Facturación/reportes', 'Perfil', 'Configuración'],
    note: 'Para volver a esta guía: abrí Perfil o Configuración y seleccioná Ver tutorial de primeros pasos.',
    selectors: ['[data-route="calendario"]', '[data-route="facturacion-reportes"]', '[data-route="perfil"]', '[data-route="configuracion"]'],
    route: 'perfil',
  },
];

export function clearOnboardingHighlights() {
  document.querySelectorAll('.onboarding-target-highlight').forEach((el) => {
    el.classList.remove('onboarding-target-highlight');
  });
}

export function applyOnboardingHighlights(stepIndex) {
  clearOnboardingHighlights();
  if (typeof window === 'undefined' || window.innerWidth < 1024) return;
  const step = ONBOARDING_STEPS[stepIndex];
  if (!step) return;
  for (const selector of step.selectors) {
    const el = document.querySelector(selector);
    if (el && el.offsetParent !== null) {
      el.classList.add('onboarding-target-highlight');
    }
  }
}

export function renderOnboardingGuide({ open = false, step = 0, resumed = false } = {}) {
  if (!open) return '';
  const safeIndex = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, Number(step) || 0));
  const current = ONBOARDING_STEPS[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === ONBOARDING_STEPS.length - 1;

  const tabs = ONBOARDING_STEPS.map((item, index) => {
    const active = index === safeIndex;
    return `<button type="button" class="onboarding-tab rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${active ? 'bg-[var(--vune-ink)] text-[var(--vune-cream)]' : 'bg-[var(--surface-subtle)] muted hover:text-[var(--text-primary)]'}" data-step="${index}" aria-pressed="${active}">${escapeHtml(item.tab)}</button>`;
  }).join('');

  const highlightPills = current.highlights
    .map((label) => `<span class="rounded-full border border-[var(--border-default)] bg-[var(--bg-app)] px-2.5 py-1 text-[11px] font-medium">${escapeHtml(label)}</span>`)
    .join('');

  return `<aside id="onboarding-guide" class="onboarding-card fixed bottom-4 right-4 z-[60] w-[min(460px,calc(100vw-2rem))] rounded-[20px] border border-[var(--border-strong)] bg-white p-5 shadow-lg sm:bottom-6 sm:right-6 sm:p-6" role="region" aria-label="Guía de primeros pasos">
    <div class="flex items-center justify-between gap-2">
      <p class="text-[10px] font-semibold uppercase tracking-[.14em]" style="color:var(--vune-brown)">Primeros pasos · Paso ${safeIndex + 1} de ${ONBOARDING_STEPS.length}</p>
      <div class="flex items-center gap-2">
        <button id="onboarding-skip" type="button" class="rounded-full px-2.5 py-1 text-[11px] muted underline underline-offset-4 hover:text-[var(--text-primary)]">Saltar guía</button>
        <button id="onboarding-dismiss" type="button" class="grid h-7 w-7 place-items-center rounded-full muted hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]" aria-label="Cerrar por ahora">×</button>
      </div>
    </div>
    <nav class="mt-3 flex flex-wrap gap-1.5" aria-label="Pasos del tutorial">${tabs}</nav>
    <div class="mt-4 space-y-3">
      ${resumed ? '<p class="text-[11px] font-medium" style="color:var(--status-ok-fg)">Retomaste la guía donde la dejaste.</p>' : ''}
      <div>
        <span class="status-info inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-medium">${escapeHtml(current.section)}</span>
        <h2 class="page-title mt-2 text-[24px] leading-snug">${escapeHtml(current.title)}</h2>
      </div>
      <p class="text-[13px] leading-relaxed muted">${escapeHtml(current.text)}</p>
      <div class="space-y-1.5">
        <p class="text-[10px] font-semibold uppercase tracking-wide muted">Ubicar en pantalla</p>
        <div class="flex flex-wrap gap-1.5">${highlightPills}</div>
      </div>
      ${current.note ? `<div class="rounded-xl border-l-[3px] border-[var(--vune-cyan)] bg-[var(--bg-app)] px-3.5 py-2.5 text-[12px] leading-relaxed">${escapeHtml(current.note)}</div>` : ''}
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
  open = false,
  step = 0,
  onStepChange = () => {},
  onComplete = async () => {},
  onSkip = async () => {},
  onDismiss = () => {},
} = {}) {
  if (!open) {
    clearOnboardingHighlights();
    return;
  }
  applyOnboardingHighlights(step);
  document.querySelectorAll('.onboarding-tab').forEach((button) => {
    button.addEventListener('click', () => onStepChange(Number(button.dataset.step)));
  });
  document.querySelector('#onboarding-prev')?.addEventListener('click', () => {
    if (step > 0) onStepChange(step - 1);
  });
  document.querySelector('#onboarding-next')?.addEventListener('click', () => {
    if (step < ONBOARDING_STEPS.length - 1) onStepChange(step + 1);
  });
  document.querySelector('#onboarding-finish')?.addEventListener('click', onComplete);
  document.querySelector('#onboarding-skip')?.addEventListener('click', onSkip);
  document.querySelector('#onboarding-dismiss')?.addEventListener('click', onDismiss);
}
