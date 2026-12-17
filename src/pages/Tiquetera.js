import { localizeError } from '../utils/errors.js';
import { formatDateTime } from '../utils/formatters.js';
import { escapeHtml } from '../utils/html.js';

const CATEGORY_META = {
  bug: { label: 'Error', className: 'ticket-cat-bug status-danger', icon: 'bug_report' },
  idea: { label: 'Idea', className: 'ticket-cat-idea status-info', icon: 'lightbulb' },
  suggestion: { label: 'Sugerencia', className: 'ticket-cat-suggestion status-ok', icon: 'chat_bubble' },
  omission: { label: 'Omisión', className: 'ticket-cat-omission status-warn', icon: 'playlist_remove' },
};

const STATUS_META = {
  open: { label: 'Abierto', className: 'ticket-status-open status-warn' },
  in_review: { label: 'En revisión', className: 'ticket-status-in_review status-info' },
  planned: { label: 'Planificado', className: 'ticket-status-planned' },
  resolved: { label: 'Resuelto', className: 'ticket-status-resolved status-ok' },
  dismissed: { label: 'Descartado', className: 'ticket-status-dismissed' },
};

const PRIORITY_META = {
  low: { label: 'Baja', className: 'ticket-prio-low' },
  medium: { label: 'Media', className: 'ticket-prio-medium' },
  high: { label: 'Alta', className: 'ticket-prio-high status-warn' },
  critical: { label: 'Crítica', className: 'ticket-prio-critical status-danger' },
};

const safe = (value) => escapeHtml(value ?? '');

function attachLightDismiss(dialog) {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (event) => {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (event) => {
    pressedOutside = isOutside(event);
  });
  dialog.addEventListener('pointerup', (event) => {
    if (pressedOutside && isOutside(event)) dialog.close();
    pressedOutside = false;
  });
}

function resolveAuthor(ticket, users = []) {
  const creator = ticket.creator || users.find((user) => user.id === ticket.created_by) || null;
  const name = creator?.full_name || creator?.name || 'Equipo';
  const initials = creator?.avatar_initials
    || creator?.initials
    || name.split(/\s+/).map((part) => part[0]).filter(Boolean).join('').slice(0, 2).toUpperCase()
    || 'EV';
  return { name, initials, avatarUrl: creator?.avatar_url || null };
}

function resolveReviewerName(ticket, users = []) {
  if (!ticket.reviewed_by && !ticket.reviewer) return '';
  return ticket.reviewer?.full_name
    || users.find((user) => user.id === ticket.reviewed_by)?.full_name
    || users.find((user) => user.id === ticket.reviewed_by)?.name
    || 'Equipo';
}

function filterTickets(tickets, filters = {}) {
  const category = filters?.category || 'all';
  const status = filters?.status || 'all';
  return tickets.filter((ticket) => {
    const matchCategory = category === 'all' || ticket.category === category;
    const matchStatus = status === 'all' || ticket.status === status;
    return matchCategory && matchStatus;
  });
}

