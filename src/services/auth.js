import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';

export async function getSession() {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function signIn(email, password) {
  if (!isSupabaseConfigured()) throw new Error('El inicio de sesión requiere conexión con Supabase.');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.session;
}

export async function signOut() {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function resetPassword(email) {
  if (!isSupabaseConfigured()) throw new Error('El restablecimiento de contraseña requiere conexión con Supabase.');
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
  if (error) throw error;
}

export async function updatePassword(password) {
  if (!isSupabaseConfigured()) throw new Error('La actualización de contraseña requiere conexión con Supabase.');
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  return data.user;
}

export async function getCurrentProfile(userId) {
  if (!isSupabaseConfigured() || !userId) return null;
  const { data, error } = await supabase.from('profiles')
    .select('id, user_code, full_name, role, avatar_initials, workday_start_time, workday_end_time, timezone, email_eod_enabled')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data || !['admin', 'designer'].includes(data.role)) {
    throw new Error('Esta cuenta no tiene acceso al equipo interno del ERP.');
  }
  return data;
}

export const getInternalProfile = getCurrentProfile;

export async function updateInternalProfile(userId, changes) {
  if (!isSupabaseConfigured()) return { id: userId, ...changes };
  const { data, error } = await supabase.from('profiles').update(changes).eq('id', userId).select('id, full_name, role, avatar_initials, timezone, workday_start_time, workday_end_time, email_eod_enabled').single();
  if (error) throw error;
  return data;
}


export async function listInternalProfiles() {
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await supabase.from('profiles').select('id, full_name, role, avatar_initials').in('role', ['admin', 'designer']).order('full_name');
  if (error) throw error;
  return data ?? [];
}

export function onAuthStateChange(callback) {
  if (!isSupabaseConfigured()) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
  return () => data.subscription.unsubscribe();
}
