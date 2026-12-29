import { normalizeTemplateStages } from '../services/projects.js';
import { PALETTE_30, normalizeHex } from '../utils/colors.js';
import { localizeError } from '../utils/errors.js';
import { DEFAULT_TIMEZONE, formatMoney, toArs } from '../utils/formatters.js';
import { escapeHtml } from '../utils/html.js';
import { BASE_INICIO_BLOCKS, COL_SPAN_OPTIONS, TOP_SPAN_OPTIONS, resolveInicioLayout, serializeInicioLayout } from '../utils/inicioLayout.js';

const card = (title, body, extra = '') => `<section class="panel space-y-5 ${extra}"><h2 class="text-[16px] font-semibold">${escapeHtml(title)}</h2>${body}</section>`;
const field = (id, label, value, type = 'text', extra = '', attrs = '', hint = '') => `<label class="grid gap-1.5 text-[12px] font-medium" for="${id}">${escapeHtml(label)}<input class="form-control ${extra}" id="${id}" name="${id}" type="${type}" value="${escapeHtml(value ?? '')}" ${attrs} />${hint ? `<span class="text-[11px] font-normal muted">${escapeHtml(hint)}</span>` : ''}</label>`;

export function renderPerfil({ profile = {}, email = '', emails = [], backgroundColors = [] } = {}) {
  const emailRows = emails.map((item) => `<li class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-default)] p-3"><div class="min-w-0"><p class="break-all text-[13px] font-medium">${escapeHtml(item.email)}</p><div class="mt-1 flex flex-wrap gap-2">${item.is_primary ? '<span class="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[10px]">Principal</span>' : ''}${item.is_verified ? '<span class="status-ok rounded-full px-2.5 py-1 text-[10px]">Verificado</span>' : '<span class="status-warn rounded-full px-2.5 py-1 text-[10px]">Pendiente de validación</span>'}</div></div><div class="flex gap-2">${!item.is_verified ? `<button type="button" class="email-resend rounded-full border border-[var(--border-default)] px-3 py-1.5 text-[11px]" data-email="${escapeHtml(item.email)}">Reenviar validación</button>` : ''}${!item.is_primary ? `<button type="button" class="email-remove rounded-full px-3 py-1.5 text-[11px] text-[var(--status-danger-fg)]" data-id="${escapeHtml(item.id)}">Quitar</button>` : ''}</div></li>`).join('') || '<li class="text-[12px] muted">No hay correos asociados.</li>';
  const atLimit = emails.length >= 2;
  const initials = profile.avatar_initials || (profile.full_name || 'RV').split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  const activeColor = backgroundColors.find((color) => color.id === profile.background_color_id) || backgroundColors[0] || { hex_color: '#1E1E1E', text_color: '#F6F3EC' };
  const colors = backgroundColors.map((color) => `<button type="button" class="bg-color-option grid justify-items-center gap-1.5 rounded-xl border p-2 text-center text-[10px] ${activeColor.id === color.id ? 'border-[var(--vune-ink)] ring-2 ring-[var(--vune-ink)]' : 'border-[var(--border-default)]'}" data-color-id="${escapeHtml(color.id)}" data-color-hex="${escapeHtml(color.hex_color)}" data-color-text="${escapeHtml(color.text_color || '#F6F3EC')}" aria-pressed="${activeColor.id === color.id}" aria-label="${escapeHtml(color.name)}"><span class="h-8 w-8 rounded-full border border-black/15" style="background-color:${escapeHtml(color.hex_color)}"></span><span>${escapeHtml(color.name)}</span></button>`).join('');
  const currentTimeFormat = profile.time_format === '12h' ? '12h' : '24h';

  return `<div class="space-y-6"><header><p class="text-[11px] uppercase tracking-[.16em] muted">Cuenta</p><h1 class="page-title mt-1 text-[32px]">Perfil</h1></header>
    ${card('Avatar y color de perfil', `<div class="grid gap-6 md:grid-cols-2"><section class="space-y-3"><h3 class="text-[13px] font-medium">Foto de perfil</h3><div class="flex items-center gap-4"><div id="profile-avatar-preview" class="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full border border-black/10 text-base font-semibold" style="background-color:${escapeHtml(activeColor.hex_color)};color:${escapeHtml(activeColor.text_color || '#F6F3EC')}">${profile.avatar_url ? `<img src="${escapeHtml(profile.avatar_url)}" alt="Foto de perfil" class="h-full w-full rounded-full object-cover" />` : escapeHtml(initials)}</div><div class="flex flex-wrap gap-2"><input id="avatar-file" class="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Elegir foto de perfil"/><button id="avatar-upload-trigger" type="button" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[11px] text-[var(--action-primary-fg)]">${profile.avatar_url ? 'Cambiar foto' : 'Subir foto'}</button>${profile.avatar_url ? '<button id="avatar-remove" type="button" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[11px]">Quitar foto</button>' : ''}</div></div><p class="text-[11px] muted">JPG, PNG o WebP · hasta 2 MB. Si quitás la foto, vuelve el avatar con tus iniciales y el color elegido.</p><p id="avatar-message" class="min-h-4 text-[11px]" role="status" aria-live="polite"></p></section><section class="space-y-3"><h3 class="text-[13px] font-medium">Color de fondo del avatar (15 colores)</h3><div class="grid grid-cols-3 gap-2 sm:grid-cols-5">${colors}</div><p id="bg-color-message" class="min-h-4 text-[11px]" role="status" aria-live="polite"></p></section></div>`)}
    ${card('Datos personales', `<p class="text-[12px] muted">Código de usuario: <span class="tabular-nums font-medium">${escapeHtml(profile.user_code || 'USR-0001')}</span></p><form id="profile-form" class="grid gap-4 md:grid-cols-2">${field('profile-full-name','Nombre completo',profile.full_name)}${field('profile-avatar-initials','Iniciales del avatar',profile.avatar_initials)}${field('profile-start','Inicio de jornada',profile.workday_start_time || '09:00','time','tabular-nums')}${field('profile-end','Fin de jornada',profile.workday_end_time || '18:30','time','tabular-nums')}${field('profile-timezone','Zona horaria',profile.timezone || 'America/Argentina/Buenos_Aires')}<label class="grid gap-1.5 text-[12px] font-medium" for="profile-time-format">Formato horario<select id="profile-time-format" name="time_format" class="form-control"><option value="24h" ${currentTimeFormat === '24h' ? 'selected' : ''}>24 horas (por defecto)</option><option value="12h" ${currentTimeFormat === '12h' ? 'selected' : ''}>12 horas (a. m. / p. m.)</option></select></label>${field('profile-email','Correo',email,'email','bg-[var(--surface-subtle)] opacity-80 cursor-not-allowed','readonly disabled','Administrá tus correos en la tarjeta «Correos electrónicos de la cuenta» más abajo.')}<label class="flex items-center gap-2 text-[12px] md:col-span-2"><input id="profile-eod" type="checkbox" ${profile.email_eod_enabled !== false ? 'checked' : ''} /> Recibir reporte diario de cierre por correo</label><p class="text-[11px] muted md:col-span-2">El reporte diario por correo está activo por defecto. Podés desactivarlo desde esta casilla.</p><div class="flex items-center gap-3 md:col-span-2"><button class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] text-[var(--action-primary-fg)]" type="submit">Guardar cambios</button><p id="profile-save-status" class="text-[11px] muted" role="status" aria-live="polite"></p></div></form>`)}
    ${card('Correos electrónicos de la cuenta (hasta 2)', `<div class="flex items-center justify-between"><p class="text-[12px] muted">Correos asociados</p><span class="tabular-nums text-[12px] font-medium">${emails.length} / 2 correos</span></div><ul class="space-y-2">${emailRows}</ul><form id="add-email-form" class="grid gap-3 border-t border-[var(--border-default)] pt-4 sm:grid-cols-[1fr_auto] sm:items-end"><label class="grid gap-1.5 text-[12px] font-medium" for="new-secondary-email">Agregar correo alternativo<input id="new-secondary-email" class="form-control" name="email" type="email" autocomplete="email" placeholder="nombre@dominio.com" required ${atLimit ? 'disabled' : ''}/></label><button class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2.5 text-[12px] text-[var(--action-primary-fg)] disabled:cursor-not-allowed disabled:opacity-50" type="submit" ${atLimit ? 'disabled' : ''}>Agregar correo</button><p class="text-[11px] muted sm:col-span-2">Cada correo nuevo requiere una validación individual por mail. Te enviaremos un enlace para confirmar que tenés acceso a esa casilla.</p><p id="emails-message" class="min-h-4 text-[11px] sm:col-span-2" role="status" aria-live="polite"></p></form>`)}
    ${card('Reporte de cierre', `<p class="text-[12px] muted">Envía un reporte de prueba con el estado actual de la jornada.</p><button id="test-eod" type="button" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px]">Probar reporte de cierre ahora</button><p id="eod-result" class="hidden rounded-lg bg-[var(--surface-subtle)] p-3 text-[12px]" role="status" aria-live="polite"></p>`)}
    ${card('Guía de primeros pasos', `<p class="text-[12px] muted">Volvé a abrir el recorrido inicial de 5 pasos cuando necesites repasar las secciones principales.</p><button id="open-onboarding-perfil" type="button" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px] font-medium hover:bg-[var(--surface-hover)]">Ver tutorial de primeros pasos</button>`)}
    <div class="flex justify-end"><button id="profile-sign-out" type="button" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px]">Cerrar sesión</button></div></div>`;
}

