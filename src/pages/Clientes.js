import { bindColorPicker, renderColorPicker } from '../components/ColorPicker.js';
import { normalizeHex } from '../utils/colors.js';
import { computeClientMetrics } from '../utils/clientMetrics.js';
import { localizeError } from '../utils/errors.js';
import {
  DEFAULT_TIMEZONE,
  bindCuitInput,
  formatCuit,
  formatDurationHM,
  formatMoney,
  getContrastText,
  isValidCuit,
  normalizeSafeHttpUrl,
} from '../utils/formatters.js';
import { escapeHtml, formatDate } from '../utils/html.js';

const getProjectClientId = (project) => project?.client_id ?? project?.clientId ?? project?.client?.id ?? null;

function activeProjectsForClient(clientId, projects = []) {
  return projects.filter(
    (project) => getProjectClientId(project) === clientId && !project.deleted_at && project.status !== 'archived'
  );
}

function linkedNonDeletedProjects(clientId, projects = []) {
  return projects.filter(
    (project) => getProjectClientId(project) === clientId && !project.deleted_at
  );
}

function openTasksForClient(clientId, projects = [], tasks = [], projectId = null) {
  const validProjectIds = projectId
    ? new Set([projectId])
    : new Set(linkedNonDeletedProjects(clientId, projects).map((project) => project.id));

  return tasks.filter(
    (task) =>
      validProjectIds.has(task.project_id)
      && !task._legacyStage
      && !task.is_stage
      && !['done', 'completed'].includes(task.status)
      && !task.done
  ).length;
}

function resolveUser(users = [], userId) {
  if (!userId) return null;
  return users.find((user) => user.id === userId) ?? null;
}

function formatHoursDual(hours) {
  const val = Number(hours) || 0;
  return `${val.toFixed(1)} hs (${formatDurationHM(val * 3600)})`;
}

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