function renderTicketDialog() {
  const defaultRoute = typeof window !== 'undefined' && window.location?.hash && !['#ticketera', '#tiquetera'].includes(window.location.hash)
    ? window.location.hash
    : '';
  return `
    <dialog id="new-ticket-dialog" closedby="any" aria-labelledby="new-ticket-title" class="manual-dialog w-[min(600px,calc(100vw-28px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
      <form id="new-ticket-form" class="space-y-4 p-5 sm:p-7">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-[11px] uppercase tracking-[0.12em] muted">Ticketera interna</p>
            <h2 id="new-ticket-title" class="page-title mt-0.5 text-[28px] leading-tight">Nuevo ticket</h2>
          </div>
          <button type="button" class="ticket-dialog-close grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-[var(--surface-hover)]" aria-label="Cerrar diálogo">×</button>
        </div>
        <label class="block text-[12px] font-medium">Título *
          <input id="ticket-title-input" class="form-control mt-1.5 block w-full" name="title" type="text" maxlength="180" required placeholder="Ej. Error al convertir presupuesto en USD" />
        </label>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block text-[12px] font-medium">Categoría *
            <select id="ticket-category-input" class="form-control mt-1.5 block w-full" name="category" required>
              ${Object.entries(CATEGORY_META).map(([key, meta]) => `<option value="${key}">${safe(meta.label)}</option>`).join('')}
            </select>
          </label>
          <label class="block text-[12px] font-medium">Prioridad *
            <select id="ticket-priority-input" class="form-control mt-1.5 block w-full" name="priority" required>
              ${Object.entries(PRIORITY_META).map(([key, meta]) => `<option value="${key}" ${key === 'medium' ? 'selected' : ''}>${safe(meta.label)}</option>`).join('')}
            </select>
          </label>
        </div>
        <label class="block text-[12px] font-medium">Ruta o pantalla de contexto
          <input id="ticket-route-input" class="form-control tabular-nums mt-1.5 block w-full" name="route_context" type="text" maxlength="120" value="${safe(defaultRoute)}" placeholder="#proyectos, #presupuestos, #tiempo-dia…" />
        </label>
        <label class="block text-[12px] font-medium">Descripción / detalle
          <textarea id="ticket-description-input" class="form-control mt-1.5 block min-h-24 w-full" name="description" maxlength="2000" placeholder="Contá qué esperabas que pasara, qué ocurrió o qué mejora proponés…"></textarea>
        </label>
        <p id="ticket-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
        <div class="flex flex-wrap justify-end gap-2 pt-1">
          <button type="button" class="ticket-dialog-close rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px] hover:bg-[var(--surface-hover)]">Cancelar</button>
          <button id="ticket-submit-btn" type="submit" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] font-medium text-[var(--action-primary-fg)] hover:opacity-90">Crear ticket</button>
        </div>
      </form>
    </dialog>
  `;
}

function renderCommentItem(comment, { users, currentUser, timeFormat }) {
  const author = resolveAuthor({ creator: comment.author, created_by: comment.created_by }, users);
  const canDelete = Boolean(currentUser && (comment.created_by === currentUser.id || currentUser.role === 'admin'));
  return `<li class="flex items-start gap-2.5 rounded-xl border border-[var(--border-default)] bg-white p-3" data-comment-id="${safe(comment.id)}">
    <span class="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--border-default)] bg-[var(--bg-sidebar)] text-[10px] font-semibold" title="${safe(author.name)}">
      ${author.avatarUrl ? `<img src="${safe(author.avatarUrl)}" alt="${safe(author.name)}" class="h-full w-full object-cover" />` : safe(author.initials)}
    </span>
    <div class="min-w-0 flex-1">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <strong class="text-[12px] font-semibold">${safe(author.name)}</strong>
          <time class="tabular-nums text-[10px] muted">${safe(formatDateTime(comment.created_at, timeFormat))}</time>
        </div>
        ${canDelete ? `<button type="button" class="ticket-comment-delete text-[11px] text-[var(--status-danger-fg)] hover:underline" data-comment-id="${safe(comment.id)}" data-ticket-id="${safe(comment.ticket_id)}">Eliminar</button>` : ''}
      </div>
      <p class="mt-1 text-[13px] leading-relaxed whitespace-pre-line break-words">${safe(comment.body)}</p>
    </div>
  </li>`;
}

