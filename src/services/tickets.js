import { requireSupabase } from '../lib/supabase.js';
import { localizeError } from '../utils/errors.js';
import { extractAvatarPath, resolveAvatarUrls } from './auth.js';
import { createDocumentSignedUrl, uploadDocument } from './documents.js';

export const TICKET_CATEGORIES = ['bug', 'idea', 'suggestion', 'omission'];
export const TICKET_STATUSES = ['open', 'in_review', 'in_progress', 'waiting_response', 'resolved', 'closed'];
export const TICKET_OPEN_STATUSES = ['open', 'in_review', 'in_progress', 'waiting_response'];
export const TICKET_PRIORITIES = ['low', 'medium', 'high', 'critical'];
export const TICKET_CLOSE_REASONS = ['resolved', 'wont_do', 'duplicate', 'other'];

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);
const ALLOWED_ATTACHMENT_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt']);
const BUG_FIELDS = ['bug_steps', 'bug_expected', 'bug_actual', 'bug_environment'];

const TICKET_SELECT = [
  'id, ticket_code, title, description, category, status, priority, route_context, review_notes, assignee_id, participant_ids, resolved_at, closed_at, resolution_summary, close_reason, bug_steps, bug_expected, bug_actual, bug_environment, created_by, reviewed_by, reviewed_at, created_at, updated_at',
  'creator:profiles!tickets_created_by_fkey(id, full_name, avatar_initials, avatar_url, background_color_id)',
  'assignee:profiles!tickets_assignee_id_fkey(id, full_name, avatar_initials, avatar_url, background_color_id)',
  'reviewer:profiles!tickets_reviewed_by_fkey(id, full_name)',
  'comments:ticket_comments(id, ticket_id, body, created_by, created_at, author:profiles!ticket_comments_created_by_fkey(id, full_name, avatar_initials, avatar_url))',
  'attachments:ticket_attachments(id, ticket_id, comment_id, file_name, file_path, mime_type, file_size, uploaded_by, created_at)',
  'activities:ticket_activities(id, ticket_id, actor_id, activity_type, payload_json, created_at, actor:profiles!ticket_activities_actor_id_fkey(id, full_name, avatar_initials, avatar_url))',
].join(', ');

const COMMENT_SELECT = 'id, ticket_id, body, created_by, created_at, author:profiles!ticket_comments_created_by_fkey(id, full_name, avatar_initials, avatar_url)';

function normalizeOptionalText(value) {
  const trimmed = String(value ?? '').trim();
  return trimmed || null;
}

