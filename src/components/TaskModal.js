import {
  projects as runtimeProjects,
  tasks as runtimeTasks,
  timeEntries as runtimeTimeEntries,
  users as runtimeUsers,
} from '../data/mock-data.js';
import {
  DEFAULT_TIMEZONE,
  formatClockTime,
  formatDurationHM,
  formatTimeInputInTimezone,
  localDateKey,
  parseLocalDate,
  parseZonedDateTime,
} from '../utils/formatters.js';
import { escapeHtml } from '../utils/html.js';
import { bindColorPicker, renderColorPicker } from './ColorPicker.js';

const STATUS_LABELS = {
  todo: 'Por hacer',
  in_progress: 'En progreso',
  review: 'En revisión',
  blocked: 'Bloqueado',
  done: 'Completado',
};

function computeEntrySeconds(entry) {
  if (entry?.duration_seconds != null && Number.isFinite(Number(entry.duration_seconds))) {
    return Math.max(0, Number(entry.duration_seconds));
  }
  if (!entry?.started_at) return 0;
  const startMs = new Date(entry.started_at).getTime();
  const endMs = entry.ended_at ? new Date(entry.ended_at).getTime() : Date.now();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 0;
  return Math.max(0, Math.floor((endMs - startMs) / 1000));
}

function normalizeTaskStatus(status) {
  if (status === 'in_review') return 'review';
  return STATUS_LABELS[status] ? status : 'todo';
}

function renderProjectOptionsMarkup(projects = []) {
  return projects
    .map((p) => {
      const clientName = typeof p.client === 'string' ? p.client : p.client?.name ?? '';
      return `<option value="${escapeHtml(p.id)}" data-client="${escapeHtml(p.clientId ?? p.client_id ?? '')}" data-default-billable="${p.default_billable !== false ? 'true' : 'false'}">${escapeHtml(p.title ?? p.name)}${clientName ? ` · ${escapeHtml(clientName)}` : ''}</option>`;
    })
    .join('');
}