function renderTicketCard(ticket, { users, currentUser, openThreadId = null }) {
  const category = CATEGORY_META[ticket.category] || CATEGORY_META.bug;
  const status = STATUS_META[ticket.status] || STATUS_META.open;
  const priority = PRIORITY_META[ticket.priority] || PRIORITY_META.medium;
  const author = resolveAuthor(ticket, users);
  const reviewerName = resolveReviewerName(ticket, users);
  const canDelete = Boolean(currentUser && (ticket.created_by === currentUser.id || currentUser.role === 'admin'));
  const timeFormat = currentUser?.time_format === '12h' ? '12h' : '24h';
  const code = ticket.ticket_code || 'TIQ-0000';
  const comments = Array.isArray(ticket.comments) ? ticket.comments : [];
  const isThreadOpen = openThreadId === ticket.id;

  return `
    <article class="ticket-card panel !p-4 sm:!p-5 space-y-3" data-ticket-id="${safe(ticket.id)}">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 flex-1 space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="tabular-nums rounded-full border border-[var(--border-default)] bg-[var(--bg-sidebar)] px-2.5 py-0.5 text-[11px] font-medium">${safe(code)}</span>
            <span class="ticket-badge ${category.className}">
              <span aria-hidden="true" class="material-symbols-outlined !text-[14px]">${category.icon}</span>
              <span>${safe(category.label)}</span>
            </span>
            <span class="ticket-badge ${priority.className}">Prioridad ${safe(priority.label)}</span>
            <span class="ticket-badge ${status.className}">${safe(status.label)}</span>
            ${ticket.route_context ? `<span class="tabular-nums rounded-full border border-[var(--border-default)] px-2 py-0.5 text-[11px] muted">${safe(ticket.route_context)}</span>` : ''}
          </div>
          <h2 class="text-[15px] font-semibold leading-snug break-words">${safe(ticket.title)}</h2>
          ${ticket.description ? `<p class="text-[13px] leading-relaxed muted whitespace-pre-line break-words">${safe(ticket.description)}</p>` : ''}
        </div>
        <div class="flex items-center gap-2.5 shrink-0">
          <span class="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--border-default)] bg-[var(--bg-sidebar)] text-[11px] font-semibold" title="Autor: ${safe(author.name)}">
            ${author.avatarUrl ? `<img src="${safe(author.avatarUrl)}" alt="${safe(author.name)}" class="h-full w-full object-cover" />` : safe(author.initials)}
          </span>
          <div class="text-right">
            <span class="block text-[12px] font-medium leading-tight">${safe(author.name)}</span>
            <time class="tabular-nums block text-[11px] muted">${safe(formatDateTime(ticket.created_at, timeFormat))}</time>
          </div>
        </div>
      </div>

      <div class="grid gap-3 border-t border-[var(--border-default)] pt-3 sm:grid-cols-[170px_minmax(0,1fr)_auto] sm:items-end">
        <label class="block text-[11px] font-medium muted">Estado
          <select class="ticket-status-select form-control mt-1 block w-full !min-h-9 !py-1.5 text-[12px]" data-ticket-id="${safe(ticket.id)}" aria-label="Estado de ${safe(code)}">
            ${Object.entries(STATUS_META).map(([key, meta]) => `<option value="${key}" ${ticket.status === key ? 'selected' : ''}>${safe(meta.label)}</option>`).join('')}
          </select>
        </label>
        <label class="block text-[11px] font-medium muted">Notas de revisión
          <input class="ticket-notes-input form-control mt-1 block w-full !min-h-9 !py-1.5 text-[12px]" type="text" maxlength="500" data-ticket-id="${safe(ticket.id)}" value="${safe(ticket.review_notes || '')}" placeholder="Agregar nota o resolución…" aria-label="Notas de revisión para ${safe(code)}" />
        </label>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <button type="button" class="ticket-thread-toggle inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3.5 py-2 text-[12px] font-medium hover:bg-[var(--surface-hover)]" data-ticket-id="${safe(ticket.id)}" aria-expanded="${isThreadOpen}">
            <span aria-hidden="true" class="material-symbols-outlined !text-[15px]">forum</span>
            <span>Conversación (${comments.length})</span>
          </button>
          <button type="button" class="ticket-save-btn rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] font-medium text-[var(--action-primary-fg)] hover:opacity-90" data-ticket-id="${safe(ticket.id)}">Guardar</button>
          ${canDelete ? `<button type="button" class="ticket-delete-trigger rounded-full border border-[var(--border-default)] px-3 py-2 text-[12px] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" data-ticket-id="${safe(ticket.id)}" aria-label="Eliminar ${safe(code)}">Eliminar</button>` : ''}
        </div>
      </div>

      <section class="ticket-thread ${isThreadOpen ? '' : 'hidden'} space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-4" data-ticket-thread="${safe(ticket.id)}" aria-label="Conversación interna de ${safe(code)}">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-[12px] font-semibold uppercase tracking-wide muted">Conversación interna (${comments.length})</h3>
        </div>
        ${comments.length
          ? `<ul class="space-y-2">${comments.map((comment) => renderCommentItem(comment, { users, currentUser, timeFormat })).join('')}</ul>`
          : '<p class="text-[12px] muted">Todavía no hay comentarios en este ticket. Iniciá la conversación abajo.</p>'}
        <form class="ticket-comment-form space-y-2" data-ticket-id="${safe(ticket.id)}">
          <label class="sr-only" for="ticket-comment-input-${safe(ticket.id)}">Escribir comentario en ${safe(code)}</label>
          <textarea id="ticket-comment-input-${safe(ticket.id)}" name="body" rows="2" maxlength="2000" required class="form-control block w-full bg-white text-[13px]" placeholder="Escribí un comentario o respuesta para el equipo…"></textarea>
          <div class="flex items-center justify-between gap-2">
            <span class="ticket-comment-error text-[11px] text-[var(--status-danger-fg)]" role="alert"></span>
            <button type="submit" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-1.5 text-[12px] font-medium text-[var(--action-primary-fg)] hover:opacity-90">Comentar</button>
          </div>
        </form>
      </section>

      ${canDelete ? `
        <div class="ticket-delete-confirm hidden flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-danger-fg)]/25 bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-[12px]" data-ticket-id="${safe(ticket.id)}" role="alert">
          <span class="font-medium text-[var(--status-danger-fg)]">¿Confirmás eliminar el ticket ${safe(code)}? Esta acción no se puede deshacer.</span>
          <div class="flex items-center gap-2">
            <button type="button" class="ticket-delete-cancel rounded-full border border-[var(--border-default)] bg-white px-3 py-1 text-[11px] font-medium" data-ticket-id="${safe(ticket.id)}">Cancelar</button>
            <button type="button" class="ticket-delete-confirm-btn rounded-full bg-[var(--status-danger-fg)] px-3.5 py-1 text-[11px] font-medium text-white" data-ticket-id="${safe(ticket.id)}">Sí, eliminar</button>
          </div>
        </div>
      ` : ''}

      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] muted">
        <span>${reviewerName ? `Última revisión: ${safe(reviewerName)}${ticket.reviewed_at ? ` · ${safe(formatDateTime(ticket.reviewed_at, timeFormat))}` : ''}` : 'Sin revisión registrada todavía'}</span>
        <span class="ticket-row-feedback text-[11px]" data-ticket-id="${safe(ticket.id)}" role="status" aria-live="polite"></span>
      </div>
    </article>
  `;
}

