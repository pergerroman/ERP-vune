import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';

const BUCKET = 'erp-documents';
const demoDocuments = [];
export async function listDocuments(filters = {}) {
  if (!isSupabaseConfigured()) return demoDocuments.filter((doc) => (!filters.client_id || doc.client_id === filters.client_id) && (!filters.project_id || doc.project_id === filters.project_id) && (!filters.quote_id || doc.quote_id === filters.quote_id));
  let query = supabase.from('documents').select('*').order('created_at', { ascending: false });
  for (const key of ['client_id', 'project_id', 'quote_id']) if (filters[key]) query = query.eq(key, filters[key]);
  const { data, error } = await query; if (error) throw error; return data ?? [];
}
export async function createDocument(input) {
  if (!isSupabaseConfigured()) { const doc = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...input }; demoDocuments.unshift(doc); return doc; }
  const { data, error } = await supabase.from('documents').insert(input).select().single(); if (error) throw error; return data;
}
export async function updateDocument(id, changes) {
  if (!isSupabaseConfigured()) return { id, ...changes };
  const { data, error } = await supabase.from('documents').update(changes).eq('id', id).select().single(); if (error) throw error; return data;
}
export async function deleteDocument(id) {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase.from('documents').delete().eq('id', id); if (error) throw error;
}
export async function uploadDocument(file, path) {
  if (!isSupabaseConfigured()) return { path, file };
  const { data, error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false }); if (error) throw error; return data;
}
export async function createDocumentSignedUrl(path, expiresIn = 3600) {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, expiresIn); if (error) throw error; return data.signedUrl;
}
