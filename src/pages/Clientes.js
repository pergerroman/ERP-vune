import { localizeError } from '../utils/errors.js';
import { escapeHtml, formatDate } from '../utils/html.js';

const hoursForClient = (clientId, projects, entries) => entries.filter((entry) => projects.some((project) => project.id === entry.project_id && (project.client_id ?? project.clientId) === clientId)).reduce((sum, entry) => {
  const end = entry.ended_at ? new Date(entry.ended_at) : new Date();
  return sum + Math.max(0, (end - new Date(entry.started_at)) / 3600000);
}, 0);
const activeProjects = (clientId, projects) => projects.filter((project) => (project.client_id ?? project.clientId) === clientId && (project.status ?? 'active') === 'active');
const openTasksForClient = (clientId, projects, tasks) => tasks.filter((task) => projects.some((project) => project.id === task.project_id && (project.client_id ?? project.clientId) === clientId) && !['done', 'completed'].includes(task.status) && !task.done).length;

function renderClientRow(client, { projects, tasks, timeEntries }) {
  const projectList = activeProjects(client.id, projects);
  const hours = hoursForClient(client.id, projects, timeEntries);
  const search = `${client.name} ${client.abbreviation} ${client.industry || ''} ${client.tax_id_cuit || ''}`.toLocaleLowerCase();
  const status = client.is_active === false ? ['Inactivo', 'status-danger'] : ['Activo', 'status-ok'];
  return `<tr class="client-row border-t border-[var(--border-default)]" data-client-row data-search="${escapeHtml(search)}" data-industry="${escapeHtml(client.industry || '')}">
    <td class="px-5 py-4"><div class="flex items-center gap-3"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--surface-subtle)] text-[10px] font-semibold">${escapeHtml(client.abbreviation || 'CL')}</span><span><strong class="block text-[13px] font-medium">${escapeHtml(client.name)}</strong><small class="block text-[10px] tabular-nums muted">${escapeHtml(client.client_code || '')} · CUIT ${escapeHtml(client.tax_id_cuit || '—')}</small></span></div></td>
    <td class="px-4 py-4 text-[12px]">${escapeHtml(client.industry || '—')}</td>
    <td class="px-4 py-4 text-[12px] tabular-nums">${projectList.length} ${projectList.length === 1 ? 'proyecto' : 'proyectos'}</td>
    <td class="px-4 py-4 text-[12px] tabular-nums">${openTasksForClient(client.id, projects, tasks)} ${openTasksForClient(client.id, projects, tasks) === 1 ? 'tarea' : 'tareas'}</td>
    <td class="px-4 py-4 text-[12px] tabular-nums">${hours.toFixed(1)} hs</td>
    <td class="px-4 py-4"><span class="${status[1]} rounded-full px-2.5 py-1 text-[10px]">${status[0]}</span></td>
    <td class="px-4 py-4"><div class="flex gap-2"><button class="client-detail-button rounded-full border border-[var(--border-default)] px-3 py-1.5 text-[11px]" data-client-id="${escapeHtml(client.id)}" type="button">Ver ficha</button><button class="client-edit-button rounded-full border border-[var(--border-default)] px-3 py-1.5 text-[11px]" data-client-id="${escapeHtml(client.id)}" type="button">Editar</button></div></td>
  </tr>`;
}

function renderProspectRow(prospect) {
  const displayName = prospect.company_name || prospect.contact_name;
  const converted = Boolean(prospect.converted_client_id);
  const search = `${displayName} ${prospect.contact_name} ${prospect.email || ''} ${prospect.phone || ''}`.toLocaleLowerCase();
  return `<tr class="prospect-row border-t border-[var(--border-default)]" data-prospect-row data-search="${escapeHtml(search)}"><td class="px-5 py-4"><strong class="block text-[13px]">${escapeHtml(displayName)}</strong><small class="text-[10px] muted">${escapeHtml(prospect.contact_name)}</small></td><td class="px-4 py-4 text-[12px]">${escapeHtml(prospect.email || '—')}</td><td class="px-4 py-4 text-[12px]">${escapeHtml(prospect.phone || '—')}</td><td class="px-4 py-4 text-[11px] muted">${formatDate(prospect.created_at)}</td><td class="px-4 py-4">${converted ? '<span class="status-ok rounded-full px-2.5 py-1 text-[10px]">Convertido</span>' : `<button class="convert-prospect-button rounded-full border border-[var(--border-default)] px-3 py-1.5 text-[11px]" type="button" data-prospect-id="${escapeHtml(prospect.id)}">Convertir a cliente</button>`}</td></tr>`;
}