export function bindPerfil({
  profile: _profile = {},
  onSave = async () => {},
  onSignOut = () => {},
  onTestEod = async () => {},
  onAddEmail = async () => {},
  onResendEmail = async () => {},
  onRemoveEmail = async () => {},
  onSelectBackgroundColor = async () => {},
  onUploadAvatar = async () => {},
  onRemoveAvatar = async () => {},
  onOpenOnboarding = () => {},
} = {}) {
  document.querySelector('#open-onboarding-perfil')?.addEventListener('click', onOpenOnboarding);
  document.querySelector('#profile-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const changes = {
      full_name: String(form.get('profile-full-name') || '').trim(),
      avatar_initials: String(form.get('profile-avatar-initials') || '').trim().toUpperCase(),
      workday_start_time: form.get('profile-start'),
      workday_end_time: form.get('profile-end'),
      timezone: String(form.get('profile-timezone') || '').trim() || 'America/Argentina/Buenos_Aires',
      time_format: form.get('time_format') === '12h' ? '12h' : '24h',
      email_eod_enabled: Boolean(document.querySelector('#profile-eod')?.checked),
    };
    const button = event.currentTarget.querySelector('[type="submit"]');
    const status = document.querySelector('#profile-save-status');
    if (button) button.disabled = true;
    try {
      await onSave(changes);
      if (button) button.textContent = 'Guardado';
      if (status) {
        status.textContent = 'Cambios guardados.';
        status.className = 'text-[11px] text-[var(--status-ok-fg)]';
      }
    } catch (error) {
      const msg = localizeError(error, 'No se pudo guardar el perfil.');
      if (button) button.textContent = 'Guardar cambios';
      if (status) {
        status.textContent = msg;
        status.className = 'text-[11px] text-[var(--status-danger-fg)]';
      }
    } finally {
      if (button) button.disabled = false;
    }
  });
  document.querySelector('#profile-sign-out')?.addEventListener('click', onSignOut);
  const emailMessage = document.querySelector('#emails-message');
  const showEmailMessage = (message, ok = false) => {
    if (!emailMessage) return;
    emailMessage.textContent = message;
    emailMessage.className = `min-h-4 text-[11px] sm:col-span-2 ${ok ? 'text-[var(--status-ok-fg)]' : 'text-[var(--status-danger-fg)]'}`;
  };
  document.querySelector('#add-email-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('[type="submit"]');
    if (button) button.disabled = true;
    try {
      await onAddEmail(event.currentTarget.elements.email.value.trim());
    } catch (error) {
      showEmailMessage(localizeError(error, 'No se pudo agregar el correo.'));
      if (button) button.disabled = false;
    }
  });
  document.querySelectorAll('.email-resend').forEach((button) => button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await onResendEmail(button.dataset.email);
      showEmailMessage('Enviamos un nuevo enlace de validación.', true);
    } catch (error) {
      showEmailMessage(localizeError(error, 'No se pudo reenviar el enlace.'));
      button.disabled = false;
    }
  }));
  document.querySelectorAll('.email-remove').forEach((button) => button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await onRemoveEmail(button.dataset.id);
    } catch (error) {
      showEmailMessage(localizeError(error, 'No se pudo quitar el correo.'));
      button.disabled = false;
    }
  }));
  document.querySelector('#test-eod')?.addEventListener('click', async (event) => {
    const result = document.querySelector('#eod-result');
    if (result) {
      result.classList.remove('hidden');
      result.textContent = 'Enviando reporte…';
    }
    event.currentTarget.disabled = true;
    try {
      const res = await onTestEod();
      if (result) result.textContent = res;
    } catch (error) {
      if (result) result.textContent = localizeError(error, 'No se pudo enviar el reporte.');
    } finally {
      event.currentTarget.disabled = false;
    }
  });
  const avatarInput = document.querySelector('#avatar-file');
  document.querySelector('#avatar-upload-trigger')?.addEventListener('click', () => avatarInput?.click());
  avatarInput?.addEventListener('change', async () => {
    if (!avatarInput.files?.[0]) return;
    const message = document.querySelector('#avatar-message');
    if (message) message.textContent = 'Subiendo la foto…';
    try {
      await onUploadAvatar(avatarInput.files[0]);
    } catch (error) {
      if (message) message.textContent = localizeError(error, 'No se pudo subir la foto.');
    }
  });
  document.querySelector('#avatar-remove')?.addEventListener('click', async () => {
    const message = document.querySelector('#avatar-message');
    try {
      await onRemoveAvatar();
    } catch (error) {
      if (message) message.textContent = localizeError(error, 'No se pudo quitar la foto.');
    }
  });
  document.querySelectorAll('.bg-color-option').forEach((button) => button.addEventListener('click', async () => {
    const message = document.querySelector('#bg-color-message');
    const hex = button.dataset.colorHex;
    const textColor = button.dataset.colorText || '#F6F3EC';
    const preview = document.querySelector('#profile-avatar-preview');
    if (preview) {
      preview.style.backgroundColor = hex;
      preview.style.color = textColor;
    }
    document.querySelectorAll('.sidebar-avatar, [data-user-avatar]').forEach((el) => {
      el.style.backgroundColor = hex;
      el.style.color = textColor;
    });
    document.querySelectorAll('.bg-color-option').forEach((item) => {
      const selected = item === button;
      item.setAttribute('aria-pressed', String(selected));
      item.classList.toggle('ring-2', selected);
      item.classList.toggle('ring-[var(--vune-ink)]', selected);
      item.classList.toggle('border-[var(--vune-ink)]', selected);
      item.classList.toggle('border-[var(--border-default)]', !selected);
    });
    try {
      await onSelectBackgroundColor(button.dataset.colorId, hex, textColor);
      if (message) {
        message.textContent = 'Listo, actualizamos el color de tu avatar.';
        message.className = 'min-h-4 text-[11px] text-[var(--status-ok-fg)]';
      }
    } catch (error) {
      if (message) {
        message.textContent = localizeError(error, 'No se pudo guardar el color del avatar.');
        message.className = 'min-h-4 text-[11px] text-[var(--status-danger-fg)]';
      }
    }
  }));
}

const metricOptions = [
  ['hours_total', '◷', 'Horas registradas'], ['hours_billable', '◴', 'Horas facturables'], ['billable_amount', '$', 'Monto facturable ($ ARS)'], ['effective_hourly_rate', '↗', 'Rentabilidad por hora ($/h)'],
  ['tasks_open', '○', 'Tareas abiertas'], ['tasks_completed', '✓', 'Tareas completadas'], ['active_projects', '▦', 'Proyectos activos'], ['quotes_conversion', '%', 'Tasa de aprobación de presupuestos (%)'],
];
const periods = [['all', 'Todo'], ['today', 'Hoy'], ['week', 'Esta semana'], ['month', 'Este mes']];
const labelPeriod = (value) => periods.find(([key]) => key === value)?.[1] || 'Todo';
const humanMetric = (key) => metricOptions.find(([value]) => value === key)?.[2] || 'Indicador';
const hours = (seconds) => (Number(seconds || 0) / 3600);
const entrySeconds = (entry) => Number(entry.duration_seconds ?? entry.elapsed_seconds ?? (entry.ended_at ? (new Date(entry.ended_at) - new Date(entry.started_at)) / 1000 : 0)) || 0;

function calculateMetric(key, filters, data, exchangeRate = null) {
  const now = new Date();
  const periodStart = filters.period === 'today'
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
    : filters.period === 'week'
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
      : filters.period === 'month'
        ? new Date(now.getFullYear(), now.getMonth(), 1)
        : null;
  const inPeriod = (item) => !periodStart || !item.started_at || new Date(item.started_at) >= periodStart;
  const projects = data.projects
    .filter((item) => !item.deleted_at)
    .filter((item) => !filters.project_id || item.id === filters.project_id)
    .filter((item) => !filters.client_id || (item.client_id ?? item.clientId) === filters.client_id);
  const projectIds = new Set(projects.map((item) => item.id));
  const entries = data.timeEntries.filter((item) => (!filters.project_id || projectIds.has(item.project_id)) && (!filters.client_id || (item.clientId ?? projects.find((p) => p.id === item.project_id)?.client_id ?? projects.find((p) => p.id === item.project_id)?.clientId) === filters.client_id) && (!filters.user_id || item.user_id === filters.user_id) && inPeriod(item));
  const tasks = data.tasks.filter((item) => !item._legacyStage && (!filters.project_id || projectIds.has(item.project_id)) && (!filters.client_id || (item.clientId ?? projects.find((p) => p.id === item.project_id)?.client_id ?? projects.find((p) => p.id === item.project_id)?.clientId) === filters.client_id) && (!filters.user_id || item.assignee_id === filters.user_id));
  if (key === 'hours_total') return `${hours(entries.reduce((sum, item) => sum + entrySeconds(item), 0)).toFixed(1)} h`;
  if (key === 'hours_billable') return `${hours(entries.filter((item) => item.is_billable).reduce((sum, item) => sum + entrySeconds(item), 0)).toFixed(1)} h`;

  const sumBillableArs = () => projects.reduce((sum, p) => {
    const raw = p.billing_type === 'fixed'
      ? Number(p.fixed_amount || 0)
      : Number(p.hourly_rate || 0) * hours(entries.filter((e) => e.project_id === p.id && e.is_billable).reduce((n, e) => n + entrySeconds(e), 0));
    const ars = toArs(raw, p.currency || 'ARS', exchangeRate);
    return sum + (ars ?? 0);
  }, 0);

  if (key === 'billable_amount') return formatMoney(sumBillableArs(), 'ARS');
  if (key === 'effective_hourly_rate') {
    const totalHours = hours(entries.reduce((sum, item) => sum + entrySeconds(item), 0));
    const amount = sumBillableArs();
    return `${formatMoney(totalHours ? amount / totalHours : 0, 'ARS')}/h`;
  }
  if (key === 'tasks_open') return new Intl.NumberFormat('es-AR').format(tasks.filter((item) => !['done', 'completed'].includes(item.status) && !item.done).length);
  if (key === 'tasks_completed') return new Intl.NumberFormat('es-AR').format(tasks.filter((item) => ['done', 'completed'].includes(item.status) || item.done).length);
  if (key === 'active_projects') return new Intl.NumberFormat('es-AR').format(projects.filter((item) => !['completed', 'archived', 'cancelled'].includes(item.status)).length);
  if (key === 'quotes_conversion') {
    const quotes = (data.quotes || []).filter((quote) => quote.status === 'approved');
    return `${(data.quotes || []).length ? Math.round((quotes.length / data.quotes.length) * 100) : 0}%`;
  }
  return '—';
}

function filtersLabel(filters, data) {
  return [labelPeriod(filters.period), data.clients.find((x) => x.id === filters.client_id)?.name, data.projects.find((x) => x.id === filters.project_id)?.name, data.users.find((x) => x.id === filters.user_id)?.name].filter(Boolean).join(' · ');
}

