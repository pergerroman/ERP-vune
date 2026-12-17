import { requireSupabase } from '../lib/supabase.js';

export const NOTIFICATION_TYPE_LABELS = {
  morning_todo: 'Pendientes del día',
  eod_report: 'Resumen de jornada',
  timer_alert: 'Alerta de cronómetro',
  dependency: 'Dependencia',
  system: 'Sistema',
  client_limit_50: 'Límite mensual 50%',
  client_limit_75: 'Límite mensual 75%',
};

export function getNotificationTypeLabel(type) {
  return NOTIFICATION_TYPE_LABELS[type] || String(type || 'Notificación').replaceAll('_', ' ');
}

export async function listNotifications({ unreadOnly = true, userId = null, limit = 20 } = {}) {
  const supabase = requireSupabase();
  let query = supabase.from('notifications')
    .select('id, user_id, type, title, payload_json, display_mode, is_read, dismissed_at, dedupe_key, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (unreadOnly) query = query.eq('is_read', false);
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function listEndOfDayPopups() {
  const rows = await listNotifications({ unreadOnly: false });
  return rows.filter((n) => n.type === 'eod_report' && ['popup', 'both'].includes(n.display_mode) && !n.dismissed_at);
}

export async function listClientLimitAlerts({ unreadOnly = true } = {}) {
  const rows = await listNotifications({ unreadOnly });
  return rows.filter((n) => ['client_limit_50', 'client_limit_75'].includes(n.type) && !n.dismissed_at);
}

export async function markNotificationRead(id) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function dismissNotification(id) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('notifications').update({ dismissed_at: new Date().toISOString(), is_read: true }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}
