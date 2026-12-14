import { requireSupabase } from '../lib/supabase.js';

export async function listClients({ activeOnly = true } = {}) {
  const supabase = requireSupabase();
  let query = supabase.from('clients').select('id, client_code, name, abbreviation, tax_id_cuit, industry, is_active, created_at').order('name');
  if (activeOnly) query = query.eq('is_active', true);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function createClient(input) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('clients').insert({
    name: input.name.trim(),
    abbreviation: input.abbreviation.trim().toUpperCase(),
    tax_id_cuit: input.tax_id_cuit?.trim() || null,
    industry: input.industry?.trim() || null,
  }).select().single();
  if (error) throw error;
  return data;
}

export async function updateClient(id, changes) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('clients').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteClient(id) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('clients').delete().eq('id', id);
  if (error) throw error;
}

export async function listProspects() {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('prospects')
    .select('id, contact_name, company_name, email, phone, notes, converted_client_id, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createProspect(input) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('prospects').insert({
    contact_name: input.contact_name.trim(),
    company_name: input.company_name?.trim() || null,
    email: input.email?.trim() || null,
    phone: input.phone?.trim() || null,
    notes: input.notes?.trim() || null,
  }).select().single();
  if (error) throw error;
  return data;
}

export async function updateProspect(id, changes) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('prospects').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteProspect(id) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('prospects').delete().eq('id', id);
  if (error) throw error;
}

export async function convertProspectToClient(prospectId, { abbreviation, tax_id_cuit = '', industry = '' } = {}) {
  const supabase = requireSupabase();
  const { data: clientId, error } = await supabase.rpc('convert_prospect_to_client', {
    p_prospect_id: prospectId,
    p_abbreviation: abbreviation,
    p_tax_id_cuit: tax_id_cuit || null,
    p_industry: industry || null,
    p_quote_id: null,
  });
  if (error) throw error;
  const { data, error: clientError } = await supabase.from('clients').select('*').eq('id', clientId).single();
  if (clientError) throw clientError;
  return data;
}
