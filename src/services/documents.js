import { requireSupabase } from '../lib/supabase.js';

const BUCKET = 'erp-documents';
const VALID_DOC_TYPES = ['invoice', 'receipt', 'contract', 'quote_pdf', 'brief', 'other'];
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_DOCUMENT_MIMES = new Set([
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
const ALLOWED_DOCUMENT_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt']);

export function validateDocumentFile(file) {
  const size = Number(file?.size);
  if (!file || !Number.isFinite(size) || size <= 0) {
    throw new Error('Seleccioná un archivo válido.');
  }
  if (size > MAX_DOCUMENT_BYTES) {
    throw new Error(`"${file.name}" supera el límite de 10 MB por archivo.`);
  }
  const mime = String(file.type || '').trim().toLowerCase();
  const cleanName = String(file.name || '').trim();
  const dotIdx = cleanName.lastIndexOf('.');
  const ext = dotIdx > 0 ? cleanName.slice(dotIdx + 1).toLowerCase() : '';
  const mimeOk = ALLOWED_DOCUMENT_MIMES.has(mime);
  const extOk = ALLOWED_DOCUMENT_EXTS.has(ext);
  if (!mimeOk || !extOk) {
    throw new Error(`"${file.name}" tiene un formato no admitido. Usá imágenes (PNG, JPG, WebP o GIF), PDF, Word, Excel, CSV o TXT.`);
  }
  return true;
}

function normalizeOptionalId(value) {
  const clean = String(value ?? '').trim();
  return clean || null;
}

export function buildCreateDocumentPayload(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const title = String(source.title ?? '').trim() || String(source.file_name ?? '').trim();
  if (!title) throw new Error('Falta el título del documento.');

  const file_url = String(source.file_url ?? '').trim() || String(source.file_path ?? '').trim();
  if (!file_url) throw new Error('Falta la ruta del archivo del documento.');

  const doc_type = String(source.doc_type ?? '').trim();
  if (!VALID_DOC_TYPES.includes(doc_type)) throw new Error('Tipo de documento inválido.');

  const uploadedBy = normalizeOptionalId(source.uploaded_by);
  return {
    title,
    file_url,
    doc_type,
    client_id: normalizeOptionalId(source.client_id),
    project_id: normalizeOptionalId(source.project_id),
    quote_id: normalizeOptionalId(source.quote_id),
    ...(uploadedBy ? { uploaded_by: uploadedBy } : {}),
  };
}

export async function listDocuments(filters = {}) {
  const supabase = requireSupabase();
  let query = supabase.from('documents').select('*').order('created_at', { ascending: false });
  for (const key of ['client_id', 'project_id', 'quote_id']) if (filters[key]) query = query.eq(key, filters[key]);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function createDocument(input) {
  const payload = buildCreateDocumentPayload(input);
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('documents').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function updateDocument(id, changes) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('documents').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteDocument(id) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('documents').delete().eq('id', id);
  if (error) throw error;
}

export async function uploadDocument(file, path) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false });
  if (error) throw error;
  return data;
}

export async function createDocumentSignedUrl(path, expiresIn = 3600) {
  const cleanPath = String(path || '').trim();
  if (!cleanPath) throw new Error('El documento no tiene una ruta de archivo válida.');
  const supabase = requireSupabase();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(cleanPath, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}
