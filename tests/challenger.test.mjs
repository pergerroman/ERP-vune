import test from 'node:test';
import assert from 'node:assert/strict';

import { bindColorPicker } from '../src/components/ColorPicker.js';
import { bindNewTaskModal } from '../src/components/TaskModal.js';
import { clearRuntimeData, replaceRuntimeData } from '../src/data/mock-data.js';
import { renderCalendario } from '../src/pages/Calendario.js';
import { renderInicio } from '../src/pages/Inicio.js';
import { renderProyectos } from '../src/pages/Proyectos.js';

function createMockElement(id = '') {
  return {
    id,
    value: '',
    checked: false,
    disabled: false,
    open: false,
    innerHTML: '',
    textContent: '',
    dataset: {},
    style: {},
    listeners: {},
    _attrs: {},
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() { return false; },
    },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return this._attrs[k]; },
    removeAttribute(k) { delete this._attrs[k]; },
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    focus() {},
    showModal() { this.open = true; },
    close() { this.open = false; },
    reset() { this.value = ''; },
    matches() { return false; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}

test('TaskModal calcula duración desde started_at/ended_at cuando duration_seconds es null', () => {
  const prevDoc = globalThis.document;
  const prevDialog = globalThis.HTMLDialogElement;

  const formEl = createMockElement('new-task-form');
  formEl.elements = {
    name: createMockElement('name'),
    project_id: createMockElement('task-project-select'),
    parent_task_id: createMockElement('task-parent-select'),
    assignee_id: createMockElement('assignee_id'),
    start_date: createMockElement('start_date'),
    due_date: createMockElement('due_date'),
    status: createMockElement('status'),
    tag: createMockElement('tag'),
    is_billable: createMockElement('is_billable'),
    dependency_type: createMockElement('dependency_type'),
    dependency_note: createMockElement('dependency_note'),
    links: createMockElement('links'),
    description: createMockElement('description'),
  };
  const els = {
    '#new-task-dialog': createMockElement('new-task-dialog'),
    '#new-task-form': formEl,
    '#task-dialog-title': createMockElement('task-dialog-title'),
    '#task-dialog-eyebrow': createMockElement('task-dialog-eyebrow'),
    '#task-dialog-code': createMockElement('task-dialog-code'),
    '#task-edit-toolbar': createMockElement('task-edit-toolbar'),
    '#task-total-hours': createMockElement('task-total-hours'),
    '#task-hours-breakdown': createMockElement('task-hours-breakdown'),
    '#task-modal-delete-trigger': createMockElement('task-modal-delete-trigger'),
    '#task-modal-delete-confirm': createMockElement('task-modal-delete-confirm'),
    '#task-modal-delete-cancel': createMockElement('task-modal-delete-cancel'),
    '#task-modal-delete-confirm-btn': createMockElement('task-modal-delete-confirm-btn'),
    '#task-modal-tabs': createMockElement('task-modal-tabs'),
    '#task-subtasks-badge': createMockElement('task-subtasks-badge'),
    '#task-entries-badge': createMockElement('task-entries-badge'),
    '#task-create-actions': createMockElement('task-create-actions'),
    '#task-edit-actions': createMockElement('task-edit-actions'),
    '#task-project-select': formEl.elements.project_id,
    '#task-parent-select': formEl.elements.parent_task_id,
    '#task-parent-hint': createMockElement('task-parent-hint'),
    '#new-task-error': createMockElement('new-task-error'),
    '#task-subtask-create-wrap': createMockElement('task-subtask-create-wrap'),
    '#task-subtask-nesting-note': createMockElement('task-subtask-nesting-note'),
    '#task-subtask-input': createMockElement('task-subtask-input'),
    '#task-subtask-add': createMockElement('task-subtask-add'),
    '#task-subtask-error': createMockElement('task-subtask-error'),
    '#task-subtasks-list': createMockElement('task-subtasks-list'),
    '#task-entries-list': createMockElement('task-entries-list'),
    '#task-entries-error': createMockElement('task-entries-error'),
    '#task-panel-details': createMockElement('task-panel-details'),
    '#task-panel-subtasks': createMockElement('task-panel-subtasks'),
    '#task-panel-entries': createMockElement('task-panel-entries'),
  };
  els['#new-task-dialog'].querySelector = (sel) => els[sel] || null;
  els['#new-task-dialog'].querySelectorAll = () => [];

  try {
    globalThis.HTMLDialogElement = function HTMLDialogElement() {};
    globalThis.HTMLDialogElement.prototype = { closedBy: '' };
    globalThis.document = {
      querySelector: (sel) => els[sel] || null,
      querySelectorAll: () => [],
    };

    const task = { id: 't1', project_id: 'p1', name: 'Tarea con registro DB', is_stage: false, parent_task_id: null, status: 'todo' };
    const modal = bindNewTaskModal({
      projects: [{ id: 'p1', name: 'Proyecto 1', default_billable: true }],
      tasks: [task],
      timeEntries: [
        {
          id: 'e1',
          project_id: 'p1',
          task_id: 't1',
          started_at: '2026-12-17T10:00:00.000Z',
          ended_at: '2026-12-17T12:00:00.000Z',
          duration_seconds: null,
          is_billable: true,
        },
      ],
    });

    modal.open({ mode: 'edit', task });
    assert.equal(els['#task-total-hours'].textContent, '02:00 hs');
    assert.match(els['#task-entries-list'].innerHTML, /02:00 hs/);
  } finally {
    globalThis.document = prevDoc;
    globalThis.HTMLDialogElement = prevDialog;
  }
});

