import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';
import { projects as demoProjects } from '../data/mock-data.js';
import { recordAuditEvent } from './auditLogs.js';

const demoTemplates = [];
const demoKpis = [];

export async function listProjects({ clientId = null } = {}) {
  if (!isSupabaseConfigured()) return demoProjects.filter((project) => !clientId || (project.clientId ?? project.client_id) === clientId);
  let query = supabase.from('projects')
    .select('id, project_code, client_id, quote_id, name, abbreviation, billing_type, hourly_rate, fixed_amount, currency, time_limit_hours, status, created_at, client:clients(id, client_code, name, abbreviation), tasks(id, task_code, name, status, is_billable, tag, due_date, assignee_id)')
    .order('created_at', { ascending: false });
  if (clientId) query = query.eq('client_id', clientId);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function createProject(input) {
  if (!isSupabaseConfigured()) {
    const nextNum = demoProjects.reduce((max, item) => Math.max(max, Number(String(item.project_code || '').replace(/\D/g, '')) || 0), 0) + 1;
    const project = { id: crypto.randomUUID(), project_code: `PRY-${String(nextNum).padStart(4, '0')}`, ...input, clientId: input.client_id, title: input.name, client: '', progress: 0 };
    demoProjects.unshift(project);
    return project;
  }
  const { data, error } = await supabase.from('projects').insert({
    client_id: input.client_id, name: input.name.trim(), abbreviation: input.abbreviation.trim().toUpperCase(),
    billing_type: input.billing_type, hourly_rate: input.billing_type === 'hourly' ? input.hourly_rate : null,
    fixed_amount: input.billing_type === 'fixed' ? input.fixed_amount : null,
    time_limit_hours: input.time_limit_hours || null, currency: input.currency || 'ARS',
  }).select('id, project_code, client_id, name, abbreviation, billing_type, hourly_rate, fixed_amount, currency, time_limit_hours, status, created_at').single();
  if (error) throw error;
  return data;
}

export async function updateProject(id, changes) {
  if (!isSupabaseConfigured()) { const item = demoProjects.find((project) => project.id === id); if (item) Object.assign(item, changes); return item ?? null; }
  const { data, error } = await supabase.from('projects').update(changes).eq('id', id).select().single();
  if (error) throw error; return data;
}
export async function deleteProject(id) {
  if (!isSupabaseConfigured()) { const index = demoProjects.findIndex((item) => item.id === id); if (index >= 0) demoProjects.splice(index, 1); return; }
  const { error } = await supabase.from('projects').delete().eq('id', id); if (error) throw error;
}
export async function listProjectStages(projectId) {
  if (!isSupabaseConfigured()) return [];
  let query = supabase.from('project_stages').select('*').order('position');
  if (projectId) query = query.eq('project_id', projectId);
  const { data, error } = await query; if (error) throw error; return data ?? [];
}
export async function createProjectStage(input) {
  if (!isSupabaseConfigured()) return { id: crypto.randomUUID(), ...input };
  const { data, error } = await supabase.from('project_stages').insert(input).select().single(); if (error) throw error; return data;
}
export async function updateProjectStage(id, changes) {
  if (!isSupabaseConfigured()) return { id, ...changes };
  const { data, error } = await supabase.from('project_stages').update(changes).eq('id', id).select().single(); if (error) throw error; return data;
}
export async function deleteProjectStage(id) {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase.from('project_stages').delete().eq('id', id); if (error) throw error;
}
export async function listProjectTemplates() {
  if (!isSupabaseConfigured()) return [...demoTemplates];
  const { data, error } = await supabase.from('project_templates').select('*').order('name'); if (error) throw error; return data ?? [];
}
export async function createProjectTemplate(input) {
  if (!isSupabaseConfigured()) { const item = { id: crypto.randomUUID(), ...input }; demoTemplates.push(item); recordAuditEvent({ table_name: 'project_templates', record_id: item.id, action: 'INSERT', changed_fields: Object.keys(item) }); return item; }
  const { data, error } = await supabase.from('project_templates').insert(input).select().single(); if (error) throw error; return data;
}
export async function updateProjectTemplate(id, changes) {
  if (!isSupabaseConfigured()) { const item = demoTemplates.find((row) => row.id === id); if (!item) return null; const old_data = { ...item }; Object.assign(item, changes); recordAuditEvent({ table_name: 'project_templates', record_id: id, action: 'UPDATE', old_data, new_data: item, changed_fields: Object.keys(changes) }); return item; }
  const { data, error } = await supabase.from('project_templates').update(changes).eq('id', id).select().single(); if (error) throw error; return data;
}
export async function deleteProjectTemplate(id) {
  if (!isSupabaseConfigured()) { const index = demoTemplates.findIndex((item) => item.id === id); if (index >= 0) { const [item] = demoTemplates.splice(index, 1); recordAuditEvent({ table_name: 'project_templates', record_id: id, action: 'DELETE', old_data: item, changed_fields: Object.keys(item) }); } return; }
  const { error } = await supabase.from('project_templates').delete().eq('id', id); if (error) throw error;
}

export async function createUserKpi(input) {
  if (!isSupabaseConfigured()) { const item = { id: crypto.randomUUID(), ...input }; demoKpis.push(item); recordAuditEvent({ table_name: 'user_kpis', record_id: item.id, action: 'INSERT', changed_fields: Object.keys(item) }); return item; }
  const { data, error } = await supabase.from('user_kpis').insert(input).select().single(); if (error) throw error; return data;
}
export async function listUserKpis() {
  if (!isSupabaseConfigured()) return [...demoKpis];
  const { data, error } = await supabase.from('user_kpis').select('*').order('name'); if (error) throw error; return data ?? [];
}
export async function updateUserKpi(id, changes) {
  if (!isSupabaseConfigured()) { const item = demoKpis.find((row) => row.id === id); if (!item) return null; const old_data = { ...item }; Object.assign(item, changes); recordAuditEvent({ table_name: 'user_kpis', record_id: id, action: 'UPDATE', old_data, new_data: item, changed_fields: Object.keys(changes) }); return item; }
  const { data, error } = await supabase.from('user_kpis').update(changes).eq('id', id).select().single(); if (error) throw error; return data;
}
export async function deleteUserKpi(id) {
  if (!isSupabaseConfigured()) { const index = demoKpis.findIndex((item) => item.id === id); if (index >= 0) { const [item] = demoKpis.splice(index, 1); recordAuditEvent({ table_name: 'user_kpis', record_id: id, action: 'DELETE', old_data: item, changed_fields: Object.keys(item) }); } return; }
  const { error } = await supabase.from('user_kpis').delete().eq('id', id); if (error) throw error;
}
export async function listHistoricalHourlyRates(clientId) {
  if (!isSupabaseConfigured()) return demoProjects.filter((p) => (p.clientId ?? p.client_id) === clientId && p.billing_type === 'hourly' && p.hourly_rate).map((p) => ({ id: p.id, name: p.title ?? p.name, hourly_rate: p.hourly_rate, currency: p.currency || 'ARS', created_at: p.created_at }));
  const { data, error } = await supabase.from('projects').select('id, name, hourly_rate, created_at').eq('client_id', clientId).eq('billing_type', 'hourly').not('hourly_rate', 'is', null).order('created_at', { ascending: false });
  if (error) throw error; return data ?? [];
}

export async function getHourlyRateSuggestions(clientId) {
  if (!isSupabaseConfigured()) return listHistoricalHourlyRates(clientId);
  const { data, error } = await supabase.rpc('get_client_hourly_rate_suggestions', { p_client_id: clientId });
  if (error) throw error;
  return data ?? [];
}

export async function getProjectProfitability(projectId) {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase.rpc('get_project_profitability', { p_project_id: projectId });
  if (error) throw error;
  return data?.[0] ?? null;
}
