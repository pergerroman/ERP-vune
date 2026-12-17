import { requireSupabase } from '../lib/supabase.js';
import { tasks as runtimeTasks } from '../data/mock-data.js';

const ENTRY_COLUMNS = 'id, task_id, project_id, user_id, description, tag, started_at, ended_at, is_billable, created_at';

export async function listTimeEntries({ from = null, to = null, includeDeletedProjects = false } = {}) {
  const supabase = requireSupabase();
  let query = supabase.from('time_entries')
    .select(`${ENTRY_COLUMNS}, task:tasks(id, name, tag, parent_task_id, is_stage, color_hex), project:projects!inner(id, name, abbreviation, client_id, billing_type, hourly_rate, fixed_amount, currency, usage_factor, default_billable, color_hex, deleted_at, client:clients(id, name, abbreviation, owner_id, color_hex)), profile:profiles(id, full_name, avatar_initials)`)
    .order('started_at', { ascending: false });
  if (!includeDeletedProjects) query = query.is('project.deleted_at', null);
  if (from) query = query.gte('started_at', from);
  if (to) query = query.lt('started_at', to);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function getActiveTimeEntry(userId = null) {
  const supabase = requireSupabase();
  let query = supabase.from('time_entries').select(ENTRY_COLUMNS).is('ended_at', null).order('started_at', { ascending: false }).limit(1);
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ?? null;
}

export async function startTimeEntry(input) {
  const supabase = requireSupabase();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData?.user) throw authError || new Error('Tu sesión venció. Volvé a iniciar sesión.');
  const active = await getActiveTimeEntry(authData.user.id);
  if (active) await stopTimeEntry(active.id);
  const { data, error } = await supabase.from('time_entries').insert({
    task_id: input.task_id || null,
    project_id: input.project_id,
    user_id: authData.user.id,
    description: input.description?.trim() || null,
    tag: input.tag?.trim() || null,
    is_billable: Boolean(input.is_billable),
  }).select(ENTRY_COLUMNS).single();
  if (error) throw error;
  return { ...data, tag: data.tag ?? input.tag ?? null, status: 'running' };
}

export async function createTimeEntry(input) {
  if (!input.project_id) throw new Error('Seleccioná un proyecto para registrar el tiempo.');
  const supabase = requireSupabase();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData?.user) throw authError || new Error('Tu sesión venció. Volvé a iniciar sesión.');
  const { data, error } = await supabase.from('time_entries').insert({
    task_id: input.task_id || null,
    project_id: input.project_id,
    user_id: authData.user.id,
    description: input.description?.trim() || null,
    tag: input.tag?.trim() || null,
    started_at: input.started_at,
    ended_at: input.ended_at,
    is_billable: Boolean(input.is_billable),
  }).select(ENTRY_COLUMNS).single();
  if (error) throw error;
  return { ...data, tag: data.tag ?? input.tag ?? null, status: 'complete' };
}

export async function updateTimeEntry(entryId, patch = {}) {
  const supabase = requireSupabase();
  const changes = {};
  if ('description' in patch) changes.description = patch.description?.trim() || null;
  if ('started_at' in patch) changes.started_at = patch.started_at;
  if ('ended_at' in patch) changes.ended_at = patch.ended_at;
  if ('is_billable' in patch) changes.is_billable = Boolean(patch.is_billable);
  if ('project_id' in patch) {
    if (!patch.project_id) throw new Error('Seleccioná un proyecto para el registro de tiempo.');
    changes.project_id = patch.project_id;
  }
  if ('task_id' in patch) changes.task_id = patch.task_id || null;
  if ('tag' in patch) changes.tag = patch.tag?.trim() || null;

  const { data, error } = await supabase.from('time_entries').update(changes).eq('id', entryId).select(ENTRY_COLUMNS).single();
  if (error) throw error;
  return {
    ...data,
    tag: data.tag ?? patch.tag ?? (data.task_id ? runtimeTasks.find((task) => task.id === data.task_id)?.tag : null) ?? null,
    status: data.ended_at ? 'complete' : 'running',
  };
}

export async function stopTimeEntry(entryId, endedAt = new Date().toISOString()) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('time_entries').update({ ended_at: endedAt }).eq('id', entryId).select(ENTRY_COLUMNS).single();
  if (error) throw error;
  return {
    ...data,
    tag: data.tag ?? (data.task_id ? runtimeTasks.find((task) => task.id === data.task_id)?.tag : null) ?? null,
    status: 'complete',
  };
}

export async function deleteTimeEntry(id) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('time_entries').delete().eq('id', id);
  if (error) throw error;
}
