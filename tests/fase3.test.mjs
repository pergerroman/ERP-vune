import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { createEventBus, workspaceEvents } from '../src/services/events.js';
import {
  recomputeWorkspaceState,
  removeClientInWorkspace,
  removeProjectInWorkspace,
  removeTaskInWorkspace,
  removeTimeEntryInWorkspace,
  upsertClientInWorkspace,
  upsertNotificationInWorkspace,
  upsertProjectInWorkspace,
  upsertTaskInWorkspace,
  upsertTimeEntryInWorkspace,
} from '../src/services/workspace.js';
import {
  REALTIME_SHARED_TABLES,
  WORKSPACE_REALTIME_CHANNEL,
  subscribeWorkspaceRealtime,
  syncRealtimeAuth,
} from '../src/services/realtime.js';
import {
  DEFAULT_TIMEZONE,
  formatClockTime,
  formatDateTime,
  formatTimeInputInTimezone,
  localDateKey,
  parseLocalDate,
  parseZonedDateTime,
} from '../src/utils/formatters.js';
import { formatDate } from '../src/utils/html.js';
import {
  SUPPORT_MENTION_IDENTITY,
  buildCreateTicketPayload,
  buildUpdateTicketPayload,
  extractMentionTargets,
  hasSupportMention,
  sortTicketRelations,
} from '../src/services/tickets.js';
import { formatNotificationSummary } from '../src/services/notifications.js';
import {
  bindTiquetera,
  renderTiquetera,
  updateTiqueteraDetailLive,
} from '../src/pages/Tiquetera.js';
import { renderShell, updateShellChrome } from '../src/components/Shell.js';
import { bindNewTaskModal, renderNewTaskModal } from '../src/components/TaskModal.js';
import { renderLogin } from '../src/pages/Login.js';
import { renderConfiguracion } from '../src/pages/PerfilConfig.js';
import { renderFacturacionReportes } from '../src/pages/FacturacionReportes.js';
import { renderPresupuestos } from '../src/pages/Presupuestos.js';
import { renderProyectos } from '../src/pages/Proyectos.js';
import {
  clients as runtimeClients,
  projects as runtimeProjects,
  tasks as runtimeTasks,
  timeEntries as runtimeTimeEntries,
} from '../src/data/mock-data.js';
import { changelog } from '../src/data/changelog.js';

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

