import { requireSupabase } from '../lib/supabase.js';

export async function listAuditLogs({ table_name = '', action = '', limit = 100 } = {}) {
  const supabase = requireSupabase();
  let query = supabase
    .from('audit_logs')
    .select('id, table_name, record_id, record_code, action, actor_id, actor_role, old_data, new_data, changed_fields, created_at, profile:profiles(full_name)')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (table_name) query = query.eq('table_name', table_name);
  if (action) query = query.eq('action', action);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => ({ ...row, actor_name: row.profile?.full_name ?? 'Usuario' }));
}