export function renderTiquetera({
  tickets = [],
  users = [],
  currentUser = null,
  filters = { category: 'all', status: 'all' },
  openThreadId = null,
} = {}) {
  const activeCategory = filters?.category || 'all';
  const activeStatus = filters?.status || 'all';
  const filteredTickets = filterTickets(tickets, { category: activeCategory, status: activeStatus });
  const openCount = tickets.filter((ticket) => ['open', 'in_review'].includes(ticket.status)).length;
  const resolvedCount = tickets.filter((ticket) => ticket.status === 'resolved').length;

  const emptyMessage = tickets.length
    ? 'No hay tickets que coincidan con los filtros seleccionados.'
    : 'Todavía no hay tickets cargados. Creá el primero para registrar errores, ideas u omisiones.';

  return `
    <section class="space-y-5">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="mb-1 text-[11px] uppercase tracking-[0.12em] muted">Equipo · Feedback interno</p>
          <h1 class="page-title text-[32px] sm:text-[36px] leading-tight">Ticketera interna</h1>
          <p class="mt-1 text-[13px] muted">Registro y conversación interna sobre errores, ideas, sugerencias y omisiones del ERP.</p>
        </div>
        <button id="open-new-ticket-modal" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)] hover:opacity-90">+ Nuevo ticket</button>
      </header>

      <section aria-label="Resumen de tickets" class="grid gap-3 sm:grid-cols-3">
        <article class="panel !p-4">
          <p class="text-[11px] muted">Total registrados</p>
          <p class="tabular-nums mt-1.5 text-[24px] font-semibold">${tickets.length}</p>
        </article>
        <article class="panel !p-4">
          <p class="text-[11px] muted">Abiertos o en revisión</p>
          <p class="tabular-nums mt-1.5 text-[24px] font-semibold">${openCount}</p>
        </article>
        <article class="panel !p-4">
          <p class="text-[11px] muted">Resueltos</p>
          <p class="tabular-nums mt-1.5 text-[24px] font-semibold">${resolvedCount}</p>
        </article>
      </section>

      <section class="panel !p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between" aria-label="Filtros de ticketera">
        <div id="ticket-category-filters" role="group" aria-label="Filtrar por categoría" class="flex flex-wrap items-center gap-2">
          <button type="button" data-category="all" aria-pressed="${activeCategory === 'all'}" class="ticket-cat-pill rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${activeCategory === 'all' ? 'bg-[var(--action-primary-bg)] text-[var(--action-primary-fg)]' : 'border border-[var(--border-default)] bg-[var(--bg-sidebar)] muted hover:bg-[var(--surface-hover)]'}">Todos</button>
          ${Object.entries(CATEGORY_META).map(([key, meta]) => `
            <button type="button" data-category="${key}" aria-pressed="${activeCategory === key}" class="ticket-cat-pill rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${activeCategory === key ? 'bg-[var(--action-primary-bg)] text-[var(--action-primary-fg)]' : 'border border-[var(--border-default)] bg-[var(--bg-sidebar)] muted hover:bg-[var(--surface-hover)]'}">${safe(meta.label)}</button>
          `).join('')}
        </div>
        <div class="flex items-center gap-2.5 shrink-0">
          <label for="ticket-filter-status" class="text-[12px] font-medium muted">Estado</label>
          <select id="ticket-filter-status" class="form-control !min-h-9 !py-1.5 text-[12px]">
            <option value="all" ${activeStatus === 'all' ? 'selected' : ''}>Todos los estados</option>
            ${Object.entries(STATUS_META).map(([key, meta]) => `<option value="${key}" ${activeStatus === key ? 'selected' : ''}>${safe(meta.label)}</option>`).join('')}
          </select>
        </div>
      </section>

      <p id="ticket-list-error" class="hidden rounded-xl border border-[var(--status-danger-fg)]/30 bg-[var(--status-danger-bg)] px-4 py-3 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>

      <section aria-label="Listado de tickets" class="space-y-3">
        ${filteredTickets.length
          ? filteredTickets.map((ticket) => renderTicketCard(ticket, { users, currentUser, openThreadId })).join('')
          : `<div class="panel py-12 text-center space-y-3">
              <span aria-hidden="true" class="material-symbols-outlined text-[32px] muted">confirmation_number</span>
              <p class="text-[13px] muted">${escapeHtml(emptyMessage)}</p>
              ${!tickets.length ? '<button type="button" id="empty-new-ticket-btn" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]">+ Crear primer ticket</button>' : ''}
            </div>`}
      </section>
      ${renderTicketDialog()}
    </section>
  `;
}