function createMockElement(id = '', { tagName = 'DIV', classes = [], value = '', checked = false, dataset = {} } = {}) {
  const listeners = {};
  return {
    id,
    tagName,
    value,
    checked,
    disabled: false,
    open: false,
    innerHTML: '',
    textContent: '',
    files: [],
    options: [],
    selectionStart: 0,
    selectionEnd: 0,
    dataset: { ...dataset },
    style: {},
    listeners,
    _attrs: {},
    children: [],
    classList: createClassList(classes),
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return this._attrs[k]; },
    removeAttribute(k) { delete this._attrs[k]; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] || []).filter((cb) => cb !== fn);
    },
    async dispatch(type, event = {}) {
      const ev = { preventDefault() {}, target: this, currentTarget: this, ...event };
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
    appendChild(child) { this.children.push(child); return child; },
    remove() {},
    contains() { return false; },
    matches() { return false; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}

// ============================================================================
// 1. Migración 028_fase3_realtime_and_tickets_links.sql
// ============================================================================

test('028_fase3_realtime_and_tickets_links.sql publica exactamente las 13 tablas operativas, excluye sensibles y mantiene REPLICA IDENTITY DEFAULT', async () => {
  const sql = await readFile(
    new URL('../supabase/migrations/028_fase3_realtime_and_tickets_links.sql', import.meta.url),
    'utf8'
  );

  // Bloque DO $$ idempotente verificando pg_publication y pg_publication_tables
  assert.match(sql, /do\s*\$\$[\s\S]*?from pg_publication\s+where pubname = 'supabase_realtime'[\s\S]*?create publication supabase_realtime/i);
  assert.match(sql, /from pg_publication_tables[\s\S]*?pubname = 'supabase_realtime'[\s\S]*?schemaname = 'public'[\s\S]*?tablename = v_table/i);
  assert.match(sql, /alter publication supabase_realtime add table public\.%I/i);

  const arrayBlock = sql.match(/v_realtime_tables\s+text\[\]\s*:=\s*array\[([\s\S]*?)\]/i)?.[1] || '';
  const publishedTables = Array.from(arrayBlock.matchAll(/'([a-z_]+)'/g)).map((m) => m[1]);
  assert.deepEqual(publishedTables, [
    'clients',
    'prospects',
    'projects',
    'project_stages',
    'tasks',
    'time_entries',
    'quotes',
    'documents',
    'notifications',
    'tickets',
    'ticket_comments',
    'ticket_attachments',
    'ticket_activities',
  ]);
  assert.equal(publishedTables.length, 13);

  for (const excluded of ['audit_logs', 'user_emails', 'profiles', 'app_settings', 'user_kpis', 'project_templates']) {
    assert.equal(publishedTables.includes(excluded), false, `${excluded} no debe publicarse en supabase_realtime`);
    assert.doesNotMatch(sql, new RegExp(`add table\\s+(?:public\\.)?${excluded}\\b`, 'i'));
  }
  assert.doesNotMatch(sql, /add table\s+private\./i);
  assert.doesNotMatch(sql, /replica identity full/i);
});

test('028_fase3_realtime_and_tickets_links.sql valida FKs en tickets, coherencia cruzada, @Soporte, citas mismo-ticket y cero backdoors Auth', async () => {
  const sql = await readFile(
    new URL('../supabase/migrations/028_fase3_realtime_and_tickets_links.sql', import.meta.url),
    'utf8'
  );

  // Columnas e índices en public.tickets
  assert.match(sql, /add column if not exists client_id uuid references public\.clients\(id\) on delete set null/i);
  assert.match(sql, /add column if not exists project_id uuid references public\.projects\(id\) on delete set null/i);
  assert.match(sql, /add column if not exists task_id uuid references public\.tasks\(id\) on delete set null/i);
  assert.match(sql, /add column if not exists support_requested boolean not null default false/i);
  assert.match(sql, /add column if not exists support_requested_at timestamptz/i);
  assert.match(sql, /create index if not exists idx_tickets_client_id/i);
  assert.match(sql, /create index if not exists idx_tickets_project_id/i);
  assert.match(sql, /create index if not exists idx_tickets_task_id/i);
  assert.match(sql, /create index if not exists idx_tickets_support_requested/i);

  // Coherencia cruzada task_id -> project_id -> client_id y @Soporte en tickets_insert_defaults & tickets_touch_meta
  for (const fnName of ['tickets_insert_defaults', 'tickets_touch_meta']) {
    const fn = sql.match(new RegExp(`create or replace function private\\.${fnName}\\(\\)([\\s\\S]*?)\\$\\$;`, 'i'))?.[0] || '';
    assert.ok(fn.length > 0, `Debe existir private.${fnName}()`);
    assert.match(fn, /La tarea seleccionada no pertenece al proyecto indicado\./);
    assert.match(fn, /El proyecto seleccionado no pertenece al cliente indicado\./);
    assert.match(fn, /\(\^\|\[\\s\(\]\)@soporte\(\?=\$\|\[\\s\.,;:!\?\)\]\|\$\)/i);
    assert.match(sql, new RegExp(`revoke execute on function private\\.${fnName}\\(\\) from public,\\s*anon,\\s*authenticated`, 'i'));
  }

  // ticket_comments: columnas, no self-reply, trigger unificado y guarda mismo-ticket
  assert.match(sql, /add column if not exists reply_to_comment_id uuid references public\.ticket_comments\(id\) on delete set null/i);
  assert.match(sql, /ticket_comments_no_self_reply[\s\S]*?check\s*\(reply_to_comment_id is null or reply_to_comment_id <> id\)/i);
  assert.match(sql, /drop trigger if exists trg_ticket_comments_insert_defaults on public\.ticket_comments/i);
  assert.match(sql, /create trigger trg_ticket_comments_prepare[\s\S]*?before insert or update on public\.ticket_comments/i);

  const prepareFn = sql.match(/create or replace function private\.ticket_comments_prepare\(\)[\s\S]*?\$\$;/i)?.[0] || '';
  assert.ok(prepareFn.length > 0);
  assert.match(prepareFn, /v_reply_ticket_id is distinct from new\.ticket_id/i);
  assert.match(prepareFn, /Solo podés citar comentarios del mismo ticket\./);
  assert.match(prepareFn, /new\.ticket_id := old\.ticket_id/);
  assert.match(prepareFn, /new\.created_by := old\.created_by/);
  assert.match(prepareFn, /new\.created_at := old\.created_at/);
  assert.match(prepareFn, /\(\^\|\[\\s\(\]\)@soporte\(\?=\$\|\[\\s\.,;:!\?\)\]\|\$\)/i);

  // notify_ticket_comment: single merged UPDATE + email_confirmed_at is not null + precedencia
  const notifyFn = sql.match(/create or replace function private\.notify_ticket_comment\(\)[\s\S]*?\$\$;/i)?.[0] || '';
  assert.ok(notifyFn.length > 0);
  const ticketUpdates = notifyFn.match(/update public\.tickets\b/gi) || [];
  assert.equal(ticketUpdates.length, 1, 'notify_ticket_comment debe ejecutar un único UPDATE sobre public.tickets');
  assert.doesNotMatch(notifyFn, /insert into public\.ticket_activities/i, 'notify_ticket_comment no debe duplicar actividades');
  assert.match(notifyFn, /join auth\.users u on u\.id = p\.id/i);
  assert.match(notifyFn, /u\.email_confirmed_at is not null/i);
  assert.match(notifyFn, /p\.role = 'admin'/i);
  assert.match(notifyFn, /'support_mentioned'[\s\S]*?1 as prio[\s\S]*?'mentioned'[\s\S]*?2 as prio[\s\S]*?'comment'[\s\S]*?3 as prio/i);

  // record_ticket_insert_activity también filtra email_confirmed_at is not null para admins
  const insertActFn = sql.match(/create or replace function private\.record_ticket_insert_activity\(\)[\s\S]*?\$\$;/i)?.[0] || '';
  assert.match(insertActFn, /join auth\.users u on u\.id = p\.id[\s\S]*?u\.email_confirmed_at is not null/i);

  // Cero puertas traseras de Auth
  assert.doesNotMatch(sql, /insert into auth\.users/i);
  assert.doesNotMatch(sql, /insert into public\.profiles/i);
  assert.doesNotMatch(sql, /approved_team_emails/i);
  assert.doesNotMatch(sql, /create or replace function public\.is_internal_team/i);
  assert.doesNotMatch(sql, /create or replace function public\.is_admin/i);
  assert.doesNotMatch(sql, /grant\s+.*\s+to\s+anon\b/i);
});

// ============================================================================
// 2. events.js & workspace.js (+ mock-data.js sync)
// ============================================================================

test('events.js createEventBus soporta on/off/emit/clear y desuscripción segura durante emit', () => {
  const bus = createEventBus();
  const seen = [];
  let unsubB = null;

  const listenerA = (detail) => {
    seen.push(`A:${detail.id}`);
    unsubB?.();
  };
  const listenerB = (detail) => {
    seen.push(`B:${detail.id}`);
  };
  const listenerC = (detail) => {
    seen.push(`C:${detail.id}`);
  };

  const unsubA = bus.on('domain:tasks', listenerA);
  unsubB = bus.on('domain:tasks', listenerB);
  bus.on('domain:tasks', listenerC);

  bus.emit('domain:tasks', { id: 1 });
  // listenerB todavía estaba en el snapshot del emit, pero tras unsubB no vuelve a correr
  assert.deepEqual(seen, ['A:1', 'B:1', 'C:1']);

  seen.length = 0;
  bus.emit('domain:tasks', { id: 2 });
  assert.deepEqual(seen, ['A:2', 'C:2']);

  bus.off('domain:tasks', listenerC);
  bus.emit('domain:tasks', { id: 3 });
  assert.deepEqual(seen, ['A:2', 'C:2', 'A:3']);

  unsubA();
  bus.emit('domain:tasks', { id: 4 });
  assert.deepEqual(seen, ['A:2', 'C:2', 'A:3']);

  bus.on('workspace:changed', (d) => seen.push(`W:${d.id}`));
  bus.clear();
  bus.emit('workspace:changed', { id: 5 });
  assert.deepEqual(seen, ['A:2', 'C:2', 'A:3']);
});

test('workspace.js recomputeWorkspaceState filtra tareas/entradas de proyectos en papelera, sincroniza mock-data.js y mutadores incrementales operan con precisión', () => {
  const eventsLog = [];
  const unsubTasks = workspaceEvents.on('domain:tasks', (e) => eventsLog.push(e));
  const unsubProjects = workspaceEvents.on('domain:projects', (e) => eventsLog.push(e));
  const unsubEntries = workspaceEvents.on('domain:timeEntries', (e) => eventsLog.push(e));

  try {
    const workspace = recomputeWorkspaceState({
      rawClients: [{ id: 'c1', name: 'Cliente Uno', color_hex: '#32C8E1' }],
      rawProjects: [{ id: 'p-active', client_id: 'c1', name: 'Proyecto Activo', billing_type: 'hourly', color_hex: '#5B3321', deleted_at: null }],
      rawTrashedProjects: [{ id: 'p-trash', client_id: 'c1', name: 'Proyecto Papelera', billing_type: 'hourly', deleted_at: '2026-12-20T10:00:00Z' }],
      rawTasks: [
        { id: 't-active', project_id: 'p-active', name: 'Tarea activa', status: 'todo', is_billable: true },
        { id: 't-trash', project_id: 'p-trash', name: 'Tarea en papelera', status: 'todo', is_billable: true },
      ],
      rawStages: [],
      rawEntries: [
        { id: 'e-active', project_id: 'p-active', task_id: 't-active', user_id: 'u1', started_at: '2026-12-29T10:00:00.000Z', ended_at: '2026-12-29T11:00:00.000Z', is_billable: true },
        { id: 'e-trash', project_id: 'p-trash', task_id: 't-trash', user_id: 'u1', started_at: '2026-12-29T12:00:00.000Z', ended_at: '2026-12-29T13:00:00.000Z', is_billable: true },
      ],
      users: [{ id: 'u1', full_name: 'Román Vuné', avatar_initials: 'RV', role: 'admin' }],
    });

    // Proyecto en papelera no filtra tareas ni entradas como 'Sin proyecto'
    assert.deepEqual(workspace.tasks.map((t) => t.id), ['t-active']);
    assert.deepEqual(workspace.timeEntries.map((e) => e.id), ['e-active']);
    assert.equal(workspace.tasks[0].project, 'Proyecto Activo');
    assert.equal(workspace.tasks[0].elapsedSeconds, 3600);
    assert.equal(workspace.tasks[0].elapsedLabel, '01:00');
    assert.deepEqual(workspace.trashedProjects.map((p) => p.id), ['p-trash']);

    // Sincronización con mock-data.js
    assert.deepEqual(runtimeClients.map((c) => c.id), ['c1']);
    assert.deepEqual(runtimeProjects.map((p) => p.id), ['p-active']);
    assert.deepEqual(runtimeTasks.map((t) => t.id), ['t-active']);
    assert.deepEqual(runtimeTimeEntries.map((e) => e.id), ['e-active']);

    // upsertTaskInWorkspace + subtarea + idempotencia
    const upParent = upsertTaskInWorkspace(workspace, { id: 't-parent', project_id: 'p-active', name: 'Madre', status: 'todo', is_billable: true });
    assert.equal(upParent.changed, true);
    const upParentIdem = upsertTaskInWorkspace(workspace, { id: 't-parent', project_id: 'p-active', name: 'Madre', status: 'todo', is_billable: true });
    assert.equal(upParentIdem.changed, false);

    upsertTaskInWorkspace(workspace, { id: 't-child', project_id: 'p-active', parent_task_id: 't-parent', name: 'Subtarea', status: 'done', is_billable: true });
    assert.equal(workspace.tasks.find((t) => t.id === 't-parent')?.subtasksCount, 1);
    assert.equal(workspace.tasks.find((t) => t.id === 't-parent')?.subtasksDoneCount, 1);

    // upsertTimeEntryInWorkspace sobre subtarea acumula en tarea madre y actualiza mock-data.js
    const upEntry = upsertTimeEntryInWorkspace(workspace, {
      id: 'e-sub',
      project_id: 'p-active',
      task_id: 't-child',
      user_id: 'u1',
      started_at: '2026-12-29T14:00:00.000Z',
      ended_at: '2026-12-29T14:30:00.000Z',
      is_billable: true,
    });
    assert.equal(upEntry.changed, true);
    assert.equal(workspace.tasks.find((t) => t.id === 't-parent')?.subtasksSeconds, 1800);
    assert.equal(runtimeTimeEntries.some((e) => e.id === 'e-sub'), true);

    // removeTaskInWorkspace elimina madre + subtarea y desvincula e-sub de task_id
    const remParent = removeTaskInWorkspace(workspace, 't-parent');
    assert.equal(remParent.changed, true);
    assert.equal(workspace.tasks.some((t) => t.id === 't-parent' || t.id === 't-child'), false);
    assert.equal(workspace.timeEntries.find((e) => e.id === 'e-sub')?.task_id, null);

    // upsertProjectInWorkspace: transición activo -> papelera oculta t-active/e-active pero conserva _raw
    const toTrash = upsertProjectInWorkspace(workspace, {
      id: 'p-active',
      client_id: 'c1',
      name: 'Proyecto Activo',
      deleted_at: '2026-12-29T15:00:00.000Z',
    });
    assert.equal(toTrash.changed, true);
    assert.equal(workspace.projects.length, 0);
    assert.equal(workspace.trashedProjects.length, 2);
    assert.equal(workspace.tasks.length, 0);
    assert.equal(workspace.timeEntries.length, 0);
    assert.equal(runtimeTasks.length, 0);
    assert.equal(workspace._raw.tasks.some((t) => t.id === 't-active'), true);

    // Transición papelera -> activo vuelve a exponer sus tareas y entradas en memoria
    const restored = upsertProjectInWorkspace(workspace, {
      id: 'p-active',
      client_id: 'c1',
      name: 'Proyecto Activo',
      deleted_at: null,
    });
    assert.equal(restored.changed, true);
    assert.deepEqual(workspace.projects.map((p) => p.id), ['p-active']);
    assert.deepEqual(workspace.tasks.map((t) => t.id), ['t-active']);
    assert.equal(workspace.timeEntries.some((e) => e.id === 'e-active'), true);

    // Eventos emitidos correctamente
    assert.equal(eventsLog.some((e) => e.domain === 'tasks' && e.action === 'upsert'), true);
    assert.equal(eventsLog.some((e) => e.domain === 'tasks' && e.action === 'remove'), true);
    assert.equal(eventsLog.some((e) => e.domain === 'projects' && e.action === 'upsert'), true);
    assert.equal(eventsLog.some((e) => e.domain === 'timeEntries' && e.action === 'upsert'), true);

    // Otras mutaciones incrementales básicas
    assert.equal(upsertClientInWorkspace(workspace, { id: 'c2', name: 'Cliente Dos' }).changed, true);
    assert.equal(removeClientInWorkspace(workspace, 'c2').changed, true);
    assert.equal(removeTimeEntryInWorkspace(workspace, 'e-sub').changed, true);
    assert.equal(upsertNotificationInWorkspace(workspace, { id: 'n1', is_read: false, created_at: '2026-12-29T16:00:00Z' }).changed, true);
    assert.equal(removeProjectInWorkspace(workspace, 'p-trash').changed, true);
    assert.equal(workspace._raw.tasks.some((t) => t.id === 't-trash'), false);
  } finally {
    unsubTasks();
    unsubProjects();
    unsubEntries();
  }
});

// ============================================================================
// 3. realtime.js & contratos de notificaciones/tickets hijos en main.js
// ============================================================================

test('realtime.js define canal único, 12 tablas compartidas + notifications filtrada por user_id, removeChannel y no-op seguro sin config/userId', async () => {
  assert.equal(WORKSPACE_REALTIME_CHANNEL, 'erp-workspace-changes');
  assert.equal(REALTIME_SHARED_TABLES.length, 12);
  assert.equal(REALTIME_SHARED_TABLES.includes('notifications'), false);
  assert.equal(REALTIME_SHARED_TABLES.includes('audit_logs'), false);
  assert.equal(REALTIME_SHARED_TABLES.includes('user_emails'), false);

  // Sin credenciales Supabase o sin userId, retorna función no-op segura sin lanzar
  const unsubNoConfig = subscribeWorkspaceRealtime({ userId: 'u1' });
  assert.equal(typeof unsubNoConfig, 'function');
  assert.doesNotThrow(() => unsubNoConfig());
  const unsubNoUser = subscribeWorkspaceRealtime({});
  assert.equal(typeof unsubNoUser, 'function');
  assert.doesNotThrow(() => unsubNoUser());
  assert.doesNotThrow(() => syncRealtimeAuth('token-test'));

  const src = await readFile(new URL('../src/services/realtime.js', import.meta.url), 'utf8');
  assert.match(src, /supabase\.channel\(WORKSPACE_REALTIME_CHANNEL\)/);
  assert.match(src, /table:\s*'notifications',\s*filter:\s*`user_id=eq\.\$\{userId\}`/);
  assert.match(src, /supabase\.removeChannel\(channel\)/);
  assert.match(src, /supabase\.realtime\.setAuth\(accessToken\)/);
});

// ============================================================================
// 4. formatters.js & html.js — parseLocalDate, timezone y fechas calendario puras
// ============================================================================

test('formatters.js y html.js evitan corrimiento UTC-3, rechazan fechas inválidas y respetan timezone sin alterar YYYY-MM-DD', () => {
  assert.equal(DEFAULT_TIMEZONE, 'America/Argentina/Buenos_Aires');

  // parseLocalDate('2026-12-29') construye mediodía local (no 28 en UTC-3)
  const localNoon = parseLocalDate('2026-12-29');
  assert.equal(localNoon.getFullYear(), 2026);
  assert.equal(localNoon.getMonth(), 11);
  assert.equal(localNoon.getDate(), 29);
  assert.equal(localNoon.getHours(), 12);

  // Rechazo de fechas calendario inválidas
  assert.equal(Number.isNaN(parseLocalDate('2026-02-31').getTime()), true);
  assert.equal(Number.isNaN(parseLocalDate('').getTime()), true);
  assert.equal(localDateKey('2026-02-31'), '');
  assert.equal(localDateKey('2026-12-29'), '2026-12-29');

  // localDateKey con y sin timezone
  assert.equal(localDateKey(new Date(2026, 11, 29, 0, 5, 0)), '2026-12-29');
  assert.equal(localDateKey('2026-12-29T23:30:00.000Z', 'America/Argentina/Buenos_Aires'), '2026-12-29');
  assert.equal(localDateKey('2026-12-29T23:30:00.000Z', 'Asia/Tokyo'), '2026-12-30');

  // formatTimeInputInTimezone + parseZonedDateTime simétricos
  const madridInstant = parseZonedDateTime('2026-07-15', '14:45', 'Europe/Madrid');
  assert.equal(Number.isNaN(madridInstant.getTime()), false);
  assert.equal(madridInstant.toISOString(), '2026-07-15T12:45:00.000Z'); // Europe/Madrid en julio = UTC+2
  assert.equal(formatTimeInputInTimezone(madridInstant, 'Europe/Madrid'), '14:45');
  assert.equal(formatTimeInputInTimezone(madridInstant, 'America/Argentina/Buenos_Aires'), '09:45');
  assert.equal(formatClockTime(madridInstant, '24h', 'Europe/Madrid'), '14:45');
  assert.match(formatDateTime(madridInstant, '24h', 'Europe/Madrid'), /14:45/);

  const baInstant = parseZonedDateTime('2026-12-29', '00:15', 'America/Argentina/Buenos_Aires');
  assert.equal(baInstant.toISOString(), '2026-12-29T03:15:00.000Z'); // UTC-3
  assert.equal(formatTimeInputInTimezone(baInstant, 'America/Argentina/Buenos_Aires'), '00:15');
  assert.equal(Number.isNaN(parseZonedDateTime('2026-02-31', '10:00', 'Europe/Madrid').getTime()), true);

  // formatDate mantiene YYYY-MM-DD puro sin desplazamiento incluso en Asia/Tokyo o Pacific/Auckland
  const pureInTokyo = formatDate('2026-12-29', { day: '2-digit', month: '2-digit', year: 'numeric' }, 'Asia/Tokyo');
  const pureInAuckland = formatDate('2026-12-29', { day: '2-digit', month: '2-digit', year: 'numeric' }, 'Pacific/Auckland');
  assert.match(pureInTokyo, /29\/12\/2026/);
  assert.match(pureInAuckland, /29\/12\/2026/);
  assert.equal(formatDate('2026-02-31', undefined, 'Asia/Tokyo'), '—');

  // En contraste, un timestamp ISO con hora SÍ respeta el timezone
  const tsInTokyo = formatDate('2026-12-29T23:30:00.000Z', { day: '2-digit', month: '2-digit', year: 'numeric' }, 'Asia/Tokyo');
  const tsInBA = formatDate('2026-12-29T23:30:00.000Z', { day: '2-digit', month: '2-digit', year: 'numeric' }, 'America/Argentina/Buenos_Aires');
  assert.match(tsInTokyo, /30\/12\/2026/);
  assert.match(tsInBA, /29\/12\/2026/);
});

// ============================================================================
// 5. tickets.js, notifications.js & Tiquetera.js (vinculación, @Soporte, citas, live update)
// ============================================================================

test('tickets.js: buildCreateTicketPayload preserva 11 claves por defecto, soporta client/project/task con coherencia y detecta @Soporte', () => {
  const basePayload = buildCreateTicketPayload({
    title: 'Ticket simple',
    description: 'Detalle',
    category: 'idea',
    priority: 'low',
  });
  assert.deepEqual(Object.keys(basePayload), [
    'title',
    'description',
    'category',
    'priority',
    'route_context',
    'assignee_id',
    'participant_ids',
    'bug_steps',
    'bug_expected',
    'bug_actual',
    'bug_environment',
  ]);

  const context = {
    projects: [
      { id: 'p1', client_id: 'c1', name: 'Web Vuné' },
      { id: 'p2', client_id: 'c2', name: 'Marca Dos' },
    ],
    tasks: [
      { id: 't1', project_id: 'p1', name: 'Home' },
    ],
  };

  // Autocompleta project_id y client_id desde task_id
  const linked = buildCreateTicketPayload({
    title: 'Revisar @soporte por favor',
    client_id: '',
    project_id: '',
    task_id: 't1',
  }, context);
  assert.equal(linked.task_id, 't1');
  assert.equal(linked.project_id, 'p1');
  assert.equal(linked.client_id, 'c1');
  assert.equal(linked.support_requested, true);

  // Rechaza conflicto cruzado task_id <-> project_id y project_id <-> client_id
  assert.throws(
    () => buildCreateTicketPayload({ title: 'Error', project_id: 'p2', task_id: 't1' }, context),
    /La tarea seleccionada no pertenece al proyecto indicado/
  );
  assert.throws(
    () => buildCreateTicketPayload({ title: 'Error', client_id: 'c2', project_id: 'p1' }, context),
    /El proyecto seleccionado no pertenece al cliente indicado/
  );
  assert.throws(
    () => buildUpdateTicketPayload({ client_id: 'c2', project_id: 'p1' }, context),
    /El proyecto seleccionado no pertenece al cliente indicado/
  );

  // Identidad bot y helpers de mención
  assert.equal(SUPPORT_MENTION_IDENTITY.id, 'soporte');
  assert.equal(SUPPORT_MENTION_IDENTITY.token, 'Soporte');
  assert.equal(SUPPORT_MENTION_IDENTITY.isSupportBot, true);
  assert.equal(Object.isFrozen(SUPPORT_MENTION_IDENTITY), true);

  assert.equal(hasSupportMention('Hola @Soporte!'), true);
  assert.equal(hasSupportMention('(@soporte)'), true);
  assert.equal(hasSupportMention('mail@soporte.com'), false);
  assert.equal(hasSupportMention('@soporte2'), false);
  assert.deepEqual(
    extractMentionTargets('Hola @Soporte y @Román y @soporte', [{ id: 'u1', full_name: 'Román Vuné' }]),
    ['soporte', 'román']
  );

  // sortTicketRelations resuelve reply_to_comment desde el arreglo comments
  const sorted = sortTicketRelations({
    id: 'tk-1',
    comments: [
      { id: 'c2', reply_to_comment_id: 'c1', body: 'Respuesta', created_at: '2026-12-29T11:00:00Z', author: { id: 'u2', full_name: 'Camila' } },
      { id: 'c1', body: 'Original', created_at: '2026-12-29T10:00:00Z', author: { id: 'u1', full_name: 'Román' } },
    ],
  });
  assert.equal(sorted.comments[0].id, 'c1');
  assert.equal(sorted.comments[1].reply_to_comment?.id, 'c1');
  assert.equal(sorted.comments[1].reply_to_comment?.body, 'Original');
});

test('notifications.js formatea evento support_mentioned', () => {
  assert.equal(
    formatNotificationSummary({
      type: 'ticket_activity',
      payload_json: { event: 'support_mentioned', ticket_code: 'TIQ-0050', excerpt: 'Necesito ayuda @Soporte' },
    }),
    'Mencionó a @Soporte en TIQ-0050: "Necesito ayuda @Soporte"'
  );
  assert.equal(
    formatNotificationSummary({
      type: 'ticket_activity',
      payload_json: { event: 'support_mentioned' },
    }),
    'Mencionaron a @Soporte en un ticket'
  );
});

test('Tiquetera.js renderiza barra @Soporte incluso con users = [], badge @Soporte, filtro Solo @Soporte, chips cliente/proyecto/tarea y citas blockquote', () => {
  const clients = [{ id: 'c1', client_code: 'CLI-0001', name: 'Estudio Alpha' }];
  const projects = [{ id: 'p1', project_code: 'PRY-0001', client_id: 'c1', name: 'Branding 2026' }];
  const tasks = [{ id: 't1', task_code: 'TAR-0001', project_id: 'p1', name: 'Manual de marca' }];
  const tickets = [
    {
      id: 'tk-sup',
      ticket_code: 'TIQ-0100',
      title: 'Consulta de permisos',
      description: 'Revisar con @Soporte este flujo',
      category: 'omission',
      status: 'open',
      priority: 'high',
      client_id: 'c1',
      project_id: 'p1',
      task_id: 't1',
      support_requested: true,
      created_by: 'u1',
      created_at: '2026-12-29T10:00:00.000Z',
      comments: [
        { id: 'c1', body: 'Comentario base @soporte', mentions_support: true, created_by: 'u1', created_at: '2026-12-29T10:05:00.000Z' },
        { id: 'c2', body: 'Citando esto', reply_to_comment_id: 'c1', created_by: 'u1', created_at: '2026-12-29T10:06:00.000Z' },
        { id: 'c3', body: 'Cita huérfana', reply_to_comment_id: 'c-deleted', created_by: 'u1', created_at: '2026-12-29T10:07:00.000Z' },
      ],
      attachments: [],
      activities: [
        { id: 'act-ctx', actor_id: 'u1', activity_type: 'context_changed', payload_json: { client_id: 'c1', project_id: 'p1', task_id: 't1' }, created_at: '2026-12-29T10:01:00.000Z' },
        { id: 'act-sup', actor_id: 'u1', activity_type: 'support_requested', payload_json: {}, created_at: '2026-12-29T10:02:00.000Z' },
      ],
    },
    {
      id: 'tk-reg',
      ticket_code: 'TIQ-0101',
      title: 'Sin soporte',
      description: 'Normal',
      category: 'idea',
      status: 'open',
      priority: 'low',
      support_requested: false,
      created_by: 'u1',
      created_at: '2026-12-29T09:00:00.000Z',
      comments: [],
      attachments: [],
      activities: [],
    },
  ];

  // Listado con filtro Solo @Soporte
  const listHtml = renderTiquetera({
    tickets,
    users: [],
    clients,
    projects,
    tasks,
    filters: { supportOnly: true },
  });
  assert.match(listHtml, /id="ticket-filter-support"[^>]*checked/);
  assert.match(listHtml, /TIQ-0100/);
  assert.doesNotMatch(listHtml, /TIQ-0101/);
  assert.match(listHtml, /CLI-0001 · Estudio Alpha/);
  assert.match(listHtml, /PRY-0001 · Branding 2026/);
  assert.match(listHtml, /TAR-0001 · Manual de marca/);
  assert.match(listHtml, /<span>@Soporte<\/span>/);

  // Detalle con users = []: sigue renderizando barra Mencionar con @Soporte, blockquote, cita eliminada y botón limpiar @Soporte
  const detailHtml = renderTiquetera({
    tickets,
    users: [],
    clients,
    projects,
    tasks,
    currentUser: { id: 'u1', role: 'admin', time_format: '24h' },
    selectedTicketCode: 'TIQ-0100',
  });
  assert.match(detailHtml, /Mencionar:/);
  assert.match(detailHtml, /class="ticket-mention-chip[^>]*data-mention-token="Soporte"/);
  assert.match(detailHtml, /class="ticket-support-clear-btn/);
  assert.match(detailHtml, /<mark class="[^"]*status-info-bg[^"]*status-info-fg[^"]*">@Soporte<\/mark>/);
  assert.match(detailHtml, /<blockquote class="ticket-comment-quote[\s\S]*?data-target-comment-id="c1">Ir al comentario citado<\/button>/);
  assert.match(detailHtml, /<blockquote class="ticket-comment-quote[^>]*>Comentario original eliminado<\/blockquote>/);
  assert.match(detailHtml, /solicitó atención de <strong>@Soporte<\/strong>/);
  assert.match(detailHtml, /vinculó el ticket con <strong>Cliente: CLI-0001 · Estudio Alpha/);
});

test('Tiquetera.js bindTiquetera soporta autocomplete @Soporte, clear button, reply_to_comment_id 4to arg y updateTiqueteraDetailLive preserva .ticket-comment-form', async () => {
  const prevDoc = globalThis.document;
  const ticket = {
    id: 'tk-live',
    ticket_code: 'TIQ-0200',
    title: 'Prueba live',
    status: 'open',
    support_requested: true,
    created_by: 'u1',
    created_at: '2026-12-29T10:00:00Z',
    updated_at: '2026-12-29T10:00:00Z',
    comments: [{ id: 'c-orig', body: 'Texto original citado', created_by: 'u1', created_at: '2026-12-29T10:01:00Z' }],
    attachments: [],
    activities: [],
  };

  const detailRoot = createMockElement('', { dataset: { ticketId: 'tk-live' } });
  const supportClearBtn = createMockElement('', { dataset: { ticketId: 'tk-live' } });
  const replyBtn = createMockElement('', { dataset: { commentId: 'c-orig', commentAuthor: 'Román', commentExcerpt: 'Texto original citado' } });

  const commentTextarea = createMockElement('ticket-comment-input-tk-live');
  const commentError = createMockElement('');
  const commentFileInput = createMockElement('');
  const commentPendingList = createMockElement('', { classes: ['hidden'] });
  const mentionBox = createMockElement('', { classes: ['hidden'] });
  const replyPreview = createMockElement('ticket-reply-preview', { classes: ['hidden'] });
  const replyAuthor = createMockElement('ticket-reply-author');
  const replyExcerpt = createMockElement('ticket-reply-excerpt');
  const replyCancel = createMockElement('ticket-reply-cancel');
  const commentSubmitBtn = createMockElement('');
  const commentForm = createMockElement('', { dataset: { ticketId: 'tk-live' } });

  // Para probar autocomplete @Soporte
  const mentionOptionBtn = createMockElement('', { dataset: { mentionToken: 'Soporte' } });
  mentionBox.querySelectorAll = (sel) => (sel === '.ticket-mention-option' ? [mentionOptionBtn] : []);

  commentForm.querySelector = (sel) => ({
    'textarea[name="body"]': commentTextarea,
    '.ticket-comment-error': commentError,
    '.ticket-comment-file-input': commentFileInput,
    '.ticket-comment-pending-files': commentPendingList,
    '.ticket-mention-autocomplete': mentionBox,
    '#ticket-reply-preview': replyPreview,
    '#ticket-reply-author': replyAuthor,
    '#ticket-reply-excerpt': replyExcerpt,
    '#ticket-reply-cancel': replyCancel,
    '[type="submit"]': commentSubmitBtn,
  }[sel] || null);
  commentForm.querySelectorAll = () => [];

  const headerBadgesEl = createMockElement('ticket-detail-header-badges');
  const titleEl = createMockElement('ticket-detail-title');
  const resolutionEl = createMockElement('ticket-resolution-section');
  const attachmentsEl = createMockElement('ticket-attachments-section');
  const timelineEl = createMockElement('ticket-timeline-section');
  timelineEl.querySelectorAll = (sel) => (sel === '.ticket-comment-reply' ? [replyBtn] : []);
  const asideUpdatedEl = createMockElement('ticket-aside-updated-at');

  const updateCalls = [];
  const commentCalls = [];

  try {
    globalThis.document = {
      querySelector: (sel) => ({
        '.ticket-detail-view': detailRoot,
        '.ticket-support-clear-btn': supportClearBtn,
        '.ticket-comment-form': commentForm,
        '#ticket-timeline-section': timelineEl,
        '#ticket-attachments-section': attachmentsEl,
        '#ticket-detail-header-badges': headerBadgesEl,
        '#ticket-detail-title': titleEl,
        '#ticket-resolution-section': resolutionEl,
        '#ticket-aside-updated-at': asideUpdatedEl,
      }[sel] || null),
      querySelectorAll: () => [],
    };

    bindTiquetera({
      tickets: [ticket],
      users: [],
      currentUser: { id: 'u1', role: 'admin', time_format: '24h' },
      selectedTicketCode: 'TIQ-0200',
      onUpdate: async (id, changes) => { updateCalls.push({ id, changes }); },
      onAddComment: async (ticketId, body, files, options) => {
        commentCalls.push({ ticketId, body, files, options });
      },
    });

    // Autocomplete incluye @Soporte incluso con users = []
    commentTextarea.value = 'Hola @sop';
    commentTextarea.setSelectionRange(9, 9);
    await commentTextarea.dispatch('input');
    assert.equal(mentionBox.classList.contains('hidden'), false);
    assert.match(mentionBox.innerHTML, /Soporte Técnico/);
    assert.match(mentionBox.innerHTML, /@Soporte/);
    await mentionOptionBtn.dispatch('click');
    assert.equal(commentTextarea.value, 'Hola @Soporte ');

    // Botón "Marcar @Soporte atendido"
    await supportClearBtn.dispatch('click');
    assert.deepEqual(updateCalls, [{ id: 'tk-live', changes: { support_requested: false } }]);

    // Cita y updateTiqueteraDetailLive sin tocar .ticket-comment-form
    await replyBtn.dispatch('click');
    assert.equal(replyPreview.classList.contains('hidden'), false);
    assert.equal(replyAuthor.textContent, 'Román');
    assert.equal(commentForm.dataset.replyToCommentId, 'c-orig');

    const formRefBefore = commentForm;
    const draftBefore = commentTextarea.value;
    updateTiqueteraDetailLive({
      ...ticket,
      updated_at: '2026-12-29T10:10:00Z',
      comments: [
        ...ticket.comments,
        { id: 'c-new', body: 'Llegó por realtime', created_by: 'u2', created_at: '2026-12-29T10:10:00Z' },
      ],
    }, { users: [], currentUser: { id: 'u1', role: 'admin', time_format: '24h' } });

    assert.match(timelineEl.innerHTML, /Llegó por realtime/);
    assert.equal(commentForm, formRefBefore);
    assert.equal(commentTextarea.value, draftBefore);
    assert.equal(commentForm.dataset.replyToCommentId, 'c-orig');

    // Envío de comentario con 4to argumento { replyToCommentId }
    await commentForm.dispatch('submit');
    assert.equal(commentCalls.length, 1);
    assert.equal(commentCalls[0].ticketId, 'tk-live');
    assert.equal(commentCalls[0].body, 'Hola @Soporte');
    assert.deepEqual(commentCalls[0].options, { replyToCommentId: 'c-orig' });
    assert.equal(replyPreview.classList.contains('hidden'), true);
    assert.equal(commentForm.dataset.replyToCommentId, undefined);
  } finally {
    globalThis.document = prevDoc;
  }
});

// ============================================================================
// 6. Shell, Login, TaskModal, TiempoDia, Proyectos, PerfilConfig, Facturacion, Presupuestos, CSS & main.js
// ============================================================================

test('Shell.js y Login.js cumplen estructura móvil, #sidebar-notifications, min-[701px]: y #forgot-password >= 44px', () => {
  const shellHtml = renderShell('<p>Hola</p>', {
    route: 'inicio',
    profile: { id: 'u1', full_name: 'Román', role: 'admin', timezone: 'America/Argentina/Buenos_Aires' },
    unreadCount: 3,
  });

  assert.match(shellHtml, /class="topbar-left\b/);
  assert.match(shellHtml, /class="topbar-right\b/);
  assert.match(shellHtml, /id="sidebar-notifications"[^>]*aria-controls="notifications-panel"/);
  assert.match(shellHtml, /id="sidebar-notifications-badge"[^>]*>3<\/span>/);
  assert.match(shellHtml, /id="notifications-panel"[^>]*min-\[701px\]:absolute/);

  const loginHtml = renderLogin();
  const forgotBtn = loginHtml.match(/<button id="forgot-password"[^>]*>/)?.[0] || '';
  assert.match(forgotBtn, /min-h-\[44px\]/);
});

test('Shell.js updateShellChrome actualiza chrome incrementalmente sin destruir el nodo #client-filter ni perder foco', () => {
  const prevDoc = globalThis.document;
  const navLinkInicio = createMockElement('', { tagName: 'A', classes: ['sidebar-link'], dataset: { route: 'inicio' } });
  const navLinkProyectos = createMockElement('', { tagName: 'A', classes: ['sidebar-link', 'active-nav'], dataset: { route: 'proyectos' } });
  const dateEl = createMockElement('', { tagName: 'TIME' });
  const clientSelect = createMockElement('client-filter', { tagName: 'SELECT', value: 'all' });
  clientSelect.options = [
    { value: 'all', textContent: 'Todos los clientes' },
    { value: 'c1', textContent: 'Cliente Uno' },
  ];
  const bellDot = createMockElement('');
  const bellBtn = createMockElement('', { classes: ['topbar-notifications'] });
  bellBtn.querySelector = () => bellDot;
  const sidebarBell = createMockElement('sidebar-notifications');
  const sidebarBadge = createMockElement('sidebar-notifications-badge');

  try {
    globalThis.document = {
      activeElement: clientSelect,
      querySelectorAll: (sel) => (sel === 'nav [data-route]' ? [navLinkInicio, navLinkProyectos] : []),
      querySelector: (sel) => ({
        '.topbar-date': dateEl,
        '#client-filter': clientSelect,
        '.sidebar-avatar-card': null,
        '.topbar-notifications': bellBtn,
        '#sidebar-notifications': sidebarBell,
        '#sidebar-notifications-badge': sidebarBadge,
      }[sel] || null),
      createElement: () => createMockElement(''),
    };

    const refBefore = clientSelect;
    updateShellChrome({
      route: 'inicio',
      selectedClient: 'c1',
      clients: [{ id: 'c1', name: 'Cliente Uno' }],
      profile: { id: 'u1', full_name: 'Román', role: 'admin', timezone: 'America/Argentina/Buenos_Aires' },
      unreadCount: 5,
    });

    assert.equal(clientSelect, refBefore);
    // Como las opciones no cambiaron y el select tiene foco, no sobrescribe value ni innerHTML
    assert.equal(clientSelect.innerHTML, '');
    assert.equal(navLinkInicio.classList.contains('active-nav'), true);
    assert.equal(navLinkProyectos.classList.contains('active-nav'), false);
    assert.equal(sidebarBadge.textContent, '5');
    assert.match(sidebarBell.getAttribute('aria-label'), /5 sin leer/);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('TaskModal.js no cierra por backdrop, limpia borradores al abrir en create y syncData preserva edición de registro activo', () => {
  const prevDoc = globalThis.document;
  const prevCss = globalThis.CSS;
  const modalHtml = renderNewTaskModal({ projects: [{ id: 'p1', name: 'Proyecto 1' }], profiles: [{ id: 'u1', full_name: 'Román' }] });
  assert.match(modalHtml, /<dialog id="new-task-dialog" closedby="closerequest"/);

  const formElements = {
    name: createMockElement('', { value: 'Borrador viejo' }),
    project_id: createMockElement('task-project-select', { value: 'p1' }),
    parent_task_id: createMockElement('task-parent-select', { value: 't-old' }),
    assignee_id: createMockElement('', { value: 'u1' }),
    start_date: createMockElement('', { value: '2026-01-01' }),
    due_date: createMockElement('', { value: '2026-01-02' }),
    status: createMockElement('', { value: 'done' }),
    tag: createMockElement('', { value: 'Vieja' }),
    is_billable: createMockElement('', { checked: false }),
    color_hex: createMockElement('', { value: '#123456' }),
    dependency_type: createMockElement('', { value: 'client' }),
    dependency_note: createMockElement('', { value: 'Nota vieja' }),
    links: createMockElement('', { value: 'https://old.test' }),
    description: createMockElement('', { value: 'Desc vieja' }),
  };

  const dialog = createMockElement('new-task-dialog');
  const form = createMockElement('new-task-form');
  form.elements = formElements;
  form.reset = () => {
    formElements.name.value = '';
  };
  form.querySelector = () => null;
  form.querySelectorAll = () => [];

  const titleEl = createMockElement('task-dialog-title');
  const entriesList = createMockElement('task-entries-list');
  const subtasksList = createMockElement('task-subtasks-list');
  const entriesBadge = createMockElement('task-entries-badge');
  const subtasksBadge = createMockElement('task-subtasks-badge');
  const totalHoursEl = createMockElement('task-total-hours');
  const hoursBreakdownEl = createMockElement('task-hours-breakdown');

  let remoteDeleted = 0;
  try {
    globalThis.CSS = { escape: (v) => String(v) };
    globalThis.document = {
      querySelector: (sel) => ({ '#new-task-dialog': dialog, '#new-task-form': form }[sel] || null),
      querySelectorAll: () => [],
    };
    dialog.querySelector = (sel) => ({
      '#task-dialog-title': titleEl,
      '#task-project-select': formElements.project_id,
      '#task-parent-select': formElements.parent_task_id,
      '#task-entries-list': entriesList,
      '#task-subtasks-list': subtasksList,
      '#task-entries-badge': entriesBadge,
      '#task-subtasks-badge': subtasksBadge,
      '#task-total-hours': totalHoursEl,
      '#task-hours-breakdown': hoursBreakdownEl,
    }[sel] || null);
    dialog.querySelectorAll = () => [];

    const ctrl = bindNewTaskModal({
      projects: [{ id: 'p1', name: 'Proyecto 1', default_billable: true }],
      profiles: [{ id: 'u1', full_name: 'Román' }],
      tasks: [{ id: 't1', project_id: 'p1', name: 'Tarea 1', status: 'todo' }],
      timeEntries: [],
      onRemoteDelete: () => { remoteDeleted += 1; },
    });

    // Sin fallback de backdrop click/pointerdown
    assert.equal(dialog.listeners.pointerdown, undefined);
    assert.equal(dialog.listeners.pointerup, undefined);

    // open({ mode: 'create' }) limpia todos los borradores
    ctrl.open({ mode: 'create', selectedDate: '2026-12-29' });
    assert.equal(dialog.open, true);
    assert.equal(formElements.name.value, '');
    assert.equal(formElements.project_id.value, '');
    assert.equal(formElements.parent_task_id.value, '');
    assert.equal(formElements.start_date.value, '2026-12-29');
    assert.equal(formElements.due_date.value, '2026-12-29');
    assert.equal(formElements.tag.value, '');
    assert.equal(formElements.dependency_note.value, '');
    assert.equal(formElements.links.value, '');
    assert.equal(formElements.description.value, '');

    // syncData preserva valores seleccionados mientras dialog está abierto
    formElements.project_id.value = 'p1';
    ctrl.syncData({
      projects: [{ id: 'p1', name: 'Proyecto 1' }, { id: 'p2', name: 'Proyecto 2' }],
      profiles: [{ id: 'u1', full_name: 'Román' }],
    });
    assert.equal(formElements.project_id.value, 'p1');

    // En modo edit, si la tarea desaparece remotamente cierra el modal sin romper e informa onRemoteDelete
    ctrl.open({ mode: 'edit', task: { id: 't1', project_id: 'p1', name: 'Tarea 1', status: 'todo' } });
    assert.equal(dialog.open, true);
    ctrl.syncData({ tasks: [] });
    assert.equal(dialog.open, false);
    assert.equal(remoteDeleted, 1);
  } finally {
    globalThis.document = prevDoc;
    globalThis.CSS = prevCss;
  }
});

test('vune-tokens.css, TiempoDia, PerfilConfig, Facturacion, Presupuestos, Proyectos, main.js y changelog cumplen contratos Fase 3', async () => {
  const [css, taskModalSrc, tiempoSrc, mainSrc] = await Promise.all([
    readFile(new URL('../src/styles/vune-tokens.css', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/TaskModal.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/TiempoDia.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
  ]);

  // Contraste AA+, .panel { min-width: 0 } y reglas topbar 360px
  assert.match(css, /--text-secondary:\s*rgba\(30,\s*30,\s*30,\s*0\.76\)/);
  assert.match(css, /--text-muted:\s*rgba\(30,\s*30,\s*30,\s*0\.68\)/);
  assert.match(css, /--status-warn-fg:\s*#943f17/);
  assert.match(css, /--status-info-bg:\s*rgba\(50,\s*200,\s*225,\s*0\.16\)/);
  assert.match(css, /--status-info-fg:\s*#0e6b7c/);
  assert.match(css, /\.timer-running\s*\{\s*color:\s*var\(--text-primary\);\s*background:\s*var\(--vune-cyan\);/);
  assert.match(css, /\.panel\s*\{[^}]*\bmin-width:\s*0;/);
  assert.match(css, /@media \(max-width: 700px\)[\s\S]*?\.topbar-right\s*\{[^}]*min-width:\s*0/);
  assert.match(css, /@media \(max-width: 700px\)[\s\S]*?#client-filter\s*\{[^}]*max-width:\s*112px/);

  // Sin cierre por backdrop en TaskModal.js ni TiempoDia.js
  assert.doesNotMatch(taskModalSrc, /closedBy['"]?\s+in\s+HTMLDialogElement\.prototype/);
  assert.doesNotMatch(tiempoSrc, /event\.target\s*===\s*dialog[\s\S]{0,40}dialog\.close/);
  assert.match(tiempoSrc, /function openManualDialog\(\)/);

  // Tablas anchas con overflow-x-auto + min-w + region + data-preserve-scroll
  const configHtml = renderConfiguracion({
    profile: { id: 'u1', role: 'admin', timezone: 'America/Argentina/Buenos_Aires' },
    realRole: 'admin',
    effectiveRole: 'admin',
    auditLogs: [],
  });
  assert.match(configHtml, /data-preserve-scroll="audit-table"/);
  assert.match(configHtml, /<table class="w-full min-w-\[760px\]/);

  const factHtml = renderFacturacionReportes({ projects: [], clients: [], timeEntries: [] });
  assert.match(factHtml, /class="panel min-w-0 !p-0 overflow-hidden xl:col-span-full"/);
  assert.match(factHtml, /data-preserve-scroll="facturacion-table"/);

  const presHtml = renderPresupuestos({ quotes: [], clients: [], prospects: [], role: 'admin' });
  assert.match(presHtml, /data-preserve-scroll="quotes-table"/);

  // Gantt elevado en Proyectos.js y main.js
  const proyHtml = renderProyectos({
    activeTab: 'gantt',
    ganttDate: new Date(2026, 11, 1),
    ganttProjectFilter: 'p1',
    collapsedStages: new Set(['s1']),
    projects: [{ id: 'p1', client_id: 'c1', name: 'Proyecto Gantt', billing_type: 'hourly' }],
    clients: [{ id: 'c1', name: 'Cliente' }],
    tasks: [],
    timeEntries: [],
  });
  assert.match(proyHtml, /diciembre/i);
  assert.match(proyHtml, /<option value="p1" selected>Proyecto Gantt<\/option>/);

  // main.js: fase captura 'close' (true), guarda suppressTimerStop y estado Gantt elevado
  assert.match(mainSrc, /pageContent\?\.addEventListener\('close',\s*\(event\)\s*=>\s*\{[\s\S]*?\},\s*true\);/);
  assert.match(mainSrc, /if \(suppressTimerStop\) return Promise\.resolve\(\);/);
  assert.match(mainSrc, /suppressTimerStop\s*=\s*true;[\s\S]*?timer\.stop\(\);[\s\S]*?suppressTimerStop\s*=\s*false;/);
  assert.match(mainSrc, /ganttDate,\s*ganttProjectFilter,\s*collapsedStages/);
  assert.match(mainSrc, /onGanttStateChange:/);
  assert.match(mainSrc, /function upsertQuoteInState\(/);
  assert.match(mainSrc, /function upsertBillingDocumentInState\(/);

  // Changelog Fase 3 en orden descendente
  const fase3Entry = changelog.find((entry) => entry.id === 'tiempo-real-ux-movil-ticketera-fase3-2026-12-29');
  assert.ok(fase3Entry, 'Debe existir la entrada de Fase 3 en changelog');
  assert.equal(fase3Entry.date, '2026-12-29');
  assert.ok(fase3Entry.changes.novedades.length >= 3);
  assert.equal(
    changelog.every((entry, idx) => idx === 0 || changelog[idx - 1].date >= entry.date),
    true,
    'Las entradas del changelog deben mantener orden cronológico descendente'
  );
});
