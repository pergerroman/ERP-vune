import { requireSupabase } from '../lib/supabase.js';

export async function listProjects({ clientId = null } = {}) {
  const supabase = requireSupabase();
  let query = supabase.from('projects')
    .select('id, project_code, client_id, quote_id, name, abbreviation, billing_type, hourly_rate, fixed_amount, currency, time_limit_hours, status, created_at, client:clients(id, client_code, name, abbreviation), tasks(id, task_code, name, status, is_billable, tag, due_date, assignee_id)')
    .order('created_at', { ascending: false });
  if (clientId) query = query.eq('client_id', clientId);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function createProject(input) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('projects').insert({
    client_id: input.client_id,
    name: input.name.trim(),
    abbreviation: input.abbreviation.trim().toUpperCase(),
    billing_type: input.billing_type,
    hourly_rate: input.billing_type === 'hourly' ? input.hourly_rate : null,
    fixed_amount: input.billing_type === 'fixed' ? input.fixed_amount : null,
    time_limit_hours: input.time_limit_hours || null,
    currency: input.currency || 'ARS',
  }).select('id, project_code, client_id, name, abbreviation, billing_type, hourly_rate, fixed_amount, currency, time_limit_hours, status, created_at').single();
  if (error) throw error;
  return data;
}

export async function updateProject(id, changes) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('projects').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteProject(id) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw error;
}

export async function listProjectStages(projectId) {
  const supabase = requireSupabase();
  let query = supabase.from('project_stages').select('*').order('position');
  if (projectId) query = query.eq('project_id', projectId);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function createProjectStage(input) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('project_stages').insert(input).select().single();
  if (error) throw error;
  return data;
}

export async function updateProjectStage(id, changes) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('project_stages').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteProjectStage(id) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('project_stages').delete().eq('id', id);
  if (error) throw error;
}

export async function listProjectTemplates() {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('project_templates').select('*').order('name');
  if (error) throw error;
  return data ?? [];
}

export async function createProjectTemplate(input) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('project_templates').insert(input).select().single();
  if (error) throw error;
  return data;
}

export async function updateProjectTemplate(id, changes) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('project_templates').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteProjectTemplate(id) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('project_templates').delete().eq('id', id);
  if (error) throw error;
}

export async function createUserKpi(input) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('user_kpis').insert(input).select().single();
  if (error) throw error;
  return data;
}

export async function listUserKpis() {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('user_kpis').select('*').order('name');
  if (error) throw error;
  return data ?? [];
}

export async function updateUserKpi(id, changes) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('user_kpis').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteUserKpi(id) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('user_kpis').delete().eq('id', id);
  if (error) throw error;
}

export async function listHistoricalHourlyRates(clientId) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('projects')
    .select('id, name, hourly_rate, created_at')
    .eq('client_id', clientId)
    .eq('billing_type', 'hourly')
    .not('hourly_rate', 'is', null)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function getHourlyRateSuggestions(clientId) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('get_client_hourly_rate_suggestions', { p_client_id: clientId });
  if (error) throw error;
  return data ?? [];
}

export async function getProjectProfitability(projectId) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('get_project_profitability', { p_project_id: projectId });
  if (error) throw error;
  return data?.[0] ?? null;
}
