import { requireSupabase } from '../lib/supabase.js';
import { normalizeHex } from '../utils/colors.js';

const TASK_BASE_SELECT = 'id, task_code, project_id, stage_id, parent_task_id, is_stage, sort_order, color_hex, assignee_id, name, start_date, due_date, is_billable, tag, status, dependency_type, dependency_note, links, description, created_at';

function sanitizeTaskFields(input, { isUpdate = false, taskId = null } = {}) {
  const payload = {};

  if (!isUpdate || 'project_id' in input) {
    if (!input.project_id) throw new Error('Elegí un proyecto para la tarea.');
    payload.project_id = input.project_id;
  }
  if (!isUpdate || 'name' in input) {
    const name = String(input.name ?? '').trim();
    if (!name) throw new Error('Ingresá el nombre de la tarea.');
    payload.name = name;
  }
  if (!isUpdate || 'stage_id' in input) {
    payload.stage_id = input.stage_id || null;
  }
  if (!isUpdate || 'parent_task_id' in input) {
    payload.parent_task_id = input.parent_task_id || null;
    if (taskId && payload.parent_task_id === taskId) {
      throw new Error('Una tarea no puede ser subtarea de sí misma.');
    }
  }
  if (!isUpdate || 'is_stage' in input) {
    payload.is_stage = Boolean(input.is_stage);
  }
  if ((payload.is_stage ?? input.is_stage) && (payload.parent_task_id ?? input.parent_task_id)) {
    throw new Error('Una etapa madre no puede depender como subtarea de otra tarea.');
  }
  if (!isUpdate || 'sort_order' in input) {
    const order = Number(input.sort_order ?? 0);
    payload.sort_order = Number.isFinite(order) ? Math.trunc(order) : 0;
  }
  if (!isUpdate || 'color_hex' in input) {
    const rawColor = String(input.color_hex ?? '').trim();
    if (!rawColor) {
      payload.color_hex = null;
    } else {
      const normalized = normalizeHex(rawColor);
      if (!normalized) throw new Error('Ingresá un color hexadecimal válido (#RRGGBB).');
      payload.color_hex = normalized;
    }
  }
  if (!isUpdate || 'assignee_id' in input) {
    payload.assignee_id = input.assignee_id || null;
  }
  if (!isUpdate || 'start_date' in input) {
    payload.start_date = input.start_date || null;
  }
  if (!isUpdate || 'due_date' in input) {
    payload.due_date = input.due_date || null;
  }
  if (!isUpdate || 'is_billable' in input) {
    payload.is_billable = input.is_billable !== undefined ? Boolean(input.is_billable) : true;
  }
  if (!isUpdate || 'tag' in input) {
    payload.tag = input.tag?.trim() || null;
  }
  if (!isUpdate || 'dependency_type' in input) {
    payload.dependency_type = input.dependency_type || 'none';
  }
  if (!isUpdate || 'dependency_note' in input) {
    payload.dependency_note = input.dependency_note?.trim() || null;
  }
  if (!isUpdate || 'links' in input) {
    payload.links = Array.isArray(input.links) ? input.links : [];
  }
  if (!isUpdate || 'description' in input) {
    payload.description = input.description?.trim() || null;
  }
  if (!isUpdate || 'status' in input) {
    payload.status = input.status || 'todo';
  }

  return payload;
}

export async function listTasks({ includeDeletedProjects = false } = {}) {
  const supabase = requireSupabase();
  const selectClause = includeDeletedProjects
    ? TASK_BASE_SELECT
    : `${TASK_BASE_SELECT}, project:projects!inner(deleted_at)`;
  let query = supabase.from('tasks')
    .select(selectClause)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (!includeDeletedProjects) query = query.is('project.deleted_at', null);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map(({ project: _project, ...row }) => row);
}

export async function createTask(input) {
  const supabase = requireSupabase();
  const payload = sanitizeTaskFields(input, { isUpdate: false });
  const { data, error } = await supabase.from('tasks').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function createTasksBatch(inputs = []) {
  const list = Array.isArray(inputs) ? inputs : [];
  if (!list.length) return [];
  const payloads = list.map((item) => sanitizeTaskFields(item, { isUpdate: false }));
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('tasks').insert(payloads).select();
  if (error) throw error;
  return data ?? [];
}

export async function updateTaskStatus(taskId, status) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('tasks').update({ status }).eq('id', taskId).select().single();
  if (error) throw error;
  return data;
}

export async function updateTask(id, changes) {
  const supabase = requireSupabase();
  const payload = sanitizeTaskFields(changes, { isUpdate: true, taskId: id });
  const { data, error } = await supabase.from('tasks').update(payload).eq('id', id).select().single();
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
  const { data, error } = await supabase.from('tasks')
    .select('name, project_id, is_billable, tag, project:projects!inner(deleted_at)')
    .is('project.deleted_at', null)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(({ name, project: _project, ...row }) => ({ ...row, description: name }));
}