export function bindTiquetera({
  tickets = [],
  currentUser = null,
  onCreate = async () => {},
  onUpdate = async () => {},
  onDelete = async () => {},
  onAddComment = async () => {},
  onDeleteComment = async () => {},
  onToggleThread = () => {},
  onFilterChange = () => {},
} = {}) {
  const dialog = document.querySelector('#new-ticket-dialog');
  const form = document.querySelector('#new-ticket-form');
  const formError = document.querySelector('#ticket-form-error');
  const listError = document.querySelector('#ticket-list-error');
  const statusSelect = document.querySelector('#ticket-filter-status');

  const showListError = (message) => {
    if (!listError) return;
    listError.textContent = message;
    listError.classList.toggle('hidden', !message);
  };

  attachLightDismiss(dialog);

  const openModal = () => {
    if (!dialog) return;
    if (formError) formError.textContent = '';
    dialog.showModal();
  };

  document.querySelector('#open-new-ticket-modal')?.addEventListener('click', openModal);
  document.querySelector('#empty-new-ticket-btn')?.addEventListener('click', openModal);
  document.querySelectorAll('.ticket-dialog-close').forEach((btn) => {
    btn.addEventListener('click', () => dialog?.close());
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (formError) formError.textContent = '';
    const submitBtn = document.querySelector('#ticket-submit-btn');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const data = new FormData(form);
      await onCreate({
        title: String(data.get('title') || '').trim(),
        category: String(data.get('category') || 'bug'),
        priority: String(data.get('priority') || 'medium'),
        route_context: String(data.get('route_context') || '').trim() || null,
        description: String(data.get('description') || '').trim(),
      });
      form.reset();
      dialog?.close();
    } catch (error) {
      if (formError) formError.textContent = localizeError(error, 'No se pudo crear el ticket.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  const getCurrentFilters = () => {
    const activeCatBtn = document.querySelector('.ticket-cat-pill[aria-pressed="true"]');
    return {
      category: activeCatBtn?.dataset.category || 'all',
      status: statusSelect?.value || 'all',
    };
  };

  document.querySelectorAll('.ticket-cat-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      onFilterChange({
        category: pill.dataset.category || 'all',
        status: statusSelect?.value || 'all',
      });
    });
  });

  statusSelect?.addEventListener('change', () => {
    onFilterChange(getCurrentFilters());
  });

  document.querySelectorAll('.ticket-save-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ticketId = btn.dataset.ticketId;
      const card = btn.closest('.ticket-card');
      const cardStatus = card?.querySelector('.ticket-status-select')?.value;
      const cardNotes = card?.querySelector('.ticket-notes-input')?.value ?? '';
      const rowFeedback = card?.querySelector('.ticket-row-feedback');

      showListError('');
      if (rowFeedback) {
        rowFeedback.textContent = '';
        rowFeedback.className = 'ticket-row-feedback text-[11px]';
      }
      btn.disabled = true;

      try {
        await onUpdate(ticketId, {
          status: cardStatus,
          review_notes: cardNotes,
        });
        if (rowFeedback) {
          rowFeedback.textContent = 'Cambios guardados.';
          rowFeedback.className = 'ticket-row-feedback text-[11px] text-[var(--status-ok-fg)]';
        }
      } catch (error) {
        const msg = localizeError(error, 'No se pudo actualizar el ticket.');
        showListError(msg);
      } finally {
        btn.disabled = false;
      }
    });
  });

  document.querySelectorAll('.ticket-delete-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ticketId = btn.dataset.ticketId;
      const ticket = tickets.find((item) => item.id === ticketId);
      if (!currentUser || (ticket && ticket.created_by !== currentUser.id && currentUser.role !== 'admin')) {
        showListError('Solo el autor o un administrador pueden eliminar este ticket.');
        return;
      }
      const confirmBox = btn.closest('.ticket-card')?.querySelector('.ticket-delete-confirm');
      if (confirmBox) {
        confirmBox.classList.remove('hidden');
        confirmBox.classList.add('flex');
      }
    });
  });

  document.querySelectorAll('.ticket-delete-cancel').forEach((btn) => {
    btn.addEventListener('click', () => {
      const confirmBox = btn.closest('.ticket-card')?.querySelector('.ticket-delete-confirm');
      if (confirmBox) {
        confirmBox.classList.add('hidden');
        confirmBox.classList.remove('flex');
      }
    });
  });

  document.querySelectorAll('.ticket-thread-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ticketId = btn.dataset.ticketId;
      const thread = document.querySelector(`[data-ticket-thread="${CSS.escape(ticketId)}"]`);
      if (!thread) return;
      const willOpen = thread.classList.contains('hidden');
      thread.classList.toggle('hidden', !willOpen);
      btn.setAttribute('aria-expanded', String(willOpen));
      onToggleThread(willOpen ? ticketId : null);
      if (willOpen) thread.querySelector('textarea[name="body"]')?.focus();
    });
  });

  document.querySelectorAll('.ticket-comment-form').forEach((commentForm) => {
    commentForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const ticketId = commentForm.dataset.ticketId;
      const textarea = commentForm.querySelector('textarea[name="body"]');
      const errEl = commentForm.querySelector('.ticket-comment-error');
      const submitBtn = commentForm.querySelector('[type="submit"]');
      const body = String(textarea?.value || '').trim();
      if (errEl) errEl.textContent = '';
      if (!body) {
        if (errEl) errEl.textContent = 'Escribí un comentario antes de enviarlo.';
        textarea?.focus();
        return;
      }
      if (submitBtn) submitBtn.disabled = true;
      try {
        await onAddComment(ticketId, body);
      } catch (error) {
        if (errEl) errEl.textContent = localizeError(error, 'No se pudo publicar el comentario.');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });

  document.querySelectorAll('.ticket-comment-delete').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const commentId = btn.dataset.commentId;
      const ticketId = btn.dataset.ticketId;
      btn.disabled = true;
      try {
        await onDeleteComment(commentId, ticketId);
      } catch (error) {
        showListError(localizeError(error, 'No se pudo eliminar el comentario.'));
        btn.disabled = false;
      }
    });
  });

  document.querySelectorAll('.ticket-delete-confirm-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ticketId = btn.dataset.ticketId;
      showListError('');
      btn.disabled = true;
      try {
        await onDelete(ticketId);
      } catch (error) {
        showListError(localizeError(error, 'No se pudo eliminar el ticket.'));
        btn.disabled = false;
      }
    });
  });
}
