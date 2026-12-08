import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';
import { clients as demoClients, prospects as demoProspects } from '../data/mock-data.js';
import { recordAuditEvent } from './auditLogs.js';

export async function listClients({ activeOnly = true } = {}) {
  if (!isSupabaseConfigured()) return demoClients.filter((client) => !activeOnly || client.is_active !== false);
  let query = supabase.from('clients').select('id, client_code, name, abbreviation, tax_id_cuit, industry, is_active, created_at').order('name');
  if (activeOnly) query = query.eq('is_active', true);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function createClient(input) {
  if (!isSupabaseConfigured()) {
    const nextNum = demoClients.reduce((max, item) => Math.max(max, Number(String(item.client_code || '').replace(/\D/g, '')) || 0), 0) + 1;
    const client = { id: crypto.randomUUID(), client_code: `CLI-${String(nextNum).padStart(4, '0')}`, ...input, is_active: true, created_at: new Date().toISOString() };
    demoClients.unshift(client);
    return client;
  }
  const { data, error } = await supabase.from('clients').insert({
    name: input.name.trim(), abbreviation: input.abbreviation.trim().toUpperCase(),
    tax_id_cuit: input.tax_id_cuit?.trim() || null, industry: input.industry?.trim() || null,
  }).select().single();
  if (error) throw error;
  return data;
}
export async function updateClient(id, changes) {
  if (!isSupabaseConfigured()) { const item = demoClients.find((client) => client.id === id); if (item) Object.assign(item, changes); return item ?? null; }
  const { data, error } = await supabase.from('clients').update(changes).eq('id', id).select().single(); if (error) throw error; return data;
}
export async function deleteClient(id) {
  if (!isSupabaseConfigured()) { const i = demoClients.findIndex((client) => client.id === id); if (i >= 0) demoClients.splice(i, 1); return; }
  const { error } = await supabase.from('clients').delete().eq('id', id); if (error) throw error;
}

export async function listProspects() {
  if (!isSupabaseConfigured()) return demoProspects;
  const { data, error } = await supabase.from('prospects')
    .select('id, contact_name, company_name, email, phone, notes, converted_client_id, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createProspect(input) {
  if (!isSupabaseConfigured()) {
    const prospect = { id: crypto.randomUUID(), ...input, created_at: new Date().toISOString() };
    demoProspects.unshift(prospect);
    return prospect;
  }
  const { data, error } = await supabase.from('prospects').insert({
    contact_name: input.contact_name.trim(), company_name: input.company_name?.trim() || null,
    email: input.email?.trim() || null, phone: input.phone?.trim() || null, notes: input.notes?.trim() || null,
  }).select().single();
  if (error) throw error;
  return data;
}
export async function updateProspect(id, changes) {
  if (!isSupabaseConfigured()) { const item = demoProspects.find((prospect) => prospect.id === id); if (item) Object.assign(item, changes); return item ?? null; }
  const { data, error } = await supabase.from('prospects').update(changes).eq('id', id).select().single(); if (error) throw error; return data;
}
export async function deleteProspect(id) {
  if (!isSupabaseConfigured()) { const i = demoProspects.findIndex((prospect) => prospect.id === id); if (i >= 0) demoProspects.splice(i, 1); return; }
  const { error } = await supabase.from('prospects').delete().eq('id', id); if (error) throw error;
}

export async function convertProspectToClient(prospectId, { abbreviation, tax_id_cuit = '', industry = '' } = {}) {
  if (!isSupabaseConfigured()) {
    const prospect = demoProspects.find((item) => item.id === prospectId);
    if (!prospect) throw new Error('No se encontró el prospecto.');
    if (prospect.converted_client_id) return demoClients.find((item) => item.id === prospect.converted_client_id);
    const client = await createClient({ name: prospect.company_name?.trim() || prospect.contact_name, abbreviation, tax_id_cuit, industry });
    prospect.converted_client_id = client.id;
    recordAuditEvent({ table_name: 'prospects', record_id: prospect.id, action: 'UPDATE', old_data: { converted_client_id: null }, new_data: { converted_client_id: client.id }, changed_fields: ['converted_client_id'] });
    recordAuditEvent({ table_name: 'clients', record_id: client.id, record_code: client.client_code, action: 'INSERT', new_data: client, changed_fields: Object.keys(client) });
    return client;
  }
  const { data: clientId, error } = await supabase.rpc('convert_prospect_to_client', {
    p_prospect_id: prospectId, p_abbreviation: abbreviation, p_tax_id_cuit: tax_id_cuit || null, p_industry: industry || null, p_quote_id: null,
  });
  if (error) throw error;
  const { data, error: clientError } = await supabase.from('clients').select('*').eq('id', clientId).single();
  if (clientError) throw clientError;
  return data;
}
