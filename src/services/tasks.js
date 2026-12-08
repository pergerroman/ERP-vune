import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';
import { tasks as demoTasks, taskHistory as demoTaskHistory } from '../data/mock-data.js';

export async function listTasks() {
  if (!isSupabaseConfigured()) return demoTasks;
  const { data, error } = await supabase.from('tasks')
    .select('id, task_code, project_id, stage_id, assignee_id, name, start_date, due_date, is_billable, tag, status, dependency_type, dependency_note, description, created_at, project:projects(id, project_code, name, abbreviation, client_id, client:clients(id, client_code, name, abbreviation))')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createTask(input) {
  if (!isSupabaseConfigured()) {
    const nextNum = demoTasks.reduce((max, item) => Math.max(max, Number(String(item.task_code || '').replace(/\D/g, '')) || 0), 0) + 1;
    const task = { id: crypto.randomUUID(), task_code: `TAR-${String(nextNum).padStart(4, '0')}`, ...input, title: input.name, done: false, elapsedSeconds: 0, elapsedLabel: '00:00' };
    demoTasks.unshift(task);
    return task;
  }
  const { data, error } = await supabase.from('tasks').insert({
    project_id: input.project_id, name: input.name.trim(), assignee_id: input.assignee_id || null,
    start_date: input.start_date || null, due_date: input.due_date || null, is_billable: Boolean(input.is_billable), tag: input.tag?.trim() || null,
    dependency_type: input.dependency_type || 'none', dependency_note: input.dependency_note?.trim() || null,
    links: input.links || [], description: input.description?.trim() || null, status: input.status || 'todo',
  }).select().single();
  if (error) throw error;
  return data;
}

export async function updateTaskStatus(taskId, status) {
  if (!isSupabaseConfigured()) {
    const task = demoTasks.find((item) => item.id === taskId);
    if (task) { task.status = status; task.done = status === 'done'; }
    return task;
  }
  const { data, error } = await supabase.from('tasks').update({ status }).eq('id', taskId).select().single();
  if (error) throw error;
  return data;
}

export async function updateTask(id, changes) {
  if (!isSupabaseConfigured()) { const item = demoTasks.find((task) => task.id === id); if (item) Object.assign(item, changes); return item ?? null; }
  const { data, error } = await supabase.from('tasks').update(changes).eq('id', id).select().single(); if (error) throw error; return data;
}
export async function deleteTask(id) {
  if (!isSupabaseConfigured()) { const i = demoTasks.findIndex((task) => task.id === id); if (i >= 0) demoTasks.splice(i, 1); return; }
  const { error } = await supabase.from('tasks').delete().eq('id', id); if (error) throw error;
}
export async function listTaskHistory() {
  if (!isSupabaseConfigured()) return demoTaskHistory;
  const { data, error } = await supabase.from('tasks').select('name, project_id, is_billable, tag').order('created_at', { ascending: false }); if (error) throw error;
  return (data ?? []).map(({ name, ...row }) => ({ ...row, description: name }));
}
