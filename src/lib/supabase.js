import { createClient } from '@supabase/supabase-js';

const url = import.meta.env?.VITE_SUPABASE_URL?.trim();
const key = import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim();

export const hasSupabaseCredentials = Boolean(url && key && !url.includes('tu-proyecto') && !key.includes('tu-publishable'));
export const isSupabaseConfigured = () => hasSupabaseCredentials;

export const supabase = hasSupabaseCredentials
  ? createClient(url, key, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
      },
    })
  : null;

export function requireSupabase() {
  if (!supabase || !hasSupabaseCredentials) {
    throw new Error('El sistema no está conectado al servidor de datos. Contactá al administrador.');
  }
  return supabase;
}
