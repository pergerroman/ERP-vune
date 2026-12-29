import { requireSupabase } from '../lib/supabase.js';
import { computeClientMetrics } from '../utils/clientMetrics.js';
import { localDateKey } from '../utils/formatters.js';
import { isClientVisibleOnInicio, isTaskVisibleOnInicio } from '../utils/visibility.js';
import { TICKET_OPEN_STATUSES } from './tickets.js';

export const NOTIFICATION_TYPE_LABELS = {
  morning_todo: 'Pendientes del día',
  eod_report: 'Resumen de jornada',
  timer_alert: 'Alerta de cronómetro',
  dependency: 'Dependencia',
  system: 'Sistema',
  client_limit_50: 'Límite mensual 50%',
  client_limit_75: 'Límite mensual 75%',
  ticket_activity: 'Ticketera',
};

const TICKET_STATUS_LABELS = {
  open: 'Abierto',
  in_review: 'En revisión',
  in_progress: 'En curso',
  waiting_response: 'Pendiente de respuesta',
  resolved: 'Resuelto',
  closed: 'Cerrado',
};

export function getNotificationTypeLabel(type) {
  return NOTIFICATION_TYPE_LABELS[type] || String(type || 'Notificación').replaceAll('_', ' ');
}

export function getNotificationRoute(notification) {
  if (notification?.type !== 'ticket_activity') return null;
  const ticketCode = String(notification?.payload_json?.ticket_code || '').trim();
  return ticketCode ? `#ticketera/${ticketCode}` : null;
}

export function formatNotificationSummary(notification) {
  const payload = notification?.payload_json || {};
  const parts = [];

  if (notification?.type === 'eod_report') {
    const hrs = Number(payload.hours_logged_today ?? 0);
    parts.push(`${hrs.toFixed(2).replace('.', ',')} hs registradas`);
    if (payload.has_running_timer) parts.push('Cronómetro activo');
    const upcoming = Array.isArray(payload.upcoming_due) ? payload.upcoming_due : [];
    if (upcoming.length) {
      const names = upcoming.slice(0, 2).map((t) => t.name).filter(Boolean).join(', ');
      parts.push(`${upcoming.length} ${upcoming.length === 1 ? 'vence pronto' : 'vencen pronto'}${names ? ` (${names})` : ''}`);
    }
    const unlogged = Array.isArray(payload.open_without_time_today) ? payload.open_without_time_today : [];
    if (unlogged.length) parts.push(`${unlogged.length} en curso sin tiempo hoy`);
  } else if (notification?.type === 'morning_todo') {
    const today = Array.isArray(payload.today_tasks) ? payload.today_tasks : [];
    const overdue = Array.isArray(payload.overdue_tasks) ? payload.overdue_tasks : [];
    const blocked = Array.isArray(payload.blocked_tasks) ? payload.blocked_tasks : [];
    if (today.length) parts.push(`${today.length} para hoy`);
    if (overdue.length) parts.push(`${overdue.length} vencidas`);
    if (blocked.length) parts.push(`${blocked.length} bloqueadas`);
    if (!parts.length) parts.push('Sin tareas vencidas ni bloqueadas al inicio del día');
  } else if (['client_limit_50', 'client_limit_75'].includes(notification?.type)) {
    const pct = Number(payload.usage_pct ?? 0);
    const weighted = Number(payload.weighted_hours ?? 0);
    const limit = Number(payload.monthly_hour_limit ?? 0);
    if (limit > 0) parts.push(`${pct.toFixed(1)}% del límite (${weighted.toFixed(1)} / ${limit.toFixed(0)} hs)`);
  } else if (notification?.type === 'ticket_activity') {
    const ticketCode = String(payload.ticket_code || '').trim();
    const event = String(payload.event || '').trim();
    const excerpt = String(payload.excerpt || '').trim();
    if (event === 'assigned') {
      parts.push(ticketCode ? `Te asignaron ${ticketCode}` : 'Te asignaron un ticket');
    } else if (event === 'status_changed') {
      const fromLabel = TICKET_STATUS_LABELS[payload.from] || payload.from || '';
      const toLabel = TICKET_STATUS_LABELS[payload.to] || payload.to || '';
      if (ticketCode && fromLabel && toLabel) parts.push(`${ticketCode}: ${fromLabel} → ${toLabel}`);
      else if (ticketCode) parts.push(`${ticketCode}: ${toLabel || fromLabel || 'Cambio de estado'}`);
      else if (fromLabel || toLabel) parts.push(`${fromLabel} → ${toLabel}`.trim());
    } else if (event === 'support_mentioned') {
      parts.push(`${ticketCode ? `Mencionó a @Soporte en ${ticketCode}` : 'Mencionaron a @Soporte en un ticket'}${excerpt ? `: "${excerpt}"` : ''}`);
    } else if (event === 'mentioned') {
      parts.push(`${ticketCode ? `Mención en ${ticketCode}` : 'Te mencionaron en un ticket'}${excerpt ? `: "${excerpt}"` : ''}`);
    } else if (event === 'comment') {
      parts.push(`${ticketCode ? `Comentario en ${ticketCode}` : 'Nuevo comentario'}${excerpt ? `: "${excerpt}"` : ''}`);
    } else if (ticketCode) {
      parts.push(`Actividad en ${ticketCode}`);
    }
  }

  return parts.join(' · ') || getNotificationTypeLabel(notification?.type);
}

