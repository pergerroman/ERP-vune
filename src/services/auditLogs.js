import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';

const demoLogs = [];

export function recordAuditEvent(event) {
  if (isSupabaseConfigured()) return;
  demoLogs.unshift({ id: crypto.randomUUID(), created_at: new Date().toISOString(), actor_id: 'roman', actor_name: 'Román', actor_role: 'designer', changed_fields: [], ...event });
}

export async function listAuditLogs({ table_name = '', action = '', limit = 100 } = {}) {
  if (!isSupabaseConfigured()) return demoLogs.filter((row) => (!table_name || row.table_name === table_name) && (!action || row.action === action)).slice(0, limit);
  let query = supabase.from('audit_logs').select('id, table_name, record_id, record_code, action, actor_id, actor_role, old_data, new_data, changed_fields, created_at, profile:profiles(full_name)').order('created_at', { ascending: false }).limit(limit);
  if (table_name) query = query.eq('table_name', table_name);
  if (action) query = query.eq('action', action);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => ({ ...row, actor_name: row.profile?.full_name ?? 'Usuario' }));
}

export function demoEntityCode(table, id) {
  const prefix = { clients: 'CLI', projects: 'PRY', tasks: 'TAR', quotes: 'PRES' }[table] ?? 'REG';
  return `${prefix}-${String(id).replace(/\D/g, '').slice(-4).padStart(4, '0')}`;
}