function paletteSelectOptions(selectedHex = '') {
  const norm = normalizeHex(selectedHex ?? '') ?? '';
  return `<option value="">Color paleta...</option>${PALETTE_30.map((c) => `<option value="${escapeHtml(c.hex)}" ${norm === c.hex ? 'selected' : ''}>${escapeHtml(c.code)} · ${escapeHtml(c.name)}</option>`).join('')}`;
}

function subtaskRowMarkup(sub = { title: '', color_hex: '' }) {
  const hex = normalizeHex(sub?.color_hex ?? '') ?? '#32C8E1';
  const hasColor = Boolean(normalizeHex(sub?.color_hex ?? ''));
  return `<div class="template-subtask-row flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] p-2">
    <input type="text" class="template-subtask-title form-control !min-h-[34px] min-w-[160px] flex-1" placeholder="Nombre de subtarea" value="${escapeHtml(sub?.title ?? sub?.name ?? '')}" aria-label="Nombre de subtarea" />
    <div class="flex items-center gap-1.5">
      <input type="color" class="template-subtask-color-native h-8 w-8 shrink-0 cursor-pointer rounded border border-[var(--border-default)] bg-white p-0.5" value="${escapeHtml(hex)}" aria-label="Color visual de subtarea" />
      <input type="text" maxlength="7" placeholder="#RRGGBB" class="template-subtask-color-hex form-control tabular-nums !min-h-[34px] w-24 uppercase" value="${escapeHtml(hasColor ? hex : '')}" aria-label="Código hex de subtarea" />
      <button type="button" class="template-subtask-delete grid h-8 w-8 place-items-center rounded-lg text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" aria-label="Quitar subtarea">✕</button>
    </div>
  </div>`;
}

function stageBlock(index, stage = {}) {
  const value = typeof stage === 'string' ? stage : stage.name ?? '';
  const status = typeof stage === 'object' ? (stage.status === 'pending' ? 'todo' : stage.status === 'completed' ? 'done' : stage.status || 'todo') : 'todo';
  const colorHex = normalizeHex(typeof stage === 'object' ? (stage.color_hex ?? '') : '') ?? '';
  const subtasks = Array.isArray(stage?.subtasks) ? stage.subtasks : [];

  return `<div class="stage-row space-y-2.5 rounded-xl border border-[var(--border-default)] bg-white p-3" data-index="${index}">
    <div class="grid grid-cols-1 gap-2 sm:grid-cols-[32px_minmax(0,1fr)_130px_auto] sm:items-center">
      <span class="stage-num tabular-nums text-[11px] font-medium muted">${String(index + 1).padStart(2, '0')}</span>
      <label class="sr-only" for="stage-name-${index}">Nombre de la etapa ${index + 1}</label>
      <input class="form-control stage-name !min-h-[36px] w-full" id="stage-name-${index}" type="text" placeholder="Ej. Exploración" value="${escapeHtml(value)}" />
      <label class="sr-only" for="stage-status-${index}">Estado inicial de la etapa ${index + 1}</label>
      <select class="form-control stage-status !min-h-[36px] !py-1" id="stage-status-${index}">
        <option value="todo" ${status === 'todo' ? 'selected' : ''}>Por hacer</option>
        <option value="in_progress" ${status === 'in_progress' ? 'selected' : ''}>En progreso</option>
        <option value="done" ${status === 'done' ? 'selected' : ''}>Completada</option>
      </select>
      <div class="flex items-center justify-end gap-1">
        <button class="stage-up grid h-8 w-8 place-items-center rounded-lg border border-[var(--border-default)]" type="button" aria-label="Subir etapa">↑</button>
        <button class="stage-down grid h-8 w-8 place-items-center rounded-lg border border-[var(--border-default)]" type="button" aria-label="Bajar etapa">↓</button>
        <button class="stage-delete grid h-8 w-8 place-items-center rounded-lg text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" type="button" aria-label="Eliminar etapa">✕</button>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2 pl-0 sm:pl-10">
      <span class="text-[11px] muted">Color etapa:</span>
      <input type="color" class="stage-color-native h-8 w-9 shrink-0 cursor-pointer rounded border border-[var(--border-default)] bg-white p-0.5" value="${escapeHtml(colorHex || '#5B3321')}" aria-label="Selector visual de color de etapa ${index + 1}" />
      <input type="text" maxlength="7" placeholder="#RRGGBB" class="stage-color-hex form-control tabular-nums !min-h-[34px] w-24 uppercase" value="${escapeHtml(colorHex)}" aria-label="Hex color de etapa ${index + 1}" />
      <select class="stage-color-palette form-control !min-h-[34px] !py-1 max-w-[170px]" aria-label="Paleta 30 colores para etapa ${index + 1}">${paletteSelectOptions(colorHex)}</select>
      <button type="button" class="stage-add-subtask ml-auto rounded-full border border-[var(--border-default)] px-3 py-1 text-[11px] font-medium hover:bg-[var(--surface-subtle)]">+ Subtarea</button>
    </div>
    <div class="stage-subtasks-list space-y-1.5 pl-0 sm:pl-10">${subtasks.map((sub) => subtaskRowMarkup(sub)).join('')}</div>
  </div>`;
}

