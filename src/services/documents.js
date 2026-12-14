import { requireSupabase } from '../lib/supabase.js';

const BUCKET = 'erp-documents';

export async function listDocuments(filters = {}) {
  const supabase = requireSupabase();
  let query = supabase.from('documents').select('*').order('created_at', { ascending: false });
  for (const key of ['client_id', 'project_id', 'quote_id']) if (filters[key]) query = query.eq(key, filters[key]);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function createDocument(input) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('documents').insert(input).select().single();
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
  const supabase = requireSupabase();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}