function renderClientFormDialog() {
  return `<dialog id="client-dialog" class="manual-dialog w-[min(540px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]"><form id="client-form" class="space-y-5 p-6 sm:p-8"><div class="flex items-start justify-between"><div><p class="text-[11px] muted">Relaciones del estudio</p><h2 id="client-form-title" class="page-title mt-1 text-[28px]">Nuevo cliente</h2></div><button class="close-client-dialog grid h-8 w-8 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button></div>
    <label class="block text-[13px]">Nombre del cliente *<input name="name" class="form-control mt-1.5 block w-full" maxlength="140" required /></label><div class="grid gap-4 sm:grid-cols-2"><label class="block text-[13px]">Abreviatura *<input name="abbreviation" class="form-control mt-1.5 block w-full uppercase" maxlength="8" required /></label><label class="block text-[13px]">CUIT<input name="tax_id_cuit" class="form-control mt-1.5 block w-full" inputmode="numeric" /></label></div><label class="block text-[13px]">Rubro<input name="industry" class="form-control mt-1.5 block w-full" maxlength="80" placeholder="Editorial, arquitectura…" /></label>
    <p id="client-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p><div class="flex justify-end gap-3"><button class="close-client-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button><button id="save-client" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] text-[var(--action-primary-fg)]" type="submit">Guardar cliente</button></div></form></dialog>`;
}

function renderProspectDialog() {
  return `<dialog id="prospect-dialog" class="manual-dialog w-[min(560px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]"><form id="prospect-form" class="space-y-5 p-6 sm:p-8"><div class="flex items-start justify-between"><div><p class="text-[11px] muted">Seguimiento comercial</p><h2 class="page-title mt-1 text-[28px]">Nuevo cliente rápido</h2></div><button class="close-prospect-dialog grid h-8 w-8 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button></div>
    <label class="block text-[13px]">Nombre del contacto *<input name="contact_name" class="form-control mt-1.5 block w-full" required /></label><label class="block text-[13px]">Empresa<input name="company_name" class="form-control mt-1.5 block w-full" /></label><div class="grid gap-4 sm:grid-cols-2"><label class="block text-[13px]">Correo<input name="email" type="email" class="form-control mt-1.5 block w-full" /></label><label class="block text-[13px]">Teléfono<input name="phone" class="form-control mt-1.5 block w-full" /></label></div><label class="block text-[13px]">Notas<textarea name="notes" class="form-control mt-1.5 block w-full" rows="3"></textarea></label>
    <p id="prospect-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p><div class="flex justify-end gap-3"><button class="close-prospect-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button><button class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] text-[var(--action-primary-fg)]" type="submit">Guardar contacto</button></div></form></dialog>`;
}

function renderConvertDialog() {
  return `<dialog id="convert-dialog" class="manual-dialog w-[min(520px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]"><form id="convert-form" class="space-y-5 p-6 sm:p-8"><div class="flex items-start justify-between"><div><p class="text-[11px] muted">Prospecto</p><h2 class="page-title mt-1 text-[28px]">Convertir a cliente</h2><p id="convert-prospect-name" class="mt-1 text-[12px] muted"></p></div><button class="close-convert-dialog grid h-8 w-8 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button></div><label class="block text-[13px]">Abreviatura *<input name="abbreviation" class="form-control mt-1.5 block w-full uppercase" maxlength="8" required /></label><label class="block text-[13px]">CUIT<input name="tax_id_cuit" class="form-control mt-1.5 block w-full" /></label><label class="block text-[13px]">Rubro<input name="industry" class="form-control mt-1.5 block w-full" /></label><p id="convert-form-error" class="min-h-5 text-[12px] text-[var(--status-danger-fg)]" role="alert"></p><div class="flex justify-end gap-3"><button class="close-convert-dialog rounded-full border border-[var(--border-default)] px-4 py-2 text-[13px]" type="button">Cancelar</button><button class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2 text-[13px] text-[var(--action-primary-fg)]" type="submit">Crear cliente</button></div></form></dialog>`;
}

