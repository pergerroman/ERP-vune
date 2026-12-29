import { localizeError } from '../utils/errors.js';
import { DEFAULT_TIMEZONE, formatDateTime } from '../utils/formatters.js';
import { escapeHtml } from '../utils/html.js';
import { SUPPORT_MENTION_IDENTITY, hasSupportMention } from '../services/tickets.js';

const CATEGORY_META = {
  bug: { label: 'Error', className: 'ticket-cat-bug status-danger', icon: 'bug_report' },
  idea: { label: 'Idea', className: 'ticket-cat-idea status-info', icon: 'lightbulb' },
  suggestion: { label: 'Sugerencia', className: 'ticket-cat-suggestion status-ok', icon: 'chat_bubble' },
  omission: { label: 'Omisión', className: 'ticket-cat-omission status-warn', icon: 'playlist_remove' },
};

const STATUS_META = {
  open: { label: 'Abierto', className: 'ticket-status-open status-warn' },
  in_review: { label: 'En revisión', className: 'ticket-status-in_review' },
  in_progress: { label: 'En curso', className: 'ticket-status-in_progress' },
  waiting_response: { label: 'Pendiente de respuesta', className: 'ticket-status-waiting_response' },
  resolved: { label: 'Resuelto', className: 'ticket-status-resolved status-ok' },
  closed: { label: 'Cerrado', className: 'ticket-status-closed' },
};

const OPEN_STATUSES = ['open', 'in_review', 'in_progress', 'waiting_response'];

const CLOSE_REASON_META = {
  resolved: 'Resuelto / Implementado',
  wont_do: 'No se realizará',
  duplicate: 'Duplicado',
  other: 'Otro motivo',
};

const PRIORITY_META = {
  low: { label: 'Baja', className: 'ticket-prio-low' },
  medium: { label: 'Media', className: 'ticket-prio-medium' },
  high: { label: 'Alta', className: 'ticket-prio-high status-warn' },
  critical: { label: 'Crítica', className: 'ticket-prio-critical status-danger' },
};

const ERP_SECTORS = {
  '#inicio': 'Inicio',
  '#tiempo-dia': 'Tiempo día',
  '#proyectos': 'Proyectos',
  '#calendario': 'Calendario',
  '#clientes': 'Clientes',
  '#presupuestos': 'Presupuestos',
  '#facturacion-reportes': 'Facturación/reportes',
  '#ticketera': 'Ticketera',
  '#perfil': 'Perfil',
  '#configuracion': 'Configuración',
};

const safe = (value) => escapeHtml(value ?? '');

function getTicketCode(ticket) {
  return String(ticket?.ticket_code || ticket?.code || 'TIQ-0000').trim() || 'TIQ-0000';
}

function formatFileSize(bytes = 0) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

function isImageAttachment(att) {
  const mime = String(att?.mime_type || '').toLowerCase();
  const name = String(att?.file_name || '').toLowerCase();
  return mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(name);
}

function formatSectorLabel(routeContext) {
  const raw = String(routeContext ?? '').trim();
  if (!raw) return '';
  if (ERP_SECTORS[raw]) return ERP_SECTORS[raw];
  const base = raw.split('?')[0].split('/')[0];
  if (ERP_SECTORS[base] && base === raw) return ERP_SECTORS[base];
  return raw;
}

