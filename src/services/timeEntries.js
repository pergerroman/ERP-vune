import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';
import { timeEntries as demoEntries, tasks as demoTasks } from '../data/mock-data.js';

const ENTRY_COLUMNS = 'id, task_id, project_id, user_id, description, started_at, ended_at, is_billable, created_at';

export async function listTimeEntries({ from = null, to = null } = {}) {
  if (!isSupabaseConfigured()) return demoEntries;
  let query = supabase.from('time_entries')
    .select(`${ENTRY_COLUMNS}, task:tasks(id, name, tag), project:projects(id, name, abbreviation, client_id, billing_type, hourly_rate, fixed_amount, currency, client:clients(id, name, abbreviation)), profile:profiles(id, full_name, avatar_initials)`)
    .order('started_at', { ascending: false });
  if (from) query = query.gte('started_at', from);
  if (to) query = query.lt('started_at', to);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function getActiveTimeEntry(userId = null) {
  if (!isSupabaseConfigured()) return demoEntries.find((entry) => !entry.ended_at) ?? null;
  let query = supabase.from('time_entries').select(ENTRY_COLUMNS).is('ended_at', null).order('started_at', { ascending: false }).limit(1);
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ?? null;
}

export async function startTimeEntry(input, userId = null) {
  if (!isSupabaseConfigured()) {
    const now = new Date().toISOString();
    const previous = demoEntries.find((item) => !item.ended_at);
    if (previous) { previous.ended_at = now; previous.status = 'complete'; }
    const entry = { id: crypto.randomUUID(), task_id: input.task_id || null, project_id: input.project_id || null, user_id: userId || 'roman', description: input.description, tag: input.tag || 'General', is_billable: Boolean(input.is_billable), started_at: now, ended_at: null, status: 'running' };
    demoEntries.unshift(entry);
    return entry;
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  const active = await getActiveTimeEntry(authData.user.id);
  if (active) await stopTimeEntry(active.id);
  const { data, error } = await supabase.from('time_entries').insert({
    task_id: input.task_id || null, project_id: input.project_id,
    user_id: authData.user.id, description: input.description?.trim() || null,
    is_billable: Boolean(input.is_billable),
  }).select(ENTRY_COLUMNS).single();
  if (error) throw error;
  return { ...data, tag: input.tag || null, status: 'running' };
}

export async function createTimeEntry(input) {
  if (!input.project_id) throw new Error('Seleccioná un proyecto para registrar el tiempo.');
  if (!isSupabaseConfigured()) {
    const entry = { id: crypto.randomUUID(), ...input, user_id: input.user_id || 'roman', status: 'complete', created_at: new Date().toISOString() };
    demoEntries.unshift(entry);
    return entry;
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  const { data, error } = await supabase.from('time_entries').insert({
    task_id: input.task_id || null, project_id: input.project_id, user_id: authData.user.id,
    description: input.description?.trim() || null, started_at: input.started_at,
    ended_at: input.ended_at, is_billable: Boolean(input.is_billable),
  }).select(ENTRY_COLUMNS).single();
  if (error) throw error;
  return { ...data, tag: input.tag || null, status: 'complete' };
}

export async function updateTimeEntry(entryId, patch) {
  if (!isSupabaseConfigured()) {
    const entry = demoEntries.find((item) => item.id === entryId);
    if (entry) Object.assign(entry, patch);
    return entry;
  }
  const changes = {};
  for (const key of ['description', 'started_at', 'ended_at', 'is_billable']) {
    if (key in patch) changes[key] = patch[key];
  }
  const { data, error } = await supabase.from('time_entries').update(changes).eq('id', entryId).select(ENTRY_COLUMNS).single();
  if (error) throw error;
  return { ...data, tag: patch.tag, status: data.ended_at ? 'complete' : 'running' };
}

export async function stopTimeEntry(entryId, endedAt = new Date().toISOString()) {
  if (!isSupabaseConfigured()) {
    const entry = demoEntries.find((item) => item.id === entryId);
    if (!entry) return null;
    entry.ended_at = endedAt;
    entry.status = 'complete';
    return entry;
  }
  const { data, error } = await supabase.from('time_entries').update({ ended_at: endedAt }).eq('id', entryId).select(ENTRY_COLUMNS).single();
  if (error) throw error;
  return { ...data, tag: data.task_id ? demoTasks.find((task) => task.id === data.task_id)?.tag : null, status: 'complete' };
}

export async function deleteTimeEntry(id) {
  if (!isSupabaseConfigured()) { const i = demoEntries.findIndex((entry) => entry.id === id); if (i >= 0) demoEntries.splice(i, 1); return; }
  const { error } = await supabase.from('time_entries').delete().eq('id', id); if (error) throw error;
}
