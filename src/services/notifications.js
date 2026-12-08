import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';

export async function listNotifications({ unreadOnly = true, userId = null } = {}) {
  if (!isSupabaseConfigured()) return [];
  let query = supabase.from('notifications')
    .select('id, user_id, type, title, payload_json, display_mode, is_read, dismissed_at, created_at')
    .order('created_at', { ascending: false }).limit(20);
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

export async function markNotificationRead(id) {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}
export async function dismissNotification(id) {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase.from('notifications').update({ dismissed_at: new Date().toISOString(), is_read: true }).eq('id', id).select().single(); if (error) throw error; return data;
}
