import { requireSupabase } from '../lib/supabase.js';

export async function listTasks() {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('tasks')
    .select('id, task_code, project_id, stage_id, assignee_id, name, start_date, due_date, is_billable, tag, status, dependency_type, dependency_note, description, created_at, project:projects(id, project_code, name, abbreviation, client_id, client:clients(id, client_code, name, abbreviation))')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createTask(input) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('tasks').insert({
    project_id: input.project_id,
    name: input.name.trim(),
    assignee_id: input.assignee_id || null,
    start_date: input.start_date || null,
    due_date: input.due_date || null,
    is_billable: Boolean(input.is_billable),
    tag: input.tag?.trim() || null,
    dependency_type: input.dependency_type || 'none',
    dependency_note: input.dependency_note?.trim() || null,
    links: input.links || [],
    description: input.description?.trim() || null,
    status: input.status || 'todo',
  }).select().single();
  if (error) throw error;
  return data;
}

export async function updateTaskStatus(taskId, status) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('tasks').update({ status }).eq('id', taskId).select().single();
  if (error) throw error;
  return data;
}

export async function updateTask(id, changes) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('tasks').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteTask(id) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('tasks').delete().eq('id', id);
  if (error) throw error;
}

export async function listTaskHistory() {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('tasks').select('name, project_id, is_billable, tag').order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(({ name, ...row }) => ({ ...row, description: name }));
}
