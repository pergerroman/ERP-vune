import { isSupabaseConfigured, supabase } from '../lib/supabase.js';

export const WORKSPACE_REALTIME_CHANNEL = 'erp-workspace-changes';

export const REALTIME_SHARED_TABLES = Object.freeze([
  'clients',
  'prospects',
  'projects',
  'project_stages',
  'tasks',
  'time_entries',
  'quotes',
  'documents',
  'tickets',
  'ticket_comments',
  'ticket_attachments',
  'ticket_activities',
]);

export function syncRealtimeAuth(accessToken) {
  if (!accessToken || !supabase?.realtime?.setAuth) return;
  supabase.realtime.setAuth(accessToken);
}

export function subscribeWorkspaceRealtime({ userId, sessionToken = null, onTableChange, onStatus } = {}) {
  if (!isSupabaseConfigured() || !supabase || !userId || typeof supabase.channel !== 'function') {
    return () => {};
  }

  if (sessionToken) syncRealtimeAuth(sessionToken);

  const channel = supabase.channel(WORKSPACE_REALTIME_CHANNEL);
  const forward = (table) => (payload) => {
    onTableChange?.({
      table,
      eventType: payload?.eventType,
      new: payload?.new ?? null,
      old: payload?.old ?? null,
      payload,
    });
  };

  for (const table of REALTIME_SHARED_TABLES) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, forward(table));
  }

  channel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
    forward('notifications')
  );

  channel.subscribe((status, err) => {
    onStatus?.(status, err);
  });

  let closed = false;
  return () => {
    if (closed) return;
    closed = true;
    if (typeof supabase.removeChannel === 'function') {
      return supabase.removeChannel(channel);
    }
    if (typeof channel.unsubscribe === 'function') {
      return channel.unsubscribe();
    }
    return undefined;
  };
}