function renderDetailDialog() {
  return `<dialog id="client-detail-dialog" class="manual-dialog w-[min(680px,calc(100vw-32px))] rounded-2xl border border-[var(--border-default)] bg-white p-0 text-[var(--text-primary)]"><section class="p-6 sm:p-8"><div class="flex items-start justify-between"><div><p class="text-[11px] muted">Ficha del cliente</p><h2 id="client-detail-title" class="page-title mt-1 text-[28px]"></h2></div><button class="close-client-detail grid h-8 w-8 place-items-center rounded-full hover:bg-[var(--surface-hover)]" type="button" aria-label="Cerrar">×</button></div><div id="client-detail-content" class="mt-5"></div></section></dialog>`;
}

export function renderClientes({ clients = [], projects = [], tasks = [], timeEntries = [], prospects = [], showProspects = false } = {}) {
  const activeClients = clients.filter((client) => client.is_active !== false);
  const totalHours = clients.reduce((sum, client) => sum + hoursForClient(client.id, projects, timeEntries), 0);
  const projectCount = projects.filter((project) => project.status !== 'archived').length;
  const filterIndustries = [...new Set(activeClients.map((client) => client.industry).filter(Boolean))].sort();
  const content = showProspects
    ? `<div class="overflow-x-auto"><table class="w-full min-w-[820px] border-collapse text-left"><thead class="bg-[var(--table-head)]"><tr class="text-[10px] uppercase tracking-wide muted"><th class="px-5 py-3">Prospecto / contacto</th><th class="px-4 py-3">Correo</th><th class="px-4 py-3">Teléfono</th><th class="px-4 py-3">Alta</th><th class="px-4 py-3"></th></tr></thead><tbody>${prospects.map(renderProspectRow).join('') || '<tr><td colspan="5" class="px-5 py-14 text-center text-[13px] muted">Todavía no hay prospectos cargados.</td></tr>'}</tbody></table></div>`
    : `<div class="overflow-x-auto"><table class="w-full min-w-[1100px] border-collapse text-left"><thead class="bg-[var(--table-head)]"><tr class="text-[10px] uppercase tracking-wide muted"><th class="px-5 py-3">Cliente</th><th class="px-4 py-3">Rubro</th><th class="px-4 py-3">Proyectos activos</th><th class="px-4 py-3">Tareas abiertas</th><th class="px-4 py-3">Tiempo total</th><th class="px-4 py-3">Estado</th><th class="px-4 py-3"></th></tr></thead><tbody>${activeClients.map((client) => renderClientRow(client, { projects, tasks, timeEntries })).join('') || '<tr><td colspan="7" class="px-5 py-14 text-center text-[13px] muted">Todavía no hay clientes cargados.</td></tr>'}</tbody></table></div>`;
  const totalAccounts = activeClients.length + prospects.filter((prospect) => !prospect.converted_client_id).length;
  return `<header class="flex flex-wrap items-end justify-between gap-4"><div><p class="mb-1 text-[11px] muted">Relaciones del estudio</p><h1 class="page-title text-[36px] leading-tight">Clientes</h1></div><button id="open-client-create" class="rounded-full bg-[var(--action-primary-bg)] px-5 py-2.5 text-[13px] font-medium text-[var(--action-primary-fg)]">${showProspects ? '+ Nuevo cliente rápido' : '+ Nuevo cliente'}</button></header>
    <section class="grid gap-4 md:grid-cols-3" aria-label="Indicadores de clientes"><article class="panel"><span class="text-[12px] muted">Cuentas activas + prospectos</span><p class="mt-2 text-[24px] tabular-nums">${totalAccounts}</p></article><article class="panel"><span class="text-[12px] muted">Horas acumuladas</span><p class="mt-2 text-[24px] tabular-nums">${totalHours.toFixed(1)} hs</p></article><article class="panel"><span class="text-[12px] muted">Proyectos asociados</span><p class="mt-2 text-[24px] tabular-nums">${projectCount}</p></article></section>
    <section class="panel !p-0 overflow-hidden" aria-label="Cuentas de clientes"><div class="space-y-4 px-5 py-4"><div class="flex flex-wrap items-center justify-between gap-3"><div class="flex items-center gap-4"><button id="active-clients-tab" class="text-[13px] ${!showProspects ? 'font-semibold' : 'muted'}" type="button">Clientes activos</button><button id="prospects-tab" class="text-[13px] ${showProspects ? 'font-semibold' : 'muted'}" type="button">Prospectos (Clientes rápidos)</button></div><span class="text-[11px] muted">${showProspects ? prospects.length : activeClients.length} registros</span></div><div class="grid gap-2 sm:grid-cols-3"><input id="client-search" class="form-control sm:col-span-2" type="search" placeholder="Buscar nombre, rubro o CUIT" aria-label="Buscar clientes"/>${showProspects ? '' : `<select id="client-industry-filter" class="form-control" aria-label="Filtrar por rubro"><option value="all">Todos los rubros</option>${filterIndustries.map((industry) => `<option value="${escapeHtml(industry)}">${escapeHtml(industry)}</option>`).join('')}</select>`}</div></div><div id="client-list-content">${content}</div></section>
    ${renderClientFormDialog()}${renderProspectDialog()}${renderConvertDialog()}${renderDetailDialog()}`;
}