test('TaskModal deshabilita parent_task_id tras agregar una subtarea en la pestaña Subtareas', async () => {
  const prevDoc = globalThis.document;
  const prevDialog = globalThis.HTMLDialogElement;

  const formEl = createMockElement('new-task-form');
  formEl.elements = {
    name: createMockElement('name'),
    project_id: createMockElement('task-project-select'),
    parent_task_id: createMockElement('task-parent-select'),
    assignee_id: createMockElement('assignee_id'),
    start_date: createMockElement('start_date'),
    due_date: createMockElement('due_date'),
    status: createMockElement('status'),
    tag: createMockElement('tag'),
    is_billable: createMockElement('is_billable'),
    dependency_type: createMockElement('dependency_type'),
    dependency_note: createMockElement('dependency_note'),
    links: createMockElement('links'),
    description: createMockElement('description'),
  };
  const els = {
    '#new-task-dialog': createMockElement('new-task-dialog'),
    '#new-task-form': formEl,
    '#task-dialog-title': createMockElement('task-dialog-title'),
    '#task-dialog-eyebrow': createMockElement('task-dialog-eyebrow'),
    '#task-dialog-code': createMockElement('task-dialog-code'),
    '#task-edit-toolbar': createMockElement('task-edit-toolbar'),
    '#task-total-hours': createMockElement('task-total-hours'),
    '#task-hours-breakdown': createMockElement('task-hours-breakdown'),
    '#task-modal-delete-trigger': createMockElement('task-modal-delete-trigger'),
    '#task-modal-delete-confirm': createMockElement('task-modal-delete-confirm'),
    '#task-modal-delete-cancel': createMockElement('task-modal-delete-cancel'),
    '#task-modal-delete-confirm-btn': createMockElement('task-modal-delete-confirm-btn'),
    '#task-modal-tabs': createMockElement('task-modal-tabs'),
    '#task-subtasks-badge': createMockElement('task-subtasks-badge'),
    '#task-entries-badge': createMockElement('task-entries-badge'),
    '#task-create-actions': createMockElement('task-create-actions'),
    '#task-edit-actions': createMockElement('task-edit-actions'),
    '#task-project-select': formEl.elements.project_id,
    '#task-parent-select': formEl.elements.parent_task_id,
    '#task-parent-hint': createMockElement('task-parent-hint'),
    '#new-task-error': createMockElement('new-task-error'),
    '#task-subtask-create-wrap': createMockElement('task-subtask-create-wrap'),
    '#task-subtask-nesting-note': createMockElement('task-subtask-nesting-note'),
    '#task-subtask-input': createMockElement('task-subtask-input'),
    '#task-subtask-add': createMockElement('task-subtask-add'),
    '#task-subtask-error': createMockElement('task-subtask-error'),
    '#task-subtasks-list': createMockElement('task-subtasks-list'),
    '#task-entries-list': createMockElement('task-entries-list'),
    '#task-entries-error': createMockElement('task-entries-error'),
    '#task-panel-details': createMockElement('task-panel-details'),
    '#task-panel-subtasks': createMockElement('task-panel-subtasks'),
    '#task-panel-entries': createMockElement('task-panel-entries'),
  };
  els['#new-task-dialog'].querySelector = (sel) => els[sel] || null;
  els['#new-task-dialog'].querySelectorAll = () => [];

  try {
    globalThis.HTMLDialogElement = function HTMLDialogElement() {};
    globalThis.HTMLDialogElement.prototype = { closedBy: '' };
    globalThis.document = {
      querySelector: (sel) => els[sel] || null,
      querySelectorAll: () => [],
    };

    const task = { id: 't1', project_id: 'p1', name: 'Tarea sin subtareas', is_stage: false, parent_task_id: null, status: 'todo' };
    const modal = bindNewTaskModal({
      projects: [{ id: 'p1', name: 'Proyecto 1', default_billable: true }],
      tasks: [
        task,
        { id: 't2', project_id: 'p1', name: 'Otra tarea raíz', is_stage: false, parent_task_id: null, status: 'todo' },
      ],
      timeEntries: [],
      onSubtaskCreate: async (input) => ({ id: 'sub-1', ...input, status: 'todo' }),
    });

    modal.open({ mode: 'edit', task });
    assert.equal(els['#task-parent-select'].disabled, false);

    els['#task-subtask-input'].value = 'Subtarea recién agregada';
    await els['#task-subtask-add'].listeners.click[0]();

    assert.equal(
      els['#task-parent-select'].disabled,
      true,
      'Al agregar una subtarea, la tarea padre no debe poder anidarse bajo otra tarea'
    );
  } finally {
    globalThis.document = prevDoc;
    globalThis.HTMLDialogElement = prevDialog;
  }
});