export function renderConfiguracion({
  templates = [],
  kpis = [],
  auditLogs = [],
  auditTable = '',
  auditAction = '',
  data = {},
  inicioLayout = null,
  exchangeRate = null,
  timeFormat = undefined,
  timezone = undefined,
  profile = null,
  realRole = undefined,
  effectiveRole = undefined,
  renderInicioPreview = () => '',
} = {}) {
  const resolvedRealRole = realRole || profile?.role || 'designer';
  const resolvedEffectiveRole = resolvedRealRole === 'admin'
    ? (effectiveRole === 'designer' ? 'designer' : 'admin')
    : resolvedRealRole;
  const isAdminView = resolvedEffectiveRole === 'admin';
  const effectiveTimeFormat = (timeFormat ?? profile?.time_format) === '12h' ? '12h' : '24h';
  const activeTimezone = profile?.timezone || timezone || DEFAULT_TIMEZONE;
  const formatAuditDate = (value) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const options = {
      dateStyle: 'short',
      timeStyle: 'medium',
      hour12: effectiveTimeFormat === '12h',
    };
    try {
      return new Intl.DateTimeFormat('es-AR', { ...options, timeZone: activeTimezone }).format(date);
    } catch {
      return new Intl.DateTimeFormat('es-AR', options).format(date);
    }
  };
  const safeData = { clients: data.clients || [], projects: data.projects || [], tasks: data.tasks || [], timeEntries: data.timeEntries || [], users: data.users || [], quotes: data.quotes || [] };
  const normalizedTemplates = templates.map((t) => ({ ...t, default_stages: normalizeTemplateStages(t.default_stages) }));
  const templateRows = normalizedTemplates.map((item) => {
    const billingType = item.billing_type === 'hourly' ? 'hourly' : 'fixed';
    const currency = item.currency || 'ARS';
    const billingLabel = billingType === 'fixed'
      ? `Monto fijo${item.fixed_amount != null ? ` · ${formatMoney(item.fixed_amount, currency)}` : ' (sin valor hora)'}`
      : `Por hora${item.hourly_rate != null ? ` · ${formatMoney(item.hourly_rate, currency)}/h` : ''}`;
    const stagePills = item.default_stages.map((stage, i) => {
      const subCount = stage.subtasks?.length || 0;
      const dot = stage.color_hex ? `<span class="inline-block h-2 w-2 rounded-full border border-black/15" style="background-color:${escapeHtml(stage.color_hex)}"></span>` : '';
      return `<span class="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px]">${dot}<span class="tabular-nums muted">${String(i + 1).padStart(2, '0')}</span> ${escapeHtml(stage.name)}${subCount ? `<span class="muted">(${subCount} sub.)</span>` : ''}</span>`;
    }).join('') || '<span class="text-[11px] muted">Sin etapas</span>';

    return `<article class="rounded-2xl border border-[var(--border-default)] bg-white p-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 class="font-semibold">${escapeHtml(item.name)}</h3>
          <div class="mt-1 flex flex-wrap items-center gap-2 text-[11px] muted">
            <span class="tabular-nums">${escapeHtml(billingLabel)}</span>
            <span>·</span>
            <span>${item.default_billable !== false ? 'Facturable' : 'No facturable'}</span>
            <span>·</span>
            <span>${item.default_stages.length} etapas</span>
          </div>
          ${item.description ? `<p class="mt-1 text-[11px] muted">${escapeHtml(item.description)}</p>` : ''}
        </div>
        <div class="flex gap-2">
          <button class="edit-template rounded-full border border-[var(--border-default)] px-3 py-1.5 text-[11px]" data-id="${escapeHtml(item.id)}" type="button">Editar</button>
          <button class="delete-template rounded-full px-3 py-1.5 text-[11px] text-[var(--status-danger-fg)]" data-id="${escapeHtml(item.id)}" type="button">Eliminar</button>
        </div>
      </div>
      <div class="mt-3 flex flex-wrap gap-2">${stagePills}</div>
    </article>`;
  }).join('') || '<p class="rounded-xl border border-dashed border-[var(--border-default)] p-4 text-[12px] muted">Todavía no hay plantillas. Creá la primera con tus propias etapas y subtareas.</p>';

  const metrics = metricOptions.map(([key, icon, label]) => `<button type="button" class="metric-option rounded-xl border border-[var(--border-default)] p-3 text-left transition hover:bg-[var(--surface-subtle)]" data-metric="${key}" aria-pressed="false"><span class="mb-2 grid h-8 w-8 place-items-center rounded-lg bg-[var(--surface-subtle)] text-[15px]">${icon}</span><span class="text-[12px] font-medium">${label}</span></button>`).join('');
  const selects = [['period','Período', periods.map(([key,label]) => [key,label])], ['client_id','Cliente',[['','Todos los clientes'], ...safeData.clients.map((x) => [x.id,x.name])]], ['project_id','Proyecto',[['','Todos los proyectos'], ...safeData.projects.filter((p) => !p.deleted_at).map((x) => [x.id,x.name || x.title])]], ['user_id','Responsable',[['','Todo el equipo'], ...safeData.users.map((x) => [x.id,x.name || x.full_name])]]].map(([name,label,options]) => `<label class="grid gap-1.5 text-[11px] font-medium">${label}<select class="form-control kpi-filter" name="${name}">${options.map(([value,text]) => `<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`).join('')}</select></label>`).join('');
  const kpiCards = kpis.map((item) => { const filters = item.filters_json || {}; return `<article class="kpi-saved-card rounded-2xl border border-[var(--border-default)] bg-white p-4" data-id="${escapeHtml(item.id)}"><div class="flex items-start justify-between gap-3"><div><p class="text-[11px] muted">${escapeHtml(humanMetric(item.metric_key))}</p><h3 class="mt-1 font-semibold">${escapeHtml(item.name)}</h3></div><label class="flex items-center gap-2 text-[11px]"><input class="kpi-active" data-id="${escapeHtml(item.id)}" type="checkbox" ${item.is_active ? 'checked' : ''} />Activo</label></div><p class="tabular-nums mt-4 text-[26px] font-medium" data-kpi-value="${escapeHtml(item.id)}">${escapeHtml(calculateMetric(item.metric_key, filters, safeData, exchangeRate))}</p><div class="mt-2 flex flex-wrap gap-1.5">${escapeHtml(filtersLabel(filters, safeData)).split(' · ').map((x) => `<span class="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[10px]">${x}</span>`).join('')}</div><div class="mt-3 flex justify-end"><button class="delete-kpi rounded-full px-3 py-1 text-[11px] text-[var(--status-danger-fg)]" data-id="${escapeHtml(item.id)}" type="button">Eliminar</button></div></article>`; }).join('') || '<p class="text-[12px] muted">Todavía no hay indicadores guardados.</p>';
  const tableOptions = ['profiles','clients','prospects','quotes','project_templates','projects','project_stages','tasks','time_entries','documents','user_kpis','tickets','app_settings'].map((name) => `<option value="${name}" ${auditTable === name ? 'selected' : ''}>${name}</option>`).join('');
  const layout = resolveInicioLayout(inicioLayout, kpis);
  const ruler = '<div class="hidden grid-cols-12 gap-4 px-4 text-center text-[9px] muted md:grid" aria-hidden="true">' + Array.from({ length: 12 }, (_, i) => `<span class="border-l border-[var(--border-strong)]/40">${i + 1}</span>`).join('') + '</div>';
  const blockCard = (id, span, zone) => { const block = layout.allBlocksMap.get(id); if (!block) return ''; const options = TOP_SPAN_OPTIONS.map(([value, label]) => `<option value="${value}" ${Number(span) === value ? 'selected' : ''}>${label}</option>`).join(''); const widthControl = zone === 'top' ? `<label class="grid gap-1 text-[10px] muted">Ancho<select class="canvas-width form-control !min-h-[32px] !py-1" aria-label="Ancho de ${escapeHtml(block.title)}">${options}</select></label>` : ''; const moves = zone === 'top' ? '<button class="canvas-to-column rounded-full border border-[var(--border-default)] px-3 py-1 text-[11px]" type="button">↓ A columna</button>' : '<button class="canvas-up rounded-lg border border-[var(--border-default)] px-2 py-1 text-[12px]" type="button" aria-label="Subir bloque">↑</button><button class="canvas-down rounded-lg border border-[var(--border-default)] px-2 py-1 text-[12px]" type="button" aria-label="Bajar bloque">↓</button><button class="canvas-left rounded-lg border border-[var(--border-default)] px-2 py-1 text-[12px]" type="button" aria-label="Mover a columna anterior">←</button><button class="canvas-right rounded-lg border border-[var(--border-default)] px-2 py-1 text-[12px]" type="button" aria-label="Mover a columna siguiente">→</button><button class="canvas-to-top rounded-full border border-[var(--border-default)] px-2.5 py-1 text-[10px]" type="button">↑ Franja</button>'; return `<article class="canvas-block ${zone === 'top' ? 'inicio-span' : ''} rounded-2xl border border-[var(--border-default)] bg-white p-3.5" ${zone === 'top' ? `style="--col-span:${span}"` : ''} data-id="${escapeHtml(id)}" data-zone="${zone}" draggable="true"><div class="flex flex-wrap items-start justify-between gap-2"><div class="flex min-w-0 items-start gap-2"><span class="material-symbols-outlined cursor-grab text-[18px] muted" aria-hidden="true">drag_indicator</span><div class="min-w-0"><span class="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px]">${escapeHtml(block.category)}</span><h3 class="mt-1.5 text-[13px] font-semibold">${escapeHtml(block.title)}</h3></div></div>${widthControl}</div><div class="mt-2.5 flex flex-wrap justify-end gap-1">${moves}<button class="canvas-hide rounded-full border border-[var(--border-default)] px-2.5 py-1 text-[10px]" type="button">Ocultar</button></div></article>`; };
  const topBlocks = layout.topBlocks.map((block) => blockCard(block.id, block.colSpan, 'top')).join('');
  const columns = layout.columns.map((column) => `<section class="canvas-column inicio-span rounded-2xl border border-[var(--border-strong)]/50 bg-white/50 p-3" style="--col-span:${column.colSpan}" data-column-id="${escapeHtml(column.id)}"><header class="mb-3 flex flex-wrap items-center justify-between gap-2"><label class="grid gap-1 text-[10px] muted">${escapeHtml(column.title)}<select class="column-width form-control !min-h-[32px] !py-1" aria-label="Ancho de ${escapeHtml(column.title)}">${COL_SPAN_OPTIONS.map(([value, label]) => `<option value="${value}" ${column.colSpan === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>${layout.columns.length > 1 ? '<button class="column-delete rounded-full px-2 py-1 text-[11px] text-[var(--status-danger-fg)]" type="button">Eliminar columna</button>' : ''}</header><div class="canvas-column-drop space-y-3" data-drop-column="${escapeHtml(column.id)}">${column.blocks.map((id) => blockCard(id, column.colSpan, 'column')).join('')}</div><p class="mt-2 text-[10px] muted">Soltá bloques acá</p></section>`).join('');
  const hiddenBlocks = layout.hidden.map((id) => `<span class="canvas-hidden-chip inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-white px-3 py-2 text-[11px]" data-id="${escapeHtml(id)}">${escapeHtml(layout.allBlocksMap.get(id)?.title || id)}<button class="canvas-show font-medium" type="button">+ Mostrar</button></span>`).join('') || '<span class="text-[11px] muted">No hay bloques ocultos.</span>';
  const previewHtml = renderInicioPreview(serializeInicioLayout(layout));
  const canvas = `<section id="inicio-canvas-section" class="panel space-y-4"><div class="flex flex-wrap items-start justify-between gap-4"><div><h2 class="text-[16px] font-semibold">Pizarra de Inicio</h2><p class="mt-1 max-w-2xl text-[12px] muted">Ordená los bloques y mirá cómo ocupan el espacio antes de guardar.</p></div><div class="flex flex-wrap items-center gap-2"><div class="flex rounded-full border border-[var(--border-default)] bg-[var(--surface-subtle)] p-1"><button id="canvas-edit-mode" class="rounded-full bg-white px-3 py-1.5 text-[11px] font-medium" type="button" aria-pressed="true">Editar pizarra</button><button id="canvas-preview-mode" class="rounded-full px-3 py-1.5 text-[11px]" type="button" aria-pressed="false">Vista previa en vivo</button></div><button id="canvas-save" class="rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]" type="button">Guardar pizarra</button><button id="canvas-reset" class="rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px]" type="button">Restaurar por defecto</button><a href="#inicio" class="rounded-full px-3 py-2 text-[12px] underline">Ver en Inicio</a></div></div><div id="canvas-edit"><div class="mb-1 grid grid-cols-[1fr_auto] items-center gap-3"><span class="text-[12px] font-semibold">Zona 1 — Franja superior</span><span class="text-[10px] muted">12 columnas</span></div>${ruler}<div id="inicio-top-canvas" class="inicio-grid-12 rounded-2xl p-4" style="background-color:var(--bg-app);background-image:radial-gradient(rgba(91,51,33,0.16) 1px,transparent 1px);background-size:12px 12px">${topBlocks}</div><div class="mb-1 mt-5 flex flex-wrap items-center justify-between gap-2"><div><h3 class="text-[12px] font-semibold">Zona 2 — Columnas del tablero</h3><p id="column-sum" class="text-[10px] muted"></p></div><button id="column-add" class="rounded-full border border-[var(--border-default)] px-3 py-1.5 text-[11px]" type="button">+ Agregar columna</button></div>${ruler}<div id="inicio-columns-canvas" class="inicio-grid-12 rounded-2xl p-4" style="background-color:var(--bg-app);background-image:radial-gradient(rgba(91,51,33,0.16) 1px,transparent 1px);background-size:12px 12px">${columns}</div><div class="mt-4"><h3 class="mb-2 text-[12px] font-semibold">Bloques ocultos</h3><div id="canvas-hidden" class="flex flex-wrap gap-2">${hiddenBlocks}</div></div></div><div id="canvas-live-preview" class="hidden rounded-2xl border border-[var(--border-default)] bg-white p-4"><p class="mb-4 text-[11px] muted">Vista previa en vivo · Así se ve tu Inicio con las columnas asignadas</p>${ruler}<div id="canvas-preview-content">${previewHtml}</div></div><p id="canvas-message" class="min-h-4 text-[11px] muted" role="status" aria-live="polite"></p></section>`;
  const auditRows = auditLogs.map((row) => { const role = ({ designer: 'Diseño', admin: 'Administrador' })[row.actor_role] || row.actor_role || 'Diseño'; const action = ({ INSERT: 'Creación', UPDATE: 'Edición', DELETE: 'Eliminación' })[row.action] || row.action; return `<tr class="border-t border-[var(--border-default)]"><td class="tabular-nums whitespace-nowrap px-3 py-2">${escapeHtml(formatAuditDate(row.created_at))}</td><td class="px-3 py-2">${escapeHtml(row.actor_name || row.profile?.full_name || 'Usuario')} · ${escapeHtml(role)}</td><td class="px-3 py-2">${escapeHtml(row.table_name)}</td><td class="tabular-nums px-3 py-2">${escapeHtml(row.record_code || row.record_id || '—')}</td><td class="px-3 py-2">${escapeHtml(action)}</td><td class="px-3 py-2">${escapeHtml((row.changed_fields || []).join(', ') || '—')}</td></tr>`; }).join('') || '<tr><td class="px-3 py-4 muted" colspan="6">No hay cambios para estos filtros.</td></tr>';

  const roleModeCard = resolvedRealRole === 'admin'
    ? card(
        'Modo de vista en interfaz',
        `<p class="text-[12px] muted">Alterná la vista del ERP para revisar cómo ve la interfaz el rol Diseño. Los permisos reales en base de datos no cambian.</p>
        <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Modo de vista en interfaz">
          <button type="button" class="ui-role-mode-btn rounded-full border px-4 py-2 text-[12px] font-medium transition-colors ${isAdminView ? 'border-[var(--action-primary-bg)] bg-[var(--action-primary-bg)] text-[var(--action-primary-fg)]' : 'border-[var(--border-default)] bg-white hover:bg-[var(--surface-hover)]'}" data-role-mode="admin" aria-pressed="${isAdminView}">Administrador</button>
          <button type="button" class="ui-role-mode-btn rounded-full border px-4 py-2 text-[12px] font-medium transition-colors ${!isAdminView ? 'border-[var(--action-primary-bg)] bg-[var(--action-primary-bg)] text-[var(--action-primary-fg)]' : 'border-[var(--border-default)] bg-white hover:bg-[var(--surface-hover)]'}" data-role-mode="designer" aria-pressed="${!isAdminView}">Diseñador</button>
        </div>`
      )
    : '';

  const exchangeRateCard = card(
    'Tipo de cambio U$D → ARS',
    isAdminView
      ? `<p class="text-[12px] muted">Cotización compartida del estudio para convertir montos en dólares (U$D) a pesos argentinos ($ ARS) en Inicio, Tiempo del día, Clientes, Presupuestos y Facturación.</p>
        <form id="exchange-rate-form" class="flex flex-wrap items-end gap-3">
          <label class="grid gap-1.5 text-[12px] font-medium" for="exchange-rate-input">
            1 U$D equivale a ($ ARS)
            <input id="exchange-rate-input" name="exchange_rate" type="number" min="0.01" step="0.01" value="${exchangeRate ? escapeHtml(String(exchangeRate)) : ''}" placeholder="Ej. 1200.00" class="form-control tabular-nums w-48" required />
          </label>
          <button type="submit" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[12px] font-medium text-[var(--action-primary-fg)]">Guardar cotización</button>
          <p id="exchange-rate-message" class="min-h-4 text-[12px] muted" role="status" aria-live="polite">${exchangeRate ? `Cotización actual: 1 U$D = ${escapeHtml(formatMoney(exchangeRate, 'ARS'))}` : 'Sin tipo de cambio configurado todavía.'}</p>
        </form>`
      : `<p class="text-[12px] muted">Cotización compartida del estudio para convertir montos en dólares (U$D) a pesos argentinos ($ ARS) en Inicio, Tiempo del día, Clientes, Presupuestos y Facturación.</p>
        <div class="rounded-xl border border-[var(--border-default)] bg-[var(--surface-subtle)] p-4">
          <p class="tabular-nums text-[15px] font-semibold">${exchangeRate ? `1 U$D = ${escapeHtml(formatMoney(exchangeRate, 'ARS'))}` : 'Sin tipo de cambio configurado todavía.'}</p>
          <p class="mt-1 text-[12px] muted">Solo un administrador puede modificar la cotización.</p>
        </div>`
  );

  const templateBuilder = card(
    'Plantillas de proyecto',
    `<div class="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,.85fr)]">
      <form id="template-form" class="space-y-4" data-edit-id="">
        <div class="flex items-center justify-between">
          <div><p class="text-[11px] uppercase tracking-wide muted">Constructor visual</p><h3 class="mt-1 text-[14px] font-semibold" id="template-form-heading">Nueva plantilla</h3></div>
          <button id="template-reset" class="hidden rounded-full px-3 py-1.5 text-[11px]" type="button">Cancelar edición</button>
        </div>
        ${field('template-name', 'Nombre de la plantilla *', '')}
        <div class="grid gap-3 sm:grid-cols-3">
          <label class="grid gap-1.5 text-[12px] font-medium" for="template-billing-type">Modalidad
            <select id="template-billing-type" name="billing_type" class="form-control">
              <option value="fixed" selected>Monto fijo (sin valor hora)</option>
              <option value="hourly">Por hora</option>
            </select>
          </label>
          <label id="template-fixed-wrap" class="grid gap-1.5 text-[12px] font-medium" for="template-fixed-amount">Monto fijo base
            <input id="template-fixed-amount" name="fixed_amount" type="number" min="0" step="0.01" placeholder="Opcional" class="form-control tabular-nums" />
          </label>
          <label id="template-hourly-wrap" class="hidden grid gap-1.5 text-[12px] font-medium" for="template-hourly-rate">Valor hora base
            <input id="template-hourly-rate" name="hourly_rate" type="number" min="0" step="0.01" placeholder="Opcional" class="form-control tabular-nums" />
          </label>
          <label class="grid gap-1.5 text-[12px] font-medium" for="template-currency">Moneda
            <select id="template-currency" name="currency" class="form-control">
              <option value="ARS" selected>ARS ($)</option>
              <option value="USD">U$D (USD)</option>
            </select>
          </label>
        </div>
        <div class="grid gap-3 sm:grid-cols-2 sm:items-center">
          <label class="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-2 text-[12px]">
            <input id="template-default-billable" name="default_billable" type="checkbox" class="task-checkbox" checked />
            <span>Facturable por defecto en tareas</span>
          </label>
          <label class="grid gap-1.5 text-[12px] font-medium" for="template-description">Descripción breve
            <input id="template-description" name="description" type="text" maxlength="200" placeholder="Alcance o notas de la plantilla" class="form-control" />
          </label>
        </div>
        <div>
          <div class="mb-2 flex items-center justify-between">
            <label class="text-[12px] font-medium">Etapas (tareas madre) y subtareas</label>
            <span class="text-[10px] muted">Color + orden</span>
          </div>
          <div id="stage-list" class="space-y-2.5"></div>
          <button id="add-stage" class="mt-3 rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px] font-medium hover:bg-[var(--surface-subtle)]" type="button">+ Agregar etapa</button>
          <div class="mt-4 rounded-xl bg-[var(--surface-subtle)] p-3">
            <p class="mb-2 text-[10px] uppercase tracking-wide muted">Vista previa del recorrido</p>
            <div id="stage-preview" class="flex flex-wrap items-center gap-2 text-[11px]"><span class="muted">Agregá etapas para ver el recorrido.</span></div>
          </div>
        </div>
        <p id="template-form-error" class="min-h-4 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p>
        <button id="template-save" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[12px] font-medium text-[var(--action-primary-fg)]" type="submit">Guardar plantilla</button>
      </form>
      <div class="space-y-3">
        <div><p class="text-[11px] uppercase tracking-wide muted">Tus plantillas</p><p class="mt-1 text-[12px] muted">Cada tarjeta muestra modalidad, etapas y subtareas.</p></div>
        <div class="space-y-3">${templateRows}</div>
      </div>
    </div>`
  );

  const auditCard = isAdminView
    ? card('Historial de cambios (Auditoría)', `<form id="audit-filter-form" class="flex flex-wrap gap-3"><label class="grid gap-1 text-[11px]">Tabla<select class="form-control" name="table_name"><option value="">Todas las tablas</option>${tableOptions}</select></label><label class="grid gap-1 text-[11px]">Acción<select class="form-control" name="action"><option value="">Todas</option>${[['INSERT','Creación'],['UPDATE','Edición'],['DELETE','Eliminación']].map(([action,label]) => `<option value="${action}" ${auditAction === action ? 'selected' : ''}>${label}</option>`).join('')}</select></label><button class="self-end rounded-full border border-[var(--border-default)] px-4 py-2 text-[12px]" type="submit">Filtrar</button></form><div class="overflow-x-auto" tabindex="0" role="region" aria-label="Historial de auditoría" data-preserve-scroll="audit-table"><table class="w-full min-w-[760px] text-left text-[11px]"><thead><tr><th class="px-3 py-2">Fecha</th><th class="px-3 py-2">Usuario + rol</th><th class="px-3 py-2">Tabla</th><th class="px-3 py-2">Código rastreable</th><th class="px-3 py-2">Acción</th><th class="px-3 py-2">Campos modificados</th></tr></thead><tbody>${auditRows}</tbody></table></div>`)
    : '';

  return `<div class="space-y-6"><header class="flex flex-wrap items-end justify-between gap-4"><div><p class="text-[11px] uppercase tracking-[.16em] muted">Cuenta</p><h1 class="page-title mt-1 text-[32px]">Configuración</h1><p class="mt-2 max-w-2xl text-[13px] muted">Armá recorridos de trabajo, tipo de cambio e indicadores a tu manera.</p></div><button id="open-onboarding-config" type="button" class="rounded-full border border-[var(--border-default)] bg-white px-4 py-2 text-[12px] font-medium hover:bg-[var(--surface-hover)]">Ver tutorial de primeros pasos</button></header>
    ${roleModeCard}
    ${exchangeRateCard}
    ${canvas}
    ${templateBuilder}
    ${card('Indicadores personalizados', `<form id="kpi-form" class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]"><div class="space-y-5"><section><p class="text-[11px] uppercase tracking-wide muted">Paso 1</p><h3 class="mb-3 mt-1 text-[14px] font-semibold">¿Qué querés medir?</h3><div class="grid grid-cols-2 gap-2 md:grid-cols-4">${metrics}</div><input id="kpi-metric" name="metric" type="hidden" /></section><section><p class="text-[11px] uppercase tracking-wide muted">Paso 2</p><h3 class="mb-3 mt-1 text-[14px] font-semibold">¿Sobre qué datos?</h3><div class="grid gap-3 sm:grid-cols-2">${selects}</div></section><section><p class="text-[11px] uppercase tracking-wide muted">Paso 3</p><h3 class="mb-3 mt-1 text-[14px] font-semibold">Título del indicador</h3>${field('kpi-name','Nombre que vas a ver','')}</section></div><aside class="flex flex-col gap-3"><div class="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-subtle)] p-4"><p class="text-[10px] uppercase tracking-wide muted">Vista previa</p><p id="kpi-preview-name" class="mt-3 text-[12px] font-medium">Tu indicador</p><p id="kpi-preview-value" class="tabular-nums mt-2 text-[30px] font-medium">—</p><p id="kpi-preview-filters" class="mt-2 text-[10px] muted">Elegí una métrica para empezar</p></div><button id="kpi-save" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[12px] font-medium text-[var(--action-primary-fg)]" type="submit">Guardar indicador</button><p class="text-[10px] muted">El valor se actualiza con la actividad del espacio de trabajo.</p></aside></form><div class="border-t border-[var(--border-default)] pt-4"><h3 class="mb-3 text-[12px] font-semibold">Tus indicadores</h3><div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">${kpiCards}</div></div>`)}
    ${auditCard}
    </div>`;
}

export function bindConfiguracion({
  templates = [],
  data = {},
  inicioLayout = null,
  exchangeRate = null,
  profile = null,
  realRole = undefined,
  effectiveRole = undefined,
  renderInicioPreview = () => '',
  onSaveInicioLayout = async () => {},
  onResetInicioLayout = async () => {},
  onSaveExchangeRate = async () => {},
  onRoleModeChange = async () => {},
  onCreateTemplate = async () => {},
  onUpdateTemplate = async () => {},
  onDeleteTemplate = async () => {},
  onCreateKpi = async () => {},
  onDeleteKpi = async () => {},
  onToggleKpi = async () => {},
  onAuditFilter = () => {},
  onOpenOnboarding = () => {},
} = {}) {
  document.querySelector('#open-onboarding-config')?.addEventListener('click', onOpenOnboarding);
  const resolvedRealRole = realRole || profile?.role || 'designer';
  const resolvedEffectiveRole = resolvedRealRole === 'admin'
    ? (effectiveRole === 'designer' ? 'designer' : 'admin')
    : resolvedRealRole;
  const isAdminView = resolvedEffectiveRole === 'admin';
  if (resolvedRealRole === 'admin') {
    document.querySelectorAll('.ui-role-mode-btn').forEach((button) => button.addEventListener('click', async () => {
      const nextMode = button.dataset.roleMode === 'designer' ? 'designer' : 'admin';
      await onRoleModeChange(nextMode);
    }));
  }
  const safeData = { clients: data.clients || [], projects: data.projects || [], tasks: data.tasks || [], timeEntries: data.timeEntries || [], users: data.users || [], quotes: data.quotes || [] };

  // Tipo de cambio U$D -> ARS
  if (isAdminView) document.querySelector('#exchange-rate-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = document.querySelector('#exchange-rate-input');
    const message = document.querySelector('#exchange-rate-message');
    const submitBtn = event.currentTarget.querySelector('[type="submit"]');
    const rate = Number(input?.value);
    if (!Number.isFinite(rate) || rate <= 0) {
      if (message) {
        message.textContent = 'Ingresá un tipo de cambio válido mayor a 0.';
        message.className = 'min-h-4 text-[12px] text-[var(--status-danger-fg)]';
      }
      input?.focus();
      return;
    }
    if (submitBtn) submitBtn.disabled = true;
    try {
      await onSaveExchangeRate(rate);
      if (message) {
        message.textContent = `Cotización guardada: 1 U$D = ${formatMoney(rate, 'ARS')}`;
        message.className = 'min-h-4 text-[12px] text-[var(--status-ok-fg)]';
      }
    } catch (error) {
      if (message) {
        message.textContent = localizeError(error, 'No se pudo guardar el tipo de cambio.');
        message.className = 'min-h-4 text-[12px] text-[var(--status-danger-fg)]';
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // Pizarra de Inicio
  const topCanvas = document.querySelector('#inicio-top-canvas');
  const columnsCanvas = document.querySelector('#inicio-columns-canvas');
  const canvas = document.querySelector('#canvas-edit');
  const canvasStatus = document.querySelector('#canvas-message');
  let draggedId = null;
  const layoutFromCanvas = () => ({ version: 2, topBlocks: [...(topCanvas?.querySelectorAll('.canvas-block') || [])].map((block) => ({ id: block.dataset.id, colSpan: Number(block.querySelector('.canvas-width')?.value || 4) })), columns: [...(columnsCanvas?.querySelectorAll('.canvas-column') || [])].map((column) => ({ id: column.dataset.columnId, title: column.querySelector('label').childNodes[0].textContent.trim(), colSpan: Number(column.querySelector('.column-width').value), blocks: [...column.querySelectorAll('.canvas-block')].map((block) => block.dataset.id) })), hidden: [...document.querySelectorAll('.canvas-hidden-chip')].map((chip) => chip.dataset.id) });
  const rerenderPreview = () => { const output = document.querySelector('#canvas-preview-content'); if (output) output.innerHTML = renderInicioPreview(serializeInicioLayout(layoutFromCanvas())); };
  const refreshCanvas = () => {
    if (!columnsCanvas || !topCanvas) return;
    const total = [...columnsCanvas.querySelectorAll('.column-width')].reduce((sum, input) => sum + Number(input.value), 0);
    const sumEl = document.querySelector('#column-sum');
    if (sumEl) sumEl.textContent = `Suma actual: ${total} / 12 columnas`;
    const addColBtn = document.querySelector('#column-add');
    if (addColBtn) {
      addColBtn.disabled = columnsCanvas.querySelectorAll('.canvas-column').length >= 4;
      addColBtn.classList.toggle('opacity-40', columnsCanvas.querySelectorAll('.canvas-column').length >= 4);
    }
    columnsCanvas.querySelectorAll('.canvas-column').forEach((column, index) => { column.querySelector('label').childNodes[0].textContent = `Columna ${index + 1}`; });
    const source = [...topCanvas.querySelectorAll('.canvas-block'), ...columnsCanvas.querySelectorAll('.canvas-block')];
    const hidden = layoutFromCanvas().hidden;
    const known = new Map([...BASE_INICIO_BLOCKS, ...source.map((block) => ({ id: block.dataset.id, title: block.querySelector('h3').textContent })), ...hidden.map((id) => ({ id, title: BASE_INICIO_BLOCKS.find((item) => item.id === id)?.title || id }))].map((item) => [item.id, item]));
    const hiddenContainer = document.querySelector('#canvas-hidden');
    if (hiddenContainer) hiddenContainer.innerHTML = hidden.length ? hidden.map((id) => `<span class="canvas-hidden-chip inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-white px-3 py-2 text-[11px]" data-id="${escapeHtml(id)}">${escapeHtml(known.get(id)?.title || id)}<button class="canvas-show font-medium" type="button">+ Mostrar</button></span>`).join('') : '<span class="text-[11px] muted">No hay bloques ocultos.</span>';
    rerenderPreview();
  };
  const findBlock = (id) => [...(topCanvas?.querySelectorAll('.canvas-block') || []), ...(columnsCanvas?.querySelectorAll('.canvas-block') || [])].find((block) => block.dataset.id === id);
  const syncBlockChrome = (block, zone) => {
    block.dataset.zone = zone;
    block.classList.toggle('inicio-span', zone === 'top');
    const title = block.querySelector('h3')?.textContent || block.dataset.id;
    const headerRow = block.querySelector(':scope > div:first-child');
    headerRow?.querySelector('label')?.remove();
    if (zone === 'top') {
      block.style.setProperty('--col-span', Number(block.style.getPropertyValue('--col-span')) || 4);
      headerRow?.insertAdjacentHTML('beforeend', `<label class="grid gap-1 text-[10px] muted">Ancho<select class="canvas-width form-control !min-h-[32px] !py-1" aria-label="Ancho de ${escapeHtml(title)}">${TOP_SPAN_OPTIONS.map(([value, label]) => `<option value="${value}" ${value === 4 ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`);
    } else {
      block.style.removeProperty('--col-span');
    }
    const actionsRow = block.querySelector(':scope > div:last-child');
    if (actionsRow) {
      actionsRow.innerHTML = zone === 'top'
        ? '<button class="canvas-to-column rounded-full border border-[var(--border-default)] px-3 py-1 text-[11px]" type="button">↓ A columna</button><button class="canvas-hide rounded-full border border-[var(--border-default)] px-2.5 py-1 text-[10px]" type="button">Ocultar</button>'
        : '<button class="canvas-up rounded-lg border border-[var(--border-default)] px-2 py-1 text-[12px]" type="button" aria-label="Subir bloque">↑</button><button class="canvas-down rounded-lg border border-[var(--border-default)] px-2 py-1 text-[12px]" type="button" aria-label="Bajar bloque">↓</button><button class="canvas-left rounded-lg border border-[var(--border-default)] px-2 py-1 text-[12px]" type="button" aria-label="Mover a columna anterior">←</button><button class="canvas-right rounded-lg border border-[var(--border-default)] px-2 py-1 text-[12px]" type="button" aria-label="Mover a columna siguiente">→</button><button class="canvas-to-top rounded-full border border-[var(--border-default)] px-2.5 py-1 text-[10px]" type="button">↑ Franja</button><button class="canvas-hide rounded-full border border-[var(--border-default)] px-2.5 py-1 text-[10px]" type="button">Ocultar</button>';
    }
  };
  const moveToColumn = (block, column) => { if (!block || !column) return; syncBlockChrome(block, 'column'); column.querySelector('.canvas-column-drop').append(block); refreshCanvas(); };
  const moveToTop = (block) => { if (!block) return; syncBlockChrome(block, 'top'); topCanvas.append(block); refreshCanvas(); };
  const applyMode = (preview) => { document.querySelector('#canvas-edit')?.classList.toggle('hidden', preview); document.querySelector('#canvas-live-preview')?.classList.toggle('hidden', !preview); document.querySelector('#canvas-edit-mode')?.setAttribute('aria-pressed', String(!preview)); document.querySelector('#canvas-preview-mode')?.setAttribute('aria-pressed', String(preview)); document.querySelector('#canvas-edit-mode')?.classList.toggle('bg-white', !preview); document.querySelector('#canvas-preview-mode')?.classList.toggle('bg-white', preview); rerenderPreview(); };
  document.querySelector('#canvas-edit-mode')?.addEventListener('click', () => applyMode(false));
  document.querySelector('#canvas-preview-mode')?.addEventListener('click', () => applyMode(true));
  canvas?.addEventListener('change', (event) => { const block = event.target.closest('.canvas-block'); if (event.target.matches('.canvas-width') && block) block.style.setProperty('--col-span', Number(event.target.value)); if (event.target.matches('.column-width')) event.target.closest('.canvas-column').style.setProperty('--col-span', Number(event.target.value)); refreshCanvas(); });
  canvas?.addEventListener('click', (event) => {
    const block = event.target.closest('.canvas-block');
    if (event.target.closest('.canvas-hide') && block) { block.remove(); const chip = document.createElement('span'); chip.className = 'canvas-hidden-chip'; chip.dataset.id = block.dataset.id; document.querySelector('#canvas-hidden').append(chip); refreshCanvas(); }
    else if (event.target.closest('.canvas-to-column') && block) moveToColumn(block, columnsCanvas.querySelector('.canvas-column'));
    else if (event.target.closest('.canvas-to-top') && block) moveToTop(block);
    else if (event.target.closest('.canvas-up') && block?.previousElementSibling) { block.parentElement.insertBefore(block, block.previousElementSibling); refreshCanvas(); }
    else if (event.target.closest('.canvas-down') && block?.nextElementSibling) { block.parentElement.insertBefore(block.nextElementSibling, block); refreshCanvas(); }
    else if ((event.target.closest('.canvas-left') || event.target.closest('.canvas-right')) && block) { const column = block.closest('.canvas-column'); const columns = [...columnsCanvas.querySelectorAll('.canvas-column')]; const target = columns[columns.indexOf(column) + (event.target.closest('.canvas-left') ? -1 : 1)]; if (target) target.querySelector('.canvas-column-drop').append(block); refreshCanvas(); }
    else if (event.target.closest('.column-delete')) { const column = event.target.closest('.canvas-column'); const target = column.previousElementSibling || column.nextElementSibling; const blocks = [...column.querySelectorAll('.canvas-block')]; if (target) blocks.forEach((item) => target.querySelector('.canvas-column-drop').append(item)); else blocks.forEach((item) => { const chip = document.createElement('span'); chip.className = 'canvas-hidden-chip'; chip.dataset.id = item.dataset.id; document.querySelector('#canvas-hidden').append(chip); }); column.remove(); refreshCanvas(); }
  });
  document.querySelector('#column-add')?.addEventListener('click', () => { const columns = [...columnsCanvas.querySelectorAll('.canvas-column')]; if (columns.length >= 4) return; const id = `col-${Date.now()}`; const section = document.createElement('section'); section.className = 'canvas-column inicio-span rounded-2xl border border-[var(--border-strong)]/50 bg-white/50 p-3'; section.dataset.columnId = id; section.style.setProperty('--col-span', 3); section.innerHTML = `<header class="mb-3 flex flex-wrap items-center justify-between gap-2"><label class="grid gap-1 text-[10px] muted">Columna ${columns.length + 1}<select class="column-width form-control !min-h-[32px] !py-1" aria-label="Ancho de nueva columna">${COL_SPAN_OPTIONS.map(([value,label]) => `<option value="${value}" ${value === 3 ? 'selected' : ''}>${label}</option>`).join('')}</select></label><button class="column-delete rounded-full px-2 py-1 text-[11px] text-[var(--status-danger-fg)]" type="button">Eliminar columna</button></header><div class="canvas-column-drop space-y-3" data-drop-column="${id}"></div><p class="mt-2 text-[10px] muted">Soltá bloques acá</p>`; columnsCanvas.append(section); refreshCanvas(); });
  document.querySelector('#canvas-hidden')?.addEventListener('click', (event) => { const chip = event.target.closest('.canvas-hidden-chip'); if (!chip) return; const id = chip.dataset.id; chip.remove(); const kpi = id.startsWith('kpi_') || id.startsWith('custom_kpi:'); const targetZone = kpi || !columnsCanvas?.querySelector('.canvas-column-drop') ? 'top' : 'column'; const source = [...BASE_INICIO_BLOCKS, ...inicioLayout?.topBlocks?.map((item) => ({ id: item.id })) || []].find((item) => item.id === id); const title = source?.title || (id.startsWith('custom_kpi:') ? id.slice(11) : id); const category = source?.category || (kpi ? 'KPI' : 'Bloque'); const article = document.createElement('article'); article.className = 'canvas-block rounded-2xl border border-[var(--border-default)] bg-white p-3.5'; article.dataset.id = id; article.draggable = true; article.innerHTML = `<div class="flex flex-wrap items-start justify-between gap-2"><div class="flex min-w-0 items-start gap-2"><span class="material-symbols-outlined cursor-grab text-[18px] muted" aria-hidden="true">drag_indicator</span><div class="min-w-0"><span class="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px]">${escapeHtml(category)}</span><h3 class="mt-1.5 text-[13px] font-semibold">${escapeHtml(title)}</h3></div></div></div><div class="mt-2.5 flex flex-wrap justify-end gap-1"></div>`; syncBlockChrome(article, targetZone); (targetZone === 'top' ? topCanvas : columnsCanvas.querySelector('.canvas-column-drop')).append(article); refreshCanvas(); });
  [topCanvas, columnsCanvas].forEach((zone) => {
    zone?.addEventListener('dragstart', (event) => { const block = event.target.closest('.canvas-block'); if (!block) return; draggedId = block.dataset.id; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', draggedId); });
    zone?.addEventListener('dragover', (event) => { if (zone === topCanvas || event.target.closest('.canvas-column') || event.target.closest('.canvas-block')) event.preventDefault(); });
    zone?.addEventListener('drop', (event) => { const source = findBlock(draggedId); if (!source) return; const target = event.target.closest('.canvas-block'); const dropColumn = event.target.closest('.canvas-column-drop') || event.target.closest('.canvas-column')?.querySelector('.canvas-column-drop'); if (zone === topCanvas) { syncBlockChrome(source, 'top'); if (target?.dataset.zone === 'top') topCanvas.insertBefore(source, target); else topCanvas.append(source); } else if (target?.dataset.zone === 'column') { syncBlockChrome(source, 'column'); target.parentElement.insertBefore(source, target); } else if (dropColumn) { syncBlockChrome(source, 'column'); dropColumn.append(source); } else return; event.preventDefault(); refreshCanvas(); });
  });
  document.querySelector('#canvas-hidden')?.addEventListener('dragover', (event) => event.preventDefault());
  document.querySelector('#canvas-hidden')?.addEventListener('drop', (event) => { event.preventDefault(); const source = findBlock(draggedId); if (!source) return; const chip = document.createElement('span'); chip.className = 'canvas-hidden-chip'; chip.dataset.id = source.dataset.id; source.remove(); document.querySelector('#canvas-hidden').append(chip); refreshCanvas(); });
  canvas?.addEventListener('dragend', () => { draggedId = null; });
  document.querySelector('#canvas-save')?.addEventListener('click', async () => {
    try { await onSaveInicioLayout(serializeInicioLayout(layoutFromCanvas())); if (canvasStatus) canvasStatus.textContent = 'Listo, guardamos tu pizarra.'; }
    catch (error) { if (canvasStatus) canvasStatus.textContent = localizeError(error, 'No pudimos guardar la pizarra. Volvé a intentarlo.'); }
  });
  document.querySelector('#canvas-reset')?.addEventListener('click', async () => {
    try { await onResetInicioLayout(); if (canvasStatus) canvasStatus.textContent = 'Restauramos la vista por defecto.'; }
    catch (error) { if (canvasStatus) canvasStatus.textContent = localizeError(error, 'No pudimos restaurar la vista. Volvé a intentarlo.'); }
  });
  refreshCanvas();

  // Plantillas de proyecto enriquecidas (fixed/hourly + etapas con color + subtareas)
  const stageList = document.querySelector('#stage-list');
  const templateForm = document.querySelector('#template-form');
  const billingTypeSelect = document.querySelector('#template-billing-type');
  const fixedWrap = document.querySelector('#template-fixed-wrap');
  const hourlyWrap = document.querySelector('#template-hourly-wrap');
  const templateError = document.querySelector('#template-form-error');

  const syncBillingFields = () => {
    const isFixed = (billingTypeSelect?.value || 'fixed') === 'fixed';
    fixedWrap?.classList.toggle('hidden', !isFixed);
    hourlyWrap?.classList.toggle('hidden', isFixed);
  };
  billingTypeSelect?.addEventListener('change', syncBillingFields);
  syncBillingFields();

  const refreshStages = () => {
    if (!stageList) return;
    [...stageList.querySelectorAll('.stage-row')].forEach((row, i) => {
      row.dataset.index = i;
      const numEl = row.querySelector('.stage-num');
      if (numEl) numEl.textContent = String(i + 1).padStart(2, '0');
      const name = row.querySelector('.stage-name');
      if (name) {
        name.id = `stage-name-${i}`;
        if (name.previousElementSibling) name.previousElementSibling.htmlFor = name.id;
      }
      const status = row.querySelector('.stage-status');
      if (status) {
        status.id = `stage-status-${i}`;
        if (status.previousElementSibling) status.previousElementSibling.htmlFor = status.id;
      }
    });
    const stages = [...stageList.querySelectorAll('.stage-row')]
      .map((row) => ({
        name: row.querySelector('.stage-name')?.value.trim() || '',
        color: normalizeHex(row.querySelector('.stage-color-hex')?.value || ''),
        subCount: row.querySelectorAll('.template-subtask-row').length,
      }))
      .filter((s) => s.name);

    const preview = document.querySelector('#stage-preview');
    if (preview) {
      preview.innerHTML = stages.length
        ? stages.map((s, i) => `${i ? '<span class="muted">→</span>' : ''}<span class="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5">${s.color ? `<span class="h-2 w-2 rounded-full" style="background-color:${escapeHtml(s.color)}"></span>` : ''}Etapa ${i + 1}: ${escapeHtml(s.name)}${s.subCount ? ` <span class="muted">(${s.subCount})</span>` : ''}</span>`).join('')
        : '<span class="muted">Agregá etapas para ver el recorrido.</span>';
    }
  };

  const addStage = (stage = {}, focus = false) => {
    if (!stageList) return;
    stageList.insertAdjacentHTML('beforeend', stageBlock(stageList.children.length, stage));
    refreshStages();
    if (focus) stageList.lastElementChild?.querySelector('.stage-name')?.focus();
  };

  document.querySelector('#add-stage')?.addEventListener('click', () => addStage({}, true));

  stageList?.addEventListener('input', (event) => {
    const target = event.target;
    if (target.matches('.stage-color-native')) {
      const row = target.closest('.stage-row');
      const hex = normalizeHex(target.value);
      const hexInput = row?.querySelector('.stage-color-hex');
      const pal = row?.querySelector('.stage-color-palette');
      if (hexInput && hex) hexInput.value = hex;
      if (pal) pal.value = PALETTE_30.some((c) => c.hex === hex) ? hex : '';
    } else if (target.matches('.stage-color-hex')) {
      const row = target.closest('.stage-row');
      const hex = normalizeHex(target.value);
      const native = row?.querySelector('.stage-color-native');
      const pal = row?.querySelector('.stage-color-palette');
      if (native && hex) native.value = hex;
      if (pal) pal.value = PALETTE_30.some((c) => c.hex === hex) ? hex : '';
    } else if (target.matches('.template-subtask-color-native')) {
      const subRow = target.closest('.template-subtask-row');
      const hex = normalizeHex(target.value);
      const hexInput = subRow?.querySelector('.template-subtask-color-hex');
      if (hexInput && hex) hexInput.value = hex;
    } else if (target.matches('.template-subtask-color-hex')) {
      const subRow = target.closest('.template-subtask-row');
      const hex = normalizeHex(target.value);
      const native = subRow?.querySelector('.template-subtask-color-native');
      if (native && hex) native.value = hex;
    }
    refreshStages();
  });

  stageList?.addEventListener('change', (event) => {
    if (event.target.matches('.stage-color-palette')) {
      const row = event.target.closest('.stage-row');
      const hex = normalizeHex(event.target.value);
      const hexInput = row?.querySelector('.stage-color-hex');
      const native = row?.querySelector('.stage-color-native');
      if (hexInput) hexInput.value = hex || '';
      if (native && hex) native.value = hex;
    }
    refreshStages();
  });

  stageList?.addEventListener('click', (event) => {
    const subDelete = event.target.closest('.template-subtask-delete');
    if (subDelete) {
      subDelete.closest('.template-subtask-row')?.remove();
      refreshStages();
      return;
    }
    const addSubBtn = event.target.closest('.stage-add-subtask');
    if (addSubBtn) {
      const row = addSubBtn.closest('.stage-row');
      const subContainer = row?.querySelector('.stage-subtasks-list');
      if (subContainer) {
        subContainer.insertAdjacentHTML('beforeend', subtaskRowMarkup());
        subContainer.lastElementChild?.querySelector('.template-subtask-title')?.focus();
      }
      refreshStages();
      return;
    }
    const row = event.target.closest('.stage-row');
    if (!row) return;
    if (event.target.closest('.stage-delete')) row.remove();
    else if (event.target.closest('.stage-up') && row.previousElementSibling) stageList.insertBefore(row, row.previousElementSibling);
    else if (event.target.closest('.stage-down') && row.nextElementSibling) stageList.insertBefore(row.nextElementSibling, row);
    refreshStages();
  });

  document.querySelectorAll('.edit-template').forEach((button) => button.addEventListener('click', () => {
    const item = templates.find((template) => template.id === button.dataset.id);
    if (!item || !templateForm || !stageList) return;
    templateForm.dataset.editId = item.id;
    document.querySelector('#template-name').value = item.name || '';
    if (billingTypeSelect) billingTypeSelect.value = item.billing_type === 'hourly' ? 'hourly' : 'fixed';
    syncBillingFields();
    const fixedInput = document.querySelector('#template-fixed-amount');
    const hourlyInput = document.querySelector('#template-hourly-rate');
    const currencySelect = document.querySelector('#template-currency');
    const billableCheck = document.querySelector('#template-default-billable');
    const descInput = document.querySelector('#template-description');
    if (fixedInput) fixedInput.value = item.fixed_amount != null ? String(item.fixed_amount) : '';
    if (hourlyInput) hourlyInput.value = item.hourly_rate != null ? String(item.hourly_rate) : '';
    if (currencySelect) currencySelect.value = item.currency === 'USD' ? 'USD' : 'ARS';
    if (billableCheck) billableCheck.checked = item.default_billable !== false;
    if (descInput) descInput.value = item.description || '';

    stageList.innerHTML = '';
    normalizeTemplateStages(item.default_stages).forEach((stage) => addStage(stage));
    document.querySelector('#template-form-heading').textContent = 'Editar plantilla';
    document.querySelector('#template-save').textContent = 'Guardar cambios';
    document.querySelector('#template-reset')?.classList.remove('hidden');
    if (templateError) templateError.textContent = '';
    refreshStages();
    document.querySelector('#template-name').focus();
  }));

  const resetTemplate = () => {
    if (!templateForm || !stageList) return;
    templateForm.reset();
    delete templateForm.dataset.editId;
    if (billingTypeSelect) billingTypeSelect.value = 'fixed';
    syncBillingFields();
    const billableCheck = document.querySelector('#template-default-billable');
    if (billableCheck) billableCheck.checked = true;
    stageList.innerHTML = '';
    document.querySelector('#template-form-heading').textContent = 'Nueva plantilla';
    document.querySelector('#template-save').textContent = 'Guardar plantilla';
    document.querySelector('#template-reset')?.classList.add('hidden');
    if (templateError) templateError.textContent = '';
    refreshStages();
  };
  document.querySelector('#template-reset')?.addEventListener('click', resetTemplate);

  templateForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (templateError) templateError.textContent = '';
    const name = document.querySelector('#template-name')?.value.trim() || '';
    const billing_type = billingTypeSelect?.value === 'hourly' ? 'hourly' : 'fixed';
    const fixedRaw = document.querySelector('#template-fixed-amount')?.value;
    const hourlyRaw = document.querySelector('#template-hourly-rate')?.value;
    const currency = document.querySelector('#template-currency')?.value === 'USD' ? 'USD' : 'ARS';
    const default_billable = Boolean(document.querySelector('#template-default-billable')?.checked);
    const description = document.querySelector('#template-description')?.value.trim() || null;

    const default_stages = [...(stageList?.querySelectorAll('.stage-row') || [])]
      .map((row) => ({
        name: row.querySelector('.stage-name')?.value.trim() || '',
        status: row.querySelector('.stage-status')?.value || 'todo',
        color_hex: normalizeHex(row.querySelector('.stage-color-hex')?.value || ''),
        subtasks: [...row.querySelectorAll('.template-subtask-row')]
          .map((subRow) => ({
            title: subRow.querySelector('.template-subtask-title')?.value.trim() || '',
            color_hex: normalizeHex(subRow.querySelector('.template-subtask-color-hex')?.value || ''),
          }))
          .filter((sub) => sub.title),
      }))
      .filter((stage) => stage.name);

    if (!name) {
      if (templateError) templateError.textContent = 'Ingresá un nombre para la plantilla.';
      document.querySelector('#template-name')?.focus();
      return;
    }
    if (!default_stages.length) {
      if (templateError) templateError.textContent = 'Agregá al menos una etapa a la plantilla.';
      return;
    }

    const payload = {
      name,
      billing_type,
      fixed_amount: billing_type === 'fixed' && fixedRaw !== '' ? Number(fixedRaw) : null,
      hourly_rate: billing_type === 'hourly' && hourlyRaw !== '' ? Number(hourlyRaw) : null,
      currency,
      default_billable,
      description,
      default_stages,
    };

    const submitBtn = document.querySelector('#template-save');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const id = templateForm.dataset.editId;
      if (id) await onUpdateTemplate(id, payload);
      else await onCreateTemplate(payload);
      resetTemplate();
    } catch (error) {
      if (templateError) templateError.textContent = localizeError(error, 'No se pudo guardar la plantilla.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  document.querySelectorAll('.delete-template').forEach((button) => button.addEventListener('click', () => onDeleteTemplate(button.dataset.id)));

  // KPIs
  const metricInput = document.querySelector('#kpi-metric');
  const nameInput = document.querySelector('#kpi-name');
  const metricButtons = [...document.querySelectorAll('.metric-option')];
  const filtersFromForm = () => Object.fromEntries([...document.querySelectorAll('.kpi-filter')].map((select) => [select.name, select.value]));
  const updateKpiPreview = () => {
    if (!metricInput || !nameInput) return;
    const key = metricInput.value;
    const title = nameInput.value.trim() || (key ? humanMetric(key) : 'Tu indicador');
    const filters = filtersFromForm();
    const previewName = document.querySelector('#kpi-preview-name');
    const previewValue = document.querySelector('#kpi-preview-value');
    const previewFilters = document.querySelector('#kpi-preview-filters');
    if (previewName) previewName.textContent = title;
    if (previewValue) previewValue.textContent = key ? calculateMetric(key, filters, safeData, exchangeRate) : '—';
    const filterText = filtersLabel(filters, safeData);
    if (previewFilters) previewFilters.textContent = filterText || 'Elegí una métrica para empezar';
    metricButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.metric === key)));
  };
  metricButtons.forEach((button) => button.addEventListener('click', () => {
    const changed = metricInput.value !== button.dataset.metric;
    metricInput.value = button.dataset.metric;
    if (changed || !nameInput.value.trim()) nameInput.value = humanMetric(button.dataset.metric);
    updateKpiPreview();
  }));
  document.querySelectorAll('.kpi-filter').forEach((select) => select.addEventListener('change', updateKpiPreview));
  nameInput?.addEventListener('input', updateKpiPreview);
  document.querySelector('#kpi-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const metric_key = metricInput?.value;
    const name = nameInput?.value.trim();
    if (!metric_key || !name) return;
    const filters = filtersFromForm();
    await onCreateKpi({ name, metric_key, filters_json: { ...filters, client_id: filters.client_id || null, project_id: filters.project_id || null, user_id: filters.user_id || null } });
  });
  document.querySelectorAll('.delete-kpi').forEach((button) => button.addEventListener('click', () => onDeleteKpi(button.dataset.id)));
  document.querySelectorAll('.kpi-active').forEach((input) => input.addEventListener('change', () => onToggleKpi(input.dataset.id, input.checked)));
  if (isAdminView) document.querySelector('#audit-filter-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onAuditFilter({ table_name: form.get('table_name'), action: form.get('action') });
  });
  refreshStages();
  updateKpiPreview();
}