function computeInitials(name = '') {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function normalizeUserRecord(user, fallbackName = 'Equipo') {
  const name = user?.full_name || user?.name || fallbackName;
  const initials = user?.avatar_initials || user?.initials || computeInitials(name) || 'EV';
  const firstWord = String(name || '').trim().split(/\s+/)[0] || '';
  return {
    id: user?.id || null,
    name,
    initials,
    avatarUrl: user?.avatar_url || null,
    firstWord,
  };
}

function resolveUser(userId, users = [], joinedUser = null, { fallbackName = 'Usuario' } = {}) {
  if (!userId && !joinedUser) return null;
  const listed = userId ? users.find((item) => item.id === userId) : null;
  const merged = listed || joinedUser
    ? { ...(listed || {}), ...(joinedUser || {}) }
    : null;
  if (!merged) {
    return normalizeUserRecord({ id: userId }, fallbackName);
  }
  return normalizeUserRecord(merged, fallbackName);
}

function resolveCreator(ticket, users = []) {
  return resolveUser(ticket?.created_by, users, ticket?.creator, { fallbackName: 'Equipo' })
    || normalizeUserRecord(null, 'Equipo');
}

function resolveAssignee(ticket, users = []) {
  const resolved = resolveUser(ticket?.assignee_id, users, ticket?.assignee, { fallbackName: 'Usuario' });
  if (!resolved) {
    return { id: null, name: 'Sin asignar', initials: '—', avatarUrl: null, firstWord: '', unassigned: true };
  }
  return { ...resolved, unassigned: false };
}

function getParticipantIds(ticket) {
  if (!Array.isArray(ticket?.participant_ids)) return [];
  const seen = new Set();
  const list = [];
  for (const raw of ticket.participant_ids) {
    const id = typeof raw === 'string' ? raw.trim() : '';
    if (id && !seen.has(id)) {
      seen.add(id);
      list.push(id);
    }
  }
  return list;
}

function getTicketTimezone(currentUser, timezone) {
  return currentUser?.timezone || timezone || DEFAULT_TIMEZONE;
}

function getActiveProjectsPool(projects = []) {
  return (Array.isArray(projects) ? projects : []).filter((p) => p && p.id && !p.deleted_at);
}

function getSelectableTasksPool(tasks = []) {
  return (Array.isArray(tasks) ? tasks : []).filter((t) => t && t.id && !t._legacyStage);
}

function getProjectClientId(project) {
  return project?.client_id ?? project?.clientId ?? project?.client?.id ?? '';
}

function getTaskProjectId(task) {
  return task?.project_id ?? task?.projectId ?? '';
}

function formatClientOptionLabel(client) {
  if (!client) return '';
  const code = String(client.client_code || '').trim();
  const name = String(client.name || '').trim() || 'Cliente';
  return code ? `${code} · ${name}` : name;
}

function formatProjectOptionLabel(project) {
  if (!project) return '';
  const code = String(project.project_code || '').trim();
  const name = String(project.name || project.title || '').trim() || 'Proyecto';
  return code ? `${code} · ${name}` : name;
}

function formatTaskOptionLabel(task) {
  if (!task) return '';
  const code = String(task.task_code || '').trim();
  const name = String(task.name || task.title || '').trim() || 'Tarea';
  return code ? `${code} · ${name}` : name;
}

function resolveLinkedEntities(ticket, { clients = [], projects = [], tasks = [] } = {}) {
  const client = ticket?.client
    || (ticket?.client_id ? (Array.isArray(clients) ? clients : []).find((c) => c?.id === ticket.client_id) : null)
    || null;
  const project = ticket?.project
    || (ticket?.project_id ? (Array.isArray(projects) ? projects : []).find((p) => p?.id === ticket.project_id) : null)
    || null;
  const task = ticket?.task
    || (ticket?.task_id ? (Array.isArray(tasks) ? tasks : []).find((t) => t?.id === ticket.task_id) : null)
    || null;
  return { client, project, task };
}

function renderEntityLinkChips(ticket, { clients = [], projects = [], tasks = [] } = {}) {
  const { client, project, task } = resolveLinkedEntities(ticket, { clients, projects, tasks });
  const chips = [];
  if (client) {
    chips.push(`<span class="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-2 py-0.5 text-[11px] font-medium" title="Cliente vinculado"><span aria-hidden="true" class="material-symbols-outlined !text-[13px] muted">business</span><span class="tabular-nums">${safe(formatClientOptionLabel(client))}</span></span>`);
  }
  if (project) {
    chips.push(`<span class="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-2 py-0.5 text-[11px] font-medium" title="Proyecto vinculado"><span aria-hidden="true" class="material-symbols-outlined !text-[13px] muted">folder</span><span class="tabular-nums">${safe(formatProjectOptionLabel(project))}</span></span>`);
  }
  if (task) {
    chips.push(`<span class="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-2 py-0.5 text-[11px] font-medium" title="Tarea vinculada"><span aria-hidden="true" class="material-symbols-outlined !text-[13px] muted">task_alt</span><span class="tabular-nums">${safe(formatTaskOptionLabel(task))}</span></span>`);
  }
  return chips.join('');
}

function ticketNeedsSupport(ticket) {
  if (!ticket) return false;
  if (ticket.support_requested === true) return true;
  return Array.isArray(ticket.comments) && ticket.comments.some((comment) => comment?.mentions_support === true);
}

function renderSupportBadge() {
  return `<span class="ticket-badge status-info" title="Atención solicitada a @Soporte"><span aria-hidden="true" class="material-symbols-outlined !text-[14px]">support_agent</span><span>@Soporte</span></span>`;
}

function buildClientOptionsHtml(clients = [], selectedId = '') {
  const validClients = (Array.isArray(clients) ? clients : []).filter((c) => c && c.id);
  return [
    `<option value="" ${!selectedId ? 'selected' : ''}>Sin cliente</option>`,
    ...validClients.map((c) => `<option value="${safe(c.id)}" ${selectedId === c.id ? 'selected' : ''}>${safe(formatClientOptionLabel(c))}</option>`),
  ].join('');
}

function buildProjectOptionsHtml(projects = [], clientId = '', selectedId = '') {
  const pool = getActiveProjectsPool(projects);
  const filtered = clientId ? pool.filter((p) => getProjectClientId(p) === clientId) : pool;
  return [
    `<option value="" ${!selectedId ? 'selected' : ''}>Sin proyecto</option>`,
    ...filtered.map((p) => `<option value="${safe(p.id)}" ${selectedId === p.id ? 'selected' : ''}>${safe(formatProjectOptionLabel(p))}</option>`),
  ].join('');
}

function buildTaskOptionsHtml(tasks = [], projects = [], clientId = '', projectId = '', selectedId = '') {
  const pool = getSelectableTasksPool(tasks);
  let filtered = pool;
  if (projectId) {
    filtered = pool.filter((t) => getTaskProjectId(t) === projectId);
  } else if (clientId) {
    const allowedProjectIds = new Set(
      getActiveProjectsPool(projects)
        .filter((p) => getProjectClientId(p) === clientId)
        .map((p) => p.id)
    );
    filtered = pool.filter((t) => allowedProjectIds.has(getTaskProjectId(t)));
  }
  return [
    `<option value="" ${!selectedId ? 'selected' : ''}>Sin tarea</option>`,
    ...filtered.map((t) => `<option value="${safe(t.id)}" ${selectedId === t.id ? 'selected' : ''}>${safe(formatTaskOptionLabel(t))}</option>`),
  ].join('');
}

function formatQuoteExcerpt(body = '', maxLength = 120) {
  const compact = String(body ?? '').replace(/\s+/g, ' ').trim();
  if (!compact) return 'Comentario con adjunto';
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength - 1).trimEnd()}…`;
}

function getResolvedAttachmentUrl(attachmentUrls, filePath) {
  if (!filePath || !attachmentUrls) return undefined;
  if (typeof attachmentUrls.get === 'function') return attachmentUrls.get(filePath);
  if (Object.prototype.hasOwnProperty.call(attachmentUrls, filePath)) return attachmentUrls[filePath];
  return undefined;
}

function getDefaultCreateRoute() {
  if (typeof window === 'undefined' || !window.location?.hash) return '';
  const raw = String(window.location.hash).trim();
  const base = raw.split('?')[0].split('/')[0].toLowerCase();
  if (!base || base === '#ticketera' || base === '#tiquetera' || base === '#login') return '';
  return ERP_SECTORS[base] ? base : '';
}

function renderAvatarChip(user, { sizeClass = 'h-6 w-6 text-[10px]', titlePrefix = '' } = {}) {
  const label = titlePrefix ? `${titlePrefix}${user.name}` : user.name;
  return `<span class="grid ${sizeClass} shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--border-default)] bg-[var(--bg-sidebar)] font-semibold" title="${safe(label)}">
    ${user.avatarUrl ? `<img src="${safe(user.avatarUrl)}" alt="${safe(user.name)}" class="h-full w-full object-cover" />` : safe(user.initials)}
  </span>`;
}

function highlightMentions(body = '', users = []) {
  const escaped = safe(body);
  const userTokens = new Set(
    users
      .map((u) => normalizeUserRecord(u).firstWord.toLowerCase())
      .filter(Boolean)
  );
  return escaped.replace(/(^|[\s(])(@[\p{L}\p{N}_-]+)/gu, (match, prefix, mention) => {
    const token = mention.slice(1).toLowerCase();
    if (token === 'soporte') {
      return `${prefix}<mark class="rounded bg-[var(--status-info-bg)] px-1 py-0.5 font-semibold text-[var(--status-info-fg)]">@Soporte</mark>`;
    }
    if (userTokens.size > 0 && !userTokens.has(token)) return match;
    return `${prefix}<mark class="rounded bg-[rgba(91,51,33,0.09)] px-1 py-0.5 font-semibold text-[var(--vune-brown)]">${mention}</mark>`;
  });
}

function collectSectorOptions(tickets = []) {
  const options = new Map(Object.entries(ERP_SECTORS));
  for (const ticket of tickets) {
    const ctx = String(ticket?.route_context || '').trim();
    if (ctx && !options.has(ctx)) options.set(ctx, ctx);
  }
  return Array.from(options.entries());
}

function filterTickets(tickets = [], filters = {}) {
  const search = String(filters?.search || '').trim().toLowerCase();
  const category = filters?.category || 'all';
  const status = filters?.status || 'all';
  const priority = filters?.priority || 'all';
  const sector = filters?.sector || 'all';
  const assignee = filters?.assignee || 'all';
  const supportOnly = Boolean(filters?.supportOnly);

  return tickets.filter((ticket) => {
    if (search) {
      const code = getTicketCode(ticket).toLowerCase();
      const title = String(ticket?.title || '').toLowerCase();
      if (!code.includes(search) && !title.includes(search)) return false;
    }
    if (category !== 'all' && ticket.category !== category) return false;
    if (status !== 'all' && ticket.status !== status) return false;
    if (priority !== 'all' && ticket.priority !== priority) return false;
    if (sector !== 'all' && String(ticket.route_context || '').trim() !== sector) return false;
    if (assignee === 'unassigned') {
      if (ticket.assignee_id) return false;
    } else if (assignee !== 'all') {
      if (ticket.assignee_id !== assignee) return false;
    }
    if (supportOnly && !ticketNeedsSupport(ticket)) return false;
    return true;
  });
}

function hasActiveFilters(filters = {}) {
  return Boolean(
    String(filters?.search || '').trim()
    || (filters?.category && filters.category !== 'all')
    || (filters?.status && filters.status !== 'all')
    || (filters?.priority && filters.priority !== 'all')
    || (filters?.sector && filters.sector !== 'all')
    || (filters?.assignee && filters.assignee !== 'all')
    || Boolean(filters?.supportOnly)
  );
}

function renderTicketDialog({ users = [], clients = [], projects = [], tasks = [] } = {}) {
  const defaultRoute = getDefaultCreateRoute();
  const normalizedUsers = users.map((u) => normalizeUserRecord(u, 'Equipo')).filter((u) => u.id);

  return `
    <dialog id="new-ticket-dialog" closedby="closerequest" aria-labelledby="new-ticket-title" class="manual-dialog w-[min(640px,calc(100vw-28px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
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

        <div class="grid gap-3 sm:grid-cols-3">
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
          <label class="block text-[12px] font-medium">Sector del sistema
            <select id="ticket-route-input" class="form-control mt-1.5 block w-full" name="route_context">
              <option value="">Sin especificar</option>
              ${Object.entries(ERP_SECTORS).map(([route, label]) => `<option value="${safe(route)}" ${defaultRoute === route ? 'selected' : ''}>${safe(label)}</option>`).join('')}
            </select>
          </label>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block text-[12px] font-medium">Responsable asignado
            <select id="ticket-assignee-input" class="form-control mt-1.5 block w-full" name="assignee_id">
              <option value="">Sin asignar</option>
              ${normalizedUsers.map((u) => `<option value="${safe(u.id)}">${safe(u.name)}</option>`).join('')}
            </select>
          </label>
          <fieldset class="space-y-1.5">
            <legend class="text-[12px] font-medium">Participantes (opcional)</legend>
            ${normalizedUsers.length
              ? `<div class="flex flex-wrap gap-2 pt-1">${normalizedUsers.map((u) => `
                  <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-1 text-[12px] hover:bg-[var(--surface-hover)]">
                    <input type="checkbox" name="participant_ids" value="${safe(u.id)}" class="ticket-create-participant-checkbox task-checkbox" />
                    <span>${safe(u.name)}</span>
                  </label>
                `).join('')}</div>`
              : '<p class="pt-1.5 text-[11px] muted">No hay usuarios cargados.</p>'}
          </fieldset>
        </div>

        <fieldset class="space-y-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-3.5">
          <legend class="px-1 text-[11px] font-semibold uppercase tracking-wide muted">Vinculación con cliente / proyecto / tarea (opcional)</legend>
          <div class="grid gap-3 sm:grid-cols-3">
            <label class="block text-[12px] font-medium">Cliente
              <select id="ticket-client-input" class="form-control mt-1 block w-full bg-white text-[12px]" name="client_id">
                ${buildClientOptionsHtml(clients, '')}
              </select>
            </label>
            <label class="block text-[12px] font-medium">Proyecto
              <select id="ticket-project-input" class="form-control mt-1 block w-full bg-white text-[12px]" name="project_id">
                ${buildProjectOptionsHtml(projects, '', '')}
              </select>
            </label>
            <label class="block text-[12px] font-medium">Tarea
              <select id="ticket-task-input" class="form-control mt-1 block w-full bg-white text-[12px]" name="task_id">
                ${buildTaskOptionsHtml(tasks, projects, '', '', '')}
              </select>
            </label>
          </div>
        </fieldset>

        <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-info-fg)]/20 bg-[var(--status-info-bg)]/50 px-3 py-2">
          <label class="inline-flex cursor-pointer items-center gap-2 text-[12px] font-medium text-[var(--status-info-fg)]">
            <input id="ticket-support-requested-input" type="checkbox" name="support_requested" value="true" class="task-checkbox" />
            <span aria-hidden="true" class="material-symbols-outlined !text-[16px]">support_agent</span>
            <span>Solicitar atención de <strong>@Soporte</strong></span>
          </label>
          <span class="text-[11px] muted">También podés mencionar @Soporte en el título o descripción.</span>
        </div>

        <label class="block text-[12px] font-medium">Descripción / detalle
          <textarea id="ticket-description-input" class="form-control mt-1.5 block min-h-24 w-full" name="description" maxlength="4000" placeholder="Contá qué esperabas que pasara, qué ocurrió o qué mejora proponés…"></textarea>
        </label>

        <fieldset id="ticket-bug-fields" class="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-3.5">
          <legend class="px-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--status-danger-fg)]">Detalles técnicos del error (opcional)</legend>
          <label class="block text-[12px] font-medium">Pasos para reproducir
            <textarea id="ticket-bug-steps-input" class="form-control mt-1 block min-h-16 w-full bg-white" name="bug_steps" maxlength="2000" placeholder="1. Ir a Presupuestos…&#10;2. Hacer clic en…"></textarea>
          </label>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="block text-[12px] font-medium">Resultado esperado
              <textarea id="ticket-bug-expected-input" class="form-control mt-1 block min-h-16 w-full bg-white" name="bug_expected" maxlength="1000" placeholder="Qué debía suceder…"></textarea>
            </label>
            <label class="block text-[12px] font-medium">Resultado obtenido
              <textarea id="ticket-bug-actual-input" class="form-control mt-1 block min-h-16 w-full bg-white" name="bug_actual" maxlength="1000" placeholder="Qué sucedió realmente…"></textarea>
            </label>
          </div>
          <label class="block text-[12px] font-medium">Navegador / dispositivo
            <input id="ticket-bug-environment-input" class="form-control mt-1 block w-full bg-white" name="bug_environment" type="text" maxlength="240" placeholder="Ej. Chrome 131 · macOS / Safari iOS" />
          </label>
        </fieldset>

        <div class="space-y-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--vune-warm-white)] p-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="block text-[12px] font-medium">Capturas, imágenes o documentos</span>
              <span class="block text-[11px] muted">PNG, JPG, WebP, PDF, Word, Excel o CSV (máx. 10 MB c/u). También podés pegar una captura con Ctrl/Cmd+V.</span>
            </div>
            <label for="ticket-attachments-input" class="cursor-pointer rounded-full border border-[var(--border-default)] bg-white px-3.5 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)]">+ Elegir archivos</label>
            <input id="ticket-attachments-input" class="sr-only" name="attachments" type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" />
          </div>
          <ul id="ticket-pending-files" class="hidden space-y-1.5 text-[12px]"></ul>
        </div>

        <p id="ticket-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>

        <div class="flex flex-wrap justify-end gap-2 pt-1">
          <button type="button" class="ticket-dialog-close rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px] hover:bg-[var(--surface-hover)]">Cancelar</button>
          <button id="ticket-submit-btn" type="submit" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] font-medium text-[var(--action-primary-fg)] hover:opacity-90">Crear ticket</button>
        </div>
      </form>
    </dialog>
  `;
}

function renderResolutionDialog() {
  return `
    <dialog id="ticket-resolution-dialog" closedby="closerequest" aria-labelledby="ticket-resolution-title" class="manual-dialog w-[min(480px,calc(100vw-28px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
      <form id="ticket-resolution-form" class="space-y-4 p-5 sm:p-6">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-[11px] uppercase tracking-[0.12em] muted">Flujo de estado</p>
            <h2 id="ticket-resolution-title" class="page-title mt-0.5 text-[24px] leading-tight">Resolver ticket</h2>
          </div>
          <button type="button" class="ticket-resolution-cancel grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-[var(--surface-hover)]" aria-label="Cancelar cambio de estado">×</button>
        </div>

        <div id="ticket-close-reason-wrap" class="hidden">
          <label class="block text-[12px] font-medium">Motivo de cierre *
            <select id="ticket-close-reason-input" name="close_reason" class="form-control mt-1.5 block w-full">
              <option value="wont_do">${safe(CLOSE_REASON_META.wont_do)}</option>
              <option value="duplicate">${safe(CLOSE_REASON_META.duplicate)}</option>
              <option value="other">${safe(CLOSE_REASON_META.other)}</option>
            </select>
          </label>
        </div>

        <label class="block text-[12px] font-medium">Explicación de la resolución / cierre *
          <textarea id="ticket-resolution-summary-input" name="resolution_summary" class="form-control mt-1.5 block min-h-24 w-full" maxlength="2000" placeholder="Describí brevemente qué se resolvió o por qué se cierra este ticket…"></textarea>
        </label>

        <p id="ticket-resolution-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>

        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="ticket-resolution-cancel rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px] hover:bg-[var(--surface-hover)]">Cancelar</button>
          <button id="ticket-resolution-submit" type="submit" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] font-medium text-[var(--action-primary-fg)] hover:opacity-90">Confirmar</button>
        </div>
      </form>
    </dialog>
  `;
}

function renderListCard(ticket, { users, clients = [], projects = [], tasks = [], timeFormat, timezone = DEFAULT_TIMEZONE }) {
  const code = getTicketCode(ticket);
  const category = CATEGORY_META[ticket.category] || CATEGORY_META.bug;
  const status = STATUS_META[ticket.status] || STATUS_META.open;
  const priority = PRIORITY_META[ticket.priority] || PRIORITY_META.medium;
  const creator = resolveCreator(ticket, users);
  const assignee = resolveAssignee(ticket, users);
  const sectorLabel = formatSectorLabel(ticket.route_context);
  const entityChips = renderEntityLinkChips(ticket, { clients, projects, tasks });
  const needsSupport = ticketNeedsSupport(ticket);
  const commentsCount = Array.isArray(ticket.comments) ? ticket.comments.length : 0;
  const attachmentsCount = Array.isArray(ticket.attachments) ? ticket.attachments.length : 0;
  const timestamp = ticket.updated_at || ticket.created_at;

  return `
    <article class="ticket-card panel !p-4 sm:!p-5 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--border-strong)]" data-ticket-id="${safe(ticket.id)}">
      <a href="#ticketera/${safe(code)}" class="ticket-card-link group block space-y-2.5 rounded-xl text-left text-inherit no-underline">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="tabular-nums rounded-full border border-[var(--border-default)] bg-[var(--bg-sidebar)] px-2.5 py-0.5 text-[11px] font-semibold">${safe(code)}</span>
          <span class="ticket-badge ${category.className}">
            <span aria-hidden="true" class="material-symbols-outlined !text-[14px]">${category.icon}</span>
            <span>${safe(category.label)}</span>
          </span>
          <span class="ticket-badge ${status.className}">${safe(status.label)}</span>
          <span class="ticket-badge ${priority.className}">${safe(priority.label)}</span>
          ${needsSupport ? renderSupportBadge() : ''}
          ${sectorLabel ? `<span class="rounded-full border border-[var(--border-default)] px-2 py-0.5 text-[11px] muted">${safe(sectorLabel)}</span>` : ''}
          ${entityChips}
        </div>

        <div class="space-y-1">
          <h2 class="text-[15px] font-semibold leading-snug break-words group-hover:underline">${safe(ticket.title)}</h2>
          ${ticket.description ? `<p class="line-clamp-2 text-[13px] leading-relaxed muted break-words">${safe(ticket.description)}</p>` : ''}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-[var(--border-default)] pt-2.5 text-[11px]">
          <div class="flex flex-wrap items-center gap-3 min-w-0">
            <span class="inline-flex items-center gap-1.5 min-w-0" title="Creador: ${safe(creator.name)}">
              ${renderAvatarChip(creator, { sizeClass: 'h-5 w-5 text-[9px]' })}
              <span class="truncate muted">${safe(creator.name)}</span>
            </span>
            <span class="inline-flex items-center gap-1.5 min-w-0" title="Responsable: ${safe(assignee.name)}">
              <span class="muted">→</span>
              ${assignee.unassigned
                ? `<span class="muted">Sin asignar</span>`
                : `${renderAvatarChip(assignee, { sizeClass: 'h-5 w-5 text-[9px]' })}<span class="truncate font-medium">${safe(assignee.name)}</span>`}
            </span>
          </div>

          <div class="flex items-center gap-2.5 shrink-0 muted">
            <span class="tabular-nums inline-flex items-center gap-1" title="Comentarios">
              <span aria-hidden="true" class="material-symbols-outlined !text-[14px]">forum</span>
              <span>${commentsCount}</span>
            </span>
            <span class="tabular-nums inline-flex items-center gap-1" title="Adjuntos">
              <span aria-hidden="true" class="material-symbols-outlined !text-[14px]">attach_file</span>
              <span>${attachmentsCount}</span>
            </span>
            <time class="tabular-nums">${safe(formatDateTime(timestamp, timeFormat, timezone))}</time>
          </div>
        </div>
      </a>
    </article>
  `;
}

function renderAttachmentCard(att, { currentUser, attachmentUrls }) {
  const isImage = isImageAttachment(att);
  const canDelete = Boolean(currentUser && (att.uploaded_by === currentUser.id || currentUser.role === 'admin'));
  const resolvedUrl = isImage ? getResolvedAttachmentUrl(attachmentUrls, att.file_path) : undefined;
  const hasPreview = typeof resolvedUrl === 'string' && resolvedUrl.length > 0;

  if (isImage) {
    return `
      <li class="overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--vune-warm-white)]" data-attachment-id="${safe(att.id)}">
        <div class="relative flex h-36 w-full items-center justify-center overflow-hidden border-b border-[var(--border-default)] bg-white">
          <span aria-hidden="true" class="material-symbols-outlined !text-[28px] text-[var(--text-muted)]">image</span>
          <img
            data-attachment-preview-path="${safe(att.file_path)}"
            alt="${safe(att.file_name)}"
            loading="lazy"
            class="${hasPreview ? 'absolute inset-0 h-full w-full object-cover' : 'hidden absolute inset-0 h-full w-full object-cover'}"
            ${hasPreview ? `src="${safe(resolvedUrl)}"` : ''}
          />
        </div>
        <div class="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
          <button type="button" class="ticket-attachment-open flex min-w-0 flex-1 items-center gap-1.5 text-left hover:underline" data-file-path="${safe(att.file_path)}" data-file-name="${safe(att.file_name)}" title="Abrir ${safe(att.file_name)}">
            <span class="truncate font-medium">${safe(att.file_name)}</span>
            <span class="tabular-nums shrink-0 text-[10px] muted">${safe(formatFileSize(att.file_size))}</span>
          </button>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" class="ticket-attachment-download grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--surface-hover)]" data-file-path="${safe(att.file_path)}" data-file-name="${safe(att.file_name)}" aria-label="Descargar ${safe(att.file_name)}" title="Descargar">
              <span aria-hidden="true" class="material-symbols-outlined !text-[16px]">download</span>
            </button>
            ${canDelete ? `<button type="button" class="ticket-attachment-delete grid h-7 w-7 place-items-center rounded-full text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" data-attachment-id="${safe(att.id)}" data-ticket-id="${safe(att.ticket_id)}" aria-label="Eliminar ${safe(att.file_name)}" title="Eliminar">×</button>` : ''}
          </div>
        </div>
      </li>
    `;
  }

  return `
    <li class="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-2.5 text-[12px]" data-attachment-id="${safe(att.id)}">
      <button type="button" class="ticket-attachment-open flex min-w-0 flex-1 items-center gap-2 text-left hover:underline" data-file-path="${safe(att.file_path)}" data-file-name="${safe(att.file_name)}">
        <span aria-hidden="true" class="material-symbols-outlined !text-[18px] shrink-0 text-[var(--vune-brown)]">description</span>
        <span class="truncate font-medium">${safe(att.file_name)}</span>
        <span class="tabular-nums shrink-0 text-[10px] muted">${safe(formatFileSize(att.file_size))}</span>
      </button>
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" class="ticket-attachment-download grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--surface-hover)]" data-file-path="${safe(att.file_path)}" data-file-name="${safe(att.file_name)}" aria-label="Descargar ${safe(att.file_name)}" title="Descargar">
          <span aria-hidden="true" class="material-symbols-outlined !text-[16px]">download</span>
        </button>
        ${canDelete ? `<button type="button" class="ticket-attachment-delete grid h-7 w-7 place-items-center rounded-full text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" data-attachment-id="${safe(att.id)}" data-ticket-id="${safe(att.ticket_id)}" aria-label="Eliminar ${safe(att.file_name)}" title="Eliminar">×</button>` : ''}
      </div>
    </li>
  `;
}

function formatActivityText(activity, ticket, users = [], { clients = [], projects = [], tasks = [] } = {}) {
  const type = activity?.activity_type || '';
  const payload = activity?.payload_json || {};
  const statusLabel = (key) => STATUS_META[key]?.label || key || '—';
  const priorityLabel = (key) => PRIORITY_META[key]?.label || key || '—';
  const reasonLabel = (key) => CLOSE_REASON_META[key] || key || '';
  const resolveName = (id, fallback) => {
    if (!id) return fallback;
    return resolveUser(id, users, null, { fallbackName: 'Usuario' })?.name || 'Usuario';
  };

  switch (type) {
    case 'created':
      return `creó el ticket <span class="tabular-nums font-medium">${safe(payload.ticket_code || getTicketCode(ticket))}</span>`;
    case 'status_changed':
      return `cambió el estado de <strong>${safe(statusLabel(payload.from))}</strong> a <strong>${safe(statusLabel(payload.to))}</strong>`;
    case 'priority_changed':
      return `cambió la prioridad de <strong>${safe(priorityLabel(payload.from))}</strong> a <strong>${safe(priorityLabel(payload.to))}</strong>`;
    case 'assignee_changed':
      return `cambió el responsable de <strong>${safe(resolveName(payload.from, 'Sin asignar'))}</strong> a <strong>${safe(resolveName(payload.to, 'Sin asignar'))}</strong>`;
    case 'participants_changed': {
      const ids = Array.isArray(payload.participant_ids) ? payload.participant_ids.filter(Boolean) : [];
      if (!ids.length) return 'quitó todos los participantes del ticket';
      const names = ids.map((id) => resolveName(id, 'Usuario')).join(', ');
      return `actualizó los participantes: <strong>${safe(names)}</strong>`;
    }
    case 'attachment_added':
      return `adjuntó <strong>${safe(payload.file_name || 'un archivo')}</strong>`;
    case 'context_changed': {
      const parts = [];
      if (payload.client_id) {
        const client = (Array.isArray(clients) ? clients : []).find((c) => c?.id === payload.client_id);
        parts.push(`Cliente: ${client ? formatClientOptionLabel(client) : 'vinculado'}`);
      }
      if (payload.project_id) {
        const project = (Array.isArray(projects) ? projects : []).find((p) => p?.id === payload.project_id);
        parts.push(`Proyecto: ${project ? formatProjectOptionLabel(project) : 'vinculado'}`);
      }
      if (payload.task_id) {
        const task = (Array.isArray(tasks) ? tasks : []).find((t) => t?.id === payload.task_id);
        parts.push(`Tarea: ${task ? formatTaskOptionLabel(task) : 'vinculada'}`);
      }
      if (!parts.length) return 'quitó la vinculación con cliente, proyecto y tarea';
      return `vinculó el ticket con <strong>${safe(parts.join(' · '))}</strong>`;
    }
    case 'support_requested':
      return 'solicitó atención de <strong>@Soporte</strong>';
    case 'resolved':
      return `marcó el ticket como <strong>Resuelto</strong>${payload.summary ? `: “${safe(payload.summary)}”` : ''}`;
    case 'closed': {
      const reason = payload.reason ? ` (${safe(reasonLabel(payload.reason))})` : '';
      return `cerró el ticket${reason}${payload.summary ? `: “${safe(payload.summary)}”` : ''}`;
    }
    case 'reopened':
      return `reabrió el ticket${payload.to ? ` en estado <strong>${safe(statusLabel(payload.to))}</strong>` : ''}${payload.summary ? `: “${safe(payload.summary)}”` : ''}`;
    case 'legacy_review_note':
      return `<span class="font-medium text-[var(--vune-brown)]">Nota de revisión histórica:</span> ${safe(payload.note || '')}`;
    default:
      return 'registró una actualización en el ticket';
  }
}

function renderActivityItem(activity, ticket, { users, clients = [], projects = [], tasks = [], timeFormat, timezone = DEFAULT_TIMEZONE }) {
  const actor = resolveUser(activity?.actor_id, users, activity?.actor, { fallbackName: 'Equipo' })
    || normalizeUserRecord(null, 'Equipo');
  const descriptionHtml = formatActivityText(activity, ticket, users, { clients, projects, tasks });
  const isLegacyNote = activity?.activity_type === 'legacy_review_note';

  return `
    <li class="flex items-start gap-2.5 rounded-xl border border-dashed border-[var(--border-default)] ${isLegacyNote ? 'bg-[var(--vune-cream)]/70' : 'bg-[var(--vune-warm-white)]/80'} px-3 py-2 text-[12px]" data-activity-type="${safe(activity?.activity_type || '')}">
      ${renderAvatarChip(actor, { sizeClass: 'mt-0.5 h-6 w-6 text-[9px]' })}
      <div class="min-w-0 flex-1 leading-relaxed">
        <span><strong>${safe(actor.name)}</strong> ${descriptionHtml}</span>
        <time class="tabular-nums ml-2 inline-block text-[10px] muted">${safe(formatDateTime(activity?.created_at, timeFormat, timezone))}</time>
      </div>
    </li>
  `;
}

function renderCommentItem(comment, ticket, { users, currentUser, timeFormat, timezone = DEFAULT_TIMEZONE, attachmentUrls }) {
  const author = resolveUser(comment?.created_by, users, comment?.author, { fallbackName: 'Equipo' })
    || normalizeUserRecord(null, 'Equipo');
  const canDelete = Boolean(currentUser && (comment.created_by === currentUser.id || currentUser.role === 'admin'));
  const linkedAttachments = (Array.isArray(ticket.attachments) ? ticket.attachments : [])
    .filter((att) => att.comment_id && att.comment_id === comment.id);
  const replyId = comment?.reply_to_comment_id || null;
  const quotedComment = replyId
    ? (comment.reply_to_comment
      || (Array.isArray(ticket?.comments) ? ticket.comments.find((item) => item?.id === replyId) : null)
      || null)
    : null;
  const quotedAuthor = quotedComment
    ? (resolveUser(quotedComment.created_by, users, quotedComment.author, { fallbackName: 'Equipo' }) || normalizeUserRecord(null, 'Equipo'))
    : null;
  const quoteBlockHtml = replyId
    ? (quotedComment
      ? `<blockquote class="ticket-comment-quote rounded-r-xl border-l-2 border-[var(--vune-cyan)] bg-[var(--vune-warm-white)] px-3 py-2 text-[12px]">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold">${safe(quotedAuthor?.name || 'Equipo')}</span>
            <button type="button" class="ticket-quote-jump text-[11px] font-medium text-[var(--status-info-fg)] hover:underline" data-target-comment-id="${safe(replyId)}">Ir al comentario citado</button>
          </div>
          <p class="mt-0.5 line-clamp-2 text-[12px] muted">${safe(formatQuoteExcerpt(quotedComment.body, 120))}</p>
        </blockquote>`
      : '<blockquote class="ticket-comment-quote rounded-r-xl border-l-2 border-[var(--vune-cyan)] bg-[var(--vune-warm-white)] px-3 py-2 text-[12px] italic muted">Comentario original eliminado</blockquote>')
    : '';
  const excerptForReply = formatQuoteExcerpt(comment.body, 120);

  return `
    <li class="flex items-start gap-3 rounded-2xl border border-[var(--border-default)] bg-white p-3.5" data-comment-id="${safe(comment.id)}">
      ${renderAvatarChip(author, { sizeClass: 'h-7 w-7 text-[10px]' })}
      <div class="min-w-0 flex-1 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-[12px] font-semibold">${safe(author.name)}</strong>
            <time class="tabular-nums text-[10px] muted">${safe(formatDateTime(comment.created_at, timeFormat, timezone))}</time>
          </div>
          <div class="flex items-center gap-3">
            <button type="button" class="ticket-comment-reply text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline" data-comment-id="${safe(comment.id)}" data-comment-author="${safe(author.name)}" data-comment-excerpt="${safe(excerptForReply)}">Citar / Responder</button>
            ${canDelete ? `<button type="button" class="ticket-comment-delete text-[11px] text-[var(--status-danger-fg)] hover:underline" data-comment-id="${safe(comment.id)}" data-ticket-id="${safe(comment.ticket_id)}">Eliminar</button>` : ''}
          </div>
        </div>
        ${quoteBlockHtml}
        <p class="text-[13px] leading-relaxed whitespace-pre-line break-words">${highlightMentions(comment.body, users)}</p>
        ${linkedAttachments.length ? `
          <ul class="grid gap-2 pt-1 sm:grid-cols-2">
            ${linkedAttachments.map((att) => renderAttachmentCard(att, { currentUser, attachmentUrls })).join('')}
          </ul>
        ` : ''}
      </div>
    </li>
  `;
}

function buildUnifiedTimeline(ticket) {
  const comments = Array.isArray(ticket.comments) ? ticket.comments : [];
  const activities = Array.isArray(ticket.activities) ? ticket.activities : [];
  const items = [];

  for (const comment of comments) {
    items.push({ kind: 'comment', created_at: comment.created_at, comment });
  }
  for (const activity of activities) {
    items.push({ kind: 'activity', created_at: activity.created_at, activity });
  }

  const legacyNotes = String(ticket.review_notes || '').trim();
  const hasLegacyActivity = activities.some((act) => act.activity_type === 'legacy_review_note');
  if (legacyNotes && !hasLegacyActivity) {
    items.push({
      kind: 'activity',
      created_at: ticket.reviewed_at || ticket.updated_at || ticket.created_at,
      activity: {
        id: 'legacy-review-note',
        ticket_id: ticket.id,
        actor_id: ticket.reviewed_by || ticket.created_by,
        actor: ticket.reviewer || ticket.creator,
        activity_type: 'legacy_review_note',
        payload_json: { note: legacyNotes },
        created_at: ticket.reviewed_at || ticket.updated_at || ticket.created_at,
      },
    });
  }

  return items.sort((a, b) => (new Date(a.created_at).getTime() || 0) - (new Date(b.created_at).getTime() || 0));
}

function renderBugDetailsSection(ticket) {
  if (ticket.category !== 'bug') return '';
  const fields = [
    ['Pasos para reproducir', ticket.bug_steps],
    ['Resultado esperado', ticket.bug_expected],
    ['Resultado obtenido', ticket.bug_actual],
    ['Navegador / dispositivo', ticket.bug_environment],
  ].filter(([, value]) => String(value || '').trim() !== '');

  return `
    <section class="panel !p-5 space-y-3" aria-label="Detalles técnicos del error">
      <div class="flex items-center gap-2">
        <span aria-hidden="true" class="material-symbols-outlined !text-[18px] text-[var(--status-danger-fg)]">bug_report</span>
        <h2 class="text-[13px] font-semibold uppercase tracking-wide muted">Detalles técnicos del error</h2>
      </div>
      ${fields.length
        ? `<dl class="grid gap-3 sm:grid-cols-2">
            ${fields.map(([label, value]) => `
              <div class="rounded-xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-3">
                <dt class="text-[11px] font-semibold muted">${safe(label)}</dt>
                <dd class="mt-1 text-[13px] leading-relaxed whitespace-pre-line break-words">${safe(value)}</dd>
              </div>
            `).join('')}
          </dl>`
        : '<p class="text-[13px] muted">Sin detalles técnicos registrados.</p>'}
    </section>
  `;
}

function renderResolutionBanner(ticket, timeFormat, timezone = DEFAULT_TIMEZONE) {
  if (ticket.status !== 'resolved' && ticket.status !== 'closed') return '';
  const isClosed = ticket.status === 'closed';
  const reasonLabel = ticket.close_reason ? CLOSE_REASON_META[ticket.close_reason] || ticket.close_reason : '';
  const timestamp = isClosed ? (ticket.closed_at || ticket.updated_at) : (ticket.resolved_at || ticket.updated_at);

  return `
    <section class="rounded-2xl border ${isClosed ? 'border-[var(--border-default)] bg-[var(--vune-warm-white)]' : 'border-[var(--vune-green)]/40 bg-[var(--status-ok-bg)]'} p-4 space-y-1.5" aria-label="Resumen de cierre">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span aria-hidden="true" class="material-symbols-outlined !text-[18px] ${isClosed ? 'muted' : 'text-[var(--status-ok-fg)]'}">${isClosed ? 'archive' : 'check_circle'}</span>
          <strong class="text-[13px] font-semibold">${isClosed ? 'Ticket cerrado' : 'Ticket resuelto'}</strong>
          ${isClosed && reasonLabel ? `<span class="rounded-full border border-[var(--border-default)] bg-white px-2.5 py-0.5 text-[11px] font-medium">${safe(reasonLabel)}</span>` : ''}
        </div>
        ${timestamp ? `<time class="tabular-nums text-[11px] muted">${safe(formatDateTime(timestamp, timeFormat, timezone))}</time>` : ''}
      </div>
      ${ticket.resolution_summary ? `<p class="text-[13px] leading-relaxed whitespace-pre-line break-words">${safe(ticket.resolution_summary)}</p>` : ''}
    </section>
  `;
}

function renderDetailHeaderBadges(ticket, { clients = [], projects = [], tasks = [] } = {}) {
  const code = getTicketCode(ticket);
  const category = CATEGORY_META[ticket.category] || CATEGORY_META.bug;
  const status = STATUS_META[ticket.status] || STATUS_META.open;
  const priority = PRIORITY_META[ticket.priority] || PRIORITY_META.medium;
  const needsSupport = ticketNeedsSupport(ticket);
  const entityChips = renderEntityLinkChips(ticket, { clients, projects, tasks });

  return `
    <a href="#ticketera" class="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-white px-3 py-1 text-[12px] font-medium hover:bg-[var(--surface-hover)]">← Volver al listado</a>
    <span class="tabular-nums rounded-full border border-[var(--border-default)] bg-white px-3 py-1 text-[12px] font-semibold">${safe(code)}</span>
    <span class="ticket-badge ${status.className}">${safe(status.label)}</span>
    <span class="ticket-badge ${category.className}">
      <span aria-hidden="true" class="material-symbols-outlined !text-[14px]">${category.icon}</span>
      <span>${safe(category.label)}</span>
    </span>
    <span class="ticket-badge ${priority.className}">Prioridad ${safe(priority.label)}</span>
    ${needsSupport ? renderSupportBadge() : ''}
    ${entityChips}
  `;
}

function renderAttachmentsContent(ticket, { currentUser, attachmentUrls }) {
  const code = getTicketCode(ticket);
  const attachments = Array.isArray(ticket.attachments) ? ticket.attachments : [];
  return `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-[12px] font-semibold uppercase tracking-wide muted">Adjuntos (${attachments.length})</h2>
        <p class="text-[11px] muted">Podés sumar archivos o pegar una captura con Ctrl/Cmd+V.</p>
      </div>
      <label class="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3.5 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)]">
        <span aria-hidden="true" class="material-symbols-outlined !text-[15px]">attach_file</span>
        <span>Adjuntar archivo</span>
        <input type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" class="ticket-detail-file-input sr-only" data-ticket-id="${safe(ticket.id)}" aria-label="Adjuntar archivo a ${safe(code)}" />
      </label>
    </div>
    ${attachments.length
      ? `<ul class="grid gap-3 sm:grid-cols-2">${attachments.map((att) => renderAttachmentCard(att, { currentUser, attachmentUrls })).join('')}</ul>`
      : '<p class="text-[12px] muted">No hay capturas ni archivos adjuntos todavía.</p>'}
  `;
}

function renderTimelineSectionContent(ticket, { users = [], clients = [], projects = [], tasks = [], currentUser = null, timeFormat = '24h', timezone = DEFAULT_TIMEZONE, attachmentUrls = {} } = {}) {
  const comments = Array.isArray(ticket.comments) ? ticket.comments : [];
  const timeline = buildUnifiedTimeline(ticket);
  return `
    <div class="flex items-center justify-between gap-2">
      <h2 class="text-[12px] font-semibold uppercase tracking-wide muted">Conversación (${comments.length}) · Actividad (${timeline.length})</h2>
    </div>
    ${timeline.length
      ? `<ul class="space-y-2.5">${timeline.map((item) => (item.kind === 'comment'
          ? renderCommentItem(item.comment, ticket, { users, currentUser, timeFormat, timezone, attachmentUrls })
          : renderActivityItem(item.activity, ticket, { users, clients, projects, tasks, timeFormat, timezone }))).join('')}</ul>`
      : '<p class="text-[12px] muted">Todavía no hay comentarios ni actividad registrada en este ticket.</p>'}
  `;
}

function renderDetailView({ ticket, selectedTicketCode, users = [], clients = [], projects = [], tasks = [], currentUser = null, attachmentUrls = {}, timezone = DEFAULT_TIMEZONE }) {
  if (!ticket) {
    return `
      <section class="space-y-5">
        <header class="space-y-2">
          <p class="text-[11px] uppercase tracking-[0.12em] muted">Ticketera interna</p>
          <div>
            <a href="#ticketera" class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-white px-3.5 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)]">← Volver al listado</a>
          </div>
          <h1 class="page-title text-[32px] leading-tight">Ticket no encontrado</h1>
        </header>
        <div class="panel py-10 text-center space-y-3">
          <span aria-hidden="true" class="material-symbols-outlined !text-[32px] muted">search_off</span>
          <p class="text-[13px] muted">No encontramos el ticket <strong class="tabular-nums">${safe(selectedTicketCode)}</strong> o fue eliminado.</p>
          <a href="#ticketera" class="inline-flex rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]">← Volver al listado</a>
        </div>
      </section>
    `;
  }

  const code = getTicketCode(ticket);
  const creator = resolveCreator(ticket, users);
  const timeFormat = currentUser?.time_format === '12h' ? '12h' : '24h';
  const resolvedTimezone = getTicketTimezone(currentUser, timezone);
  const canDelete = Boolean(currentUser && (ticket.created_by === currentUser.id || currentUser.role === 'admin'));
  const normalizedUsers = users.map((u) => normalizeUserRecord(u, 'Equipo')).filter((u) => u.id);
  const participantIds = getParticipantIds(ticket);
  const customSector = ticket.route_context && !ERP_SECTORS[ticket.route_context] ? String(ticket.route_context).trim() : '';
  const isResolvedOrClosed = ticket.status === 'resolved' || ticket.status === 'closed';
  const linkedClientId = ticket.client_id || ticket.client?.id || '';
  const linkedProjectId = ticket.project_id || ticket.project?.id || '';
  const linkedTaskId = ticket.task_id || ticket.task?.id || '';

  return `
    <section class="ticket-detail-view space-y-5" data-ticket-id="${safe(ticket.id)}" data-ticket-code="${safe(code)}">
      <header class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="space-y-1.5">
            <p class="text-[11px] uppercase tracking-[0.12em] muted">Ticketera interna</p>
            <div id="ticket-detail-header-badges" class="flex flex-wrap items-center gap-2">
              ${renderDetailHeaderBadges(ticket, { clients, projects, tasks })}
            </div>
          </div>
          ${canDelete ? `<button type="button" class="ticket-delete-trigger rounded-full border border-[var(--border-default)] bg-white px-3.5 py-2 text-[12px] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" data-ticket-id="${safe(ticket.id)}" aria-label="Eliminar ${safe(code)}">Eliminar ticket</button>` : ''}
        </div>
        <h1 id="ticket-detail-title" class="page-title text-[30px] sm:text-[34px] leading-tight break-words">${safe(ticket.title)}</h1>
      </header>

      ${canDelete ? `
        <div class="ticket-delete-confirm hidden flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-danger-fg)]/25 bg-[var(--status-danger-bg)] px-4 py-3 text-[12px]" data-ticket-id="${safe(ticket.id)}" role="alert">
          <span class="font-medium text-[var(--status-danger-fg)]">¿Confirmás eliminar el ticket ${safe(code)}? Esta acción no se puede deshacer.</span>
          <div class="flex items-center gap-2">
            <button type="button" class="ticket-delete-cancel rounded-full border border-[var(--border-default)] bg-white px-3.5 py-1 text-[11px] font-medium" data-ticket-id="${safe(ticket.id)}">Cancelar</button>
            <button type="button" class="ticket-delete-confirm-btn rounded-full bg-[var(--status-danger-fg)] px-4 py-1 text-[11px] font-medium text-white" data-ticket-id="${safe(ticket.id)}">Sí, eliminar</button>
          </div>
        </div>
      ` : ''}

      <p id="ticket-list-error" class="hidden rounded-xl border border-[var(--status-danger-fg)]/30 bg-[var(--status-danger-bg)] px-4 py-3 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>

      <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div class="min-w-0 space-y-5">
          <div id="ticket-resolution-section">
            ${renderResolutionBanner(ticket, timeFormat, resolvedTimezone)}
          </div>

          <section class="panel !p-5 space-y-2.5" aria-label="Descripción del ticket">
            <h2 class="text-[12px] font-semibold uppercase tracking-wide muted">Descripción</h2>
            ${ticket.description
              ? `<p class="text-[14px] leading-relaxed whitespace-pre-line break-words">${safe(ticket.description)}</p>`
              : '<p class="text-[13px] muted">Sin descripción registrada.</p>'}
          </section>

          ${renderBugDetailsSection(ticket)}

          <section id="ticket-attachments-section" class="panel !p-5 space-y-3" aria-label="Adjuntos de ${safe(code)}">
            ${renderAttachmentsContent(ticket, { currentUser, attachmentUrls })}
          </section>

          <section class="panel !p-5 space-y-4" aria-label="Actividad y conversación de ${safe(code)}">
            <div id="ticket-timeline-section" class="space-y-4">
              ${renderTimelineSectionContent(ticket, { users, clients, projects, tasks, currentUser, timeFormat, timezone: resolvedTimezone, attachmentUrls })}
            </div>

            <form class="ticket-comment-form space-y-2.5 border-t border-[var(--border-default)] pt-4" data-ticket-id="${safe(ticket.id)}">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <label class="text-[12px] font-medium" for="ticket-comment-input-${safe(ticket.id)}">Agregar comentario</label>
                <div class="flex flex-wrap items-center gap-1.5" aria-label="Mencionar integrante">
                  <span class="text-[11px] muted">Mencionar:</span>
                  <button type="button" class="ticket-mention-chip inline-flex items-center gap-1 rounded-full border border-[var(--status-info-fg)]/30 bg-[var(--status-info-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-info-fg)] hover:opacity-90" data-mention-token="${safe(SUPPORT_MENTION_IDENTITY.token)}" title="${safe(SUPPORT_MENTION_IDENTITY.name)}">
                    <span aria-hidden="true" class="material-symbols-outlined !text-[13px]">support_agent</span>
                    <span>@${safe(SUPPORT_MENTION_IDENTITY.token)}</span>
                  </button>
                  ${normalizedUsers.map((u) => `
                    <button type="button" class="ticket-mention-chip rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-2.5 py-0.5 text-[11px] font-medium hover:bg-[var(--surface-hover)]" data-mention-token="${safe(u.firstWord)}">@${safe(u.firstWord)}</button>
                  `).join('')}
                </div>
              </div>

              <div id="ticket-reply-preview" class="hidden flex items-start justify-between gap-3 rounded-xl border border-[var(--border-default)] border-l-2 border-l-[var(--vune-cyan)] bg-[var(--vune-warm-white)] px-3 py-2 text-[12px]" aria-live="polite">
                <div class="min-w-0 flex-1 space-y-0.5">
                  <p class="text-[11px] font-semibold">Respondiendo a <span id="ticket-reply-author"></span></p>
                  <p id="ticket-reply-excerpt" class="truncate text-[11px] muted"></p>
                </div>
                <button id="ticket-reply-cancel" type="button" class="shrink-0 rounded-full border border-[var(--border-default)] bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--surface-hover)]">Cancelar cita</button>
              </div>

              <div class="relative">
                <textarea id="ticket-comment-input-${safe(ticket.id)}" name="body" rows="3" maxlength="2000" class="ticket-comment-textarea form-control block w-full bg-white text-[13px]" placeholder="Escribí un comentario, mencioná con @Soporte o @Nombre, o pegá una captura con Ctrl/Cmd+V…"></textarea>
                <div class="ticket-mention-autocomplete hidden absolute left-0 right-0 z-20 mt-1 max-h-40 overflow-y-auto rounded-xl border border-[var(--border-default)] bg-white p-1 shadow-md" role="listbox" aria-label="Sugerencias de mención"></div>
              </div>

              <ul class="ticket-comment-pending-files hidden space-y-1.5 text-[12px]"></ul>

              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <label class="cursor-pointer inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)]">
                    <span aria-hidden="true" class="material-symbols-outlined !text-[15px]">add_photo_alternate</span>
                    <span>Adjuntar al comentario</span>
                    <input type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" class="ticket-comment-file-input sr-only" />
                  </label>
                  <span class="ticket-comment-error text-[11px] text-[var(--status-danger-fg)]" role="alert"></span>
                </div>
                <button type="submit" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-1.5 text-[12px] font-medium text-[var(--action-primary-fg)] hover:opacity-90">Comentar</button>
              </div>
            </form>
          </section>
        </div>

        <aside class="panel !p-5 space-y-4 lg:sticky lg:top-20" aria-label="Información del ticket">
          <div class="space-y-2.5">
            <label class="block text-[11px] font-semibold uppercase tracking-wide muted">Estado
              <select class="ticket-detail-status-select form-control mt-1.5 block w-full text-[13px]" data-ticket-id="${safe(ticket.id)}" data-current-status="${safe(ticket.status)}" aria-label="Estado de ${safe(code)}">
                ${Object.entries(STATUS_META).map(([key, meta]) => `<option value="${key}" ${ticket.status === key ? 'selected' : ''}>${safe(meta.label)}</option>`).join('')}
              </select>
            </label>
            ${isResolvedOrClosed ? `
              <button type="button" class="ticket-reopen-btn w-full rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3.5 py-2 text-[12px] font-medium hover:bg-[var(--surface-hover)]" data-ticket-id="${safe(ticket.id)}">Reabrir ticket</button>
            ` : ''}
            ${ticket.support_requested ? `
              <button type="button" class="ticket-support-clear-btn inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[var(--status-info-fg)]/30 bg-[var(--status-info-bg)] px-3.5 py-2 text-[12px] font-medium text-[var(--status-info-fg)] hover:opacity-90" data-ticket-id="${safe(ticket.id)}">
                <span aria-hidden="true" class="material-symbols-outlined !text-[15px]">support_agent</span>
                <span>Marcar @Soporte atendido</span>
              </button>
            ` : ''}
          </div>

          <div class="grid gap-3 border-t border-[var(--border-default)] pt-4">
            <label class="block text-[11px] font-semibold uppercase tracking-wide muted">Prioridad
              <select class="ticket-detail-priority-select form-control mt-1.5 block w-full text-[13px]" data-ticket-id="${safe(ticket.id)}">
                ${Object.entries(PRIORITY_META).map(([key, meta]) => `<option value="${key}" ${ticket.priority === key ? 'selected' : ''}>${safe(meta.label)}</option>`).join('')}
              </select>
            </label>

            <label class="block text-[11px] font-semibold uppercase tracking-wide muted">Categoría
              <select class="ticket-detail-category-select form-control mt-1.5 block w-full text-[13px]" data-ticket-id="${safe(ticket.id)}">
                ${Object.entries(CATEGORY_META).map(([key, meta]) => `<option value="${key}" ${ticket.category === key ? 'selected' : ''}>${safe(meta.label)}</option>`).join('')}
              </select>
            </label>

            <label class="block text-[11px] font-semibold uppercase tracking-wide muted">Sector del sistema
              <select class="ticket-detail-sector-select form-control mt-1.5 block w-full text-[13px]" data-ticket-id="${safe(ticket.id)}">
                <option value="" ${!ticket.route_context ? 'selected' : ''}>Sin especificar</option>
                ${Object.entries(ERP_SECTORS).map(([route, label]) => `<option value="${safe(route)}" ${ticket.route_context === route ? 'selected' : ''}>${safe(label)}</option>`).join('')}
                ${customSector ? `<option value="${safe(customSector)}" selected>${safe(customSector)}</option>` : ''}
              </select>
            </label>

            <label class="block text-[11px] font-semibold uppercase tracking-wide muted">Responsable asignado
              <select class="ticket-detail-assignee-select form-control mt-1.5 block w-full text-[13px]" data-ticket-id="${safe(ticket.id)}">
                <option value="" ${!ticket.assignee_id ? 'selected' : ''}>Sin asignar</option>
                ${normalizedUsers.map((u) => `<option value="${safe(u.id)}" ${ticket.assignee_id === u.id ? 'selected' : ''}>${safe(u.name)}</option>`).join('')}
              </select>
            </label>
          </div>

          <fieldset class="space-y-2.5 border-t border-[var(--border-default)] pt-4">
            <legend class="text-[11px] font-semibold uppercase tracking-wide muted">Vinculación con cliente / proyecto / tarea (opcional)</legend>
            <label class="block text-[11px] font-medium muted">Cliente
              <select class="ticket-detail-client-select form-control mt-1 block w-full text-[12px]" data-ticket-id="${safe(ticket.id)}">
                ${buildClientOptionsHtml(clients, linkedClientId)}
              </select>
            </label>
            <label class="block text-[11px] font-medium muted">Proyecto
              <select class="ticket-detail-project-select form-control mt-1 block w-full text-[12px]" data-ticket-id="${safe(ticket.id)}">
                ${buildProjectOptionsHtml(projects, linkedClientId, linkedProjectId)}
              </select>
            </label>
            <label class="block text-[11px] font-medium muted">Tarea
              <select class="ticket-detail-task-select form-control mt-1 block w-full text-[12px]" data-ticket-id="${safe(ticket.id)}">
                ${buildTaskOptionsHtml(tasks, projects, linkedClientId, linkedProjectId, linkedTaskId)}
              </select>
            </label>
          </fieldset>

          <fieldset class="space-y-2 border-t border-[var(--border-default)] pt-4">
            <legend class="text-[11px] font-semibold uppercase tracking-wide muted">Participantes</legend>
            ${normalizedUsers.length
              ? `<div class="space-y-1.5">${normalizedUsers.map((u) => `
                  <label class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[12px] hover:bg-[var(--surface-hover)]">
                    <input type="checkbox" class="ticket-detail-participant-checkbox task-checkbox" data-ticket-id="${safe(ticket.id)}" value="${safe(u.id)}" ${participantIds.includes(u.id) ? 'checked' : ''} />
                    ${renderAvatarChip(u, { sizeClass: 'h-5 w-5 text-[9px]' })}
                    <span class="truncate">${safe(u.name)}</span>
                  </label>
                `).join('')}</div>`
              : '<p class="text-[12px] muted">No hay usuarios cargados.</p>'}
          </fieldset>

          <dl id="ticket-aside-meta" class="space-y-2 border-t border-[var(--border-default)] pt-4 text-[12px]">
            <div class="flex items-center justify-between gap-2">
              <dt class="muted">Creador</dt>
              <dd class="flex items-center gap-1.5 font-medium">
                ${renderAvatarChip(creator, { sizeClass: 'h-5 w-5 text-[9px]' })}
                <span>${safe(creator.name)}</span>
              </dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="muted">Creado</dt>
              <dd class="tabular-nums">${safe(formatDateTime(ticket.created_at, timeFormat, resolvedTimezone))}</dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="muted">Actualizado</dt>
              <dd id="ticket-aside-updated-at" class="tabular-nums">${safe(formatDateTime(ticket.updated_at || ticket.created_at, timeFormat, resolvedTimezone))}</dd>
            </div>
            ${ticket.resolved_at ? `
              <div class="flex items-center justify-between gap-2">
                <dt class="muted">Resuelto</dt>
                <dd class="tabular-nums">${safe(formatDateTime(ticket.resolved_at, timeFormat, resolvedTimezone))}</dd>
              </div>
            ` : ''}
            ${ticket.closed_at ? `
              <div class="flex items-center justify-between gap-2">
                <dt class="muted">Cerrado</dt>
                <dd class="tabular-nums">${safe(formatDateTime(ticket.closed_at, timeFormat, resolvedTimezone))}</dd>
              </div>
            ` : ''}
          </dl>

          <p id="ticket-aside-feedback" class="min-h-4 text-[11px]" role="status" aria-live="polite"></p>
        </aside>
      </div>
      ${renderResolutionDialog()}
    </section>
  `;
}

export function renderTiquetera({
  tickets = [],
  users = [],
  clients = [],
  projects = [],
  tasks = [],
  currentUser = null,
  filters = {},
  selectedTicketCode = null,
  attachmentUrls = {},
  timezone = DEFAULT_TIMEZONE,
} = {}) {
  const resolvedTimezone = getTicketTimezone(currentUser, timezone);
  if (selectedTicketCode) {
    const normalizedCode = String(selectedTicketCode).trim().toUpperCase();
    const matched = tickets.find((item) => getTicketCode(item).toUpperCase() === normalizedCode) || null;
    return renderDetailView({
      ticket: matched,
      selectedTicketCode: normalizedCode,
      users,
      clients,
      projects,
      tasks,
      currentUser,
      attachmentUrls,
      timezone: resolvedTimezone,
    });
  }

  const activeFilters = {
    search: filters?.search || '',
    category: filters?.category || 'all',
    status: filters?.status || 'all',
    priority: filters?.priority || 'all',
    sector: filters?.sector || 'all',
    assignee: filters?.assignee || 'all',
    supportOnly: Boolean(filters?.supportOnly),
  };
  const filteredTickets = filterTickets(tickets, activeFilters);
  const activeCount = tickets.filter((ticket) => OPEN_STATUSES.includes(ticket.status)).length;
  const completedCount = tickets.filter((ticket) => ticket.status === 'resolved' || ticket.status === 'closed').length;
  const timeFormat = currentUser?.time_format === '12h' ? '12h' : '24h';
  const sectorOptions = collectSectorOptions(tickets);
  const normalizedUsers = users.map((u) => normalizeUserRecord(u, 'Equipo')).filter((u) => u.id);
  const filtersActive = hasActiveFilters(activeFilters);

  const emptyMessage = tickets.length
    ? 'No hay tickets que coincidan con los filtros seleccionados.'
    : 'Todavía no hay tickets cargados. Creá el primero para registrar errores, ideas u omisiones.';

  return `
    <section class="space-y-5">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="mb-1 text-[11px] uppercase tracking-[0.12em] muted">Equipo · Feedback interno</p>
          <h1 class="page-title text-[32px] sm:text-[36px] leading-tight">Ticketera interna</h1>
          <p class="mt-1 text-[13px] muted">Registro y seguimiento interno de errores, ideas, sugerencias y omisiones del ERP.</p>
        </div>
        <button id="open-new-ticket-modal" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)] hover:opacity-90">+ Nuevo ticket</button>
      </header>

      <section aria-label="Resumen de tickets" class="grid gap-3 sm:grid-cols-3">
        <article class="panel !p-4">
          <p class="text-[11px] muted">Total registrados</p>
          <p class="tabular-nums mt-1.5 text-[24px] font-semibold">${tickets.length}</p>
        </article>
        <article class="panel !p-4">
          <p class="text-[11px] muted">Activos</p>
          <p class="tabular-nums mt-1.5 text-[24px] font-semibold">${activeCount}</p>
        </article>
        <article class="panel !p-4">
          <p class="text-[11px] muted">Resueltos / cerrados</p>
          <p class="tabular-nums mt-1.5 text-[24px] font-semibold">${completedCount}</p>
        </article>
      </section>

      <section class="panel !p-4 space-y-3" aria-label="Filtros de ticketera">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="relative flex-1">
            <label class="sr-only" for="ticket-search-input">Buscar por código o título</label>
            <input id="ticket-search-input" type="search" class="form-control w-full text-[13px]" value="${safe(activeFilters.search)}" placeholder="Buscar por código (TIQ-...) o título…" />
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <label class="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3.5 py-2 text-[12px] font-medium hover:bg-[var(--surface-hover)]">
              <input id="ticket-filter-support" type="checkbox" class="task-checkbox" ${activeFilters.supportOnly ? 'checked' : ''} />
              <span aria-hidden="true" class="material-symbols-outlined !text-[15px] text-[var(--status-info-fg)]">support_agent</span>
              <span>Solo @Soporte</span>
            </label>
            ${filtersActive ? `<button id="ticket-filters-reset" type="button" class="shrink-0 rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3.5 py-2 text-[12px] font-medium hover:bg-[var(--surface-hover)]">Limpiar filtros</button>` : ''}
          </div>
        </div>
        <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <label class="block text-[11px] font-medium muted">Categoría
            <select id="ticket-filter-category" class="form-control mt-1 block w-full !min-h-9 !py-1.5 text-[12px]">
              <option value="all" ${activeFilters.category === 'all' ? 'selected' : ''}>Todas</option>
              ${Object.entries(CATEGORY_META).map(([key, meta]) => `<option value="${key}" ${activeFilters.category === key ? 'selected' : ''}>${safe(meta.label)}</option>`).join('')}
            </select>
          </label>
          <label class="block text-[11px] font-medium muted">Estado
            <select id="ticket-filter-status" class="form-control mt-1 block w-full !min-h-9 !py-1.5 text-[12px]">
              <option value="all" ${activeFilters.status === 'all' ? 'selected' : ''}>Todos</option>
              ${Object.entries(STATUS_META).map(([key, meta]) => `<option value="${key}" ${activeFilters.status === key ? 'selected' : ''}>${safe(meta.label)}</option>`).join('')}
            </select>
          </label>
          <label class="block text-[11px] font-medium muted">Prioridad
            <select id="ticket-filter-priority" class="form-control mt-1 block w-full !min-h-9 !py-1.5 text-[12px]">
              <option value="all" ${activeFilters.priority === 'all' ? 'selected' : ''}>Todas</option>
              ${Object.entries(PRIORITY_META).map(([key, meta]) => `<option value="${key}" ${activeFilters.priority === key ? 'selected' : ''}>${safe(meta.label)}</option>`).join('')}
            </select>
          </label>
          <label class="block text-[11px] font-medium muted">Sector
            <select id="ticket-filter-sector" class="form-control mt-1 block w-full !min-h-9 !py-1.5 text-[12px]">
              <option value="all" ${activeFilters.sector === 'all' ? 'selected' : ''}>Todos</option>
              ${sectorOptions.map(([route, label]) => `<option value="${safe(route)}" ${activeFilters.sector === route ? 'selected' : ''}>${safe(label)}</option>`).join('')}
            </select>
          </label>
          <label class="block text-[11px] font-medium muted">Responsable
            <select id="ticket-filter-assignee" class="form-control mt-1 block w-full !min-h-9 !py-1.5 text-[12px]">
              <option value="all" ${activeFilters.assignee === 'all' ? 'selected' : ''}>Todos</option>
              <option value="unassigned" ${activeFilters.assignee === 'unassigned' ? 'selected' : ''}>Sin asignar</option>
              ${normalizedUsers.map((u) => `<option value="${safe(u.id)}" ${activeFilters.assignee === u.id ? 'selected' : ''}>${safe(u.name)}</option>`).join('')}
            </select>
          </label>
        </div>
      </section>

      <p id="ticket-list-error" class="hidden rounded-xl border border-[var(--status-danger-fg)]/30 bg-[var(--status-danger-bg)] px-4 py-3 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>

      <section aria-label="Listado de tickets">
        ${filteredTickets.length
          ? `<div class="grid gap-4 md:grid-cols-2">${filteredTickets.map((ticket) => renderListCard(ticket, { users, clients, projects, tasks, timeFormat, timezone: resolvedTimezone })).join('')}</div>`
          : `<div class="panel py-12 text-center space-y-3">
              <span aria-hidden="true" class="material-symbols-outlined text-[32px] muted">confirmation_number</span>
              <p class="text-[13px] muted">${safe(emptyMessage)}</p>
              ${!tickets.length ? '<button type="button" id="empty-new-ticket-btn" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]">+ Crear primer ticket</button>' : ''}
            </div>`}
      </section>
      ${renderTicketDialog({ users, clients, projects, tasks })}
    </section>
  `;
}

function openNativeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function closeNativeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

let activeDetailBindings = null;

function bindAttachmentInteractions(scope, getState) {
  if (!scope) return;
  scope.querySelectorAll('.ticket-attachment-open').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const filePath = btn.dataset.filePath;
      if (!filePath) return;
      const state = getState();
      state.showError('');
      try {
        await state.onOpenAttachment(filePath);
      } catch (error) {
        state.showError(localizeError(error, 'No se pudo abrir el archivo adjunto.'));
      }
    });
  });

  scope.querySelectorAll('.ticket-attachment-download').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const filePath = btn.dataset.filePath;
      const fileName = btn.dataset.fileName || 'archivo';
      if (!filePath) return;
      const state = getState();
      state.showError('');
      try {
        await state.onDownloadAttachment(filePath, fileName);
      } catch (error) {
        state.showError(localizeError(error, 'No se pudo descargar el archivo adjunto.'));
      }
    });
  });

  scope.querySelectorAll('.ticket-attachment-delete').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const attachmentId = btn.dataset.attachmentId;
      const ticketId = btn.dataset.ticketId;
      const state = getState();
      const ticket = state.getTickets().find((item) => item.id === ticketId);
      const attachment = ticket?.attachments?.find((att) => att.id === attachmentId);
      if (!attachment) return;
      btn.disabled = true;
      state.showError('');
      try {
        await state.onDeleteAttachment(attachment);
      } catch (error) {
        state.showError(localizeError(error, 'No se pudo quitar el adjunto.'));
        btn.disabled = false;
      }
    });
  });
}

function bindTimelineInteractions(scope, getState) {
  if (!scope) return;
  scope.querySelectorAll('.ticket-comment-reply').forEach((btn) => {
    btn.addEventListener('click', () => {
      const state = getState();
      state.setReplyQuote({
        commentId: btn.dataset.commentId || null,
        author: btn.dataset.commentAuthor || 'Equipo',
        excerpt: btn.dataset.commentExcerpt || '',
      });
    });
  });

  scope.querySelectorAll('.ticket-quote-jump').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.targetCommentId;
      if (!targetId) return;
      const targetEl = document.querySelector(`[data-comment-id="${targetId}"]`);
      targetEl?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      targetEl?.focus?.();
    });
  });

  scope.querySelectorAll('.ticket-comment-delete').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const commentId = btn.dataset.commentId;
      const ticketId = btn.dataset.ticketId;
      const state = getState();
      btn.disabled = true;
      state.showError('');
      try {
        await state.onDeleteComment(commentId, ticketId);
      } catch (error) {
        state.showError(localizeError(error, 'No se pudo eliminar el comentario.'));
        btn.disabled = false;
      }
    });
  });

  bindAttachmentInteractions(scope, getState);
}

function bindDetailFileInputs(scope, getState) {
  if (!scope) return;
  scope.querySelectorAll('.ticket-detail-file-input').forEach((input) => {
    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      const ticketId = input.dataset.ticketId;
      input.value = '';
      if (!files.length || !ticketId) return;
      const state = getState();
      state.showError('');
      try {
        await state.onUploadAttachments(ticketId, files);
      } catch (error) {
        state.showError(localizeError(error, 'No se pudieron subir los adjuntos.'));
      }
    });
  });
}

function bindCascadeSelectors({
  clientSelect,
  projectSelect,
  taskSelect,
  clients = [],
  projects = [],
  tasks = [],
  onChangeCommit = null,
}) {
  if (!clientSelect && !projectSelect && !taskSelect) {
    return { reset: () => {} };
  }
  const activeProjects = getActiveProjectsPool(projects);
  const selectableTasks = getSelectableTasksPool(tasks);

  const syncOptions = (clientId, projectId, taskId) => {
    if (clientSelect) {
      clientSelect.innerHTML = buildClientOptionsHtml(clients, clientId);
      clientSelect.value = clientId;
    }
    if (projectSelect) {
      projectSelect.innerHTML = buildProjectOptionsHtml(activeProjects, clientId, projectId);
      const hasProj = activeProjects.some((p) => p.id === projectId && (!clientId || getProjectClientId(p) === clientId));
      projectSelect.value = hasProj ? projectId : '';
    }
    const effectiveProjectId = projectSelect ? projectSelect.value : projectId;
    if (taskSelect) {
      taskSelect.innerHTML = buildTaskOptionsHtml(selectableTasks, activeProjects, clientId, effectiveProjectId, taskId);
      const hasTask = selectableTasks.some((t) => {
        if (t.id !== taskId) return false;
        const tProj = getTaskProjectId(t);
        if (effectiveProjectId) return tProj === effectiveProjectId;
        if (clientId) {
          const proj = activeProjects.find((p) => p.id === tProj);
          return proj && getProjectClientId(proj) === clientId;
        }
        return true;
      });
      taskSelect.value = hasTask ? taskId : '';
    }
  };

  let committed = {
    client_id: clientSelect?.value || '',
    project_id: projectSelect?.value || '',
    task_id: taskSelect?.value || '',
  };

  const setDisabled = (disabled) => {
    if (clientSelect) clientSelect.disabled = disabled;
    if (projectSelect) projectSelect.disabled = disabled;
    if (taskSelect) taskSelect.disabled = disabled;
  };

  const handleChange = async (source) => {
    let nextClientId = clientSelect?.value || '';
    let nextProjectId = projectSelect?.value || '';
    let nextTaskId = taskSelect?.value || '';

    if (source === 'client') {
      const proj = activeProjects.find((p) => p.id === nextProjectId);
      if (nextClientId && (!proj || getProjectClientId(proj) !== nextClientId)) {
        nextProjectId = '';
      }
      const task = selectableTasks.find((t) => t.id === nextTaskId);
      if (task) {
        const taskProjId = getTaskProjectId(task);
        const taskProj = activeProjects.find((p) => p.id === taskProjId);
        if (nextProjectId && taskProjId !== nextProjectId) {
          nextTaskId = '';
        } else if (nextClientId && (!taskProj || getProjectClientId(taskProj) !== nextClientId)) {
          nextTaskId = '';
        }
      }
      syncOptions(nextClientId, nextProjectId, nextTaskId);
    } else if (source === 'project') {
      const proj = activeProjects.find((p) => p.id === nextProjectId);
      if (proj) {
        const projClientId = getProjectClientId(proj);
        if (projClientId) nextClientId = projClientId;
      }
      const task = selectableTasks.find((t) => t.id === nextTaskId);
      if (task) {
        const taskProjId = getTaskProjectId(task);
        if (nextProjectId && taskProjId !== nextProjectId) {
          nextTaskId = '';
        } else if (!nextProjectId && nextClientId) {
          const taskProj = activeProjects.find((p) => p.id === taskProjId);
          if (!taskProj || getProjectClientId(taskProj) !== nextClientId) nextTaskId = '';
        }
      }
      syncOptions(nextClientId, nextProjectId, nextTaskId);
    } else if (source === 'task') {
      const task = selectableTasks.find((t) => t.id === nextTaskId);
      if (task) {
        const taskProjId = getTaskProjectId(task);
        if (taskProjId) nextProjectId = taskProjId;
        const taskProj = activeProjects.find((p) => p.id === nextProjectId);
        const taskClientId = (taskProj ? getProjectClientId(taskProj) : '') || task.clientId || '';
        if (taskClientId) nextClientId = taskClientId;
      }
      syncOptions(nextClientId, nextProjectId, nextTaskId);
    }

    const nextValues = {
      client_id: clientSelect?.value || '',
      project_id: projectSelect?.value || '',
      task_id: taskSelect?.value || '',
    };

    if (typeof onChangeCommit === 'function') {
      setDisabled(true);
      try {
        await onChangeCommit({
          client_id: nextValues.client_id || null,
          project_id: nextValues.project_id || null,
          task_id: nextValues.task_id || null,
        });
        committed = nextValues;
      } catch {
        syncOptions(committed.client_id, committed.project_id, committed.task_id);
      } finally {
        setDisabled(false);
      }
    } else {
      committed = nextValues;
    }
  };

  clientSelect?.addEventListener('change', () => handleChange('client'));
  projectSelect?.addEventListener('change', () => handleChange('project'));
  taskSelect?.addEventListener('change', () => handleChange('task'));

  return {
    reset: () => {
      syncOptions('', '', '');
      committed = { client_id: '', project_id: '', task_id: '' };
    },
  };
}

export function bindTiquetera({
  tickets = [],
  users = [],
  clients = [],
  projects = [],
  tasks = [],
  currentUser = null,
  selectedTicketCode = null,
  timezone = DEFAULT_TIMEZONE,
  onCreate = async () => {},
  onUpdate = async () => {},
  onDelete = async () => {},
  onAddComment = async () => {},
  onDeleteComment = async () => {},
  onUploadAttachments = async () => {},
  onOpenAttachment = async () => {},
  onDownloadAttachment = async () => {},
  onDeleteAttachment = async () => {},
  onFilterChange = () => {},
  onResolveAttachmentUrls = async () => {},
} = {}) {
  const listError = document.querySelector('#ticket-list-error');
  const showError = (message) => {
    if (!listError) return;
    listError.textContent = message;
    listError.classList.toggle('hidden', !message);
  };

  // --- List view & Create modal ---
  const searchInput = document.querySelector('#ticket-search-input');
  const categoryFilter = document.querySelector('#ticket-filter-category');
  const statusFilter = document.querySelector('#ticket-filter-status');
  const priorityFilter = document.querySelector('#ticket-filter-priority');
  const sectorFilter = document.querySelector('#ticket-filter-sector');
  const assigneeFilter = document.querySelector('#ticket-filter-assignee');
  const supportFilter = document.querySelector('#ticket-filter-support');
  const resetFiltersBtn = document.querySelector('#ticket-filters-reset');

  const getCurrentFilters = () => ({
    search: searchInput?.value || '',
    category: categoryFilter?.value || 'all',
    status: statusFilter?.value || 'all',
    priority: priorityFilter?.value || 'all',
    sector: sectorFilter?.value || 'all',
    assignee: assigneeFilter?.value || 'all',
    supportOnly: Boolean(supportFilter?.checked),
  });

  searchInput?.addEventListener('input', () => onFilterChange(getCurrentFilters()));
  [categoryFilter, statusFilter, priorityFilter, sectorFilter, assigneeFilter, supportFilter].forEach((sel) => {
    sel?.addEventListener('change', () => onFilterChange(getCurrentFilters()));
  });
  resetFiltersBtn?.addEventListener('click', () => {
    onFilterChange({
      search: '',
      category: 'all',
      status: 'all',
      priority: 'all',
      sector: 'all',
      assignee: 'all',
      supportOnly: false,
    });
  });

  const dialog = document.querySelector('#new-ticket-dialog');
  const form = document.querySelector('#new-ticket-form');
  const formError = document.querySelector('#ticket-form-error');
  const createCategorySelect = document.querySelector('#ticket-category-input');
  const createPrioritySelect = document.querySelector('#ticket-priority-input');
  const createRouteSelect = document.querySelector('#ticket-route-input');
  const createClientSelect = document.querySelector('#ticket-client-input');
  const createProjectSelect = document.querySelector('#ticket-project-input');
  const createTaskSelect = document.querySelector('#ticket-task-input');
  const createSupportCheckbox = document.querySelector('#ticket-support-requested-input');
  const bugFieldsGroup = document.querySelector('#ticket-bug-fields');
  const pendingFilesInput = document.querySelector('#ticket-attachments-input');
  const pendingFilesList = document.querySelector('#ticket-pending-files');
  let pendingFiles = [];

  const createCascade = bindCascadeSelectors({
    clientSelect: createClientSelect,
    projectSelect: createProjectSelect,
    taskSelect: createTaskSelect,
    clients,
    projects,
    tasks,
  });

  const syncBugFieldsVisibility = () => {
    if (!bugFieldsGroup || !createCategorySelect) return;
    const isBug = createCategorySelect.value === 'bug';
    bugFieldsGroup.classList.toggle('hidden', !isBug);
  };
  syncBugFieldsVisibility();
  createCategorySelect?.addEventListener('change', syncBugFieldsVisibility);

  const renderPendingFilesList = (targetList, filesArray) => {
    if (!targetList) return;
    if (!filesArray.length) {
      targetList.innerHTML = '';
      targetList.classList.add('hidden');
      return;
    }
    targetList.classList.remove('hidden');
    targetList.innerHTML = filesArray
      .map((file, idx) => `<li class="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-white px-2.5 py-1.5">
        <span class="truncate font-medium">${safe(file.name)} <small class="tabular-nums muted">(${safe(formatFileSize(file.size))})</small></span>
        <button type="button" class="ticket-pending-remove text-[11px] text-[var(--status-danger-fg)] hover:underline" data-pending-index="${idx}">Quitar</button>
      </li>`)
      .join('');
    targetList.querySelectorAll('.ticket-pending-remove').forEach((btn) => {
      btn.addEventListener('click', () => {
        filesArray.splice(Number(btn.dataset.pendingIndex), 1);
        renderPendingFilesList(targetList, filesArray);
      });
    });
  };

  pendingFilesInput?.addEventListener('change', () => {
    const picked = Array.from(pendingFilesInput.files || []);
    if (picked.length) pendingFiles.push(...picked);
    pendingFilesInput.value = '';
    renderPendingFilesList(pendingFilesList, pendingFiles);
  });

  dialog?.addEventListener('paste', (event) => {
    const items = Array.from(event.clipboardData?.items || []);
    const pastedFiles = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (!pastedFiles.length) return;
    pendingFiles.push(...pastedFiles);
    renderPendingFilesList(pendingFilesList, pendingFiles);
  });

  const resetCreateFormDraft = () => {
    form?.reset();
    if (createCategorySelect) createCategorySelect.value = 'bug';
    if (createPrioritySelect) createPrioritySelect.value = 'medium';
    if (createRouteSelect) createRouteSelect.value = getDefaultCreateRoute();
    if (createSupportCheckbox) createSupportCheckbox.checked = false;
    createCascade.reset();
    pendingFiles = [];
    renderPendingFilesList(pendingFilesList, pendingFiles);
    if (formError) formError.textContent = '';
    syncBugFieldsVisibility();
  };

  const openCreateModal = () => {
    if (!dialog) return;
    resetCreateFormDraft();
    openNativeDialog(dialog);
  };

  document.querySelector('#open-new-ticket-modal')?.addEventListener('click', openCreateModal);
  document.querySelector('#empty-new-ticket-btn')?.addEventListener('click', openCreateModal);
  document.querySelectorAll('.ticket-dialog-close').forEach((btn) => {
    btn.addEventListener('click', () => closeNativeDialog(dialog));
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (formError) formError.textContent = '';
    const submitBtn = document.querySelector('#ticket-submit-btn');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const data = new FormData(form);
      const title = String(data.get('title') || '').trim();
      const description = String(data.get('description') || '').trim();
      const category = String(data.get('category') || 'bug');
      const isBug = category === 'bug';
      const participantIds = data.getAll('participant_ids').map((id) => String(id).trim()).filter(Boolean);
      const clientId = String(data.get('client_id') || '').trim() || null;
      const projectId = String(data.get('project_id') || '').trim() || null;
      const taskId = String(data.get('task_id') || '').trim() || null;
      const supportChecked = Boolean(createSupportCheckbox?.checked || data.get('support_requested'));
      const supportRequested = supportChecked || hasSupportMention(title) || hasSupportMention(description);
      await onCreate({
        title,
        category,
        priority: String(data.get('priority') || 'medium'),
        route_context: String(data.get('route_context') || '').trim() || null,
        assignee_id: String(data.get('assignee_id') || '').trim() || null,
        participant_ids: [...new Set(participantIds)],
        client_id: clientId,
        project_id: projectId,
        task_id: taskId,
        support_requested: supportRequested,
        description,
        bug_steps: isBug ? (String(data.get('bug_steps') || '').trim() || null) : null,
        bug_expected: isBug ? (String(data.get('bug_expected') || '').trim() || null) : null,
        bug_actual: isBug ? (String(data.get('bug_actual') || '').trim() || null) : null,
        bug_environment: isBug ? (String(data.get('bug_environment') || '').trim() || null) : null,
        files: [...pendingFiles],
      });
      resetCreateFormDraft();
      closeNativeDialog(dialog);
    } catch (error) {
      if (formError) formError.textContent = localizeError(error, 'No se pudo crear el ticket.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // --- Detail view ---
  const detailRoot = document.querySelector('.ticket-detail-view');
  const detailTicket = selectedTicketCode
    ? tickets.find((item) => getTicketCode(item).toUpperCase() === String(selectedTicketCode).trim().toUpperCase()) || null
    : null;

  if (detailTicket && Array.isArray(detailTicket.attachments) && detailTicket.attachments.length) {
    Promise.resolve(onResolveAttachmentUrls(detailTicket.attachments)).catch(() => {});
  }

  const asideFeedback = document.querySelector('#ticket-aside-feedback');
  const showAsideFeedback = (message, tone = 'ok') => {
    if (!asideFeedback) return;
    asideFeedback.textContent = message;
    asideFeedback.className = `min-h-4 text-[11px] ${tone === 'danger' ? 'text-[var(--status-danger-fg)]' : 'text-[var(--status-ok-fg)]'}`;
  };

  // Delete inline confirmation (detail view)
  document.querySelectorAll('.ticket-delete-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ticketId = btn.dataset.ticketId;
      const ticket = tickets.find((item) => item.id === ticketId);
      if (!currentUser || (ticket && ticket.created_by !== currentUser.id && currentUser.role !== 'admin')) {
        showError('Solo el autor o un administrador pueden eliminar este ticket.');
        return;
      }
      const confirmBox = document.querySelector(`.ticket-delete-confirm[data-ticket-id="${ticketId}"]`);
      if (confirmBox) {
        confirmBox.classList.remove('hidden');
        confirmBox.classList.add('flex');
      }
    });
  });

  document.querySelectorAll('.ticket-delete-cancel').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ticketId = btn.dataset.ticketId;
      const confirmBox = document.querySelector(`.ticket-delete-confirm[data-ticket-id="${ticketId}"]`);
      if (confirmBox) {
        confirmBox.classList.add('hidden');
        confirmBox.classList.remove('flex');
      }
    });
  });

  document.querySelectorAll('.ticket-delete-confirm-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ticketId = btn.dataset.ticketId;
      showError('');
      btn.disabled = true;
      try {
        await onDelete(ticketId);
      } catch (error) {
        showError(localizeError(error, 'No se pudo eliminar el ticket.'));
        btn.disabled = false;
      }
    });
  });

  // Status workflow & resolution/closure dialog
  const detailStatusSelect = document.querySelector('.ticket-detail-status-select');
  const resDialog = document.querySelector('#ticket-resolution-dialog');
  const resForm = document.querySelector('#ticket-resolution-form');
  const resTitle = document.querySelector('#ticket-resolution-title');
  const closeReasonWrap = document.querySelector('#ticket-close-reason-wrap');
  const closeReasonInput = document.querySelector('#ticket-close-reason-input');
  const resSummaryInput = document.querySelector('#ticket-resolution-summary-input');
  const resError = document.querySelector('#ticket-resolution-error');
  const resSubmit = document.querySelector('#ticket-resolution-submit');

  let pendingStatusTarget = null;
  let resolutionConfirmed = false;

  const revertStatusSelect = () => {
    if (!detailStatusSelect) return;
    const fallback = detailStatusSelect.dataset.currentStatus || detailTicket?.status || 'open';
    detailStatusSelect.value = fallback;
  };

  if (resDialog) {
    resDialog.addEventListener('close', () => {
      if (!resolutionConfirmed) revertStatusSelect();
      pendingStatusTarget = null;
      resolutionConfirmed = false;
    });
    resDialog.addEventListener('cancel', () => {
      resolutionConfirmed = false;
      revertStatusSelect();
    });
  }

  document.querySelectorAll('.ticket-resolution-cancel').forEach((btn) => {
    btn.addEventListener('click', () => {
      resolutionConfirmed = false;
      revertStatusSelect();
      closeNativeDialog(resDialog);
    });
  });

  detailStatusSelect?.addEventListener('change', async () => {
    const ticketId = detailStatusSelect.dataset.ticketId;
    const previousStatus = detailStatusSelect.dataset.currentStatus || detailTicket?.status || 'open';
    const nextStatus = detailStatusSelect.value;
    showError('');

    if (nextStatus === 'resolved' || nextStatus === 'closed') {
      pendingStatusTarget = nextStatus;
      resolutionConfirmed = false;
      if (resError) resError.textContent = '';
      if (resSummaryInput) resSummaryInput.value = '';
      if (resTitle) resTitle.textContent = nextStatus === 'closed' ? 'Cerrar ticket' : 'Resolver ticket';
      if (closeReasonWrap) closeReasonWrap.classList.toggle('hidden', nextStatus !== 'closed');
      if (closeReasonInput && nextStatus === 'closed') closeReasonInput.value = 'wont_do';
      openNativeDialog(resDialog);
      return;
    }

    detailStatusSelect.disabled = true;
    try {
      const payload = ['resolved', 'closed'].includes(previousStatus)
        ? { status: nextStatus, close_reason: null, resolved_at: null, closed_at: null }
        : { status: nextStatus };
      await onUpdate(ticketId, payload);
      detailStatusSelect.dataset.currentStatus = nextStatus;
      showAsideFeedback('Estado actualizado.');
    } catch (error) {
      detailStatusSelect.value = previousStatus;
      showError(localizeError(error, 'No se pudo actualizar el estado.'));
    } finally {
      detailStatusSelect.disabled = false;
    }
  });

  resForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!detailStatusSelect || !pendingStatusTarget) return;
    const ticketId = detailStatusSelect.dataset.ticketId;
    const summary = String(resSummaryInput?.value || '').trim();
    if (resError) resError.textContent = '';

    if (!summary) {
      if (resError) resError.textContent = 'Ingresá una explicación antes de confirmar.';
      resSummaryInput?.focus();
      return;
    }

    const payload = pendingStatusTarget === 'closed'
      ? {
          status: 'closed',
          resolution_summary: summary,
          close_reason: String(closeReasonInput?.value || 'other'),
        }
      : {
          status: 'resolved',
          resolution_summary: summary,
          close_reason: 'resolved',
        };

    if (resSubmit) resSubmit.disabled = true;
    try {
      await onUpdate(ticketId, payload);
      resolutionConfirmed = true;
      detailStatusSelect.dataset.currentStatus = pendingStatusTarget;
      closeNativeDialog(resDialog);
      showAsideFeedback('Estado actualizado.');
    } catch (error) {
      if (resError) resError.textContent = localizeError(error, 'No se pudo guardar la resolución.');
    } finally {
      if (resSubmit) resSubmit.disabled = false;
    }
  });

  document.querySelector('.ticket-reopen-btn')?.addEventListener('click', async (event) => {
    const btn = event.currentTarget;
    const ticketId = btn.dataset.ticketId;
    showError('');
    btn.disabled = true;
    try {
      await onUpdate(ticketId, { status: 'open', close_reason: null, resolved_at: null, closed_at: null });
      showAsideFeedback('Ticket reabierto.');
    } catch (error) {
      showError(localizeError(error, 'No se pudo reabrir el ticket.'));
      btn.disabled = false;
    }
  });

  // Immediate save selects in <aside>
  const bindImmediateSelect = (selector, buildChanges) => {
    const el = document.querySelector(selector);
    if (!el) return;
    let previous = el.value;
    el.addEventListener('change', async () => {
      const ticketId = el.dataset.ticketId;
      const next = el.value;
      showError('');
      el.disabled = true;
      try {
        await onUpdate(ticketId, buildChanges(next));
        previous = next;
        showAsideFeedback('Cambios guardados.');
      } catch (error) {
        el.value = previous;
        showError(localizeError(error, 'No se pudieron guardar los cambios.'));
      } finally {
        el.disabled = false;
      }
    });
  };

  bindImmediateSelect('.ticket-detail-priority-select', (priority) => ({ priority }));
  bindImmediateSelect('.ticket-detail-category-select', (category) => ({ category }));
  bindImmediateSelect('.ticket-detail-sector-select', (route) => ({ route_context: route || null }));
  bindImmediateSelect('.ticket-detail-assignee-select', (assigneeId) => ({ assignee_id: assigneeId || null }));

  document.querySelector('.ticket-support-clear-btn')?.addEventListener('click', async (event) => {
    const btn = event.currentTarget;
    const ticketId = btn.dataset.ticketId;
    if (!ticketId) return;
    showError('');
    btn.disabled = true;
    try {
      await onUpdate(ticketId, { support_requested: false });
      showAsideFeedback('Atención de @Soporte marcada como resuelta.');
    } catch (error) {
      showError(localizeError(error, 'No se pudo actualizar la atención de @Soporte.'));
      btn.disabled = false;
    }
  });

  bindCascadeSelectors({
    clientSelect: document.querySelector('.ticket-detail-client-select'),
    projectSelect: document.querySelector('.ticket-detail-project-select'),
    taskSelect: document.querySelector('.ticket-detail-task-select'),
    clients,
    projects,
    tasks,
    onChangeCommit: async (linkChanges) => {
      if (!detailTicket?.id) return;
      showError('');
      try {
        await onUpdate(detailTicket.id, linkChanges);
        showAsideFeedback('Vinculación actualizada.');
      } catch (error) {
        showError(localizeError(error, 'No se pudo actualizar la vinculación.'));
        throw error;
      }
    },
  });

  // Participant checkboxes (serialized while in-flight)
  const participantCheckboxes = Array.from(document.querySelectorAll('.ticket-detail-participant-checkbox'));
  participantCheckboxes.forEach((checkbox) => {
    checkbox.addEventListener('change', async () => {
      const ticketId = checkbox.dataset.ticketId;
      const previousIds = getParticipantIds(detailTicket);
      const nextIds = [...new Set(
        participantCheckboxes.filter((cb) => cb.checked).map((cb) => String(cb.value).trim()).filter(Boolean)
      )];
      showError('');
      participantCheckboxes.forEach((cb) => { cb.disabled = true; });
      try {
        await onUpdate(ticketId, { participant_ids: nextIds });
        if (detailTicket) detailTicket.participant_ids = nextIds;
        showAsideFeedback('Participantes actualizados.');
      } catch (error) {
        participantCheckboxes.forEach((cb) => {
          cb.checked = previousIds.includes(cb.value);
        });
        showError(localizeError(error, 'No se pudieron actualizar los participantes.'));
      } finally {
        participantCheckboxes.forEach((cb) => { cb.disabled = false; });
      }
    });
  });

  // Detail attachments upload + paste
  document.querySelectorAll('.ticket-detail-file-input').forEach((input) => {
    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      const ticketId = input.dataset.ticketId;
      input.value = '';
      if (!files.length || !ticketId) return;
      showError('');
      try {
        await onUploadAttachments(ticketId, files);
      } catch (error) {
        showError(localizeError(error, 'No se pudieron subir los adjuntos.'));
      }
    });
  });

  // Comment form: mentions, autocomplete, reply-quote, attachments & submit (no HTML5 required)
  const commentForm = document.querySelector('.ticket-comment-form');
  const commentTextarea = commentForm?.querySelector('textarea[name="body"]');
  const commentError = commentForm?.querySelector('.ticket-comment-error');
  const commentFileInput = commentForm?.querySelector('.ticket-comment-file-input');
  const commentPendingList = commentForm?.querySelector('.ticket-comment-pending-files');
  const mentionBox = commentForm?.querySelector('.ticket-mention-autocomplete');
  const replyPreview = commentForm?.querySelector('#ticket-reply-preview');
  const replyAuthorEl = commentForm?.querySelector('#ticket-reply-author');
  const replyExcerptEl = commentForm?.querySelector('#ticket-reply-excerpt');
  const replyCancelBtn = commentForm?.querySelector('#ticket-reply-cancel');
  const normalizedUsers = users.map((u) => normalizeUserRecord(u, 'Equipo')).filter((u) => u.id);
  const supportCandidate = {
    id: SUPPORT_MENTION_IDENTITY.id,
    name: SUPPORT_MENTION_IDENTITY.name,
    initials: 'SP',
    firstWord: SUPPORT_MENTION_IDENTITY.token,
    isSupportBot: true,
    roleLabel: SUPPORT_MENTION_IDENTITY.roleLabel,
  };
  const mentionCandidates = [supportCandidate, ...normalizedUsers];
  let pendingCommentFiles = [];
  let replyToCommentId = null;

  const setReplyQuote = ({ commentId = null, author = '', excerpt = '' } = {}) => {
    replyToCommentId = commentId || null;
    if (commentForm) {
      if (replyToCommentId) commentForm.dataset.replyToCommentId = replyToCommentId;
      else delete commentForm.dataset.replyToCommentId;
    }
    if (replyAuthorEl) replyAuthorEl.textContent = author || 'Equipo';
    if (replyExcerptEl) replyExcerptEl.textContent = excerpt || '';
    if (replyPreview) replyPreview.classList.toggle('hidden', !replyToCommentId);
    if (replyToCommentId) commentTextarea?.focus();
  };

  replyCancelBtn?.addEventListener('click', () => setReplyQuote({ commentId: null }));

  const insertMentionToken = (firstWord, replaceQuery = false) => {
    if (!commentTextarea || !firstWord) return;
    const val = commentTextarea.value || '';
    const start = commentTextarea.selectionStart ?? val.length;
    const end = commentTextarea.selectionEnd ?? val.length;
    const token = `@${firstWord} `;

    if (replaceQuery) {
      const before = val.slice(0, start);
      const match = before.match(/(^|[\s(])@([\p{L}\p{N}_-]*)$/u);
      if (match) {
        const atIndex = before.length - match[2].length - 1;
        const nextVal = `${val.slice(0, atIndex)}${token}${val.slice(end)}`;
        commentTextarea.value = nextVal;
        const cursor = atIndex + token.length;
        commentTextarea.setSelectionRange?.(cursor, cursor);
        commentTextarea.focus();
        mentionBox?.classList.add('hidden');
        return;
      }
    }

    const prefixSpace = start > 0 && !/\s$/.test(val.slice(0, start)) ? ' ' : '';
    const nextVal = `${val.slice(0, start)}${prefixSpace}${token}${val.slice(end)}`;
    commentTextarea.value = nextVal;
    const cursor = start + prefixSpace.length + token.length;
    commentTextarea.setSelectionRange?.(cursor, cursor);
    commentTextarea.focus();
    mentionBox?.classList.add('hidden');
  };

  commentForm?.querySelectorAll('.ticket-mention-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      insertMentionToken(chip.dataset.mentionToken, false);
    });
  });

  commentTextarea?.addEventListener('input', () => {
    if (!mentionBox) return;
    const val = commentTextarea.value || '';
    const pos = commentTextarea.selectionStart ?? val.length;
    const before = val.slice(0, pos);
    const match = before.match(/(^|[\s(])@([\p{L}\p{N}_-]*)$/u);
    if (!match) {
      mentionBox.classList.add('hidden');
      return;
    }
    const q = match[2].toLowerCase();
    const matches = mentionCandidates.filter((u) => u.name.toLowerCase().includes(q) || u.firstWord.toLowerCase().startsWith(q));
    if (!matches.length) {
      mentionBox.classList.add('hidden');
      return;
    }
    mentionBox.innerHTML = matches
      .map((u) => `<button type="button" role="option" class="ticket-mention-option flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--surface-hover)]" data-mention-token="${safe(u.firstWord)}">
        ${u.isSupportBot
          ? '<span class="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-[var(--status-info-fg)]/30 bg-[var(--status-info-bg)] text-[var(--status-info-fg)]"><span aria-hidden="true" class="material-symbols-outlined !text-[13px]">support_agent</span></span>'
          : renderAvatarChip(u, { sizeClass: 'h-5 w-5 text-[9px]' })}
        <span class="font-medium">${safe(u.name)}</span>
        <span class="tabular-nums text-[11px] muted">@${safe(u.firstWord)}</span>
      </button>`)
      .join('');
    mentionBox.classList.remove('hidden');
    mentionBox.querySelectorAll('.ticket-mention-option').forEach((opt) => {
      opt.addEventListener('click', () => insertMentionToken(opt.dataset.mentionToken, true));
    });
  });

  commentFileInput?.addEventListener('change', () => {
    const picked = Array.from(commentFileInput.files || []);
    if (picked.length) pendingCommentFiles.push(...picked);
    commentFileInput.value = '';
    renderPendingFilesList(commentPendingList, pendingCommentFiles);
  });

  detailRoot?.addEventListener('paste', async (event) => {
    const items = Array.from(event.clipboardData?.items || []);
    const pastedFiles = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (!pastedFiles.length) return;

    if (commentForm && commentForm.contains(event.target)) {
      pendingCommentFiles.push(...pastedFiles);
      renderPendingFilesList(commentPendingList, pendingCommentFiles);
      return;
    }

    const ticketId = detailRoot.dataset.ticketId;
    if (!ticketId) return;
    showError('');
    try {
      await onUploadAttachments(ticketId, pastedFiles);
    } catch (error) {
      showError(localizeError(error, 'No se pudieron subir las capturas pegadas.'));
    }
  });

  commentForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const ticketId = commentForm.dataset.ticketId;
    const submitBtn = commentForm.querySelector('[type="submit"]');
    const body = String(commentTextarea?.value || '').trim();
    if (commentError) commentError.textContent = '';

    if (!body && !pendingCommentFiles.length) {
      if (commentError) commentError.textContent = 'Escribí un comentario o adjuntá un archivo antes de enviarlo.';
      commentTextarea?.focus();
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    try {
      await onAddComment(ticketId, body, [...pendingCommentFiles], { replyToCommentId });
      if (commentTextarea) commentTextarea.value = '';
      pendingCommentFiles = [];
      renderPendingFilesList(commentPendingList, pendingCommentFiles);
      setReplyQuote({ commentId: null });
    } catch (error) {
      if (commentError) commentError.textContent = localizeError(error, 'No se pudo publicar el comentario.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  let liveTickets = [...tickets];
  activeDetailBindings = {
    getTickets: () => liveTickets,
    setTicket: (nextTicket) => {
      if (!nextTicket?.id) return;
      const idx = liveTickets.findIndex((item) => item?.id === nextTicket.id);
      if (idx >= 0) liveTickets[idx] = nextTicket;
      else liveTickets.push(nextTicket);
    },
    users,
    clients,
    projects,
    tasks,
    currentUser,
    timezone: getTicketTimezone(currentUser, timezone),
    onDeleteComment,
    onOpenAttachment,
    onDownloadAttachment,
    onDeleteAttachment,
    onUploadAttachments,
    onResolveAttachmentUrls,
    showError,
    setReplyQuote,
  };

  const timelineSection = document.querySelector('#ticket-timeline-section');
  const attachmentsSection = document.querySelector('#ticket-attachments-section');
  if (timelineSection) {
    bindTimelineInteractions(timelineSection, () => activeDetailBindings);
  } else {
    bindTimelineInteractions(document, () => activeDetailBindings);
  }
  if (attachmentsSection) {
    bindAttachmentInteractions(attachmentsSection, () => activeDetailBindings);
  } else if (!timelineSection) {
    bindAttachmentInteractions(document, () => activeDetailBindings);
  }
}

export function updateTiqueteraDetailLive(ticket, options = {}) {
  const resolvedTicket = ticket || options?.ticket || null;
  if (!resolvedTicket || typeof document === 'undefined') return;
  const detailRoot = document.querySelector('.ticket-detail-view');
  if (!detailRoot || detailRoot.dataset.ticketId !== resolvedTicket.id) return;

  const users = options.users ?? activeDetailBindings?.users ?? [];
  const clients = options.clients ?? activeDetailBindings?.clients ?? [];
  const projects = options.projects ?? activeDetailBindings?.projects ?? [];
  const tasks = options.tasks ?? activeDetailBindings?.tasks ?? [];
  const currentUser = options.currentUser ?? activeDetailBindings?.currentUser ?? null;
  const attachmentUrls = options.attachmentUrls ?? {};
  const resolvedTimezone = getTicketTimezone(currentUser, options.timezone ?? activeDetailBindings?.timezone);
  const timeFormat = currentUser?.time_format === '12h' ? '12h' : '24h';

  if (activeDetailBindings) {
    activeDetailBindings.setTicket(resolvedTicket);
    activeDetailBindings.users = users;
    activeDetailBindings.clients = clients;
    activeDetailBindings.projects = projects;
    activeDetailBindings.tasks = tasks;
    activeDetailBindings.currentUser = currentUser;
    activeDetailBindings.timezone = resolvedTimezone;
  }

  const getState = () => activeDetailBindings || {
    getTickets: () => [resolvedTicket],
    showError: () => {},
    setReplyQuote: () => {},
    onDeleteComment: async () => {},
    onOpenAttachment: async () => {},
    onDownloadAttachment: async () => {},
    onDeleteAttachment: async () => {},
    onUploadAttachments: async () => {},
  };

  const badgesEl = document.querySelector('#ticket-detail-header-badges');
  if (badgesEl) {
    badgesEl.innerHTML = renderDetailHeaderBadges(resolvedTicket, { clients, projects, tasks });
  }
  const titleEl = document.querySelector('#ticket-detail-title');
  if (titleEl) {
    titleEl.textContent = resolvedTicket.title || '';
  }
  const resolutionEl = document.querySelector('#ticket-resolution-section');
  if (resolutionEl) {
    resolutionEl.innerHTML = renderResolutionBanner(resolvedTicket, timeFormat, resolvedTimezone);
  }
  const attachmentsEl = document.querySelector('#ticket-attachments-section');
  if (attachmentsEl) {
    attachmentsEl.innerHTML = renderAttachmentsContent(resolvedTicket, { currentUser, attachmentUrls });
    bindDetailFileInputs(attachmentsEl, getState);
    bindAttachmentInteractions(attachmentsEl, getState);
  }
  const timelineEl = document.querySelector('#ticket-timeline-section');
  if (timelineEl) {
    timelineEl.innerHTML = renderTimelineSectionContent(resolvedTicket, {
      users,
      clients,
      projects,
      tasks,
      currentUser,
      timeFormat,
      timezone: resolvedTimezone,
      attachmentUrls,
    });
    bindTimelineInteractions(timelineEl, getState);
  }
  const updatedEl = document.querySelector('#ticket-aside-updated-at');
  if (updatedEl) {
    updatedEl.textContent = formatDateTime(resolvedTicket.updated_at || resolvedTicket.created_at, timeFormat, resolvedTimezone);
  }
  if (Array.isArray(resolvedTicket.attachments) && resolvedTicket.attachments.length && activeDetailBindings?.onResolveAttachmentUrls) {
    Promise.resolve(activeDetailBindings.onResolveAttachmentUrls(resolvedTicket.attachments)).catch(() => {});
  }
}
