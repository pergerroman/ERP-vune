import { requireSupabase } from '../lib/supabase.js';
import { normalizeHex } from '../utils/colors.js';
import { formatCuit, isValidCuit, normalizeSafeHttpUrl } from '../utils/formatters.js';

const CLIENT_COLUMNS = 'id, client_code, name, abbreviation, tax_id_cuit, industry, is_active, contact_name, contact_email, contact_phone, drive_folder_url, website_url, notes, monthly_hour_limit, color_hex, owner_id, created_at';

function sanitizeClientFields(input, { isUpdate = false } = {}) {
  const payload = {};

  if (!isUpdate || 'name' in input) {
    const name = String(input.name ?? '').trim();
    if (!name) throw new Error('Ingresá el nombre del cliente.');
    payload.name = name;
  }
  if (!isUpdate || 'abbreviation' in input) {
    const abbreviation = String(input.abbreviation ?? '').trim().toUpperCase();
    if (!abbreviation) throw new Error('Ingresá una abreviatura para el cliente.');
    payload.abbreviation = abbreviation;
  }
  if (!isUpdate || 'tax_id_cuit' in input) {
    const rawCuit = String(input.tax_id_cuit ?? '').trim();
    if (rawCuit && !isValidCuit(rawCuit)) {
      throw new Error('Ingresá un CUIT válido (00-00000000-0).');
    }
    payload.tax_id_cuit = rawCuit ? formatCuit(rawCuit) : null;
  }
  if (!isUpdate || 'industry' in input) {
    payload.industry = input.industry?.trim() || null;
  }
  if ('is_active' in input) {
    payload.is_active = Boolean(input.is_active);
  }
  if (!isUpdate || 'contact_name' in input) {
    payload.contact_name = input.contact_name?.trim() || null;
  }
  if (!isUpdate || 'contact_email' in input) {
    payload.contact_email = input.contact_email?.trim() || null;
  }
  if (!isUpdate || 'contact_phone' in input) {
    payload.contact_phone = input.contact_phone?.trim() || null;
  }
  if (!isUpdate || 'drive_folder_url' in input) {
    const rawUrl = String(input.drive_folder_url ?? '').trim();
    if (!rawUrl) {
      payload.drive_folder_url = null;
    } else {
      const safeUrl = normalizeSafeHttpUrl(rawUrl);
      if (!safeUrl) throw new Error('Ingresá un enlace válido para la carpeta de Drive (https://...).');
      payload.drive_folder_url = safeUrl;
    }
  }
  if (!isUpdate || 'website_url' in input) {
    const rawWeb = String(input.website_url ?? '').trim();
    if (!rawWeb) {
      payload.website_url = null;
    } else {
      const safeWeb = normalizeSafeHttpUrl(rawWeb);
      if (!safeWeb) throw new Error('Ingresá un enlace válido para el sitio web (https://...).');
      payload.website_url = safeWeb;
    }
  }
  if (!isUpdate || 'notes' in input) {
    payload.notes = input.notes?.trim() || null;
  }
  if (!isUpdate || 'monthly_hour_limit' in input) {
    const rawLimit = input.monthly_hour_limit;
    if (rawLimit === '' || rawLimit === null || rawLimit === undefined) {
      payload.monthly_hour_limit = null;
    } else {
      const limit = Number(rawLimit);
      if (!Number.isFinite(limit) || limit <= 0) {
        throw new Error('El límite mensual de horas debe ser mayor a 0.');
      }
      payload.monthly_hour_limit = limit;
    }
  }
  if (!isUpdate || 'color_hex' in input) {
    const rawColor = String(input.color_hex ?? '').trim();
    if (!rawColor) {
      payload.color_hex = null;
    } else {
      const normalized = normalizeHex(rawColor);
      if (!normalized) throw new Error('Ingresá un color hexadecimal válido (#RRGGBB).');
      payload.color_hex = normalized;
    }
  }
  if (!isUpdate || 'owner_id' in input) {
    payload.owner_id = input.owner_id || null;
  }

  return payload;
}

export async function listClients({ activeOnly = true } = {}) {
  const supabase = requireSupabase();
  let query = supabase.from('clients').select(CLIENT_COLUMNS).order('name');
  if (activeOnly) query = query.eq('is_active', true);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function createClient(input) {
  const supabase = requireSupabase();
  const payload = sanitizeClientFields(input, { isUpdate: false });
  const { data, error } = await supabase.from('clients').insert(payload).select(CLIENT_COLUMNS).single();
  if (error) throw error;
  return data;
}

export async function updateClient(id, changes) {
  const supabase = requireSupabase();
  const payload = sanitizeClientFields(changes, { isUpdate: true });
  const { data, error } = await supabase.from('clients').update(payload).eq('id', id).select(CLIENT_COLUMNS).single();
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

export async function convertProspectToClient(prospectId, { abbreviation, tax_id_cuit = '', industry = '', owner_id = null, color_hex = null, monthly_hour_limit = null, drive_folder_url = '', website_url = '' } = {}) {
  const supabase = requireSupabase();
  const cleanCuit = tax_id_cuit?.trim() ? formatCuit(tax_id_cuit) : null;
  if (cleanCuit && !isValidCuit(cleanCuit)) {
    throw new Error('Ingresá un CUIT válido (00-00000000-0).');
  }
  const { data: clientId, error } = await supabase.rpc('convert_prospect_to_client', {
    p_prospect_id: prospectId,
    p_abbreviation: abbreviation,
    p_tax_id_cuit: cleanCuit,
    p_industry: industry || null,
    p_quote_id: null,
  });
  if (error) throw error;

  const extra = {};
  if (owner_id) extra.owner_id = owner_id;
  if (color_hex) extra.color_hex = color_hex;
  if (monthly_hour_limit) extra.monthly_hour_limit = monthly_hour_limit;
  if (drive_folder_url?.trim()) extra.drive_folder_url = drive_folder_url.trim();
  if (website_url?.trim()) extra.website_url = website_url.trim();
  if (Object.keys(extra).length) {
    return updateClient(clientId, extra);
  }

  const { data, error: clientError } = await supabase.from('clients').select(CLIENT_COLUMNS).eq('id', clientId).single();
  if (clientError) throw clientError;
  return data;
}
