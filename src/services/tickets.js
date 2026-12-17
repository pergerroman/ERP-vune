import { requireSupabase } from '../lib/supabase.js';
import { localizeError } from '../utils/errors.js';

export const TICKET_CATEGORIES = ['bug', 'idea', 'suggestion', 'omission'];
export const TICKET_STATUSES = ['open', 'in_review', 'planned', 'resolved', 'dismissed'];
export const TICKET_PRIORITIES = ['low', 'medium', 'high', 'critical'];

const TICKET_SELECT = 'id, ticket_code, title, description, category, status, priority, route_context, review_notes, created_by, reviewed_by, reviewed_at, created_at, updated_at, creator:profiles!tickets_created_by_fkey(id, full_name, avatar_initials, avatar_url, background_color_id), reviewer:profiles!tickets_reviewed_by_fkey(id, full_name), comments:ticket_comments(id, ticket_id, body, created_by, created_at, author:profiles!ticket_comments_created_by_fkey(id, full_name, avatar_initials, avatar_url))';

const COMMENT_SELECT = 'id, ticket_id, body, created_by, created_at, author:profiles!ticket_comments_created_by_fkey(id, full_name, avatar_initials, avatar_url)';

function sortTicketComments(ticket) {
  if (!ticket) return ticket;
  const comments = Array.isArray(ticket.comments)
    ? [...ticket.comments].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    : [];
  return { ...ticket, comments };
}

export async function listTickets({ status, category } = {}) {
  const supabase = requireSupabase();
  let query = supabase
    .from('tickets')
    .select(TICKET_SELECT)
    .order('created_at', { ascending: false });
  if (status && status !== 'all') query = query.eq('status', status);
  if (category && category !== 'all') query = query.eq('category', category);
  const { data, error } = await query;
  if (error) throw new Error(localizeError(error));
  return (data ?? []).map(sortTicketComments);
}

export async function createTicket({
  title,
  description = '',
  category = 'bug',
  priority = 'medium',
  route_context = null,
} = {}) {
  const cleanTitle = String(title ?? '').trim();
  if (!cleanTitle) throw new Error('Ingresá un título para el ticket.');
  if (!TICKET_CATEGORIES.includes(category)) throw new Error('Categoría de ticket inválida.');
  if (!TICKET_PRIORITIES.includes(priority)) throw new Error('Prioridad de ticket inválida.');

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('tickets')
    .insert({
      title: cleanTitle,
      description: String(description ?? '').trim(),
      category,
      priority,
      route_context: route_context ? String(route_context).trim() : null,
    })
    .select(TICKET_SELECT)
    .single();
  if (error) throw new Error(localizeError(error));
  return data;
}

export async function updateTicket(id, changes = {}) {
  if (!id) throw new Error('Falta el identificador del ticket.');
  const payload = {};

  if ('title' in changes) {
    const cleanTitle = String(changes.title ?? '').trim();
    if (!cleanTitle) throw new Error('El título del ticket no puede estar vacío.');
    payload.title = cleanTitle;
  }
  if ('description' in changes) {
    payload.description = String(changes.description ?? '').trim();
  }
  if ('category' in changes) {
    if (!TICKET_CATEGORIES.includes(changes.category)) throw new Error('Categoría de ticket inválida.');
    payload.category = changes.category;
  }
  if ('status' in changes) {
    if (!TICKET_STATUSES.includes(changes.status)) throw new Error('Estado de ticket inválido.');
    payload.status = changes.status;
  }
  if ('priority' in changes) {
    if (!TICKET_PRIORITIES.includes(changes.priority)) throw new Error('Prioridad de ticket inválida.');
    payload.priority = changes.priority;
  }
  if ('review_notes' in changes) {
    payload.review_notes = changes.review_notes ? String(changes.review_notes).trim() : null;
  }
  if ('route_context' in changes) {
    payload.route_context = changes.route_context ? String(changes.route_context).trim() : null;
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('tickets')
    .update(payload)
    .eq('id', id)
    .select(TICKET_SELECT)
    .single();
  if (error) throw new Error(localizeError(error));
  return data;
}

export async function deleteTicket(id) {
  if (!id) throw new Error('Falta el identificador del ticket.');
  const supabase = requireSupabase();
  const { error } = await supabase.from('tickets').delete().eq('id', id);
  if (error) throw new Error(localizeError(error));
}

export async function createTicketComment({ ticket_id, body } = {}) {
  if (!ticket_id) throw new Error('Falta el identificador del ticket.');
  const cleanBody = String(body ?? '').trim();
  if (!cleanBody) throw new Error('Escribí un comentario antes de enviarlo.');
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('ticket_comments')
    .insert({ ticket_id, body: cleanBody })
    .select(COMMENT_SELECT)
    .single();
  if (error) throw new Error(localizeError(error));
  return data;
}

export async function deleteTicketComment(id) {
  if (!id) throw new Error('Falta el identificador del comentario.');
  const supabase = requireSupabase();
  const { error } = await supabase.from('ticket_comments').delete().eq('id', id);
  if (error) throw new Error(localizeError(error));
}
