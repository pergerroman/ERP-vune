import { requireSupabase } from '../lib/supabase.js';
import { normalizeHex } from '../utils/colors.js';
import { localizeError } from '../utils/errors.js';

const PROJECT_SELECT = 'id, project_code, client_id, quote_id, name, abbreviation, billing_type, hourly_rate, fixed_amount, currency, time_limit_hours, status, default_billable, usage_factor, usage_factor_label, color_hex, owner_id, deleted_at, deleted_by, purge_after, created_at, client:clients(id, client_code, name, abbreviation, owner_id, color_hex), tasks(id, task_code, parent_task_id, is_stage, sort_order, color_hex, name, status, is_billable, tag, start_date, due_date, assignee_id)';
const PROJECT_BASE_SELECT = 'id, project_code, client_id, quote_id, name, abbreviation, billing_type, hourly_rate, fixed_amount, currency, time_limit_hours, status, default_billable, usage_factor, usage_factor_label, color_hex, owner_id, deleted_at, deleted_by, purge_after, created_at';

function mapStageStatus(status) {
  if (status === 'completed' || status === 'done') return 'done';
  if (status === 'in_progress') return 'in_progress';
  return 'todo';
}

function normalizeTemplateSubtask(sub) {
  if (typeof sub === 'string') {
    return {
      title: sub.trim(),
      color_hex: null,
      is_billable: true,
      start_offset_days: null,
      duration_days: null,
    };
  }
  return {
    title: String(sub?.title ?? sub?.name ?? '').trim(),
    color_hex: normalizeHex(sub?.color_hex ?? ''),
    is_billable: sub?.is_billable !== undefined ? Boolean(sub.is_billable) : true,
    start_offset_days: sub?.start_offset_days !== '' && sub?.start_offset_days != null ? Number(sub.start_offset_days) : null,
    duration_days: sub?.duration_days !== '' && sub?.duration_days != null ? Number(sub.duration_days) : null,
  };
}

export function normalizeTemplateStages(stages) {
  if (!Array.isArray(stages)) return [];
  return stages
    .map((stage) => {
      if (typeof stage === 'string') {
        return {
          name: stage.trim(),
          status: 'todo',
          color_hex: null,
          start_offset_days: null,
          duration_days: null,
          subtasks: [],
        };
      }
      return {
        name: String(stage?.name ?? '').trim(),
        status: mapStageStatus(stage?.status),
        color_hex: normalizeHex(stage?.color_hex ?? ''),
        start_offset_days: stage?.start_offset_days !== '' && stage?.start_offset_days != null ? Number(stage.start_offset_days) : null,
        duration_days: stage?.duration_days !== '' && stage?.duration_days != null ? Number(stage.duration_days) : null,
        subtasks: Array.isArray(stage?.subtasks)
          ? stage.subtasks.map(normalizeTemplateSubtask).filter((sub) => sub.title)
          : [],
      };
    })
    .filter((stage) => stage.name);
}