test('Calendario renderiza tareas en días visibles de meses adyacentes y no duplica el conteo de tareas con tiempo', () => {
  const html = renderCalendario({
    date: new Date(2026, 11, 1), // Diciembre 2026: lunes inicial es 2026-11-30
    selectedDate: '2026-11-30',
    projects: [{ id: 'p1', client_id: 'c1', name: 'Proyecto 1', color_hex: '#32C8E1' }],
    tasks: [
      { id: 't-nov', project_id: 'p1', name: 'Entrega 30 Nov', start_date: '2026-11-30', due_date: '2026-11-30', status: 'todo' },
      { id: 't-dec', project_id: 'p1', name: 'Tarea con registro', start_date: '2026-12-10', due_date: '2026-12-10', status: 'todo' },
    ],
    timeEntries: [
      { id: 'e-dec', project_id: 'p1', task_id: 't-dec', started_at: '2026-12-10T10:00:00Z', ended_at: '2026-12-10T11:00:00Z' },
    ],
  });

  assert.match(
    html,
    /data-date="2026-11-30"[^>]*aria-label="Seleccionar 2026-11-30 \(1 items\)"/,
    'La celda visible 2026-11-30 en la grilla de diciembre debe mostrar su tarea programada'
  );
  assert.match(
    html,
    /data-date="2026-12-10"[^>]*aria-label="Seleccionar 2026-12-10 \(1 items\)"/,
    'La celda 2026-12-10 no debe contar doblemente la misma tarea en scheduled y realized'
  );
});

test('Inicio excluye proyectos en papelera (deleted_at != null) de inicioStats', () => {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 9, 0, 0);
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 11, 0, 0);

  try {
    replaceRuntimeData({
      clients: [{ id: 'c1', name: 'Cliente Propio', owner_id: 'u1' }],
      projects: [
        { id: 'p-trashed', client_id: 'c1', name: 'En papelera', deleted_at: '2026-12-10T00:00:00Z', billing_type: 'hourly', hourly_rate: 5000 },
      ],
      tasks: [],
      users: [{ id: 'u1', name: 'Usuaria', initials: 'US' }],
      timeEntries: [
        { id: 'e1', project_id: 'p-trashed', clientId: 'c1', started_at: start.toISOString(), ended_at: end.toISOString(), is_billable: true },
      ],
    });

    const html = renderInicio({ selectedClient: 'all', currentUserId: 'u1' });
    assert.match(html, /id="inicio-hours-today"[^>]*>00:00 hs</);
    assert.match(html, /id="inicio-monthly-billable"[^>]*>\$ 0,00</);
  } finally {
    clearRuntimeData();
  }
});

test('ColorPicker aplica hex de 3 dígitos en input sin esperar blur', () => {
  const valueInput = createMockElement();
  const hexInput = createMockElement();
  const nativeInput = createMockElement();
  nativeInput.value = '#32C8E1';
  const preview = createMockElement();
  const badge = createMockElement();
  const hint = createMockElement();
  const clearBtn = createMockElement();
  const root = {
    matches: (sel) => sel === '[data-color-picker]',
    querySelector: (sel) => ({
      '[data-color-value]': valueInput,
      '[data-color-hex]': hexInput,
      '[data-color-native]': nativeInput,
      '[data-color-preview]': preview,
      '[data-color-badge]': badge,
      '[data-color-hint]': hint,
      '[data-color-clear]': clearBtn,
    }[sel] || null),
    querySelectorAll: () => [],
  };

  const picker = bindColorPicker(root);
  hexInput.value = '#f0a';
  hexInput.listeners.input.forEach((fn) => fn());

  assert.equal(picker.getValue(), '#FF00AA');
});

test('Proyectos habilita hard-delete en HTML de papelera cuando userRole es admin', () => {
  const html = renderProyectos({
    trashedProjects: [
      {
        id: 'p-trash',
        client_id: 'c1',
        name: 'Proyecto en Papelera',
        deleted_at: '2026-12-10T00:00:00Z',
        purge_after: '2099-01-24T00:00:00Z',
      },
    ],
    clients: [{ id: 'c1', name: 'Cliente 1' }],
    activeTab: 'trash',
    userRole: 'admin',
  });

  const btnTag = html.match(/<button[^>]*hard-delete-project-btn[^>]*>/)?.[0] || '';
  assert.ok(btnTag.length > 0);
  assert.equal(/\sdisabled(\s|>)/.test(btnTag), false, 'Admin debe poder eliminar definitivamente desde el HTML inicial de papelera');
});
