import { requireSupabase } from '../lib/supabase.js';
import { localizeError } from '../utils/errors.js';

export const EXCHANGE_RATE_KEY = 'exchange_rate_usd_ars';

export async function getSetting(key) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('app_settings')
    .select('key, value_json, updated_by, updated_at')
    .eq('key', key)
    .maybeSingle();
  if (error) throw new Error(localizeError(error));
  return data ?? null;
}

export async function upsertSetting(key, valueJson) {
  if (!key) throw new Error('Falta la clave de configuración.');
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('app_settings')
    .upsert({ key, value_json: valueJson ?? {} }, { onConflict: 'key' })
    .select('key, value_json, updated_by, updated_at')
    .single();
  if (error) throw new Error(localizeError(error));
  return data;
}

export async function getExchangeRate() {
  const row = await getSetting(EXCHANGE_RATE_KEY);
  const rate = Number(row?.value_json?.rate);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

export async function setExchangeRate(rate) {
  const numeric = Number(rate);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    throw new Error('Ingresá un tipo de cambio válido mayor a 0.');
  }
  await upsertSetting(EXCHANGE_RATE_KEY, { rate: numeric });
  return numeric;
}