function sanitizeProjectFields(input, { isUpdate = false } = {}) {
  const payload = {};

  if (!isUpdate || 'client_id' in input) {
    if (!input.client_id) throw new Error('Seleccioná un cliente para el proyecto.');
    payload.client_id = input.client_id;
  }
  if (!isUpdate || 'name' in input) {
    const name = String(input.name ?? '').trim();
    if (!name) throw new Error('Ingresá el nombre del proyecto.');
    payload.name = name;
  }
  if (!isUpdate || 'abbreviation' in input) {
    const abbreviation = String(input.abbreviation ?? '').trim().toUpperCase();
    if (!abbreviation) throw new Error('Ingresá una abreviatura para el proyecto.');
    payload.abbreviation = abbreviation;
  }
  if (!isUpdate || 'billing_type' in input) {
    const billingType = input.billing_type || 'hourly';
    if (!['hourly', 'fixed'].includes(billingType)) throw new Error('Modalidad de facturación inválida.');
    payload.billing_type = billingType;
  }
  if (!isUpdate || 'hourly_rate' in input || 'billing_type' in input) {
    const effectiveType = payload.billing_type ?? input.billing_type;
    if (effectiveType === 'fixed') {
      payload.hourly_rate = null;
    } else if ('hourly_rate' in input) {
      payload.hourly_rate = input.hourly_rate !== '' && input.hourly_rate != null ? Number(input.hourly_rate) : null;
    }
  }
  if (!isUpdate || 'fixed_amount' in input || 'billing_type' in input) {
    const effectiveType = payload.billing_type ?? input.billing_type;
    if (effectiveType === 'hourly') {
      payload.fixed_amount = null;
    } else if ('fixed_amount' in input) {
      payload.fixed_amount = input.fixed_amount !== '' && input.fixed_amount != null ? Number(input.fixed_amount) : null;
    }
  }
  if (!isUpdate || 'time_limit_hours' in input) {
    payload.time_limit_hours = input.time_limit_hours !== '' && input.time_limit_hours != null
      ? Number(input.time_limit_hours)
      : null;
  }
  if (!isUpdate || 'currency' in input) {
    const currency = String(input.currency || 'ARS').trim().toUpperCase();
    payload.currency = currency === 'U$D' ? 'USD' : currency;
  }
  if ('status' in input) {
    payload.status = input.status || 'active';
  }
  if (!isUpdate || 'default_billable' in input) {
    payload.default_billable = input.default_billable !== undefined ? Boolean(input.default_billable) : true;
  }
  if (!isUpdate || 'usage_factor' in input) {
    const rawFactor = input.usage_factor ?? 1;
    const factor = Number(rawFactor);
    if (!Number.isFinite(factor) || factor <= 0) {
      throw new Error('El factor de uso debe ser mayor a 0.');
    }
    payload.usage_factor = factor;
  }
  if (!isUpdate || 'usage_factor_label' in input) {
    payload.usage_factor_label = input.usage_factor_label?.trim() || null;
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
  if (!isUpdate || 'owner_id' in input) {
    payload.owner_id = input.owner_id || null;
  }
  if ('quote_id' in input) {
    payload.quote_id = input.quote_id || null;
  }

  return payload;
}

function sanitizeTemplateFields(input, { isUpdate = false } = {}) {
  const payload = {};
  if (!isUpdate || 'name' in input) {
    const name = String(input.name ?? '').trim();
    if (!name) throw new Error('Ingresá el nombre de la plantilla.');
    payload.name = name;
  }
  if (!isUpdate || 'billing_type' in input) {
    const billingType = input.billing_type || 'fixed';
    if (!['hourly', 'fixed'].includes(billingType)) throw new Error('Modalidad de plantilla inválida.');
    payload.billing_type = billingType;
  }
  if (!isUpdate || 'fixed_amount' in input || 'billing_type' in input) {
    const effectiveType = payload.billing_type ?? input.billing_type;
    if (effectiveType === 'hourly') {
      payload.fixed_amount = null;
    } else if ('fixed_amount' in input) {
      payload.fixed_amount = input.fixed_amount !== '' && input.fixed_amount != null ? Number(input.fixed_amount) : null;
    }
  }
  if (!isUpdate || 'hourly_rate' in input || 'billing_type' in input) {
    const effectiveType = payload.billing_type ?? input.billing_type;
    if (effectiveType === 'fixed') {
      payload.hourly_rate = null;
    } else if ('hourly_rate' in input) {
      payload.hourly_rate = input.hourly_rate !== '' && input.hourly_rate != null ? Number(input.hourly_rate) : null;
    }
  }
  if (!isUpdate || 'currency' in input) {
    const currency = String(input.currency || 'ARS').trim().toUpperCase();
    payload.currency = currency === 'U$D' ? 'USD' : currency;
  }
  if (!isUpdate || 'default_billable' in input) {
    payload.default_billable = input.default_billable !== undefined ? Boolean(input.default_billable) : true;
  }
  if (!isUpdate || 'description' in input) {
    payload.description = input.description?.trim() || null;
  }
  if (!isUpdate || 'default_stages' in input) {
    payload.default_stages = normalizeTemplateStages(input.default_stages ?? []);
  }
  return payload;
}

export async function listProjects({ clientId = null, includeDeleted = false } = {}) {
  const supabase = requireSupabase();
  let query = supabase.from('projects')
    .select(PROJECT_SELECT)
    .order('created_at', { ascending: false });
  if (!includeDeleted) query = query.is('deleted_at', null);
  if (clientId) query = query.eq('client_id', clientId);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function listTrashedProjects() {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('projects')
    .select(PROJECT_SELECT)
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function softDeleteProject(id) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('soft_delete_project', { p_project_id: id });
  if (error) throw new Error(localizeError(error));
  return data;
}

export async function restoreProject(id) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('restore_project', { p_project_id: id });
  if (error) throw new Error(localizeError(error));
  return data;
}

export async function purgeExpiredProjects() {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('purge_expired_projects');
  if (error) throw new Error(localizeError(error));
  return Number(data ?? 0);
}

export async function hardDeleteTrashedProject(id) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('hard_delete_trashed_project', { p_project_id: id });
  if (error) throw new Error(localizeError(error));
  return Boolean(data);
}

export async function createProject(input) {
  const supabase = requireSupabase();
  const payload = sanitizeProjectFields(input, { isUpdate: false });
  const { data, error } = await supabase.from('projects').insert(payload).select(PROJECT_BASE_SELECT).single();
  if (error) throw error;
  return data;
}

export async function updateProject(id, changes) {
  const supabase = requireSupabase();
  const payload = sanitizeProjectFields(changes, { isUpdate: true });
  const { data, error } = await supabase.from('projects').update(payload).eq('id', id).select(PROJECT_BASE_SELECT).single();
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
  return (data ?? []).map((template) => ({
    ...template,
    billing_type: template.billing_type || 'fixed',
    currency: template.currency || 'ARS',
    default_billable: template.default_billable !== undefined ? Boolean(template.default_billable) : true,
    default_stages: normalizeTemplateStages(template.default_stages),
  }));
}

export async function createProjectTemplate(input) {
  const supabase = requireSupabase();
  const payload = sanitizeTemplateFields(input, { isUpdate: false });
  const { data, error } = await supabase.from('project_templates').insert(payload).select().single();
  if (error) throw error;
  return { ...data, default_stages: normalizeTemplateStages(data.default_stages) };
}

export async function updateProjectTemplate(id, changes) {
  const supabase = requireSupabase();
  const payload = sanitizeTemplateFields(changes, { isUpdate: true });
  const { data, error } = await supabase.from('project_templates').update(payload).eq('id', id).select().single();
  if (error) throw error;
  return { ...data, default_stages: normalizeTemplateStages(data.default_stages) };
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
    .select('id, name, hourly_rate, currency, created_at')
    .eq('client_id', clientId)
    .eq('billing_type', 'hourly')
    .is('deleted_at', null)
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