export function buildLiveWorkspaceAlerts({ workspace = null, tickets = [], timer = null, currentUserId = null } = {}) {
  const alerts = [];
  const clients = workspace?.clients || [];
  const projects = (workspace?.projects || []).filter((p) => !p.deleted_at);
  const tasks = (workspace?.tasks || []).filter((t) => !t._legacyStage && !t.is_stage);
  const timeEntries = workspace?.timeEntries || [];
  const exchangeRate = workspace?.exchangeRate ?? null;
  const todayIso = localDateKey(new Date());
  const plus2DaysDate = new Date();
  plus2DaysDate.setDate(plus2DaysDate.getDate() + 2);
  const plus2DaysIso = localDateKey(plus2DaysDate);

  if (timer?.isRunning?.()) {
    const active = timer.getActiveEntry?.();
    alerts.push({
      id: 'live-timer-running',
      severity: 'info',
      title: 'Cronómetro corriendo ahora',
      detail: active?.description || 'Tenés un registro de tiempo activo.',
      route: '#tiempo-dia',
    });
  }

  const openTasks = tasks.filter(
    (t) => t.status !== 'done' && !t.done && isTaskVisibleOnInicio(t, projects, clients, currentUserId)
  );
  const overdue = openTasks.filter((t) => t.due_date && t.due_date < todayIso);
  if (overdue.length) {
    const sample = overdue.slice(0, 2).map((t) => t.title || t.name).join(', ');
    alerts.push({
      id: 'live-tasks-overdue',
      severity: 'danger',
      title: `${overdue.length} ${overdue.length === 1 ? 'tarea vencida' : 'tareas vencidas'}`,
      detail: sample,
      route: '#inicio',
    });
  }

  const dueSoon = openTasks.filter((t) => t.due_date && t.due_date >= todayIso && t.due_date <= plus2DaysIso);
  if (dueSoon.length) {
    const sample = dueSoon.slice(0, 2).map((t) => `${t.title || t.name} (${t.due_date.slice(5)})`).join(', ');
    alerts.push({
      id: 'live-tasks-due-soon',
      severity: 'warn',
      title: `${dueSoon.length} ${dueSoon.length === 1 ? 'tarea vence pronto' : 'tareas vencen en 48h'}`,
      detail: sample,
      route: '#calendario',
    });
  }

  const blocked = openTasks.filter((t) => t.status === 'blocked' || (t.dependency_type && t.dependency_type !== 'none'));
  if (blocked.length) {
    const sample = blocked.slice(0, 2).map((t) => t.title || t.name).join(', ');
    alerts.push({
      id: 'live-tasks-blocked',
      severity: 'warn',
      title: `${blocked.length} ${blocked.length === 1 ? 'tarea con dependencia' : 'tareas con dependencia'}`,
      detail: sample,
      route: '#inicio',
    });
  }

  for (const client of clients) {
    if (!isClientVisibleOnInicio(client, currentUserId)) continue;
    const metrics = computeClientMetrics({ client, projects, timeEntries, exchangeRate });
    if (metrics.alertLevel === 'danger' || metrics.alertLevel === 'warn') {
      alerts.push({
        id: `live-client-limit-${client.id}`,
        severity: metrics.alertLevel === 'danger' ? 'danger' : 'warn',
        title: `${client.abbreviation || client.name} al ${Math.round(metrics.limitPct)}% del límite mensual`,
        detail: `${metrics.weightedMonthHours.toFixed(1)} / ${Number(metrics.monthlyLimit).toFixed(0)} hs ponderadas`,
        route: '#clientes',
      });
    }
  }

  const openTickets = (tickets || []).filter((t) => TICKET_OPEN_STATUSES.includes(t.status));
  if (openTickets.length) {
    alerts.push({
      id: 'live-tickets-open',
      severity: 'info',
      title: `${openTickets.length} ${openTickets.length === 1 ? 'ticket pendiente' : 'tickets pendientes'} en Ticketera`,
      detail: openTickets.slice(0, 2).map((t) => `${t.ticket_code || ''} ${t.title}`.trim()).join(' · '),
      route: '#ticketera',
    });
  }

  return alerts;
}

export async function listNotifications({
  unreadOnly = true,
  userId = null,
  type = null,
  types = null,
  notDismissed = false,
  displayModes = null,
  limit = 20,
} = {}) {
  const supabase = requireSupabase();
  let query = supabase.from('notifications')
    .select('id, user_id, type, title, payload_json, display_mode, is_read, dismissed_at, dedupe_key, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (unreadOnly) query = query.eq('is_read', false);
  if (userId) query = query.eq('user_id', userId);
  if (type) query = query.eq('type', type);
  if (Array.isArray(types) && types.length) query = query.in('type', types);
  if (notDismissed) query = query.is('dismissed_at', null);
  if (Array.isArray(displayModes) && displayModes.length) query = query.in('display_mode', displayModes);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function listEndOfDayPopups() {
  return listNotifications({
    unreadOnly: false,
    type: 'eod_report',
    displayModes: ['popup', 'both'],
    notDismissed: true,
  });
}

export async function listClientLimitAlerts({ unreadOnly = true } = {}) {
  return listNotifications({
    unreadOnly,
    types: ['client_limit_50', 'client_limit_75'],
    notDismissed: true,
  });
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