function fillClientForm(form, client) {
  form.dataset.clientId = client?.id ?? '';
  form.elements.name.value = client?.name ?? '';
  form.elements.abbreviation.value = client?.abbreviation ?? '';
  form.elements.tax_id_cuit.value = client?.tax_id_cuit ?? '';
  form.elements.industry.value = client?.industry ?? '';
  document.querySelector('#client-form-title').textContent = client ? 'Editar cliente' : 'Nuevo cliente';
  document.querySelector('#save-client').textContent = client ? 'Guardar cambios' : 'Guardar cliente';
}

export function bindClientes({ clients = [], projects = [], tasks = [], timeEntries = [], prospects = [], showProspects = false, onProspectsToggle, onCreateClient, onCreateProspect, onConvertProspect, onUpdateClient = onCreateClient } = {}) {
  const clientDialog = document.querySelector('#client-dialog'); const prospectDialog = document.querySelector('#prospect-dialog');
  const convertDialog = document.querySelector('#convert-dialog'); const detailDialog = document.querySelector('#client-detail-dialog');
  document.querySelector('#open-client-create').addEventListener('click', () => {
    if (showProspects) { document.querySelector('#prospect-form').reset(); prospectDialog.showModal(); }
    else { fillClientForm(document.querySelector('#client-form'), null); clientDialog.showModal(); }
  });
  document.querySelectorAll('.close-client-dialog').forEach((button) => button.addEventListener('click', () => clientDialog.close()));
  document.querySelectorAll('.close-prospect-dialog').forEach((button) => button.addEventListener('click', () => prospectDialog.close()));
  document.querySelectorAll('.close-convert-dialog').forEach((button) => button.addEventListener('click', () => convertDialog.close()));
  document.querySelectorAll('.close-client-detail').forEach((button) => button.addEventListener('click', () => detailDialog.close()));
  for (const button of [document.querySelector('#active-clients-tab'), document.querySelector('#prospects-tab')]) button.addEventListener('click', () => onProspectsToggle(button.id === 'prospects-tab'));
  const filterRows = () => {
    const query = document.querySelector('#client-search').value.trim().toLocaleLowerCase();
    const industry = document.querySelector('#client-industry-filter')?.value ?? 'all';
    document.querySelectorAll('[data-client-row], [data-prospect-row]').forEach((row) => {
      row.classList.toggle('hidden', Boolean(query && !row.dataset.search.includes(query)) || (row.dataset.industry !== undefined && industry !== 'all' && row.dataset.industry !== industry));
    });
  };
  document.querySelector('#client-search').addEventListener('input', filterRows);
  document.querySelector('#client-industry-filter')?.addEventListener('change', filterRows);

  const clientForm = document.querySelector('#client-form');
  clientForm.elements.name.addEventListener('input', () => {
    if (!clientForm.elements.abbreviation.dataset.edited) clientForm.elements.abbreviation.value = clientForm.elements.name.value.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
  });
  clientForm.elements.abbreviation.addEventListener('input', () => { clientForm.elements.abbreviation.dataset.edited = 'true'; });
  clientForm.addEventListener('submit', async (event) => {
    event.preventDefault(); const values = new FormData(clientForm); const button = clientForm.querySelector('[type="submit"]'); const error = document.querySelector('#client-form-error');
    const input = { name: values.get('name').trim(), abbreviation: values.get('abbreviation').trim(), tax_id_cuit: values.get('tax_id_cuit').trim(), industry: values.get('industry').trim() };
    button.disabled = true; error.textContent = '';
    try { if (clientForm.dataset.clientId) await onUpdateClient(clientForm.dataset.clientId, input); else await onCreateClient(input); clientForm.reset(); clientDialog.close(); }
    catch (reason) { error.textContent = localizeError(reason, 'No se pudo guardar el cliente.'); }
    finally { button.disabled = false; }
  });
  const prospectForm = document.querySelector('#prospect-form');
  prospectForm.addEventListener('submit', async (event) => {
    event.preventDefault(); const values = new FormData(prospectForm); const button = prospectForm.querySelector('[type="submit"]'); const error = document.querySelector('#prospect-form-error');
    const input = { contact_name: values.get('contact_name').trim(), company_name: values.get('company_name').trim(), email: values.get('email').trim(), phone: values.get('phone').trim(), notes: values.get('notes').trim() };
    button.disabled = true; error.textContent = '';
    try { await onCreateProspect(input); prospectForm.reset(); prospectDialog.close(); }
    catch (reason) { error.textContent = localizeError(reason, 'No se pudo guardar el contacto.'); }
    finally { button.disabled = false; }
  });
  document.querySelectorAll('.client-edit-button').forEach((button) => button.addEventListener('click', () => {
    const client = clients.find((item) => item.id === button.dataset.clientId); if (!client) return;
    fillClientForm(clientForm, client); clientDialog.showModal();
  }));
  document.querySelectorAll('.client-detail-button').forEach((button) => button.addEventListener('click', () => {
    const client = clients.find((item) => item.id === button.dataset.clientId); if (!client) return;
    const clientProjects = projects.filter((project) => (project.client_id ?? project.clientId) === client.id);
    document.querySelector('#client-detail-title').textContent = client.name;
    document.querySelector('#client-detail-content').innerHTML = `<p class="mb-4 text-[12px] muted">${escapeHtml(client.industry || 'Rubro sin especificar')} · CUIT ${escapeHtml(client.tax_id_cuit || '—')}</p><ul class="divide-y divide-[var(--border-default)]">${clientProjects.map((project) => `<li class="flex items-center justify-between py-3"><span><strong class="block text-[13px]">${escapeHtml(project.name ?? project.title)}</strong><small class="muted">${escapeHtml(project.billing_type === 'fixed' ? `Fijo · ${project.fixed_amount ?? 0}` : `Por hora · ${project.hourly_rate ?? 0}`)}</small></span><span class="tabular-nums text-[12px]">${openTasksForClient(client.id, projects, tasks, project.id)} tareas abiertas</span></li>`).join('') || '<li class="py-3 text-[12px] muted">Sin proyectos asociados.</li>'}</ul>`;
    detailDialog.showModal();
  }));
  document.querySelectorAll('.convert-prospect-button').forEach((button) => button.addEventListener('click', (event) => {
    event.preventDefault();
    const prospect = prospects.find((item) => item.id === button.dataset.prospectId); if (!prospect) return;
    const form = document.querySelector('#convert-form'); form.dataset.prospectId = prospect.id;
    document.querySelector('#convert-prospect-name').textContent = prospect.company_name || prospect.contact_name;
    form.elements.abbreviation.value = (prospect.company_name || prospect.contact_name).split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
    form.elements.tax_id_cuit.value = ''; form.elements.industry.value = '';
    convertDialog.showModal();
  }));
  const convertForm = document.querySelector('#convert-form');
  convertForm.addEventListener('submit', async (event) => {
    event.preventDefault(); const values = new FormData(convertForm); const button = convertForm.querySelector('[type="submit"]'); const error = document.querySelector('#convert-form-error');
    button.disabled = true; error.textContent = '';
    try { await onConvertProspect(convertForm.dataset.prospectId, { abbreviation: values.get('abbreviation').trim(), tax_id_cuit: values.get('tax_id_cuit').trim(), industry: values.get('industry').trim() }); convertForm.reset(); convertDialog.close(); }
    catch (reason) { error.textContent = localizeError(reason, 'No se pudo convertir el prospecto.'); }
    finally { button.disabled = false; }
  });
}