function renderProfileOptionsMarkup(profiles = []) {
  return profiles
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.full_name ?? p.name)}</option>`)
    .join('');
}

export function renderNewTaskModal({
  projects = [],
  profiles = [],
  tasks: _tasks = [],
  timeEntries: _timeEntries = [],
  timeFormat: _timeFormat = '24h',
  timezone: _timezone = DEFAULT_TIMEZONE,
} = {}) {
  const projectOptions = renderProjectOptionsMarkup(projects);
  const people = renderProfileOptionsMarkup(profiles);

  return `<dialog id="new-task-dialog" closedby="closerequest" aria-labelledby="task-dialog-title" class="manual-dialog w-[min(760px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <div class="p-5 sm:p-7 space-y-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <p id="task-dialog-eyebrow" class="text-[11px] uppercase tracking-[.12em] muted">Tarea del proyecto</p>
            <span id="task-dialog-code" class="hidden tabular-nums rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium"></span>
          </div>
          <h2 id="task-dialog-title" class="mt-1 text-[20px] font-semibold leading-tight">Nueva tarea</h2>
        </div>
        <button class="close-task-dialog grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar diálogo">×</button>
      </div>

      <div id="task-edit-toolbar" class="hidden flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)] px-3.5 py-2.5">
        <div class="flex flex-wrap items-center gap-3 text-[12px]">
          <span class="muted">Tiempo acumulado:</span>
          <strong id="task-total-hours" class="tabular-nums text-[13px] font-semibold">00:00 hs</strong>
          <span id="task-hours-breakdown" class="tabular-nums text-[11px] muted"></span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button id="task-modal-start-timer" type="button" class="inline-flex items-center gap-1.5 rounded-full bg-[var(--vune-cyan)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--vune-ink)] hover:brightness-95">
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">play_arrow</span>
            <span>Iniciar cronómetro</span>
          </button>
          <button id="task-modal-delete-trigger" type="button" class="rounded-full border border-[var(--border-default)] bg-white px-3 py-1.5 text-[12px] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]">
            Eliminar tarea
          </button>
        </div>
      </div>

      <div id="task-modal-delete-confirm" class="hidden rounded-xl border border-[var(--status-danger-fg)]/30 bg-[var(--status-danger-bg)] p-3.5 text-[12px]" role="alert">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="font-medium text-[var(--status-danger-fg)]">¿Confirmás eliminar esta tarea? Si tiene subtareas, también se eliminarán.</p>
          <div class="flex items-center gap-2">
            <button id="task-modal-delete-cancel" type="button" class="rounded-full border border-[var(--border-default)] bg-white px-3 py-1 text-[11px] font-medium">Cancelar</button>
            <button id="task-modal-delete-confirm-btn" type="button" class="rounded-full bg-[var(--status-danger-fg)] px-3.5 py-1 text-[11px] font-medium text-white">Sí, eliminar</button>
          </div>
        </div>
      </div>

      <div id="task-modal-tabs" class="task-modal-tabs hidden" role="tablist" aria-label="Secciones de la tarea">
        <button id="task-tab-details" type="button" role="tab" aria-selected="true" aria-controls="task-panel-details" data-task-tab="details" class="task-modal-tab">Detalles</button>
        <button id="task-tab-subtasks" type="button" role="tab" aria-selected="false" aria-controls="task-panel-subtasks" data-task-tab="subtasks" class="task-modal-tab">
          <span>Subtareas</span>
          <span id="task-subtasks-badge" class="tabular-nums rounded-full bg-black/10 px-1.5 py-0.5 text-[10px]">0</span>
        </button>
        <button id="task-tab-entries" type="button" role="tab" aria-selected="false" aria-controls="task-panel-entries" data-task-tab="entries" class="task-modal-tab">
          <span>Registros de tiempo</span>
          <span id="task-entries-badge" class="tabular-nums rounded-full bg-black/10 px-1.5 py-0.5 text-[10px]">0</span>
        </button>
      </div>

      <div id="task-panel-details" role="tabpanel" aria-labelledby="task-tab-details">
        <form id="new-task-form" class="space-y-4">
          <label class="block text-[13px]">Nombre *
            <input class="form-control mt-1.5 block w-full" name="name" maxlength="180" required autofocus />
          </label>
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="block text-[13px]">Proyecto / Cliente *
              <select id="task-project-select" class="form-control mt-1.5 block w-full" name="project_id" required>
                <option value="">Seleccionar proyecto</option>
                ${projectOptions}
              </select>
            </label>
            <label class="block text-[13px]">Etapa / tarea madre
              <select id="task-parent-select" class="form-control mt-1.5 block w-full" name="parent_task_id">
                <option value="">Ninguna (tarea principal)</option>
              </select>
              <span id="task-parent-hint" class="mt-1 block text-[11px] muted">Opcional · máximo 1 nivel de anidamiento.</span>
            </label>
          </div>
          <div class="grid gap-4 sm:grid-cols-3">
            <label class="block text-[13px]">Responsable
              <select class="form-control mt-1.5 block w-full" name="assignee_id">
                <option value="">Sin asignar</option>
                ${people}
              </select>
            </label>
            <label class="block text-[13px]">Fecha inicio
              <input class="form-control mt-1.5 block w-full" name="start_date" type="date" />
            </label>
            <label class="block text-[13px]">Fecha final
              <input class="form-control mt-1.5 block w-full" name="due_date" type="date" />
            </label>
          </div>
          <div class="grid gap-4 sm:grid-cols-3 items-end">
            <label class="block text-[13px]">Estado
              <select class="form-control mt-1.5 block w-full" name="status">
                <option value="todo">Por hacer</option>
                <option value="in_progress">En progreso</option>
                <option value="review">En revisión</option>
                <option value="blocked">Bloqueado</option>
                <option value="done">Completado</option>
              </select>
            </label>
            <label class="block text-[13px]">Etiqueta
              <input class="form-control mt-1.5 block w-full" name="tag" maxlength="60" placeholder="Diseño, reunión…" />
            </label>
            <label class="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-2 text-[13px]">
              <input class="task-checkbox" name="is_billable" type="checkbox" checked />
              <span>Facturable</span>
            </label>
          </div>

          <div class="rounded-2xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-3.5">
            ${renderColorPicker({ name: 'color_hex', value: '', idPrefix: 'task-color', label: 'Color identificador de la tarea' })}
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <label class="block text-[13px]">Dependencia
              <select class="form-control mt-1.5 block w-full" name="dependency_type">
                <option value="none">Ninguna</option>
                <option value="internal">Interna</option>
                <option value="client">Cliente</option>
              </select>
            </label>
            <label class="block text-[13px]">Nota de dependencia
              <input class="form-control mt-1.5 block w-full" name="dependency_note" />
            </label>
          </div>
          <label class="block text-[13px]">Links (uno por línea)
            <textarea class="form-control mt-1.5 block min-h-16 w-full" name="links" placeholder="https://..."></textarea>
          </label>
          <label class="block text-[13px]">Descripción
            <textarea class="form-control mt-1.5 block min-h-20 w-full" name="description"></textarea>
          </label>

          <p id="new-task-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>

          <div id="task-create-actions" class="flex flex-wrap justify-end gap-2">
            <button class="close-task-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button>
            <button class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" name="save_mode" value="save" type="submit">Guardar tarea</button>
            <button class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] text-[var(--action-primary-fg)]" name="save_mode" value="start" type="submit">Guardar e iniciar cronómetro</button>
          </div>
          <div id="task-edit-actions" class="hidden flex-wrap justify-end gap-2">
            <button class="close-task-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button>
            <button class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] text-[var(--action-primary-fg)]" name="save_mode" value="update" type="submit">Guardar cambios</button>
          </div>
        </form>
      </div>

      <div id="task-panel-subtasks" role="tabpanel" aria-labelledby="task-tab-subtasks" class="hidden space-y-4">
        <div id="task-subtask-create-wrap" class="flex flex-wrap gap-2">
          <label class="sr-only" for="task-subtask-input">Nombre de nueva subtarea</label>
          <input id="task-subtask-input" type="text" maxlength="180" placeholder="Agregar subtarea rápida…" class="form-control min-w-[200px] flex-1" />
          <button id="task-subtask-add" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]">+ Agregar subtarea</button>
        </div>
        <p id="task-subtask-nesting-note" class="hidden rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-[12px] muted">Esta es una subtarea. El sistema admite 1 nivel de anidamiento.</p>
        <p id="task-subtask-error" class="min-h-4 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
        <div id="task-subtasks-list" class="overflow-hidden rounded-xl border border-[var(--border-default)] bg-white"></div>
      </div>

      <div id="task-panel-entries" role="tabpanel" aria-labelledby="task-tab-entries" class="hidden space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p id="task-entries-format-hint" class="text-[12px] muted">Bloques registrados en esta tarea y sus subtareas (formato ${escapeHtml(_timeFormat)}).</p>
          <button id="task-entries-start-timer" type="button" class="rounded-full border border-[var(--border-default)] px-3.5 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)]">+ Iniciar cronómetro</button>
        </div>
        <p id="task-entries-error" class="min-h-4 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
        <div id="task-entries-list" class="space-y-2.5"></div>
      </div>
    </div>
  </dialog>`;
}

export function bindNewTaskModal({
  projects = [],
  profiles = [],
  tasks = [],
  timeEntries = [],
  timeFormat = '24h',
  timezone = DEFAULT_TIMEZONE,
  onSubmit = async () => {},
  onUpdate = async () => {},
  onDelete = async () => {},
  onStartTimer = async () => {},
  onSubtaskCreate = async () => {},
  onSubtaskToggle = async () => {},
  onEntryUpdate = async () => {},
  onEntryDelete = async () => {},
  onRemoteDelete = () => {},
} = {}) {
  const dialog = document.querySelector('#new-task-dialog');
  const form = document.querySelector('#new-task-form');
  if (!dialog || !form) return { open() {}, syncData() {} };

  let projectsList = [...(projects.length ? projects : runtimeProjects)];
  let profilesList = [...(profiles.length ? profiles : runtimeUsers)];
  let localTasks = [...(tasks.length ? tasks : runtimeTasks)];
  let localEntries = [...(timeEntries.length ? timeEntries : runtimeTimeEntries)];
  let activeTimeFormat = timeFormat === '12h' ? '12h' : '24h';
  let activeTimezone = timezone || DEFAULT_TIMEZONE;

  let currentMode = 'create';
  let editingTask = null;
  let activeTab = 'details';
  let editingEntryId = null;
  let deletingEntryId = null;

  const titleEl = dialog.querySelector('#task-dialog-title');
  const eyebrowEl = dialog.querySelector('#task-dialog-eyebrow');
  const codeEl = dialog.querySelector('#task-dialog-code');
  const toolbarEl = dialog.querySelector('#task-edit-toolbar');
  const totalHoursEl = dialog.querySelector('#task-total-hours');
  const hoursBreakdownEl = dialog.querySelector('#task-hours-breakdown');
  const deleteTrigger = dialog.querySelector('#task-modal-delete-trigger');
  const deleteConfirmBox = dialog.querySelector('#task-modal-delete-confirm');
  const deleteCancelBtn = dialog.querySelector('#task-modal-delete-cancel');
  const deleteConfirmBtn = dialog.querySelector('#task-modal-delete-confirm-btn');
  const tabsBar = dialog.querySelector('#task-modal-tabs');
  const subtasksBadge = dialog.querySelector('#task-subtasks-badge');
  const entriesBadge = dialog.querySelector('#task-entries-badge');
  const createActions = dialog.querySelector('#task-create-actions');
  const editActions = dialog.querySelector('#task-edit-actions');
  const projectSelect = dialog.querySelector('#task-project-select');
  const parentSelect = dialog.querySelector('#task-parent-select');
  const assigneeSelect = form.elements.assignee_id;
  const parentHint = dialog.querySelector('#task-parent-hint');
  const entriesFormatHint = dialog.querySelector('#task-entries-format-hint');
  const billableInput = form.elements.is_billable;
  const formError = dialog.querySelector('#new-task-error');
  const subtaskCreateWrap = dialog.querySelector('#task-subtask-create-wrap');
  const subtaskNestingNote = dialog.querySelector('#task-subtask-nesting-note');
  const subtaskInput = dialog.querySelector('#task-subtask-input');
  const subtaskAddBtn = dialog.querySelector('#task-subtask-add');
  const subtaskError = dialog.querySelector('#task-subtask-error');
  const subtasksList = dialog.querySelector('#task-subtasks-list');
  const entriesList = dialog.querySelector('#task-entries-list');
  const entriesError = dialog.querySelector('#task-entries-error');

  const colorPicker = bindColorPicker(form);

  const tabButtons = [...dialog.querySelectorAll('[data-task-tab]')];
  const panels = {
    details: dialog.querySelector('#task-panel-details'),
    subtasks: dialog.querySelector('#task-panel-subtasks'),
    entries: dialog.querySelector('#task-panel-entries'),
  };

  const setActiveTab = (tabName) => {
    activeTab = tabName;
    tabButtons.forEach((btn) => {
      const selected = btn.dataset.taskTab === tabName;
      btn.setAttribute('aria-selected', String(selected));
    });
    Object.entries(panels).forEach(([key, panel]) => {
      panel?.classList.toggle('hidden', key !== tabName);
    });
  };

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.taskTab));
    btn.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const nextIdx = event.key === 'ArrowRight'
        ? (idx + 1) % tabButtons.length
        : (idx - 1 + tabButtons.length) % tabButtons.length;
      const nextBtn = tabButtons[nextIdx];
      setActiveTab(nextBtn.dataset.taskTab);
      nextBtn.focus();
    });
  });

  dialog.querySelectorAll('.close-task-dialog').forEach((button) => {
    button.addEventListener('click', () => dialog.close());
  });

  function populateParentOptions(selectedProjectId, selectedParentId = '') {
    if (!parentSelect) return;
    const hasChildren = Boolean(editingTask && localTasks.some((t) => t.parent_task_id === editingTask.id));
    const isStage = Boolean(editingTask?.is_stage);
    const eligible = localTasks
      .filter((t) => t.project_id === selectedProjectId && !t.parent_task_id && !t._legacyStage && t.id !== editingTask?.id)
      .sort((a, b) => {
        if (Boolean(a.is_stage) !== Boolean(b.is_stage)) return a.is_stage ? -1 : 1;
        return (Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)) || String(a.name ?? a.title ?? '').localeCompare(String(b.name ?? b.title ?? ''));
      });

    parentSelect.innerHTML = `<option value="">Ninguna (tarea principal)</option>${eligible
      .map((t) => {
        const label = `${t.is_stage ? '[Etapa] ' : ''}${t.name ?? t.title ?? ''}`;
        return `<option value="${escapeHtml(t.id)}">${escapeHtml(label)}</option>`;
      })
      .join('')}`;

    if (hasChildren || isStage) {
      parentSelect.value = '';
      parentSelect.disabled = true;
      if (parentHint) {
        parentHint.textContent = isStage
          ? 'Las etapas madre son de nivel superior.'
          : 'Esta tarea ya tiene subtareas; no puede anidarse dentro de otra.';
      }
    } else {
      parentSelect.disabled = false;
      parentSelect.value = selectedParentId || '';
      if (parentHint) parentHint.textContent = 'Opcional · máximo 1 nivel de anidamiento.';
    }
  }

  function inheritProjectBillable(projectId) {
    if (currentMode !== 'create' || !billableInput) return;
    const project = projectsList.find((p) => p.id === projectId);
    if (project) {
      billableInput.checked = project.default_billable !== undefined ? Boolean(project.default_billable) : true;
    } else {
      const opt = projectSelect?.querySelector(`option[value="${CSS.escape(projectId || '')}"]`);
      billableInput.checked = opt ? opt.dataset.defaultBillable !== 'false' : true;
    }
  }

  projectSelect?.addEventListener('change', () => {
    const nextProjectId = projectSelect.value;
    populateParentOptions(nextProjectId, '');
    inheritProjectBillable(nextProjectId);
  });

  function getSubtasksForCurrent() {
    if (!editingTask) return [];
    return localTasks
      .filter((t) => t.parent_task_id === editingTask.id && !t._legacyStage)
      .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
  }

  function getEntriesForCurrent() {
    if (!editingTask) return [];
    const subIds = new Set(getSubtasksForCurrent().map((s) => s.id));
    return localEntries
      .filter((e) => e.task_id === editingTask.id || subIds.has(e.task_id))
      .sort((a, b) => new Date(b.started_at || 0).getTime() - new Date(a.started_at || 0).getTime());
  }

  function refreshEditMetricsAndLists({ skipEntries = false } = {}) {
    if (currentMode !== 'edit' || !editingTask) return;
    const subtasks = getSubtasksForCurrent();
    const entries = getEntriesForCurrent();
    const directSeconds = localEntries
      .filter((e) => e.task_id === editingTask.id)
      .reduce((sum, e) => sum + computeEntrySeconds(e), 0);
    const subIds = new Set(subtasks.map((s) => s.id));
    const subtasksSeconds = localEntries
      .filter((e) => subIds.has(e.task_id))
      .reduce((sum, e) => sum + computeEntrySeconds(e), 0);
    const totalSeconds = directSeconds + subtasksSeconds;

    if (totalHoursEl) totalHoursEl.textContent = `${formatDurationHM(totalSeconds)} hs`;
    if (hoursBreakdownEl) {
      hoursBreakdownEl.textContent = subtasks.length
        ? `(Directas ${formatDurationHM(directSeconds)} + Subtareas ${formatDurationHM(subtasksSeconds)})`
        : '';
    }
    if (subtasksBadge) subtasksBadge.textContent = String(subtasks.length);
    if (entriesBadge) entriesBadge.textContent = String(entries.length);

    populateParentOptions(projectSelect?.value || editingTask.project_id, parentSelect?.value || editingTask.parent_task_id || '');
    renderSubtasks(subtasks);
    if (!skipEntries) {
      renderEntries(entries, subtasks);
    }
  }

  function renderSubtasks(subtasks) {
    if (!subtasksList) return;
    const isSubtaskSelf = Boolean(editingTask?.parent_task_id);
    subtaskCreateWrap?.classList.toggle('hidden', isSubtaskSelf);
    subtaskNestingNote?.classList.toggle('hidden', !isSubtaskSelf);

    if (!subtasks.length) {
      subtasksList.innerHTML = '<p class="p-4 text-[12px] muted">Todavía no hay subtareas cargadas en esta tarea.</p>';
      return;
    }

    subtasksList.innerHTML = subtasks.map((sub) => {
      const done = sub.status === 'done' || sub.done === true;
      const secs = localEntries
        .filter((e) => e.task_id === sub.id)
        .reduce((sum, e) => sum + computeEntrySeconds(e), 0);
      const statusText = STATUS_LABELS[normalizeTaskStatus(sub.status)] || 'Por hacer';
      return `<div class="subtask-row ${done ? 'is-done' : ''}" data-subtask-id="${escapeHtml(sub.id)}">
        <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-[13px]">
          <input type="checkbox" class="task-checkbox task-subtask-toggle shrink-0" data-subtask-id="${escapeHtml(sub.id)}" ${done ? 'checked' : ''} />
          <span class="subtask-title truncate">${escapeHtml(sub.name ?? sub.title ?? '')}</span>
        </label>
        <div class="flex shrink-0 items-center gap-2">
          <span class="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] muted">${escapeHtml(statusText)}</span>
          <span class="tabular-nums text-[12px] muted">${formatDurationHM(secs)} hs</span>
        </div>
      </div>`;
    }).join('');

    subtasksList.querySelectorAll('.task-subtask-toggle').forEach((checkbox) => {
      checkbox.addEventListener('change', async () => {
        if (subtaskError) subtaskError.textContent = '';
        const id = checkbox.dataset.subtaskId;
        const nextStatus = checkbox.checked ? 'done' : 'todo';
        checkbox.disabled = true;
        try {
          await onSubtaskToggle(id, nextStatus);
          localTasks = localTasks.map((t) => (t.id === id ? { ...t, status: nextStatus, done: nextStatus === 'done' } : t));
          refreshEditMetricsAndLists();
        } catch (err) {
          checkbox.checked = !checkbox.checked;
          if (subtaskError) subtaskError.textContent = err?.message || 'No se pudo actualizar la subtarea.';
        } finally {
          checkbox.disabled = false;
        }
      });
    });
  }

  function renderEntries(entries, subtasks) {
    if (!entriesList) return;
    if (!entries.length) {
      entriesList.innerHTML = '<p class="rounded-xl border border-dashed border-[var(--border-default)] p-4 text-center text-[12px] muted">Sin registros de tiempo todavía.</p>';
      return;
    }

    const subMap = new Map(subtasks.map((s) => [s.id, s.name ?? s.title ?? 'Subtarea']));

    entriesList.innerHTML = entries.map((entry) => {
      const dateIso = entry.started_at ? localDateKey(new Date(entry.started_at), activeTimezone) : '';
      const startLabel = entry.started_at ? formatClockTime(entry.started_at, activeTimeFormat, activeTimezone) : '—';
      const endLabel = entry.ended_at ? formatClockTime(entry.ended_at, activeTimeFormat, activeTimezone) : 'En curso';
      const durationLabel = formatDurationHM(computeEntrySeconds(entry));
      const subName = entry.task_id !== editingTask?.id ? subMap.get(entry.task_id) : null;
      const isEditing = editingEntryId === entry.id;
      const isDeleting = deletingEntryId === entry.id;

      if (isEditing) {
        const startVal = formatTimeInputInTimezone(entry.started_at, activeTimezone);
        const endVal = formatTimeInputInTimezone(entry.ended_at, activeTimezone);
        return `<div class="time-log-row space-y-2.5 bg-white" data-entry-id="${escapeHtml(entry.id)}">
          <div class="grid gap-2 sm:grid-cols-2">
            <label class="block text-[11px] font-medium">Descripción
              <input type="text" class="form-control mt-1 w-full !min-h-[34px]" data-edit-field="description" value="${escapeHtml(entry.description ?? '')}" />
            </label>
            <label class="block text-[11px] font-medium">Etiqueta
              <input type="text" class="form-control mt-1 w-full !min-h-[34px]" data-edit-field="tag" value="${escapeHtml(entry.tag ?? '')}" />
            </label>
          </div>
          <div class="grid gap-2 sm:grid-cols-4 items-end">
            <label class="block text-[11px] font-medium">Fecha
              <input type="date" class="form-control mt-1 w-full !min-h-[34px]" data-edit-field="date" value="${escapeHtml(dateIso)}" />
            </label>
            <label class="block text-[11px] font-medium">Inicio
              <input type="time" class="form-control mt-1 w-full !min-h-[34px]" data-edit-field="start_time" value="${escapeHtml(startVal)}" />
            </label>
            <label class="block text-[11px] font-medium">Fin
              <input type="time" class="form-control mt-1 w-full !min-h-[34px]" data-edit-field="end_time" value="${escapeHtml(endVal)}" />
            </label>
            <label class="flex min-h-[34px] items-center gap-2 text-[12px]">
              <input type="checkbox" class="task-checkbox" data-edit-field="is_billable" ${entry.is_billable ? 'checked' : ''} />
              <span>Facturable</span>
            </label>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" class="task-entry-cancel-edit rounded-full border border-[var(--border-default)] px-3 py-1 text-[11px]">Cancelar</button>
            <button type="button" class="task-entry-save-edit rounded-full bg-[var(--action-primary-bg)] px-3.5 py-1 text-[11px] text-[var(--action-primary-fg)]" data-entry-id="${escapeHtml(entry.id)}">Guardar</button>
          </div>
        </div>`;
      }

      return `<div class="time-log-row space-y-2" data-entry-id="${escapeHtml(entry.id)}">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="truncate text-[13px] font-medium">${escapeHtml(entry.description || editingTask?.name || editingTask?.title || 'Trabajo')}</p>
            <div class="mt-1 flex flex-wrap items-center gap-2 text-[11px] muted">
              <span class="tabular-nums">${escapeHtml(dateIso)}</span>
              <span class="tabular-nums">${escapeHtml(startLabel)} – ${escapeHtml(endLabel)}</span>
              ${entry.tag ? `<span class="rounded-full bg-white px-2 py-0.5 text-[10px] border border-[var(--border-default)]">${escapeHtml(entry.tag)}</span>` : ''}
              ${subName ? `<span class="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px]">Subtarea: ${escapeHtml(subName)}</span>` : ''}
              <span class="rounded-full px-2 py-0.5 text-[10px] ${entry.is_billable ? 'status-ok' : 'bg-white border border-[var(--border-default)]'}">${entry.is_billable ? 'Facturable' : 'No fact.'}</span>
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <span class="tabular-nums text-[13px] font-semibold">${durationLabel} hs</span>
            <button type="button" class="task-entry-edit-btn rounded-full border border-[var(--border-default)] bg-white px-2.5 py-1 text-[11px] hover:bg-[var(--surface-hover)]" data-entry-id="${escapeHtml(entry.id)}">Editar</button>
            <button type="button" class="task-entry-delete-btn rounded-full border border-[var(--border-default)] bg-white px-2.5 py-1 text-[11px] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" data-entry-id="${escapeHtml(entry.id)}">Eliminar</button>
          </div>
        </div>
        ${isDeleting ? `<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--status-danger-bg)] px-3 py-2 text-[11px]">
          <span class="font-medium text-[var(--status-danger-fg)]">¿Eliminar este registro de tiempo?</span>
          <div class="flex gap-2">
            <button type="button" class="task-entry-cancel-delete rounded-full border border-[var(--border-default)] bg-white px-2.5 py-1">Cancelar</button>
            <button type="button" class="task-entry-confirm-delete rounded-full bg-[var(--status-danger-fg)] px-3 py-1 text-white" data-entry-id="${escapeHtml(entry.id)}">Confirmar</button>
          </div>
        </div>` : ''}
      </div>`;
    }).join('');

    entriesList.querySelectorAll('.task-entry-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingEntryId = btn.dataset.entryId;
        deletingEntryId = null;
        if (entriesError) entriesError.textContent = '';
        renderEntries(entries, subtasks);
      });
    });

    entriesList.querySelectorAll('.task-entry-cancel-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingEntryId = null;
        renderEntries(entries, subtasks);
      });
    });

    entriesList.querySelectorAll('.task-entry-save-edit').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const row = btn.closest('.time-log-row');
        if (!row) return;
        const id = btn.dataset.entryId;
        const description = row.querySelector('[data-edit-field="description"]')?.value ?? '';
        const tag = row.querySelector('[data-edit-field="tag"]')?.value ?? '';
        const dateVal = row.querySelector('[data-edit-field="date"]')?.value ?? '';
        const startVal = row.querySelector('[data-edit-field="start_time"]')?.value ?? '';
        const endVal = row.querySelector('[data-edit-field="end_time"]')?.value ?? '';
        const isBillable = Boolean(row.querySelector('[data-edit-field="is_billable"]')?.checked);

        if (!dateVal || !startVal || Number.isNaN(parseLocalDate(dateVal).getTime())) {
          if (entriesError) entriesError.textContent = 'Indicá fecha y hora de inicio válidas.';
          return;
        }
        const startedAt = parseZonedDateTime(dateVal, startVal, activeTimezone);
        const endedAt = endVal ? parseZonedDateTime(dateVal, endVal, activeTimezone) : null;
        if (Number.isNaN(startedAt.getTime()) || (endedAt && Number.isNaN(endedAt.getTime()))) {
          if (entriesError) entriesError.textContent = 'El formato de fecha u hora no es válido.';
          return;
        }
        if (endedAt && endedAt <= startedAt) {
          if (entriesError) entriesError.textContent = 'La hora de fin debe ser posterior a la hora de inicio.';
          return;
        }

        const patch = {
          description: description.trim() || null,
          tag: tag.trim() || null,
          started_at: startedAt.toISOString(),
          ended_at: endedAt ? endedAt.toISOString() : null,
          is_billable: isBillable,
        };
        btn.disabled = true;
        try {
          const updated = await onEntryUpdate(id, patch);
          localEntries = localEntries.map((item) => (item.id === id ? { ...item, ...patch, ...(updated || {}), duration_seconds: undefined } : item));
          editingEntryId = null;
          if (entriesError) entriesError.textContent = '';
          refreshEditMetricsAndLists();
        } catch (err) {
          if (entriesError) entriesError.textContent = err?.message || 'No se pudo actualizar el registro.';
          btn.disabled = false;
        }
      });
    });

    entriesList.querySelectorAll('.task-entry-delete-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        deletingEntryId = btn.dataset.entryId;
        editingEntryId = null;
        if (entriesError) entriesError.textContent = '';
        renderEntries(entries, subtasks);
      });
    });

    entriesList.querySelectorAll('.task-entry-cancel-delete').forEach((btn) => {
      btn.addEventListener('click', () => {
        deletingEntryId = null;
        renderEntries(entries, subtasks);
      });
    });

    entriesList.querySelectorAll('.task-entry-confirm-delete').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.entryId;
        btn.disabled = true;
        try {
          await onEntryDelete(id);
          localEntries = localEntries.filter((item) => item.id !== id);
          deletingEntryId = null;
          if (entriesError) entriesError.textContent = '';
          refreshEditMetricsAndLists();
        } catch (err) {
          if (entriesError) entriesError.textContent = err?.message || 'No se pudo eliminar el registro.';
          btn.disabled = false;
        }
      });
    });
  }

  async function handleQuickSubtaskCreate() {
    if (!editingTask) return;
    const name = subtaskInput?.value.trim() || '';
    if (!name) {
      if (subtaskError) subtaskError.textContent = 'Escribí un nombre para la subtarea.';
      subtaskInput?.focus();
      return;
    }
    if (subtaskError) subtaskError.textContent = '';
    if (subtaskAddBtn) subtaskAddBtn.disabled = true;
    try {
      const created = await onSubtaskCreate({
        project_id: editingTask.project_id,
        parent_task_id: editingTask.id,
        name,
        is_billable: Boolean(editingTask.is_billable),
        assignee_id: editingTask.assignee_id || null,
        color_hex: editingTask.color_hex || null,
        status: 'todo',
      });
      if (created && created.id) {
        localTasks = [...localTasks, created];
      } else {
        localTasks = [
          ...localTasks,
          {
            id: `temp-${Date.now()}`,
            project_id: editingTask.project_id,
            parent_task_id: editingTask.id,
            name,
            status: 'todo',
            done: false,
          },
        ];
      }
      if (subtaskInput) subtaskInput.value = '';
      refreshEditMetricsAndLists();
    } catch (err) {
      if (subtaskError) subtaskError.textContent = err?.message || 'No se pudo crear la subtarea.';
    } finally {
      if (subtaskAddBtn) subtaskAddBtn.disabled = false;
    }
  }

  subtaskAddBtn?.addEventListener('click', handleQuickSubtaskCreate);
  subtaskInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleQuickSubtaskCreate();
    }
  });

  const triggerStartTimer = async () => {
    if (!editingTask) return;
    try {
      await onStartTimer(editingTask);
      dialog.close();
    } catch (err) {
      if (formError) formError.textContent = err?.message || 'No se pudo iniciar el cronómetro.';
      if (entriesError) entriesError.textContent = err?.message || 'No se pudo iniciar el cronómetro.';
    }
  };

  dialog.querySelector('#task-modal-start-timer')?.addEventListener('click', triggerStartTimer);
  dialog.querySelector('#task-entries-start-timer')?.addEventListener('click', triggerStartTimer);

  deleteTrigger?.addEventListener('click', () => {
    deleteConfirmBox?.classList.remove('hidden');
    deleteCancelBtn?.focus();
  });
  deleteCancelBtn?.addEventListener('click', () => {
    deleteConfirmBox?.classList.add('hidden');
  });
  deleteConfirmBtn?.addEventListener('click', async () => {
    if (!editingTask) return;
    deleteConfirmBtn.disabled = true;
    try {
      await onDelete(editingTask.id);
      dialog.close();
    } catch (err) {
      if (formError) formError.textContent = err?.message || 'No se pudo eliminar la tarea.';
      deleteConfirmBox?.classList.add('hidden');
    } finally {
      deleteConfirmBtn.disabled = false;
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const saveMode = event.submitter?.value || (currentMode === 'edit' ? 'update' : 'save');
    const startNow = saveMode === 'start';
    if (formError) formError.textContent = '';

    const values = new FormData(form);
    const payload = Object.fromEntries(values.entries());
    payload.is_billable = Boolean(billableInput?.checked);
    payload.parent_task_id = payload.parent_task_id || null;
    payload.assignee_id = payload.assignee_id || null;
    payload.color_hex = colorPicker.getValue() || null;
    payload.links = String(payload.links ?? '')
      .split('\n')
      .map((value) => value.trim())
      .filter(Boolean);
    delete payload.save_mode;

    try {
      if (currentMode === 'edit' && editingTask) {
        await onUpdate(editingTask.id, payload);
      } else {
        await onSubmit(payload, startNow);
      }
      form.reset();
      dialog.close();
    } catch (reason) {
      if (formError) {
        formError.textContent = reason?.message || (currentMode === 'edit' ? 'No se pudo actualizar la tarea.' : 'No se pudo crear la tarea.');
      }
    }
  });

  return {
    open({ mode = 'create', task = null, projectId, clientId, selectedDate, parentTaskId } = {}) {
      currentMode = mode === 'edit' && task ? 'edit' : 'create';
      editingTask = currentMode === 'edit' ? task : null;
      editingEntryId = null;
      deletingEntryId = null;

      form.reset();
      if (formError) formError.textContent = '';
      if (subtaskError) subtaskError.textContent = '';
      if (entriesError) entriesError.textContent = '';
      deleteConfirmBox?.classList.add('hidden');
      setActiveTab('details');

      const isEdit = currentMode === 'edit';
      if (titleEl) titleEl.textContent = isEdit ? (task.name ?? task.title ?? 'Editar tarea') : 'Nueva tarea';
      if (eyebrowEl) eyebrowEl.textContent = isEdit ? (task.is_stage ? 'Etapa madre del proyecto' : 'Editar tarea') : 'Tarea del proyecto';
      if (codeEl) {
        codeEl.textContent = isEdit && task.task_code ? task.task_code : '';
        codeEl.classList.toggle('hidden', !(isEdit && task.task_code));
      }
      toolbarEl?.classList.toggle('hidden', !isEdit);
      toolbarEl?.classList.toggle('flex', isEdit);
      tabsBar?.classList.toggle('hidden', !isEdit);
      createActions?.classList.toggle('hidden', isEdit);
      createActions?.classList.toggle('flex', !isEdit);
      editActions?.classList.toggle('hidden', !isEdit);
      editActions?.classList.toggle('flex', isEdit);

      if (isEdit && task) {
        form.elements.name.value = task.name ?? task.title ?? '';
        if (projectSelect) projectSelect.value = task.project_id ?? '';
        populateParentOptions(task.project_id ?? '', task.parent_task_id ?? '');
        form.elements.assignee_id.value = task.assignee_id ?? '';
        form.elements.start_date.value = task.start_date ?? '';
        form.elements.due_date.value = task.due_date ?? '';
        form.elements.status.value = normalizeTaskStatus(task.status);
        form.elements.tag.value = task.tag ?? '';
        if (billableInput) billableInput.checked = task.is_billable !== false;
        colorPicker.setValue(task.color_hex ?? '');
        form.elements.dependency_type.value = task.dependency_type ?? 'none';
        form.elements.dependency_note.value = task.dependency_note ?? '';
        form.elements.links.value = Array.isArray(task.links) ? task.links.join('\n') : '';
        form.elements.description.value = task.description ?? '';
        refreshEditMetricsAndLists();
      } else {
        let targetProjectId = projectId || '';
        if (!targetProjectId && parentTaskId) {
          targetProjectId = localTasks.find((t) => t.id === parentTaskId)?.project_id ?? '';
        }
        if (!targetProjectId && clientId && projectSelect) {
          targetProjectId = projectSelect.querySelector(`option[data-client="${CSS.escape(clientId)}"]`)?.value ?? '';
        }
        if (form.elements.name) form.elements.name.value = '';
        if (projectSelect) projectSelect.value = targetProjectId || '';
        if (parentSelect) parentSelect.value = '';
        populateParentOptions(projectSelect?.value || '', parentTaskId || '');
        if (assigneeSelect) assigneeSelect.value = '';
        if (form.elements.start_date) form.elements.start_date.value = selectedDate || '';
        if (form.elements.due_date) form.elements.due_date.value = selectedDate || '';
        if (form.elements.status) form.elements.status.value = 'todo';
        if (form.elements.tag) form.elements.tag.value = '';
        inheritProjectBillable(projectSelect?.value || '');
        colorPicker.setValue('');
        if (form.elements.dependency_type) form.elements.dependency_type.value = 'none';
        if (form.elements.dependency_note) form.elements.dependency_note.value = '';
        if (form.elements.links) form.elements.links.value = '';
        if (form.elements.description) form.elements.description.value = '';
        if (subtaskInput) subtaskInput.value = '';
      }

      dialog.showModal();
      form.elements.name?.focus();
    },
    syncData({
      projects: nextProjects,
      profiles: nextProfiles,
      tasks: nextTasks,
      timeEntries: nextEntries,
      timeFormat: nextTimeFormat,
      timezone: nextTimezone,
    } = {}) {
      if (nextProjects !== undefined) projectsList = Array.isArray(nextProjects) ? [...nextProjects] : [];
      if (nextProfiles !== undefined) profilesList = Array.isArray(nextProfiles) ? [...nextProfiles] : [];
      if (nextTasks !== undefined) localTasks = Array.isArray(nextTasks) ? [...nextTasks] : [];
      if (nextEntries !== undefined) localEntries = Array.isArray(nextEntries) ? [...nextEntries] : [];
      if (nextTimeFormat !== undefined) {
        activeTimeFormat = nextTimeFormat === '12h' ? '12h' : '24h';
        if (entriesFormatHint) {
          entriesFormatHint.textContent = `Bloques registrados en esta tarea y sus subtareas (formato ${activeTimeFormat}).`;
        }
      }
      if (nextTimezone !== undefined) activeTimezone = nextTimezone || DEFAULT_TIMEZONE;

      if (nextProjects !== undefined && projectSelect) {
        const prevProject = projectSelect.value;
        const nextProjectHtml = `<option value="">Seleccionar proyecto</option>${renderProjectOptionsMarkup(projectsList)}`;
        if (projectSelect.innerHTML !== nextProjectHtml) {
          projectSelect.innerHTML = nextProjectHtml;
          if (dialog.open && prevProject) projectSelect.value = prevProject;
        }
      }

      if (nextProfiles !== undefined && assigneeSelect) {
        const prevAssignee = assigneeSelect.value;
        const nextAssigneeHtml = `<option value="">Sin asignar</option>${renderProfileOptionsMarkup(profilesList)}`;
        if (assigneeSelect.innerHTML !== nextAssigneeHtml) {
          assigneeSelect.innerHTML = nextAssigneeHtml;
          if (dialog.open && prevAssignee) assigneeSelect.value = prevAssignee;
        }
      }

      if (!dialog.open) return;

      if (currentMode === 'edit' && editingTask) {
        const latestTask = localTasks.find((t) => t.id === editingTask.id) || null;
        if (!latestTask) {
          editingTask = null;
          editingEntryId = null;
          deletingEntryId = null;
          if (typeof dialog.close === 'function') dialog.close();
          onRemoteDelete();
          return;
        }
        editingTask = latestTask;
        refreshEditMetricsAndLists({ skipEntries: editingEntryId !== null });
      } else {
        populateParentOptions(projectSelect?.value || '', parentSelect?.value || '');
      }
    },
  };
}