export function normalizeUuidArray(ids) {
  if (!Array.isArray(ids)) return [];
  const seen = new Set();
  const result = [];
  for (const value of ids) {
    if (!value) continue;
    const trimmed = String(value).trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export function sortTicketRelations(ticket) {
  if (!ticket) return ticket;
  const byCreatedAsc = (a, b) => new Date(a.created_at) - new Date(b.created_at);
  const comments = Array.isArray(ticket.comments) ? [...ticket.comments].sort(byCreatedAsc) : [];
  const attachments = Array.isArray(ticket.attachments) ? [...ticket.attachments].sort(byCreatedAsc) : [];
  const activities = Array.isArray(ticket.activities) ? [...ticket.activities].sort(byCreatedAsc) : [];
  const participant_ids = normalizeUuidArray(ticket.participant_ids);
  return { ...ticket, participant_ids, comments, attachments, activities };
}

function applyAvatarUrl(person, urlMap) {
  if (!person || !person.avatar_url) return person;
  const path = extractAvatarPath(person.avatar_url);
  if (!path) return person;
  const resolved = urlMap.has(person.avatar_url)
    ? urlMap.get(person.avatar_url)
    : (urlMap.has(path) ? urlMap.get(path) : null);
  return { ...person, avatar_url: resolved ?? null };
}

export async function hydrateTicketAvatars(tickets) {
  if (!tickets) return tickets;
  const isSingle = !Array.isArray(tickets);
  const list = (isSingle ? [tickets] : tickets).filter(Boolean);
  if (!list.length) return tickets;

  const rawUrls = [];
  for (const ticket of list) {
    if (ticket.creator?.avatar_url) rawUrls.push(ticket.creator.avatar_url);
    if (ticket.assignee?.avatar_url) rawUrls.push(ticket.assignee.avatar_url);
    if (Array.isArray(ticket.comments)) {
      for (const comment of ticket.comments) {
        if (comment?.author?.avatar_url) rawUrls.push(comment.author.avatar_url);
      }
    }
    if (Array.isArray(ticket.activities)) {
      for (const activity of ticket.activities) {
        if (activity?.actor?.avatar_url) rawUrls.push(activity.actor.avatar_url);
      }
    }
  }

  const urlMap = await resolveAvatarUrls(rawUrls);
  const hydrated = list.map((ticket) => ({
    ...ticket,
    creator: applyAvatarUrl(ticket.creator, urlMap),
    assignee: applyAvatarUrl(ticket.assignee, urlMap),
    comments: Array.isArray(ticket.comments)
      ? ticket.comments.map((comment) => (comment ? { ...comment, author: applyAvatarUrl(comment.author, urlMap) } : comment))
      : ticket.comments,
    activities: Array.isArray(ticket.activities)
      ? ticket.activities.map((activity) => (activity ? { ...activity, actor: applyAvatarUrl(activity.actor, urlMap) } : activity))
      : ticket.activities,
  }));

  return isSingle ? hydrated[0] : hydrated;
}

export function buildCreateTicketPayload(input = {}) {
  const {
    title,
    description = '',
    category = 'bug',
    priority = 'medium',
    route_context = null,
    assignee_id = null,
    participant_ids = [],
    bug_steps = null,
    bug_expected = null,
    bug_actual = null,
    bug_environment = null,
  } = input || {};

  const cleanTitle = String(title ?? '').trim();
  if (!cleanTitle) throw new Error('Ingresá un título para el ticket.');
  if (!TICKET_CATEGORIES.includes(category)) throw new Error('Categoría de ticket inválida.');
  if (!TICKET_PRIORITIES.includes(priority)) throw new Error('Prioridad de ticket inválida.');

  const isBug = category === 'bug';
  return {
    title: cleanTitle,
    description: String(description ?? '').trim(),
    category,
    priority,
    route_context: normalizeOptionalText(route_context),
    assignee_id: normalizeOptionalText(assignee_id),
    participant_ids: normalizeUuidArray(participant_ids),
    bug_steps: isBug ? normalizeOptionalText(bug_steps) : null,
    bug_expected: isBug ? normalizeOptionalText(bug_expected) : null,
    bug_actual: isBug ? normalizeOptionalText(bug_actual) : null,
    bug_environment: isBug ? normalizeOptionalText(bug_environment) : null,
  };
}

export function buildUpdateTicketPayload(changes = {}) {
  const source = changes || {};
  const payload = {};

  if ('title' in source) {
    const cleanTitle = String(source.title ?? '').trim();
    if (!cleanTitle) throw new Error('El título del ticket no puede estar vacío.');
    payload.title = cleanTitle;
  }
  if ('description' in source) {
    payload.description = String(source.description ?? '').trim();
  }
  if ('category' in source) {
    if (!TICKET_CATEGORIES.includes(source.category)) throw new Error('Categoría de ticket inválida.');
    payload.category = source.category;
  }
  if ('status' in source) {
    if (!TICKET_STATUSES.includes(source.status)) throw new Error('Estado de ticket inválido.');
    payload.status = source.status;
  }
  if ('priority' in source) {
    if (!TICKET_PRIORITIES.includes(source.priority)) throw new Error('Prioridad de ticket inválida.');
    payload.priority = source.priority;
  }
  if ('review_notes' in source) {
    payload.review_notes = normalizeOptionalText(source.review_notes);
  }
  if ('route_context' in source) {
    payload.route_context = normalizeOptionalText(source.route_context);
  }
  if ('assignee_id' in source) {
    payload.assignee_id = normalizeOptionalText(source.assignee_id);
  }
  if ('participant_ids' in source) {
    payload.participant_ids = normalizeUuidArray(source.participant_ids);
  }
  if ('resolution_summary' in source) {
    payload.resolution_summary = normalizeOptionalText(source.resolution_summary);
  }
  if ('close_reason' in source) {
    const closeReason = normalizeOptionalText(source.close_reason);
    if (closeReason !== null && !TICKET_CLOSE_REASONS.includes(closeReason)) {
      throw new Error('Motivo de cierre inválido.');
    }
    payload.close_reason = closeReason;
  }
  if ('resolved_at' in source) {
    payload.resolved_at = normalizeOptionalText(source.resolved_at);
  }
  if ('closed_at' in source) {
    payload.closed_at = normalizeOptionalText(source.closed_at);
  }

  const clearBugFields = 'category' in source && source.category !== 'bug';
  for (const field of BUG_FIELDS) {
    if (field in source) {
      payload[field] = clearBugFields ? null : normalizeOptionalText(source[field]);
    }
  }

  if (!Object.keys(payload).length) {
    throw new Error('No hay cambios válidos para guardar.');
  }

  return payload;
}

export function validateTicketAttachment(file) {
  const size = Number(file?.size);
  if (!file || !Number.isFinite(size) || size <= 0) {
    throw new Error('Seleccioná un archivo válido.');
  }
  if (size > MAX_ATTACHMENT_BYTES) {
    throw new Error(`"${file.name}" supera el límite de 10 MB por archivo.`);
  }
  const mime = String(file.type || '').trim().toLowerCase();
  const cleanName = String(file.name || '').trim();
  const dotIdx = cleanName.lastIndexOf('.');
  const ext = dotIdx > 0 ? cleanName.slice(dotIdx + 1).toLowerCase() : '';
  const mimeOk = ALLOWED_ATTACHMENT_MIMES.has(mime);
  const extOk = ALLOWED_ATTACHMENT_EXTS.has(ext);
  if (!mimeOk || !extOk) {
    throw new Error(`"${file.name}" tiene un formato no admitido. Usá imágenes (PNG, JPG, WebP o GIF), PDF, Word, Excel, CSV o TXT.`);
  }
  return true;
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
  return hydrateTicketAvatars((data ?? []).map(sortTicketRelations));
}

export async function createTicket(input = {}) {
  const payload = buildCreateTicketPayload(input);
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('tickets')
    .insert(payload)
    .select(TICKET_SELECT)
    .single();
  if (error) throw new Error(localizeError(error));
  return hydrateTicketAvatars(sortTicketRelations(data));
}

export async function updateTicket(id, changes = {}) {
  if (!id) throw new Error('Falta el identificador del ticket.');
  const payload = buildUpdateTicketPayload(changes);
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('tickets')
    .update(payload)
    .eq('id', id)
    .select(TICKET_SELECT)
    .single();
  if (error) throw new Error(localizeError(error));
  return hydrateTicketAvatars(sortTicketRelations(data));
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
  if (data?.author?.avatar_url) {
    const urlMap = await resolveAvatarUrls([data.author.avatar_url]);
    return { ...data, author: applyAvatarUrl(data.author, urlMap) };
  }
  return data;
}

export async function deleteTicketComment(id) {
  if (!id) throw new Error('Falta el identificador del comentario.');
  const supabase = requireSupabase();
  const { error } = await supabase.from('ticket_comments').delete().eq('id', id);
  if (error) throw new Error(localizeError(error));
}

export async function uploadTicketAttachments(ticketId, files = [], { commentId = null } = {}) {
  if (!ticketId) throw new Error('Falta el identificador del ticket.');
  const list = Array.from(files || []).filter(Boolean);
  if (!list.length) return [];

  for (const file of list) validateTicketAttachment(file);

  const supabase = requireSupabase();
  const uploaded = [];
  for (const file of list) {
    const cleanName = String(file.name || 'captura.png').trim().replace(/[^a-zA-Z0-9._-]+/g, '-');
    const path = `tickets/${ticketId}/${crypto.randomUUID()}-${cleanName}`;
    await uploadDocument(file, path);
    const { data, error } = await supabase
      .from('ticket_attachments')
      .insert({
        ticket_id: ticketId,
        comment_id: commentId,
        file_name: file.name || cleanName,
        file_path: path,
        mime_type: file.type || 'application/octet-stream',
        file_size: Number(file.size) || 0,
      })
      .select()
      .single();
    if (error) {
      await supabase.storage.from('erp-documents').remove([path]).catch(() => {});
      throw new Error(localizeError(error));
    }
    uploaded.push(data);
  }
  return uploaded;
}

export async function getTicketAttachmentUrl(filePath, { downloadName = null } = {}) {
  if (!filePath) throw new Error('Falta la ruta del archivo adjunto.');
  const cleanDownloadName = downloadName ? String(downloadName).trim() : '';
  if (cleanDownloadName) {
    const supabase = requireSupabase();
    const { data, error } = await supabase.storage
      .from('erp-documents')
      .createSignedUrl(filePath, 3600, { download: cleanDownloadName });
    if (error) throw error;
    return data.signedUrl;
  }
  return createDocumentSignedUrl(filePath, 3600);
}

export async function deleteTicketAttachment(attachment) {
  if (!attachment?.id) throw new Error('Falta el identificador del adjunto.');
  const supabase = requireSupabase();
  const { error } = await supabase.from('ticket_attachments').delete().eq('id', attachment.id);
  if (error) throw new Error(localizeError(error));
  if (attachment.file_path) {
    await supabase.storage.from('erp-documents').remove([attachment.file_path]).catch(() => {});
  }
}