function renderClientRow(client, { projects, tasks, timeEntries, users, exchangeRate }) {
  const metrics = computeClientMetrics({ client, projects, timeEntries, exchangeRate });
  const activeProjectList = activeProjectsForClient(client.id, projects);
  const openTasks = openTasksForClient(client.id, projects, tasks);
  const owner = resolveUser(users, client.owner_id);
  const colorHex = normalizeHex(client.color_hex ?? '');
  const safeDriveUrl = normalizeSafeHttpUrl(client.drive_folder_url ?? '');
  const safeWebsiteUrl = normalizeSafeHttpUrl(client.website_url ?? '');
  const badgeBg = colorHex || '#F7F7F4';
  const badgeFg = colorHex ? getContrastText(colorHex) : '#1E1E1E';
  const search = [
    client.name,
    client.abbreviation,
    client.client_code,
    client.industry,
    client.tax_id_cuit,
    client.contact_name,
    client.contact_email,
    owner?.name || owner?.full_name,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase();

  const status = client.is_active === false ? ['Inactivo', 'status-danger'] : ['Activo', 'status-ok'];
  const limitBadge = metrics.alertLevel === 'danger'
    ? `<span class="status-danger rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums">${Math.round(metrics.limitPct)}% límite</span>`
    : metrics.alertLevel === 'warn'
      ? `<span class="status-warn rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums">${Math.round(metrics.limitPct)}% límite</span>`
      : metrics.monthlyLimit
        ? `<span class="status-ok rounded-full px-2 py-0.5 text-[10px] tabular-nums">${Math.round(metrics.limitPct ?? 0)}% límite</span>`
        : '';

  return `<tr class="client-row border-t border-[var(--border-default)] hover:bg-[var(--surface-subtle)]" data-client-row data-search="${escapeHtml(search)}" data-industry="${escapeHtml(client.industry || '')}">
    <td class="px-5 py-4">
      <div class="flex items-center gap-3">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--border-default)] text-[10px] font-semibold" style="background-color:${escapeHtml(badgeBg)};color:${escapeHtml(badgeFg)}">${escapeHtml(client.abbreviation || 'CL')}</span>
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <strong class="truncate text-[13px] font-medium">${escapeHtml(client.name)}</strong>
            ${colorHex ? `<span class="h-2 w-2 shrink-0 rounded-full border border-black/15" style="background-color:${escapeHtml(colorHex)}" title="Color ${escapeHtml(colorHex)}"></span>` : ''}
          </div>
          <small class="block text-[10px] tabular-nums muted">${escapeHtml(client.client_code || 'CLI-—')} · CUIT ${escapeHtml(client.tax_id_cuit || '—')}</small>
        </div>
      </div>
    </td>
    <td class="px-4 py-4 text-[12px]">
      <span class="block">${escapeHtml(client.industry || '—')}</span>
      ${owner ? `<small class="text-[10px] muted">Resp: ${escapeHtml(owner.name || owner.full_name)}</small>` : '<small class="text-[10px] muted">Sin responsable</small>'}
    </td>
    <td class="px-4 py-4 text-[12px] tabular-nums">${activeProjectList.length} ${activeProjectList.length === 1 ? 'proyecto' : 'proyectos'}</td>
    <td class="px-4 py-4 text-[12px] tabular-nums">${openTasks} ${openTasks === 1 ? 'tarea' : 'tareas'}</td>
    <td class="px-4 py-4 text-[12px]">
      <span class="block tabular-nums font-medium">${metrics.weightedMonthHours.toFixed(1)} hs pond.</span>
      <small class="block tabular-nums text-[10px] muted">${metrics.rawMonthHours.toFixed(1)} hs reales este mes</small>
      ${limitBadge ? `<div class="mt-1">${limitBadge}</div>` : ''}
    </td>
    <td class="px-4 py-4"><span class="${status[1]} rounded-full px-2.5 py-1 text-[10px] font-medium">${status[0]}</span></td>
    <td class="px-4 py-4 text-right">
      <div class="inline-flex flex-wrap justify-end gap-1.5">
        <button class="client-detail-button rounded-full border border-[var(--border-default)] bg-white px-3 py-1.5 text-[11px] hover:bg-[var(--surface-hover)]" data-client-id="${escapeHtml(client.id)}" type="button">Ver ficha</button>
        <button class="client-edit-button rounded-full border border-[var(--border-default)] bg-white px-3 py-1.5 text-[11px] hover:bg-[var(--surface-hover)]" data-client-id="${escapeHtml(client.id)}" type="button">Editar</button>
      </div>
    </td>
  </tr>`;
}

function renderProspectRow(prospect, timezone = DEFAULT_TIMEZONE) {
  const displayName = prospect.company_name || prospect.contact_name;
  const converted = Boolean(prospect.converted_client_id);
  const search = `${displayName} ${prospect.contact_name} ${prospect.email || ''} ${prospect.phone || ''}`.toLocaleLowerCase();
  return `<tr class="prospect-row border-t border-[var(--border-default)] hover:bg-[var(--surface-subtle)]" data-prospect-row data-search="${escapeHtml(search)}">
    <td class="px-5 py-4"><strong class="block text-[13px]">${escapeHtml(displayName)}</strong><small class="text-[10px] muted">${escapeHtml(prospect.contact_name)}</small></td>
    <td class="px-4 py-4 text-[12px]">${escapeHtml(prospect.email || '—')}</td>
    <td class="px-4 py-4 text-[12px] tabular-nums">${escapeHtml(prospect.phone || '—')}</td>
    <td class="px-4 py-4 text-[11px] tabular-nums muted">${formatDate(prospect.created_at, undefined, timezone)}</td>
    <td class="px-4 py-4 text-right">${converted ? '<span class="status-ok rounded-full px-2.5 py-1 text-[10px]">Convertido</span>' : `<button class="convert-prospect-button rounded-full border border-[var(--border-default)] bg-white px-3 py-1.5 text-[11px] hover:bg-[var(--surface-hover)]" type="button" data-prospect-id="${escapeHtml(prospect.id)}">Convertir a cliente</button>`}</td>
  </tr>`;
}

function renderUserOptions(users = [], selectedId = '') {
  return `<option value="">Sin responsable asignado</option>${users
    .map((user) => {
      const label = user.name || user.full_name || 'Usuario';
      return `<option value="${escapeHtml(user.id)}" ${user.id === selectedId ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    })
    .join('')}`;
}

function renderClientFormDialog(users = []) {
  return `<dialog id="client-dialog" closedby="closerequest" aria-labelledby="client-form-title" class="manual-dialog w-[min(640px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <form id="client-form" class="space-y-4 p-6 sm:p-8">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-[11px] muted">Relaciones del estudio</p>
          <h2 id="client-form-title" class="page-title mt-1 text-[28px] leading-tight">Nuevo cliente</h2>
        </div>
        <button class="close-client-dialog grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button>
      </div>

      <div class="grid gap-4 sm:grid-cols-[1fr_140px]">
        <label class="block text-[13px]">Nombre / Razón social *
          <input name="name" class="form-control mt-1.5 block w-full" maxlength="140" required autofocus />
        </label>
        <label class="block text-[13px]">Abreviatura *
          <input name="abbreviation" class="form-control mt-1.5 block w-full uppercase tabular-nums" maxlength="8" required />
        </label>
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <label class="block text-[13px]">CUIT (00-00000000-0)
          <input name="tax_id_cuit" class="form-control mt-1.5 block w-full tabular-nums" inputmode="numeric" maxlength="13" placeholder="30-00000000-0" />
        </label>
        <label class="block text-[13px]">Rubro
          <input name="industry" class="form-control mt-1.5 block w-full" maxlength="80" placeholder="Editorial, arquitectura…" />
        </label>
        <label class="block text-[13px]">Límite mensual (hs)
          <input name="monthly_hour_limit" class="form-control mt-1.5 block w-full tabular-nums" type="number" min="0.5" step="0.5" placeholder="Ej. 40" />
        </label>
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <label class="block text-[13px]">Nombre de contacto
          <input name="contact_name" class="form-control mt-1.5 block w-full" maxlength="120" placeholder="Persona de contacto" />
        </label>
        <label class="block text-[13px]">Correo de contacto
          <input name="contact_email" type="email" class="form-control mt-1.5 block w-full" maxlength="160" placeholder="contacto@cliente.com" />
        </label>
        <label class="block text-[13px]">Teléfono
          <input name="contact_phone" type="tel" class="form-control mt-1.5 block w-full tabular-nums" maxlength="40" placeholder="+54 9 ..." />
        </label>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block text-[13px]">Sitio web (link opcional)
          <input name="website_url" type="url" class="form-control mt-1.5 block w-full" maxlength="500" placeholder="https://www.cliente.com" />
        </label>
        <label class="block text-[13px]">Carpeta de Google Drive (link opcional)
          <input name="drive_folder_url" type="url" class="form-control mt-1.5 block w-full" maxlength="500" placeholder="https://drive.google.com/drive/folders/..." />
        </label>
      </div>

      <div class="grid gap-4 sm:grid-cols-2 items-end">
        <label class="block text-[13px]">Responsable asignado
          <select name="owner_id" class="form-control mt-1.5 block w-full">
            ${renderUserOptions(users)}
          </select>
        </label>
        <label id="client-active-wrap" class="hidden min-h-[40px] cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-2 text-[13px]">
          <input type="checkbox" name="is_active" class="task-checkbox" checked />
          <span>Cliente activo</span>
        </label>
      </div>

      <div id="client-color-picker-wrap" class="rounded-2xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-3.5">
        ${renderColorPicker({ name: 'color_hex', value: '', idPrefix: 'client-color', label: 'Color identificador del cliente' })}
      </div>

      <label class="block text-[13px]">Notas internas
        <textarea name="notes" class="form-control mt-1.5 block w-full" rows="2" placeholder="Observaciones comerciales, facturación o entregables…"></textarea>
      </label>

      <p id="client-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>

      <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button id="delete-client-trigger" class="hidden rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" type="button">Eliminar cliente</button>
        <div class="ml-auto flex flex-wrap justify-end gap-2">
          <button class="close-client-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button>
          <button id="save-client" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] font-medium text-[var(--action-primary-fg)]" type="submit">Guardar cliente</button>
        </div>
      </div>
    </form>
  </dialog>`;
}

function renderProspectDialog() {
  return `<dialog id="prospect-dialog" closedby="closerequest" aria-labelledby="prospect-dialog-title" class="manual-dialog w-[min(560px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <form id="prospect-form" class="space-y-5 p-6 sm:p-8">
      <div class="flex items-start justify-between">
        <div>
          <p class="text-[11px] muted">Seguimiento comercial</p>
          <h2 id="prospect-dialog-title" class="page-title mt-1 text-[28px]">Nuevo cliente rápido</h2>
        </div>
        <button class="close-prospect-dialog grid h-8 w-8 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button>
      </div>
      <label class="block text-[13px]">Nombre del contacto *<input name="contact_name" class="form-control mt-1.5 block w-full" required autofocus /></label>
      <label class="block text-[13px]">Empresa<input name="company_name" class="form-control mt-1.5 block w-full" /></label>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block text-[13px]">Correo<input name="email" type="email" class="form-control mt-1.5 block w-full" /></label>
        <label class="block text-[13px]">Teléfono<input name="phone" class="form-control mt-1.5 block w-full tabular-nums" /></label>
      </div>
      <label class="block text-[13px]">Notas<textarea name="notes" class="form-control mt-1.5 block w-full" rows="3"></textarea></label>
      <p id="prospect-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
      <div class="flex justify-end gap-3">
        <button class="close-prospect-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button>
        <button class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] text-[var(--action-primary-fg)]" type="submit">Guardar contacto</button>
      </div>
    </form>
  </dialog>`;
}

function renderConvertDialog(users = []) {
  return `<dialog id="convert-dialog" closedby="closerequest" aria-labelledby="convert-dialog-title" class="manual-dialog w-[min(580px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <form id="convert-form" class="space-y-4 p-6 sm:p-8">
      <div class="flex items-start justify-between">
        <div>
          <p class="text-[11px] muted">Prospecto</p>
          <h2 id="convert-dialog-title" class="page-title mt-1 text-[28px]">Convertir a cliente</h2>
          <p id="convert-prospect-name" class="mt-1 text-[12px] muted"></p>
        </div>
        <button class="close-convert-dialog grid h-8 w-8 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block text-[13px]">Abreviatura *<input name="abbreviation" class="form-control mt-1.5 block w-full uppercase tabular-nums" maxlength="8" required autofocus /></label>
        <label class="block text-[13px]">CUIT (00-00000000-0)<input name="tax_id_cuit" class="form-control mt-1.5 block w-full tabular-nums" inputmode="numeric" maxlength="13" placeholder="30-00000000-0" /></label>
      </div>
      <div class="grid gap-4 sm:grid-cols-3">
        <label class="block text-[13px]">Rubro<input name="industry" class="form-control mt-1.5 block w-full" /></label>
        <label class="block text-[13px]">Límite mensual (hs)<input name="monthly_hour_limit" type="number" min="0.5" step="0.5" class="form-control mt-1.5 block w-full tabular-nums" /></label>
        <label class="block text-[13px]">Responsable<select name="owner_id" class="form-control mt-1.5 block w-full">${renderUserOptions(users)}</select></label>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block text-[13px]">Sitio web (link opcional)
          <input name="website_url" type="url" class="form-control mt-1.5 block w-full" maxlength="500" placeholder="https://www.cliente.com" />
        </label>
        <label class="block text-[13px]">Carpeta de Google Drive (link opcional)
          <input name="drive_folder_url" type="url" class="form-control mt-1.5 block w-full" maxlength="500" placeholder="https://drive.google.com/drive/folders/..." />
        </label>
      </div>
      <div id="convert-color-picker-wrap" class="rounded-2xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-3.5">
        ${renderColorPicker({ name: 'color_hex', value: '', idPrefix: 'convert-color', label: 'Color identificador' })}
      </div>
      <p id="convert-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
      <div class="flex justify-end gap-3">
        <button class="close-convert-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button>
        <button class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] text-[var(--action-primary-fg)]" type="submit">Crear cliente</button>
      </div>
    </form>
  </dialog>`;
}

function renderDetailDialog() {
  return `<dialog id="client-detail-dialog" closedby="any" aria-labelledby="client-detail-title" class="manual-dialog w-[min(780px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <section class="p-6 sm:p-8">
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-[11px] uppercase tracking-[.12em] muted">Ficha del cliente</p>
            <span id="client-detail-code" class="hidden rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium tabular-nums"></span>
          </div>
          <h2 id="client-detail-title" class="page-title mt-1 text-[28px] leading-tight"></h2>
        </div>
        <button class="close-client-detail grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button>
      </div>
      <div id="client-detail-content" class="mt-5 space-y-5"></div>
    </section>
  </dialog>`;
}

function renderClientDeleteDialog() {
  return `<dialog id="client-delete-dialog" closedby="closerequest" aria-labelledby="client-delete-title" class="manual-dialog w-[min(460px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]">
    <section class="space-y-4 p-6">
      <div class="flex items-start gap-3">
        <span class="material-symbols-outlined mt-0.5 text-[var(--status-danger-fg)]" aria-hidden="true">warning</span>
        <div>
          <h2 id="client-delete-title" class="text-[18px] font-semibold">Eliminar cliente</h2>
          <p id="client-delete-copy" class="mt-1 text-[13px] muted"></p>
        </div>
      </div>
      <p id="client-delete-error" class="min-h-4 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
      <div class="flex justify-end gap-2">
        <button id="cancel-client-delete" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button" autofocus>Cancelar</button>
        <button id="confirm-client-delete" class="rounded-full bg-[var(--status-danger-fg)] px-4 py-2 text-[13px] font-medium text-white" type="button">Sí, eliminar</button>
      </div>
    </section>
  </dialog>`;
}

function renderClientDetailMarkup(client, { projects = [], tasks = [], timeEntries = [], users = [], exchangeRate = null }) {
  const metrics = computeClientMetrics({ client, projects, timeEntries, exchangeRate });
  const owner = resolveUser(users, client.owner_id);
  const colorHex = normalizeHex(client.color_hex ?? '');
  const safeDriveUrl = normalizeSafeHttpUrl(client.drive_folder_url ?? '');
  const safeWebsiteUrl = normalizeSafeHttpUrl(client.website_url ?? '');
  const badgeBg = colorHex || '#F7F7F4';
  const badgeFg = colorHex ? getContrastText(colorHex) : '#1E1E1E';
  const statusPill = client.is_active === false
    ? '<span class="status-danger rounded-full px-2.5 py-0.5 text-[10px] font-medium">Inactivo</span>'
    : '<span class="status-ok rounded-full px-2.5 py-0.5 text-[10px] font-medium">Activo</span>';

  const pct = metrics.limitPct ?? 0;
  const clampedPct = Math.min(100, Math.max(0, pct));
  const barColor = metrics.alertLevel === 'danger'
    ? 'var(--vune-burgundy)'
    : metrics.alertLevel === 'warn'
      ? 'var(--vune-orange)'
      : 'var(--vune-green)';

  let alertBanner = '';
  if (metrics.alertLevel === 'danger') {
    alertBanner = `<div class="status-danger flex items-center gap-2 rounded-xl border border-[var(--vune-burgundy)]/25 px-3.5 py-2.5 text-[12px] font-medium" role="status">
      <span class="material-symbols-outlined text-[18px]" aria-hidden="true">error</span>
      <span>Alerta 75%+: el consumo ponderado alcanzó el ${pct.toFixed(1)}% del límite mensual.</span>
    </div>`;
  } else if (metrics.alertLevel === 'warn') {
    alertBanner = `<div class="status-warn flex items-center gap-2 rounded-xl border border-[var(--vune-orange)]/25 px-3.5 py-2.5 text-[12px] font-medium" role="status">
      <span class="material-symbols-outlined text-[18px]" aria-hidden="true">warning</span>
      <span>Alerta 50%+: el consumo ponderado alcanzó el ${pct.toFixed(1)}% del límite mensual.</span>
    </div>`;
  }

  const usdWarning = metrics.hasUnconvertedUsd
    ? `<div class="status-warn flex items-start gap-2 rounded-xl border border-[var(--vune-orange)]/25 px-3.5 py-2.5 text-[12px]" role="status">
      <span class="material-symbols-outlined mt-0.5 text-[18px]" aria-hidden="true">currency_exchange</span>
      <span>Este cliente tiene proyectos en <strong>U$D</strong> y no hay un tipo de cambio configurado. Configuralo en <a href="#configuracion" class="underline font-medium">Configuración</a> para incluirlos en los totales en ARS.</span>
    </div>`
    : '';

  const linkedProjectItems = metrics.linkedProjects.map((project) => {
    const projectOpenTasks = openTasksForClient(client.id, projects, tasks, project.id);
    const projectColor = normalizeHex(project.color_hex ?? '');
    const factor = Number(project.usage_factor ?? 1);
    const factorBadge = factor !== 1
      ? `<span class="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] tabular-nums">${escapeHtml(project.usage_factor_label || `Factor x${factor}`)}</span>`
      : '';
    const billingLabel = project.billing_type === 'fixed'
      ? `Fijo · ${formatMoney(project.fixed_amount || 0, project.currency || 'ARS')}`
      : `Por hora · ${formatMoney(project.hourly_rate || 0, project.currency || 'ARS')} / h`;

    return `<li class="flex flex-wrap items-center justify-between gap-3 py-3">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15" style="background-color:${escapeHtml(projectColor || '#9A9287')}"></span>
        <div class="min-w-0">
          <strong class="block truncate text-[13px] font-medium">${escapeHtml(project.name ?? project.title ?? '')}</strong>
          <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] muted">
            <span class="tabular-nums">${escapeHtml(project.abbreviation || project.project_code || 'Sin sigla')}</span>
            <span>·</span>
            <span class="tabular-nums">${escapeHtml(billingLabel)}</span>
            ${factorBadge}
          </div>
        </div>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <span class="tabular-nums text-[12px] muted">${projectOpenTasks} ${projectOpenTasks === 1 ? 'tarea abierta' : 'tareas abiertas'}</span>
        <a href="#proyectos" class="rounded-full border border-[var(--border-default)] px-2.5 py-1 text-[11px] hover:bg-[var(--surface-hover)]">Ir</a>
      </div>
    </li>`;
  }).join('') || '<li class="py-4 text-[12px] muted">Sin proyectos activos asociados.</li>';

  return `
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--vune-warm-white)] p-4">
      <div class="flex items-center gap-3 min-w-0">
        <span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--border-default)] text-[12px] font-semibold" style="background-color:${escapeHtml(badgeBg)};color:${escapeHtml(badgeFg)}">${escapeHtml(client.abbreviation || 'CL')}</span>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            ${statusPill}
            <span class="text-[12px] muted">${escapeHtml(client.industry || 'Rubro sin especificar')}</span>
          </div>
          <p class="mt-0.5 text-[12px] tabular-nums muted">CUIT ${escapeHtml(client.tax_id_cuit || '—')}${colorHex ? ` · Color ${escapeHtml(colorHex)}` : ''}</p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="rounded-full border border-[var(--border-default)] bg-white px-3 py-1 text-[11px]">
          Responsable: <strong>${escapeHtml(owner ? (owner.name || owner.full_name) : 'Sin asignar')}</strong>
        </span>
        <button type="button" class="detail-edit-client rounded-full bg-[var(--action-primary-bg)] px-3.5 py-1.5 text-[11px] font-medium text-[var(--action-primary-fg)]" data-client-id="${escapeHtml(client.id)}">Editar cliente</button>
      </div>
    </div>

    <div class="grid gap-3 rounded-xl border border-[var(--border-default)] bg-white p-4 sm:grid-cols-3">
      <div>
        <span class="block text-[11px] muted">Contacto</span>
        <strong class="mt-0.5 block text-[13px] font-medium">${escapeHtml(client.contact_name || '—')}</strong>
      </div>
      <div>
        <span class="block text-[11px] muted">Correo</span>
        <span class="mt-0.5 block truncate text-[13px]">${client.contact_email ? `<a class="underline" href="mailto:${escapeHtml(client.contact_email)}">${escapeHtml(client.contact_email)}</a>` : '—'}</span>
      </div>
      <div>
        <span class="block text-[11px] muted">Teléfono</span>
        <span class="mt-0.5 block tabular-nums text-[13px]">${escapeHtml(client.contact_phone || '—')}</span>
      </div>
      <div class="sm:col-span-3 grid gap-3 border-t border-[var(--border-default)] pt-2.5 sm:grid-cols-2">
        <div class="min-w-0">
          <span class="block text-[11px] muted">Sitio web</span>
          ${safeWebsiteUrl
            ? `<a href="${escapeHtml(safeWebsiteUrl)}" target="_blank" rel="noopener noreferrer" class="mt-0.5 inline-flex max-w-full items-center gap-1.5 text-[13px] font-medium underline hover:text-[var(--vune-brown)]"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">language</span><span class="truncate">${escapeHtml(safeWebsiteUrl.replace(/^https?:\/\//i, ''))}</span></a>`
            : '<span class="mt-0.5 block text-[12px] muted">Sin sitio web cargado</span>'}
        </div>
        <div class="min-w-0">
          <span class="block text-[11px] muted">Carpeta de Drive</span>
          ${safeDriveUrl
            ? `<a href="${escapeHtml(safeDriveUrl)}" target="_blank" rel="noopener noreferrer" class="mt-0.5 inline-flex max-w-full items-center gap-1.5 text-[13px] font-medium underline hover:text-[var(--vune-brown)]"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">folder_open</span><span class="truncate">Abrir carpeta en Drive</span></a>`
            : '<span class="mt-0.5 block text-[12px] muted">Sin carpeta de Drive vinculada</span>'}
        </div>
      </div>
      ${client.notes ? `<div class="sm:col-span-3 border-t border-[var(--border-default)] pt-2.5"><span class="block text-[11px] muted">Notas</span><p class="mt-0.5 text-[12px] whitespace-pre-line">${escapeHtml(client.notes)}</p></div>` : ''}
    </div>

    <section class="space-y-3 rounded-2xl border border-[var(--border-default)] bg-white p-4" aria-label="Consumo de horas del mes">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-[14px] font-semibold">Horas acumuladas del mes</h3>
        ${metrics.monthlyLimit
          ? `<span class="tabular-nums text-[12px] font-medium">${pct.toFixed(1)}% del límite (${metrics.weightedMonthHours.toFixed(1)} / ${metrics.monthlyLimit.toFixed(1)} hs)</span>`
          : '<span class="text-[11px] muted">Sin límite mensual configurado</span>'}
      </div>

      ${alertBanner}

      <div class="grid gap-3 sm:grid-cols-3">
        <article class="rounded-xl bg-[var(--vune-warm-white)] p-3">
          <span class="text-[11px] muted">Horas reales (mes)</span>
          <p class="mt-1 tabular-nums text-[15px] font-semibold">${formatHoursDual(metrics.rawMonthHours)}</p>
        </article>
        <article class="rounded-xl bg-[var(--vune-warm-white)] p-3">
          <span class="text-[11px] muted">Horas ponderadas (factor)</span>
          <p class="mt-1 tabular-nums text-[15px] font-semibold">${formatHoursDual(metrics.weightedMonthHours)}</p>
        </article>
        <article class="rounded-xl bg-[var(--vune-warm-white)] p-3">
          <span class="text-[11px] muted">Límite mensual</span>
          <p class="mt-1 tabular-nums text-[15px] font-semibold">${metrics.monthlyLimit ? `${metrics.monthlyLimit.toFixed(1)} hs` : 'Sin límite'}</p>
        </article>
      </div>

      ${metrics.monthlyLimit ? `<div class="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]" aria-label="Progreso mensual ${pct.toFixed(0)}%">
        <div class="absolute inset-y-0 left-1/2 z-10 w-0.5 bg-[var(--vune-orange)]" title="Umbral 50%"></div>
        <div class="absolute inset-y-0 left-3/4 z-10 w-0.5 bg-[var(--vune-burgundy)]" title="Umbral 75%"></div>
        <div class="h-full rounded-full transition-all" style="width:${clampedPct}%;background-color:${barColor}"></div>
      </div>` : ''}
    </section>

    ${usdWarning}

    <div class="grid gap-3 sm:grid-cols-3">
      <article class="rounded-xl border border-[var(--border-default)] p-4">
        <span class="text-[11px] muted">Valor hora promedio (ARS)</span>
        <p class="mt-1 tabular-nums text-[16px] font-semibold">${formatMoney(metrics.avgHourlyRateArs, 'ARS')}</p>
      </article>
      <article class="rounded-xl border border-[var(--border-default)] p-4">
        <span class="text-[11px] muted">Facturación último mes</span>
        <p class="mt-1 tabular-nums text-[16px] font-semibold">${formatMoney(metrics.lastMonthBillingArs, 'ARS')}</p>
      </article>
      <article class="rounded-xl border border-[var(--border-default)] p-4">
        <span class="text-[11px] muted">Facturación total (ARS)</span>
        <p class="mt-1 tabular-nums text-[16px] font-semibold">${formatMoney(metrics.totalBillingArs, 'ARS')}</p>
      </article>
    </div>

    <section aria-label="Proyectos vinculados">
      <div class="mb-2 flex items-center justify-between">
        <h3 class="text-[14px] font-semibold">Proyectos vinculados (${metrics.linkedProjects.length})</h3>
        <a href="#proyectos" class="text-[12px] underline muted hover:text-[var(--text-primary)]">Abrir módulo Proyectos</a>
      </div>
      <ul class="divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)] bg-white px-4">${linkedProjectItems}</ul>
    </section>`;
}

export function renderClientes({
  clients = [],
  projects = [],
  tasks = [],
  timeEntries = [],
  prospects = [],
  users = [],
  showProspects = false,
  exchangeRate = null,
  currentUserId = null,
  timezone = DEFAULT_TIMEZONE,
} = {}) {
  const activeClients = clients.filter((client) => client.is_active !== false);
  const clientMetricsList = clients.map((client) => ({
    client,
    metrics: computeClientMetrics({ client, projects, timeEntries, exchangeRate }),
  }));
  const totalRawHours = clientMetricsList.reduce((sum, item) => sum + item.metrics.rawMonthHours, 0);
  const totalWeightedHours = clientMetricsList.reduce((sum, item) => sum + item.metrics.weightedMonthHours, 0);
  const projectCount = projects.filter((project) => !project.deleted_at && project.status !== 'archived').length;
  const filterIndustries = [...new Set(clients.map((client) => client.industry).filter(Boolean))].sort();

  const content = showProspects
    ? `<div tabindex="0" role="region" aria-label="Listado de prospectos" data-preserve-scroll="prospects-table" class="overflow-x-auto"><table class="w-full min-w-[760px] border-collapse text-left"><thead class="bg-[var(--table-head)]"><tr class="text-[10px] uppercase tracking-wide muted"><th class="px-5 py-3" scope="col">Prospecto / contacto</th><th class="px-4 py-3" scope="col">Correo</th><th class="px-4 py-3" scope="col">Teléfono</th><th class="px-4 py-3" scope="col">Alta</th><th class="px-4 py-3 text-right" scope="col">Acciones</th></tr></thead><tbody>${prospects.map((prospect) => renderProspectRow(prospect, timezone)).join('') || '<tr><td colspan="5" class="px-5 py-14 text-center text-[13px] muted">Todavía no hay prospectos cargados.</td></tr>'}</tbody></table></div>`
    : `<div tabindex="0" role="region" aria-label="Listado de clientes" data-preserve-scroll="clientes-table" class="overflow-x-auto"><table class="w-full min-w-[1040px] border-collapse text-left"><thead class="bg-[var(--table-head)]"><tr class="text-[10px] uppercase tracking-wide muted"><th class="px-5 py-3" scope="col">Cliente</th><th class="px-4 py-3" scope="col">Rubro y responsable</th><th class="px-4 py-3" scope="col">Proyectos activos</th><th class="px-4 py-3" scope="col">Tareas abiertas</th><th class="px-4 py-3" scope="col">Horas del mes</th><th class="px-4 py-3" scope="col">Estado</th><th class="px-4 py-3 text-right" scope="col">Acciones</th></tr></thead><tbody>${clients.map((client) => renderClientRow(client, { projects, tasks, timeEntries, users, exchangeRate })).join('') || '<tr><td colspan="7" class="px-5 py-14 text-center text-[13px] muted">Todavía no hay clientes cargados.</td></tr>'}</tbody></table></div>`;

  const totalAccounts = activeClients.length + prospects.filter((prospect) => !prospect.converted_client_id).length;

  return `<header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="mb-1 text-[11px] muted">Relaciones del estudio</p>
        <h1 class="page-title text-[36px] leading-tight">Clientes</h1>
      </div>
      <button id="open-client-create" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)]">${showProspects ? '+ Nuevo cliente rápido' : '+ Nuevo cliente'}</button>
    </header>

    <section class="grid gap-4 md:grid-cols-3" aria-label="Indicadores de clientes">
      <article class="panel">
        <span class="text-[12px] muted">Cuentas activas + prospectos</span>
        <p class="mt-2 text-[24px] tabular-nums">${totalAccounts}</p>
      </article>
      <article class="panel">
        <span class="text-[12px] muted">Horas del mes (ponderadas / reales)</span>
        <p class="mt-2 text-[24px] tabular-nums">${totalWeightedHours.toFixed(1)} hs <small class="text-[13px] muted">/ ${totalRawHours.toFixed(1)} hs</small></p>
      </article>
      <article class="panel">
        <span class="text-[12px] muted">Proyectos asociados</span>
        <p class="mt-2 text-[24px] tabular-nums">${projectCount}</p>
      </article>
    </section>

    <section class="panel !p-0 overflow-hidden" aria-label="Cuentas de clientes">
      <div class="space-y-4 px-5 py-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2" role="tablist" aria-label="Tipo de cuentas">
            <button id="active-clients-tab" role="tab" aria-selected="${!showProspects}" class="rounded-full px-3.5 py-1.5 text-[12px] transition-colors ${!showProspects ? 'bg-[var(--vune-ink)] text-[var(--vune-cream)] font-medium' : 'border border-[var(--border-default)] muted hover:bg-[var(--surface-hover)]'}" type="button">Clientes (${clients.length})</button>
            <button id="prospects-tab" role="tab" aria-selected="${showProspects}" class="rounded-full px-3.5 py-1.5 text-[12px] transition-colors ${showProspects ? 'bg-[var(--vune-ink)] text-[var(--vune-cream)] font-medium' : 'border border-[var(--border-default)] muted hover:bg-[var(--surface-hover)]'}" type="button">Prospectos (${prospects.length})</button>
          </div>
          <span class="text-[11px] tabular-nums muted">${showProspects ? prospects.length : clients.length} registros</span>
        </div>
        <div class="grid gap-2 sm:grid-cols-3">
          <input id="client-search" class="form-control sm:col-span-2" type="search" placeholder="Buscar nombre, código, rubro, contacto o CUIT" aria-label="Buscar clientes" />
          ${showProspects ? '' : `<select id="client-industry-filter" class="form-control" aria-label="Filtrar por rubro"><option value="all">Todos los rubros</option>${filterIndustries.map((industry) => `<option value="${escapeHtml(industry)}">${escapeHtml(industry)}</option>`).join('')}</select>`}
        </div>
      </div>
      <div id="client-list-content">${content}</div>
    </section>

    ${renderClientFormDialog(users)}
    ${renderProspectDialog()}
    ${renderConvertDialog(users)}
    ${renderDetailDialog()}
    ${renderClientDeleteDialog()}`;
}

export function bindClientes({
  clients = [],
  projects = [],
  tasks = [],
  timeEntries = [],
  prospects = [],
  users = [],
  showProspects = false,
  currentUserId = null,
  exchangeRate = null,
  timezone: _timezone = DEFAULT_TIMEZONE,
  onProspectsToggle = () => {},
  onCreateClient = async () => {},
  onCreateProspect = async () => {},
  onConvertProspect = async () => {},
  onUpdateClient = onCreateClient,
  onDeleteClient = null,
} = {}) {
  const clientDialog = document.querySelector('#client-dialog');
  const prospectDialog = document.querySelector('#prospect-dialog');
  const convertDialog = document.querySelector('#convert-dialog');
  const detailDialog = document.querySelector('#client-detail-dialog');
  const deleteDialog = document.querySelector('#client-delete-dialog');

  [detailDialog].forEach(attachLightDismiss);

  const clientForm = document.querySelector('#client-form');
  const convertForm = document.querySelector('#convert-form');
  const prospectForm = document.querySelector('#prospect-form');
  const clientColorPicker = bindColorPicker(document.querySelector('#client-color-picker-wrap'));
  const convertColorPicker = bindColorPicker(document.querySelector('#convert-color-picker-wrap'));

  const cleanupClientCuit = bindCuitInput(clientForm?.elements?.tax_id_cuit);
  const cleanupConvertCuit = bindCuitInput(convertForm?.elements?.tax_id_cuit);
  // Referencia mantenida por completitud ante re-binds; el DOM se reemplaza por render()
  void cleanupClientCuit;
  void cleanupConvertCuit;

  const deleteTrigger = document.querySelector('#delete-client-trigger');
  const activeWrap = document.querySelector('#client-active-wrap');

  function fillClientForm(client) {
    if (!clientForm) return;
    clientForm.reset();
    document.querySelector('#client-form-error').textContent = '';
    clientForm.dataset.clientId = client?.id ?? '';
    clientForm.elements.name.value = client?.name ?? '';
    clientForm.elements.abbreviation.value = client?.abbreviation ?? '';
    clientForm.elements.abbreviation.dataset.edited = client?.abbreviation ? 'true' : '';
    clientForm.elements.tax_id_cuit.value = client?.tax_id_cuit ? formatCuit(client.tax_id_cuit) : '';
    clientForm.elements.industry.value = client?.industry ?? '';
    clientForm.elements.contact_name.value = client?.contact_name ?? '';
    clientForm.elements.contact_email.value = client?.contact_email ?? '';
    clientForm.elements.contact_phone.value = client?.contact_phone ?? '';
    clientForm.elements.website_url.value = client?.website_url ?? '';
    clientForm.elements.drive_folder_url.value = client?.drive_folder_url ?? '';
    clientForm.elements.notes.value = client?.notes ?? '';
    clientForm.elements.monthly_hour_limit.value = client?.monthly_hour_limit ?? '';
    clientForm.elements.owner_id.value = client ? (client.owner_id ?? '') : (currentUserId ?? '');
    clientForm.elements.is_active.checked = client ? client.is_active !== false : true;
    clientColorPicker.setValue(client?.color_hex ?? '');

    if (activeWrap) {
      activeWrap.classList.toggle('hidden', !client);
      activeWrap.classList.toggle('flex', Boolean(client));
    }
    if (deleteTrigger) {
      deleteTrigger.classList.toggle('hidden', !(client && typeof onDeleteClient === 'function'));
    }

    document.querySelector('#client-form-title').textContent = client ? 'Editar cliente' : 'Nuevo cliente';
    document.querySelector('#save-client').textContent = client ? 'Guardar cambios' : 'Guardar cliente';
  }

  function openClientDetail(client) {
    if (!client || !detailDialog) return;
    document.querySelector('#client-detail-title').textContent = client.name;
    const codeBadge = document.querySelector('#client-detail-code');
    if (codeBadge) {
      codeBadge.textContent = client.client_code || '';
      codeBadge.classList.toggle('hidden', !client.client_code);
    }
    const contentEl = document.querySelector('#client-detail-content');
    contentEl.innerHTML = renderClientDetailMarkup(client, { projects, tasks, timeEntries, users, exchangeRate });
    contentEl.querySelector('.detail-edit-client')?.addEventListener('click', () => {
      detailDialog.close();
      fillClientForm(client);
      clientDialog?.showModal();
    });
    detailDialog.showModal();
  }

  document.querySelector('#open-client-create')?.addEventListener('click', () => {
    if (showProspects) {
      prospectForm?.reset();
      const prospectErr = document.querySelector('#prospect-form-error');
      if (prospectErr) prospectErr.textContent = '';
      prospectDialog?.showModal();
      prospectForm?.elements?.contact_name?.focus();
    } else {
      fillClientForm(null);
      clientDialog?.showModal();
      clientForm?.elements?.name?.focus();
    }
  });

  document.querySelectorAll('.close-client-dialog').forEach((button) => button.addEventListener('click', () => clientDialog?.close()));
  document.querySelectorAll('.close-prospect-dialog').forEach((button) => button.addEventListener('click', () => prospectDialog?.close()));
  document.querySelectorAll('.close-convert-dialog').forEach((button) => button.addEventListener('click', () => convertDialog?.close()));
  document.querySelectorAll('.close-client-detail').forEach((button) => button.addEventListener('click', () => detailDialog?.close()));

  for (const button of [document.querySelector('#active-clients-tab'), document.querySelector('#prospects-tab')]) {
    button?.addEventListener('click', () => onProspectsToggle(button.id === 'prospects-tab'));
  }

  const filterRows = () => {
    const query = (document.querySelector('#client-search')?.value || '').trim().toLocaleLowerCase();
    const industry = document.querySelector('#client-industry-filter')?.value ?? 'all';
    document.querySelectorAll('[data-client-row], [data-prospect-row]').forEach((row) => {
      const matchesSearch = !query || (row.dataset.search || '').includes(query);
      const matchesIndustry = row.dataset.industry === undefined || industry === 'all' || row.dataset.industry === industry;
      row.classList.toggle('hidden', !(matchesSearch && matchesIndustry));
    });
  };
  document.querySelector('#client-search')?.addEventListener('input', filterRows);
  document.querySelector('#client-industry-filter')?.addEventListener('change', filterRows);

  clientForm?.elements?.name?.addEventListener('input', () => {
    if (!clientForm.elements.abbreviation.dataset.edited) {
      clientForm.elements.abbreviation.value = clientForm.elements.name.value
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase();
    }
  });
  clientForm?.elements?.abbreviation?.addEventListener('input', () => {
    clientForm.elements.abbreviation.dataset.edited = clientForm.elements.abbreviation.value.trim() ? 'true' : '';
  });

  clientForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = new FormData(clientForm);
    const button = clientForm.querySelector('[type="submit"]');
    const error = document.querySelector('#client-form-error');
    const rawCuit = String(values.get('tax_id_cuit') || '').trim();
    if (rawCuit && !isValidCuit(rawCuit)) {
      error.textContent = 'Ingresá un CUIT válido con formato 00-00000000-0.';
      clientForm.elements.tax_id_cuit?.focus();
      return;
    }

    const rawWebUrl = String(values.get('website_url') || '').trim();
    if (rawWebUrl && !normalizeSafeHttpUrl(rawWebUrl)) {
      error.textContent = 'Ingresá un enlace válido para el sitio web (https://...).';
      clientForm.elements.website_url?.focus();
      return;
    }

    const rawDriveUrl = String(values.get('drive_folder_url') || '').trim();
    if (rawDriveUrl && !normalizeSafeHttpUrl(rawDriveUrl)) {
      error.textContent = 'Ingresá un enlace válido para la carpeta de Drive (https://...).';
      clientForm.elements.drive_folder_url?.focus();
      return;
    }

    const rawLimit = String(values.get('monthly_hour_limit') || '').trim();
    const input = {
      name: String(values.get('name') || '').trim(),
      abbreviation: String(values.get('abbreviation') || '').trim().toUpperCase(),
      tax_id_cuit: rawCuit ? formatCuit(rawCuit) : '',
      industry: String(values.get('industry') || '').trim(),
      contact_name: String(values.get('contact_name') || '').trim(),
      contact_email: String(values.get('contact_email') || '').trim(),
      contact_phone: String(values.get('contact_phone') || '').trim(),
      website_url: rawWebUrl ? normalizeSafeHttpUrl(rawWebUrl) : '',
      drive_folder_url: rawDriveUrl ? normalizeSafeHttpUrl(rawDriveUrl) : '',
      notes: String(values.get('notes') || '').trim(),
      monthly_hour_limit: rawLimit ? Number(rawLimit) : null,
      owner_id: String(values.get('owner_id') || '').trim() || null,
      color_hex: clientColorPicker.getValue(),
    };
    if (clientForm.dataset.clientId) {
      input.is_active = Boolean(clientForm.elements.is_active?.checked);
    }

    button.disabled = true;
    error.textContent = '';
    try {
      if (clientForm.dataset.clientId) await onUpdateClient(clientForm.dataset.clientId, input);
      else await onCreateClient(input);
      clientForm.reset();
      clientDialog?.close();
    } catch (reason) {
      error.textContent = localizeError(reason, 'No se pudo guardar el cliente.');
    } finally {
      button.disabled = false;
    }
  });

  let pendingDeleteClientId = null;
  deleteTrigger?.addEventListener('click', () => {
    const clientId = clientForm?.dataset?.clientId;
    const client = clients.find((item) => item.id === clientId);
    if (!client || !deleteDialog) return;
    pendingDeleteClientId = client.id;
    document.querySelector('#client-delete-error').textContent = '';
    document.querySelector('#client-delete-copy').textContent = `¿Confirmás eliminar definitivamente a "${client.name}"? Esta acción no se puede deshacer si no tiene proyectos vinculados.`;
    deleteDialog.showModal();
  });
  document.querySelector('#cancel-client-delete')?.addEventListener('click', () => {
    pendingDeleteClientId = null;
    deleteDialog?.close();
  });
  document.querySelector('#confirm-client-delete')?.addEventListener('click', async () => {
    if (!pendingDeleteClientId || typeof onDeleteClient !== 'function') return;
    const btn = document.querySelector('#confirm-client-delete');
    const errEl = document.querySelector('#client-delete-error');
    btn.disabled = true;
    errEl.textContent = '';
    try {
      await onDeleteClient(pendingDeleteClientId);
      pendingDeleteClientId = null;
      deleteDialog?.close();
      clientDialog?.close();
    } catch (reason) {
      errEl.textContent = localizeError(reason, 'No se pudo eliminar el cliente.');
    } finally {
      btn.disabled = false;
    }
  });

  prospectForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = new FormData(prospectForm);
    const button = prospectForm.querySelector('[type="submit"]');
    const error = document.querySelector('#prospect-form-error');
    const input = {
      contact_name: String(values.get('contact_name') || '').trim(),
      company_name: String(values.get('company_name') || '').trim(),
      email: String(values.get('email') || '').trim(),
      phone: String(values.get('phone') || '').trim(),
      notes: String(values.get('notes') || '').trim(),
    };
    button.disabled = true;
    error.textContent = '';
    try {
      await onCreateProspect(input);
      prospectForm.reset();
      prospectDialog?.close();
    } catch (reason) {
      error.textContent = localizeError(reason, 'No se pudo guardar el contacto.');
    } finally {
      button.disabled = false;
    }
  });

  document.querySelectorAll('.client-edit-button').forEach((button) => {
    button.addEventListener('click', () => {
      const client = clients.find((item) => item.id === button.dataset.clientId);
      if (!client) return;
      fillClientForm(client);
      clientDialog?.showModal();
    });
  });

  document.querySelectorAll('.client-detail-button').forEach((button) => {
    button.addEventListener('click', () => {
      const client = clients.find((item) => item.id === button.dataset.clientId);
      if (client) openClientDetail(client);
    });
  });

  document.querySelectorAll('.convert-prospect-button').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      const prospect = prospects.find((item) => item.id === button.dataset.prospectId);
      if (!prospect || !convertForm) return;
      convertForm.dataset.prospectId = prospect.id;
      document.querySelector('#convert-form-error').textContent = '';
      document.querySelector('#convert-prospect-name').textContent = prospect.company_name || prospect.contact_name;
      convertForm.elements.abbreviation.value = (prospect.company_name || prospect.contact_name)
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase();
      convertForm.elements.tax_id_cuit.value = '';
      convertForm.elements.industry.value = '';
      convertForm.elements.monthly_hour_limit.value = '';
      convertForm.elements.website_url.value = '';
      convertForm.elements.drive_folder_url.value = '';
      convertForm.elements.owner_id.value = currentUserId ?? '';
      convertColorPicker.setValue('');
      convertDialog?.showModal();
    });
  });

  convertForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = new FormData(convertForm);
    const button = convertForm.querySelector('[type="submit"]');
    const error = document.querySelector('#convert-form-error');
    const rawCuit = String(values.get('tax_id_cuit') || '').trim();
    if (rawCuit && !isValidCuit(rawCuit)) {
      error.textContent = 'Ingresá un CUIT válido con formato 00-00000000-0.';
      convertForm.elements.tax_id_cuit?.focus();
      return;
    }

    const rawWebUrl = String(values.get('website_url') || '').trim();
    if (rawWebUrl && !normalizeSafeHttpUrl(rawWebUrl)) {
      error.textContent = 'Ingresá un enlace válido para el sitio web (https://...).';
      convertForm.elements.website_url?.focus();
      return;
    }

    const rawDriveUrl = String(values.get('drive_folder_url') || '').trim();
    if (rawDriveUrl && !normalizeSafeHttpUrl(rawDriveUrl)) {
      error.textContent = 'Ingresá un enlace válido para la carpeta de Drive (https://...).';
      convertForm.elements.drive_folder_url?.focus();
      return;
    }

    const rawLimit = String(values.get('monthly_hour_limit') || '').trim();
    button.disabled = true;
    error.textContent = '';
    try {
      await onConvertProspect(convertForm.dataset.prospectId, {
        abbreviation: String(values.get('abbreviation') || '').trim().toUpperCase(),
        tax_id_cuit: rawCuit ? formatCuit(rawCuit) : '',
        industry: String(values.get('industry') || '').trim(),
        monthly_hour_limit: rawLimit ? Number(rawLimit) : null,
        website_url: rawWebUrl ? normalizeSafeHttpUrl(rawWebUrl) : '',
        drive_folder_url: rawDriveUrl ? normalizeSafeHttpUrl(rawDriveUrl) : '',
        owner_id: String(values.get('owner_id') || '').trim() || null,
        color_hex: convertColorPicker.getValue(),
      });
      convertForm.reset();
      convertDialog?.close();
    } catch (reason) {
      error.textContent = localizeError(reason, 'No se pudo convertir el prospecto.');
    } finally {
      button.disabled = false;
    }
  });
}
