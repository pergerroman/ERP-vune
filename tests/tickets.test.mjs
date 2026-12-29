import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  TICKET_CATEGORIES,
  TICKET_CLOSE_REASONS,
  TICKET_OPEN_STATUSES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  buildCreateTicketPayload,
  buildUpdateTicketPayload,
  normalizeUuidArray,
  sortTicketRelations,
  validateTicketAttachment,
} from '../src/services/tickets.js';
import {
  buildLiveWorkspaceAlerts,
  formatNotificationSummary,
  getNotificationRoute,
  getNotificationTypeLabel,
} from '../src/services/notifications.js';
import { bindTiquetera, renderTiquetera } from '../src/pages/Tiquetera.js';

function createClassList(initial = []) {
  const classes = new Set(initial);
  return {
    add(...items) { items.forEach((c) => classes.add(c)); },
    remove(...items) { items.forEach((c) => classes.delete(c)); },
    toggle(name, force) {
      if (force === undefined) {
        if (classes.has(name)) classes.delete(name);
        else classes.add(name);
        return classes.has(name);
      }
      if (force) classes.add(name);
      else classes.delete(name);
      return force;
    },
    contains(name) { return classes.has(name); },
    toString() { return Array.from(classes).join(' '); },
  };
}

function createMockElement(id = '', { classes = [], value = '', checked = false, dataset = {} } = {}) {
  const listeners = {};
  return {
    id,
    value,
    checked,
    disabled: false,
    open: false,
    innerHTML: '',
    textContent: '',
    files: [],
    selectionStart: 0,
    selectionEnd: 0,
    dataset: { ...dataset },
    style: {},
    listeners,
    _attrs: {},
    classList: createClassList(classes),
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return this._attrs[k]; },
    removeAttribute(k) { delete this._attrs[k]; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    async dispatch(type, event = {}) {
      const ev = { preventDefault() {}, target: this, ...event };
      for (const fn of listeners[type] || []) {
        await fn(ev);
      }
    },
    focus() {},
    setSelectionRange(start, end) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
    showModal() { this.open = true; },
    close() { this.open = false; },
    reset() { this.value = ''; },
    contains() { return false; },
    matches() { return false; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}

// ============================================================================
// 1. Service constants & pure helpers (src/services/tickets.js)
// ============================================================================

test('tickets.js exporta constantes de dominio Jira-light esperadas', () => {
  assert.deepEqual(TICKET_CATEGORIES, ['bug', 'idea', 'suggestion', 'omission']);
  assert.deepEqual(TICKET_STATUSES, ['open', 'in_review', 'in_progress', 'waiting_response', 'resolved', 'closed']);
  assert.deepEqual(TICKET_OPEN_STATUSES, ['open', 'in_review', 'in_progress', 'waiting_response']);
  assert.deepEqual(TICKET_PRIORITIES, ['low', 'medium', 'high', 'critical']);
  assert.deepEqual(TICKET_CLOSE_REASONS, ['resolved', 'wont_do', 'duplicate', 'other']);
});

test('normalizeUuidArray limpia vacíos, recorta espacios y deduplica UUIDs', () => {
  assert.deepEqual(normalizeUuidArray(null), []);
  assert.deepEqual(normalizeUuidArray('u1'), []);
  assert.deepEqual(
    normalizeUuidArray([' u1 ', '', null, undefined, 'u2', 'u1', '  ', 'u3', 'u2 ']),
    ['u1', 'u2', 'u3']
  );
});

test('sortTicketRelations ordena cronológicamente comentarios/adjuntos/actividades y deduplica participantes', () => {
  assert.equal(sortTicketRelations(null), null);

  const sorted = sortTicketRelations({
    id: 'tk-1',
    participant_ids: ['u2', 'u1', 'u2', ''],
    comments: [
      { id: 'c2', created_at: '2026-12-28T12:00:00.000Z' },
      { id: 'c1', created_at: '2026-12-28T10:00:00.000Z' },
    ],
    attachments: [
      { id: 'a2', created_at: '2026-12-28T14:00:00.000Z' },
      { id: 'a1', created_at: '2026-12-28T09:00:00.000Z' },
    ],
    activities: [
      { id: 'act2', created_at: '2026-12-28T15:00:00.000Z' },
      { id: 'act1', created_at: '2026-12-28T08:00:00.000Z' },
    ],
  });

  assert.deepEqual(sorted.participant_ids, ['u2', 'u1']);
  assert.deepEqual(sorted.comments.map((c) => c.id), ['c1', 'c2']);
  assert.deepEqual(sorted.attachments.map((a) => a.id), ['a1', 'a2']);
  assert.deepEqual(sorted.activities.map((a) => a.id), ['act1', 'act2']);
});

test('buildCreateTicketPayload normaliza campos, preserva bug_* solo en bug y rechaza entradas inválidas', () => {
  const bugPayload = buildCreateTicketPayload({
    title: '  Fallo en PDF  ',
    description: '  No exporta moneda USD  ',
    category: 'bug',
    priority: 'high',
    route_context: '  ',
    assignee_id: '',
    participant_ids: ['u1', 'u2', 'u1', ''],
    bug_steps: ' 1. Abrir presupuesto ',
    bug_expected: ' Descargar PDF ',
    bug_actual: ' Error 500 ',
    bug_environment: ' Chrome 131 ',
  });
  assert.deepEqual(bugPayload, {
    title: 'Fallo en PDF',
    description: 'No exporta moneda USD',
    category: 'bug',
    priority: 'high',
    route_context: null,
    assignee_id: null,
    participant_ids: ['u1', 'u2'],
    bug_steps: '1. Abrir presupuesto',
    bug_expected: 'Descargar PDF',
    bug_actual: 'Error 500',
    bug_environment: 'Chrome 131',
  });

  const ideaPayload = buildCreateTicketPayload({
    title: 'Atajo de teclado',
    category: 'idea',
    priority: 'low',
    assignee_id: 'u1',
    bug_steps: 'No debería guardarse',
    bug_expected: 'Tampoco',
    bug_actual: 'Tampoco',
    bug_environment: 'Tampoco',
  });
  assert.equal(ideaPayload.bug_steps, null);
  assert.equal(ideaPayload.bug_expected, null);
  assert.equal(ideaPayload.bug_actual, null);
  assert.equal(ideaPayload.bug_environment, null);
  assert.equal(ideaPayload.assignee_id, 'u1');

  assert.throws(() => buildCreateTicketPayload({ title: '   ' }), /título/i);
  assert.throws(() => buildCreateTicketPayload({ title: 'Ok', category: 'invalid' }), /Categoría/);
  assert.throws(() => buildCreateTicketPayload({ title: 'Ok', category: 'bug', priority: 'urgent' }), /Prioridad/);
});

test('buildUpdateTicketPayload normaliza vacíos a null, limpia bug_* si cambia de categoría y valida enums', () => {
  const updated = buildUpdateTicketPayload({
    status: 'closed',
    close_reason: 'duplicate',
    resolution_summary: '  Duplicado de TIQ-0003  ',
    assignee_id: '',
    participant_ids: ['u2', 'u2', 'u1'],
    category: 'suggestion',
    bug_steps: 'pasos viejos',
    bug_expected: 'esperado',
    bug_actual: 'obtenido',
    bug_environment: 'Safari',
  });

  assert.deepEqual(updated, {
    status: 'closed',
    close_reason: 'duplicate',
    resolution_summary: 'Duplicado de TIQ-0003',
    assignee_id: null,
    participant_ids: ['u2', 'u1'],
    category: 'suggestion',
    bug_steps: null,
    bug_expected: null,
    bug_actual: null,
    bug_environment: null,
  });

  const clearedReason = buildUpdateTicketPayload({ status: 'open', close_reason: '', resolved_at: null, closed_at: null });
  assert.equal(clearedReason.close_reason, null);
  assert.equal(clearedReason.resolved_at, null);
  assert.equal(clearedReason.closed_at, null);

  assert.throws(() => buildUpdateTicketPayload({}), { message: 'No hay cambios válidos para guardar.' });
  assert.throws(() => buildUpdateTicketPayload({ status: 'planned' }), /Estado/);
  assert.throws(() => buildUpdateTicketPayload({ category: 'epic' }), /Categoría/);
  assert.throws(() => buildUpdateTicketPayload({ priority: 'blocker' }), /Prioridad/);
  assert.throws(() => buildUpdateTicketPayload({ close_reason: 'invalid_reason' }), /Motivo de cierre/);
});

test('validateTicketAttachment valida tamaño máximo y tipos permitidos', () => {
  assert.equal(validateTicketAttachment({ name: 'captura.png', type: 'image/png', size: 1024 }), true);
  assert.equal(validateTicketAttachment({ name: 'spec.pdf', type: 'application/pdf', size: 500000 }), true);
  assert.equal(validateTicketAttachment({ name: 'tabla.csv', type: 'text/csv', size: 512 }), true);

  assert.throws(() => validateTicketAttachment(null), /archivo válido/i);
  assert.throws(
    () => validateTicketAttachment({ name: 'gigante.png', type: 'image/png', size: 10 * 1024 * 1024 + 1 }),
    /límite de 10 MB/
  );
  assert.throws(
    () => validateTicketAttachment({ name: 'script.exe', type: 'application/x-msdownload', size: 1024 }),
    /formato no admitido/
  );
  assert.throws(
    () => validateTicketAttachment({ name: 'tabla.csv', type: '', size: 512 }),
    /formato no admitido/
  );
  assert.throws(
    () => validateTicketAttachment({ name: 'vector.svg', type: 'image/svg+xml', size: 512 }),
    /formato no admitido/
  );
  assert.throws(
    () => validateTicketAttachment({ name: 'vector.png', type: 'image/svg+xml', size: 512 }),
    /formato no admitido/
  );
  assert.throws(
    () => validateTicketAttachment({ name: 'png', type: 'image/png', size: 512 }),
    /formato no admitido/
  );
  assert.throws(
    () => validateTicketAttachment({ name: '.png', type: 'image/png', size: 512 }),
    /formato no admitido/
  );
  assert.throws(
    () => validateTicketAttachment({ name: 'malware.exe', type: 'image/png', size: 512 }),
    /formato no admitido/
  );
  assert.throws(
    () => validateTicketAttachment({ name: 'captura.png', type: 'application/x-msdownload', size: 512 }),
    /formato no admitido/
  );
});

// ============================================================================
// 2. Notifications (src/services/notifications.js)
// ============================================================================

test('notifications.js soporta ticket_activity, rutas directas y alertas para los 4 estados activos', () => {
  assert.equal(getNotificationTypeLabel('ticket_activity'), 'Ticketera');

  assert.equal(
    formatNotificationSummary({
      type: 'ticket_activity',
      payload_json: { event: 'assigned', ticket_code: 'TIQ-0012' },
    }),
    'Te asignaron TIQ-0012'
  );
  assert.equal(
    formatNotificationSummary({
      type: 'ticket_activity',
      payload_json: { event: 'status_changed', ticket_code: 'TIQ-0012', from: 'in_progress', to: 'waiting_response' },
    }),
    'TIQ-0012: En curso → Pendiente de respuesta'
  );
  assert.equal(
    formatNotificationSummary({
      type: 'ticket_activity',
      payload_json: { event: 'mentioned', ticket_code: 'TIQ-0012', excerpt: 'Revisá esto @Román' },
    }),
    'Mención en TIQ-0012: "Revisá esto @Román"'
  );
  assert.equal(
    formatNotificationSummary({
      type: 'ticket_activity',
      payload_json: { event: 'comment', ticket_code: 'TIQ-0012', excerpt: 'Ya subí captura' },
    }),
    'Comentario en TIQ-0012: "Ya subí captura"'
  );
  assert.equal(
    formatNotificationSummary({
      type: 'ticket_activity',
      payload_json: { event: 'attachment_added', ticket_code: 'TIQ-0012' },
    }),
    'Actividad en TIQ-0012'
  );

  assert.equal(
    getNotificationRoute({ type: 'ticket_activity', payload_json: { ticket_code: 'TIQ-0012' } }),
    '#ticketera/TIQ-0012'
  );
  assert.equal(getNotificationRoute({ type: 'ticket_activity', payload_json: {} }), null);
  assert.equal(getNotificationRoute({ type: 'eod_report', payload_json: { ticket_code: 'TIQ-0012' } }), null);

  const alertsActive = buildLiveWorkspaceAlerts({
    workspace: { clients: [], projects: [], tasks: [], timeEntries: [] },
    tickets: [
      { id: '1', ticket_code: 'TIQ-0001', title: 'Abierto', status: 'open' },
      { id: '2', ticket_code: 'TIQ-0002', title: 'En revisión', status: 'in_review' },
      { id: '3', ticket_code: 'TIQ-0003', title: 'En curso', status: 'in_progress' },
      { id: '4', ticket_code: 'TIQ-0004', title: 'Esperando', status: 'waiting_response' },
      { id: '5', ticket_code: 'TIQ-0005', title: 'Resuelto', status: 'resolved' },
      { id: '6', ticket_code: 'TIQ-0006', title: 'Cerrado', status: 'closed' },
    ],
  });
  const ticketAlert = alertsActive.find((a) => a.id === 'live-tickets-open');
  assert.ok(ticketAlert);
  assert.equal(ticketAlert.title, '4 tickets pendientes en Ticketera');
  assert.equal(ticketAlert.route, '#ticketera');

  const alertsClosedOnly = buildLiveWorkspaceAlerts({
    workspace: { clients: [], projects: [], tasks: [], timeEntries: [] },
    tickets: [
      { id: '3', ticket_code: 'TIQ-0003', title: 'Resuelto', status: 'resolved' },
      { id: '4', ticket_code: 'TIQ-0004', title: 'Cerrado', status: 'closed' },
    ],
  });
  assert.equal(alertsClosedOnly.some((a) => a.id === 'live-tickets-open'), false);
});

// ============================================================================
// 3. R1 — Compact 2-column list view, KPIs, filters & XSS escaping
// ============================================================================

test('R1 renderTiquetera renderiza KPIs, grilla 2 columnas, enlaces #ticketera/TIQ-XXXX, filtros y normalización de usuarios', () => {
  const users = [
    { id: 'u1', name: 'Román Vuné', initials: 'RV' },
    { id: 'u2', name: 'Camila Estudio', initials: 'CE' },
  ];
  const tickets = [
    {
      id: 'tk-1',
      ticket_code: 'TIQ-0010',
      title: 'Error <script>alert(1)</script> en presupuestos',
      description: 'Descripción <b>con XSS</b> para resumir en tarjeta.',
      category: 'bug',
      status: 'in_progress',
      priority: 'critical',
      route_context: '#presupuestos',
      created_by: 'u1',
      assignee_id: 'u2',
      created_at: '2026-12-20T12:00:00.000Z',
      updated_at: '2026-12-21T15:30:00.000Z',
      comments: [{ id: 'cm-1' }, { id: 'cm-2' }],
      attachments: [{ id: 'att-1' }],
    },
    {
      id: 'tk-2',
      ticket_code: 'TIQ-0011',
      title: 'Mejora de filtros',
      description: 'Agregar filtro por responsable',
      category: 'idea',
      status: 'waiting_response',
      priority: 'medium',
      route_context: '#custom-sector',
      created_by: 'u2',
      assignee_id: null,
      created_at: '2026-12-22T10:00:00.000Z',
      comments: [],
      attachments: [],
    },
    {
      id: 'tk-3',
      ticket_code: 'TIQ-0012',
      title: 'Ajuste cerrado',
      description: 'Resuelto ayer',
      category: 'suggestion',
      status: 'resolved',
      priority: 'low',
      route_context: '#inicio',
      created_by: 'u1',
      assignee_id: 'u1',
      created_at: '2026-12-19T10:00:00.000Z',
      comments: [],
      attachments: [],
    },
  ];

  const html = renderTiquetera({ tickets, users, currentUser: { id: 'u1', time_format: '24h' } });

  assert.match(html, /Total registrados[\s\S]*?>3</);
  assert.match(html, /Activos[\s\S]*?>2</);
  assert.match(html, /Resueltos \/ cerrados[\s\S]*?>1</);
  assert.match(html, /class="grid gap-4 md:grid-cols-2"/);
  assert.match(html, /<a href="#ticketera\/TIQ-0010"/);
  assert.match(html, /<a href="#ticketera\/TIQ-0011"/);
  assert.match(html, /Presupuestos/);
  assert.match(html, /#custom-sector/);
  assert.match(html, /Román Vuné/);
  assert.match(html, /Camila Estudio/);
  assert.match(html, /Sin asignar/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<b>con XSS<\/b>/);
  assert.doesNotMatch(html, /id="ticket-filters-reset"/);

  const byCode = renderTiquetera({ tickets, users, filters: { search: 'tiq-0011' } });
  assert.match(byCode, /TIQ-0011/);
  assert.doesNotMatch(byCode, /TIQ-0010/);
  assert.match(byCode, /id="ticket-filters-reset"/);

  const byUnassigned = renderTiquetera({ tickets, users, filters: { assignee: 'unassigned' } });
  assert.match(byUnassigned, /TIQ-0011/);
  assert.doesNotMatch(byUnassigned, /TIQ-0010/);
  assert.doesNotMatch(byUnassigned, /TIQ-0012/);

  const byAllFilters = renderTiquetera({
    tickets,
    users,
    filters: {
      category: 'bug',
      status: 'in_progress',
      priority: 'critical',
      sector: '#presupuestos',
      assignee: 'u2',
    },
  });
  assert.match(byAllFilters, /TIQ-0010/);
  assert.doesNotMatch(byAllFilters, /TIQ-0011/);
  assert.doesNotMatch(byAllFilters, /TIQ-0012/);

  // Accessibility regression guard: ticket card link must not suppress :focus-visible outline without replacement
  const cardLinkClasses = html.match(/class="([^"]*ticket-card-link[^"]*)"/)?.[1] || '';
  assert.ok(cardLinkClasses.length > 0);
  assert.equal(
    /\bfocus-visible:outline-none\b/.test(cardLinkClasses),
    false,
    'ticket-card-link no debe usar focus-visible:outline-none porque anula el foco visible --vune-cyan sin reemplazo'
  );
});

// ============================================================================
// 4. R2 — Dedicated detail view, timeline, mentions, attachments & workflow
// ============================================================================

test('R2 renderTiquetera muestra vista dedicada, campos condicionales de error, adjuntos hidratados y fallback not-found', () => {
  const users = [
    { id: 'u1', name: 'Román Vuné', initials: 'RV' },
    { id: 'u2', name: 'Camila Estudio', initials: 'CE' },
  ];
  const bugTicket = {
    id: 'tk-bug',
    ticket_code: 'TIQ-0020',
    title: 'Crash al guardar',
    description: 'Descripción completa del error.',
    category: 'bug',
    status: 'closed',
    priority: 'high',
    route_context: '#mi-ruta-custom',
    close_reason: 'duplicate',
    resolution_summary: 'Ya se corrigió en TIQ-0018',
    closed_at: '2026-12-28T16:00:00.000Z',
    created_by: 'u1',
    assignee_id: 'u2',
    participant_ids: ['u1', 'u2'],
    created_at: '2026-12-28T10:00:00.000Z',
    updated_at: '2026-12-28T16:00:00.000Z',
    bug_steps: '1. Entrar\n2. Guardar',
    bug_expected: 'Guarda OK',
    bug_actual: 'Tira error',
    bug_environment: 'Chrome 131 · macOS',
    attachments: [
      {
        id: 'att-img',
        ticket_id: 'tk-bug',
        file_name: 'error.png',
        file_path: 'tickets/tk-bug/error.png',
        mime_type: 'image/png',
        file_size: 4096,
        uploaded_by: 'u1',
        created_at: '2026-12-28T10:05:00.000Z',
      },
      {
        id: 'att-pdf',
        ticket_id: 'tk-bug',
        file_name: 'detalle.pdf',
        file_path: 'tickets/tk-bug/detalle.pdf',
        mime_type: 'application/pdf',
        file_size: 102400,
        uploaded_by: 'u2',
        created_at: '2026-12-28T10:06:00.000Z',
      },
    ],
    comments: [],
    activities: [],
  };

  // Map hydration + designer permissions (u1 can delete att-img, NOT att-pdf)
  const mapUrls = new Map([['tickets/tk-bug/error.png', 'https://cdn.example.com/signed-img']]);
  const detailDesignerHtml = renderTiquetera({
    tickets: [bugTicket],
    users,
    currentUser: { id: 'u1', role: 'designer', time_format: '24h' },
    selectedTicketCode: 'tiq-0020',
    attachmentUrls: mapUrls,
  });

  assert.match(detailDesignerHtml, /href="#ticketera"[^>]*>← Volver al listado<\/a>/);
  assert.match(detailDesignerHtml, /Detalles técnicos del error/);
  assert.match(detailDesignerHtml, /Pasos para reproducir/);
  assert.match(detailDesignerHtml, /Resultado esperado/);
  assert.match(detailDesignerHtml, /Resultado obtenido/);
  assert.match(detailDesignerHtml, /Navegador \/ dispositivo/);
  assert.match(detailDesignerHtml, /Ticket cerrado/);
  assert.match(detailDesignerHtml, /Duplicado/);
  assert.match(detailDesignerHtml, /Ya se corrigió en TIQ-0018/);
  assert.match(detailDesignerHtml, /data-attachment-preview-path="tickets\/tk-bug\/error\.png"[^>]*src="https:\/\/cdn\.example\.com\/signed-img"/);
  assert.match(detailDesignerHtml, /class="ticket-attachment-download/);
  assert.match(detailDesignerHtml, /data-attachment-id="att-img"[^>]*aria-label="Eliminar error\.png"/);
  assert.doesNotMatch(detailDesignerHtml, /data-attachment-id="att-pdf"[^>]*aria-label="Eliminar detalle\.pdf"/);
  assert.match(detailDesignerHtml, /class="ticket-reopen-btn/);
  assert.match(detailDesignerHtml, /<option value="#mi-ruta-custom" selected>#mi-ruta-custom<\/option>/);

  // Plain object hydration + admin can delete all attachments
  const detailAdminHtml = renderTiquetera({
    tickets: [bugTicket],
    users,
    currentUser: { id: 'u99', role: 'admin', time_format: '24h' },
    selectedTicketCode: 'TIQ-0020',
    attachmentUrls: { 'tickets/tk-bug/error.png': 'https://cdn.example.com/obj-img' },
  });
  assert.match(detailAdminHtml, /src="https:\/\/cdn\.example\.com\/obj-img"/);
  assert.match(detailAdminHtml, /data-attachment-id="att-pdf"[^>]*aria-label="Eliminar detalle\.pdf"/);

  // Category === 'bug' with empty bug_* fields renders fallback copy; status === 'resolved' renders banner
  const emptyBugResolvedHtml = renderTiquetera({
    tickets: [
      {
        ...bugTicket,
        id: 'tk-bug-empty',
        ticket_code: 'TIQ-0022',
        status: 'resolved',
        close_reason: 'resolved',
        resolved_at: '2026-12-28T17:00:00.000Z',
        closed_at: null,
        resolution_summary: 'Corregido en deploy',
        bug_steps: null,
        bug_expected: '',
        bug_actual: '   ',
        bug_environment: null,
      },
    ],
    users,
    currentUser: { id: 'u1', role: 'designer' },
    selectedTicketCode: 'TIQ-0022',
  });
  assert.match(emptyBugResolvedHtml, /Sin detalles técnicos registrados\./);
  assert.match(emptyBugResolvedHtml, /Ticket resuelto/);
  assert.match(emptyBugResolvedHtml, /Corregido en deploy/);
  assert.match(emptyBugResolvedHtml, /class="ticket-reopen-btn/);

  // Category != 'bug' omits bug details section even if stale fields exist
  const ideaHtml = renderTiquetera({
    tickets: [{ ...bugTicket, id: 'tk-idea', ticket_code: 'TIQ-0021', category: 'idea', status: 'open' }],
    users,
    currentUser: { id: 'u1', role: 'designer' },
    selectedTicketCode: 'TIQ-0021',
  });
  assert.doesNotMatch(ideaHtml, /Detalles técnicos del error/);
  assert.doesNotMatch(ideaHtml, /class="ticket-reopen-btn/);

  // Not-found fallback
  const notFoundHtml = renderTiquetera({
    tickets: [bugTicket],
    users,
    selectedTicketCode: 'TIQ-9999',
  });
  assert.match(notFoundHtml, /Ticket no encontrado/);
  assert.match(notFoundHtml, /TIQ-9999/);
  assert.match(notFoundHtml, /← Volver al listado/);
});

test('R2 renderTiquetera unifica cronología con los 10 ticket_activities, menciones @Nombre y fallback review_notes sin duplicar', () => {
  const users = [
    { id: 'u1', name: 'Román Vuné', initials: 'RV' },
    { id: 'u2', name: 'Camila Estudio', initials: 'CE' },
  ];
  const baseTicket = {
    id: 'tk-tl',
    ticket_code: 'TIQ-0030',
    title: 'Timeline completo',
    description: 'Probando los 10 eventos',
    category: 'suggestion',
    status: 'resolved',
    priority: 'medium',
    review_notes: 'Nota histórica única',
    reviewed_by: 'u2',
    reviewed_at: '2026-12-28T09:30:00.000Z',
    created_by: 'u1',
    created_at: '2026-12-28T08:00:00.000Z',
    comments: [
      {
        id: 'cm-1',
        ticket_id: 'tk-tl',
        body: 'Hola @Camila revisá esto porfa',
        created_by: 'u1',
        created_at: '2026-12-28T09:00:00.000Z',
      },
    ],
    attachments: [],
    activities: [
      { id: 'a1', actor_id: 'u1', activity_type: 'created', payload_json: { ticket_code: 'TIQ-0030' }, created_at: '2026-12-28T08:00:00.000Z' },
      { id: 'a2', actor_id: 'u1', activity_type: 'status_changed', payload_json: { from: 'open', to: 'in_review' }, created_at: '2026-12-28T08:10:00.000Z' },
      { id: 'a3', actor_id: 'u1', activity_type: 'priority_changed', payload_json: { from: 'low', to: 'critical' }, created_at: '2026-12-28T08:20:00.000Z' },
      { id: 'a4', actor_id: 'u1', activity_type: 'assignee_changed', payload_json: { from: null, to: 'u2' }, created_at: '2026-12-28T08:30:00.000Z' },
      { id: 'a5', actor_id: 'u1', activity_type: 'participants_changed', payload_json: { participant_ids: ['u1', 'u2'] }, created_at: '2026-12-28T08:40:00.000Z' },
      { id: 'a6', actor_id: 'u2', activity_type: 'attachment_added', payload_json: { file_name: 'evidencia.png' }, created_at: '2026-12-28T08:50:00.000Z' },
      { id: 'a7', actor_id: 'u2', activity_type: 'resolved', payload_json: { from: 'in_review', to: 'resolved', summary: 'Arreglado' }, created_at: '2026-12-28T10:00:00.000Z' },
      { id: 'a8', actor_id: 'u2', activity_type: 'closed', payload_json: { from: 'resolved', to: 'closed', reason: 'wont_do', summary: 'Cerrado' }, created_at: '2026-12-28T10:10:00.000Z' },
      { id: 'a9', actor_id: 'u1', activity_type: 'reopened', payload_json: { from: 'closed', to: 'waiting_response', summary: 'Falta validar' }, created_at: '2026-12-28T10:20:00.000Z' },
    ],
  };

  // Case 1: review_notes fallback synthesized when legacy_review_note is NOT in activities
  const htmlWithFallback = renderTiquetera({
    tickets: [baseTicket],
    users,
    currentUser: { id: 'u1', role: 'designer', time_format: '24h' },
    selectedTicketCode: 'TIQ-0030',
  });

  assert.match(htmlWithFallback, /creó el ticket/);
  assert.match(htmlWithFallback, /Abierto.*En revisión/);
  assert.match(htmlWithFallback, /Baja.*Crítica/);
  assert.match(htmlWithFallback, /Sin asignar.*Camila Estudio/);
  assert.match(htmlWithFallback, /actualizó los participantes: <strong>Román Vuné, Camila Estudio<\/strong>/);
  assert.match(htmlWithFallback, /adjuntó <strong>evidencia\.png<\/strong>/);
  assert.match(htmlWithFallback, /marcó el ticket como <strong>Resuelto<\/strong>: “Arreglado”/);
  assert.match(htmlWithFallback, /cerró el ticket \(No se realizará\): “Cerrado”/);
  assert.match(htmlWithFallback, /reabrió el ticket en estado <strong>Pendiente de respuesta<\/strong>: “Falta validar”/);
  assert.equal((htmlWithFallback.match(/Nota histórica única/g) || []).length, 1);

  // @Nombre mention highlighting & chips, and textarea WITHOUT HTML5 required
  assert.match(htmlWithFallback, /<mark [^>]*>@Camila<\/mark>/);
  assert.match(htmlWithFallback, /class="ticket-mention-chip[^>]*data-mention-token="Román"/);
  assert.match(htmlWithFallback, /class="ticket-mention-chip[^>]*data-mention-token="Camila"/);
  const textareaTag = htmlWithFallback.match(/<textarea[^>]*name="body"[^>]*>/)?.[0] || '';
  assert.ok(textareaTag.length > 0);
  assert.equal(/\srequired(\s|>)/.test(textareaTag), false, 'El textarea de comentario no debe tener required HTML5 para permitir adjuntos sin texto');

  // Chronological order: created (08:00) -> comment (09:00) -> legacy_review_note (09:30) -> resolved (10:00)
  const posCreated = htmlWithFallback.indexOf('creó el ticket');
  const posComment = htmlWithFallback.indexOf('Hola ');
  const posLegacy = htmlWithFallback.indexOf('Nota histórica única');
  const posResolved = htmlWithFallback.indexOf('marcó el ticket como');
  assert.ok(posCreated < posComment && posComment < posLegacy && posLegacy < posResolved);

  // Case 2: legacy_review_note already present in activities -> NO duplicate fallback
  const htmlWithoutDup = renderTiquetera({
    tickets: [
      {
        ...baseTicket,
        activities: [
          ...baseTicket.activities,
          {
            id: 'a10',
            actor_id: 'u2',
            activity_type: 'legacy_review_note',
            payload_json: { note: 'Nota histórica única' },
            created_at: '2026-12-28T09:30:00.000Z',
          },
        ],
      },
    ],
    users,
    currentUser: { id: 'u1', role: 'designer', time_format: '24h' },
    selectedTicketCode: 'TIQ-0030',
  });
  assert.equal((htmlWithoutDup.match(/Nota histórica única/g) || []).length, 1);
});

// ============================================================================
// 5. Interactive bindings: R2 workflow/comments & R3 create modal
// ============================================================================

test('R2 bindTiquetera valida resolución/cierre, revierte select al cancelar/Escape, serializa participantes y permite comentario solo con adjunto', async () => {
  const prevDoc = globalThis.document;
  const ticket = {
    id: 'tk-int',
    ticket_code: 'TIQ-0040',
    status: 'in_progress',
    participant_ids: ['u1'],
    attachments: [{ id: 'a1', file_path: 'tickets/tk-int/foto.png', mime_type: 'image/png' }],
  };

  const detailRoot = createMockElement('', { dataset: { ticketId: 'tk-int' } });
  const statusSelect = createMockElement('', {
    value: 'in_progress',
    dataset: { ticketId: 'tk-int', currentStatus: 'in_progress' },
  });
  const resDialog = createMockElement('ticket-resolution-dialog');
  const resForm = createMockElement('ticket-resolution-form');
  const resTitle = createMockElement('ticket-resolution-title');
  const closeReasonWrap = createMockElement('ticket-close-reason-wrap', { classes: ['hidden'] });
  const closeReasonInput = createMockElement('ticket-close-reason-input', { value: 'wont_do' });
  const resSummaryInput = createMockElement('ticket-resolution-summary-input');
  const resError = createMockElement('ticket-resolution-error');
  const resSubmit = createMockElement('ticket-resolution-submit');
  const resCancel = createMockElement('', { classes: ['ticket-resolution-cancel'] });

  const cb1 = createMockElement('', { checked: true, value: 'u1', dataset: { ticketId: 'tk-int' } });
  const cb2 = createMockElement('', { checked: false, value: 'u2', dataset: { ticketId: 'tk-int' } });

  const commentTextarea = createMockElement('ticket-comment-input-tk-int');
  const commentError = createMockElement('');
  const commentFileInput = createMockElement('');
  const commentPendingList = createMockElement('', { classes: ['hidden'] });
  const commentSubmitBtn = createMockElement('');
  const commentForm = createMockElement('', { dataset: { ticketId: 'tk-int' } });
  commentForm.querySelector = (sel) => ({
    'textarea[name="body"]': commentTextarea,
    '.ticket-comment-error': commentError,
    '.ticket-comment-file-input': commentFileInput,
    '.ticket-comment-pending-files': commentPendingList,
    '[type="submit"]': commentSubmitBtn,
  }[sel] || null);
  commentForm.querySelectorAll = () => [];

  const updateCalls = [];
  const commentCalls = [];
  let resolveSlowUpdate;
  let slowMode = false;

  try {
    globalThis.document = {
      querySelector: (sel) => ({
        '.ticket-detail-view': detailRoot,
        '.ticket-detail-status-select': statusSelect,
        '#ticket-resolution-dialog': resDialog,
        '#ticket-resolution-form': resForm,
        '#ticket-resolution-title': resTitle,
        '#ticket-close-reason-wrap': closeReasonWrap,
        '#ticket-close-reason-input': closeReasonInput,
        '#ticket-resolution-summary-input': resSummaryInput,
        '#ticket-resolution-error': resError,
        '#ticket-resolution-submit': resSubmit,
        '.ticket-comment-form': commentForm,
      }[sel] || null),
      querySelectorAll: (sel) => ({
        '.ticket-resolution-cancel': [resCancel],
        '.ticket-detail-participant-checkbox': [cb1, cb2],
      }[sel] || []),
    };

    bindTiquetera({
      tickets: [ticket],
      users: [
        { id: 'u1', name: 'Román' },
        { id: 'u2', name: 'Camila' },
      ],
      currentUser: { id: 'u1', role: 'designer' },
      selectedTicketCode: 'TIQ-0040',
      onUpdate: async (id, changes) => {
        updateCalls.push({ id, changes });
        if (slowMode) {
          await new Promise((resolve) => { resolveSlowUpdate = resolve; });
        }
      },
      onAddComment: async (ticketId, body, files) => {
        commentCalls.push({ ticketId, body, files });
      },
    });

    // 1. Selecting 'closed' opens dialog; cancelling/Escape reverts select to 'in_progress'
    statusSelect.value = 'closed';
    await statusSelect.dispatch('change');
    assert.equal(resDialog.open, true);
    assert.equal(closeReasonWrap.classList.contains('hidden'), false);
    await resDialog.dispatch('cancel');
    assert.equal(statusSelect.value, 'in_progress');

    // 2. Submitting empty resolution_summary shows error without calling onUpdate
    statusSelect.value = 'resolved';
    await statusSelect.dispatch('change');
    assert.equal(closeReasonWrap.classList.contains('hidden'), true);
    resSummaryInput.value = '   ';
    await resForm.dispatch('submit');
    assert.match(resError.textContent, /explicación/i);
    assert.equal(updateCalls.length, 0);

    // 3. Valid resolution submits payload
    resSummaryInput.value = 'Listo en producción';
    await resForm.dispatch('submit');
    assert.deepEqual(updateCalls[0], {
      id: 'tk-int',
      changes: { status: 'resolved', resolution_summary: 'Listo en producción', close_reason: 'resolved' },
    });

    // 4. Participant checkboxes serialize while in-flight
    slowMode = true;
    cb2.checked = true;
    const pendingToggle = cb2.dispatch('change');
    assert.equal(cb1.disabled, true);
    assert.equal(cb2.disabled, true);
    resolveSlowUpdate();
    await pendingToggle;
    assert.equal(cb1.disabled, false);
    assert.equal(cb2.disabled, false);
    assert.deepEqual(updateCalls[1], {
      id: 'tk-int',
      changes: { participant_ids: ['u1', 'u2'] },
    });

    // 5. Empty comment + no files fails validation; empty comment + file succeeds
    commentTextarea.value = '   ';
    await commentForm.dispatch('submit');
    assert.match(commentError.textContent, /comentario o adjuntá/i);
    assert.equal(commentCalls.length, 0);

    const fakeFile = { name: 'captura.png', size: 1200, type: 'image/png' };
    commentFileInput.files = [fakeFile];
    await commentFileInput.dispatch('change');
    await commentForm.dispatch('submit');
    assert.equal(commentCalls.length, 1);
    assert.equal(commentCalls[0].ticketId, 'tk-int');
    assert.equal(commentCalls[0].body, '');
    assert.equal(commentCalls[0].files.length, 1);
    assert.equal(commentCalls[0].files[0].name, 'captura.png');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('R3 renderTiquetera y bindTiquetera excluyen #ticketera/* de ruta prellenada, alternan #ticket-bug-fields y aceptan paste', async () => {
  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevFormData = globalThis.FormData;

  try {
    globalThis.window = { location: { hash: '#ticketera/TIQ-0010' } };
    const htmlFromTicketera = renderTiquetera({
      tickets: [],
      users: [{ id: 'u1', name: 'Román' }],
    });
    assert.match(htmlFromTicketera, /id="new-ticket-dialog"[^>]*closedby="closerequest"/);
    assert.match(htmlFromTicketera, /id="ticket-assignee-input"/);
    assert.match(htmlFromTicketera, /class="ticket-create-participant-checkbox/);
    assert.match(htmlFromTicketera, /id="ticket-bug-fields"/);
    assert.match(htmlFromTicketera, /id="ticket-attachments-input"/);
    assert.match(htmlFromTicketera, /id="ticket-pending-files"/);
    assert.doesNotMatch(htmlFromTicketera, /<option value="#ticketera" selected>/);

    globalThis.window = { location: { hash: '#presupuestos' } };
    const htmlFromPresupuestos = renderTiquetera({
      tickets: [],
      users: [{ id: 'u1', name: 'Román' }],
    });
    assert.match(htmlFromPresupuestos, /<option value="#presupuestos" selected>Presupuestos<\/option>/);

    const dialog = createMockElement('new-ticket-dialog');
    const form = createMockElement('new-ticket-form');
    const categorySelect = createMockElement('ticket-category-input', { value: 'bug' });
    const bugFields = createMockElement('ticket-bug-fields');
    const pendingList = createMockElement('ticket-pending-files', { classes: ['hidden'] });
    const pendingInput = createMockElement('ticket-attachments-input');
    const formError = createMockElement('ticket-form-error');
    const submitBtn = createMockElement('ticket-submit-btn');

    globalThis.document = {
      querySelector: (sel) => ({
        '#new-ticket-dialog': dialog,
        '#new-ticket-form': form,
        '#ticket-category-input': categorySelect,
        '#ticket-bug-fields': bugFields,
        '#ticket-pending-files': pendingList,
        '#ticket-attachments-input': pendingInput,
        '#ticket-form-error': formError,
        '#ticket-submit-btn': submitBtn,
      }[sel] || null),
      querySelectorAll: () => [],
    };

    const createdInputs = [];
    class FakeFormData {
      get(key) {
        return {
          title: 'Bug pegado',
          category: 'idea',
          priority: 'high',
          route_context: '#proyectos',
          assignee_id: '',
          description: 'Con imagen pegada',
          bug_steps: 'Ignorado porque es idea',
        }[key] ?? '';
      }
      getAll(key) {
        return key === 'participant_ids' ? ['u1', 'u1'] : [];
      }
    }
    globalThis.FormData = FakeFormData;

    bindTiquetera({
      tickets: [],
      users: [{ id: 'u1', name: 'Román' }],
      onCreate: async (payload) => { createdInputs.push(payload); },
    });

    assert.equal(bugFields.classList.contains('hidden'), false);
    categorySelect.value = 'idea';
    await categorySelect.dispatch('change');
    assert.equal(bugFields.classList.contains('hidden'), true);

    const pastedPng = { name: 'pegado.png', size: 2048, type: 'image/png' };
    await dialog.dispatch('paste', {
      clipboardData: {
        items: [{ kind: 'file', getAsFile: () => pastedPng }],
      },
    });
    assert.equal(pendingList.classList.contains('hidden'), false);
    assert.match(pendingList.innerHTML, /pegado\.png/);

    await form.dispatch('submit');
    assert.equal(createdInputs.length, 1);
    assert.equal(createdInputs[0].title, 'Bug pegado');
    assert.equal(createdInputs[0].category, 'idea');
    assert.equal(createdInputs[0].assignee_id, null);
    assert.deepEqual(createdInputs[0].participant_ids, ['u1']);
    assert.equal(createdInputs[0].bug_steps, null);
    assert.equal(createdInputs[0].files.length, 1);
    assert.equal(createdInputs[0].files[0].name, 'pegado.png');
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    globalThis.FormData = prevFormData;
  }
});

// ============================================================================
// 6. Source wiring regression guards (src/main.js)
// ============================================================================

test('src/main.js mantiene llamadas posicionales a uploadTicketAttachments, ruteo #ticketera/TIQ-XXXX y pasa users', async () => {
  const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

  assert.doesNotMatch(
    mainSource,
    /uploadTicketAttachments\(\s*\{/,
    'uploadTicketAttachments recibe argumentos posicionales (ticketId, files, options), nunca un objeto'
  );
  assert.match(mainSource, /uploadTicketAttachments\(created\.id,\s*fileList\)/);
  assert.match(mainSource, /uploadTicketAttachments\(ticketId,\s*fileList,\s*\{\s*commentId:\s*comment\.id\s*\}\)/);
  assert.match(mainSource, /function parseHashRoute\(\)/);
  assert.match(mainSource, /selectedTicketCode/);
  assert.match(mainSource, /renderTiquetera\(\{[\s\S]*?users:\s*workspace\?\.users \?\? \[\][\s\S]*?selectedTicketCode/);
  assert.match(mainSource, /bindTiquetera\(\{[\s\S]*?users:\s*workspace\?\.users \?\? \[\][\s\S]*?selectedTicketCode/);
});
