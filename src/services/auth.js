import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';
import { localizeError } from '../utils/errors.js';

export const DEFAULT_BACKGROUND_COLORS = [
  { id: 'BG-01', name: 'Crema Vuné', hex_color: '#F6F3EC', position: 1 },
  { id: 'BG-02', name: 'Blanco Cálido', hex_color: '#F7F7F4', position: 2 },
  { id: 'BG-03', name: 'Papel Algodón', hex_color: '#FBF9F5', position: 3 },
  { id: 'BG-04', name: 'Arena Suave', hex_color: '#EFE7DA', position: 4 },
  { id: 'BG-05', name: 'Lino Natural', hex_color: '#ECE7DE', position: 5 },
  { id: 'BG-06', name: 'Terracota Pálida', hex_color: '#F5E8E1', position: 6 },
  { id: 'BG-07', name: 'Durazno Tiza', hex_color: '#F7ECE4', position: 7 },
  { id: 'BG-08', name: 'Ocre Claro', hex_color: '#F4EFE0', position: 8 },
  { id: 'BG-09', name: 'Salvia Suave', hex_color: '#EEF1E6', position: 9 },
  { id: 'BG-10', name: 'Menta Mineral', hex_color: '#E8F2EE', position: 10 },
  { id: 'BG-11', name: 'Celeste Bruma', hex_color: '#E7F4F7', position: 11 },
  { id: 'BG-12', name: 'Glaciar Claro', hex_color: '#EDF2F7', position: 12 },
  { id: 'BG-13', name: 'Lavanda Papel', hex_color: '#F1EDF6', position: 13 },
  { id: 'BG-14', name: 'Rosa Arcilla', hex_color: '#F6EBF0', position: 14 },
  { id: 'BG-15', name: 'Piedra Clara', hex_color: '#ECECEA', position: 15 },
];

export async function getSession() {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(localizeError(error));
  return data.session;
}

export async function signIn(email, password) {
  if (!isSupabaseConfigured()) throw new Error('El inicio de sesión requiere conexión con Supabase.');
  const normalized = String(email ?? '').trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithPassword({ email: normalized, password });
  if (!error && data?.session) return data.session;

  // Permitir inicio de sesión con cualquier correo alternativo verificado del usuario
  const { data: fnData, error: fnError } = await supabase.functions.invoke('manage-user-emails', {
    body: { action: 'sign_in', email: normalized, password },
  });
  if (fnError || !fnData?.ok || !fnData?.session?.access_token) {
    throw new Error(localizeError(fnError || fnData?.error || error, 'El correo o la contraseña son incorrectos.'));
  }
  const { data: sessionData, error: setErr } = await supabase.auth.setSession({
    access_token: fnData.session.access_token,
    refresh_token: fnData.session.refresh_token,
  });
  if (setErr || !sessionData?.session) throw new Error(localizeError(setErr, 'No se pudo iniciar la sesión.'));
  return sessionData.session;
}

export async function signOut() {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(localizeError(error));
}

export async function resetPassword(email) {
  if (!isSupabaseConfigured()) throw new Error('El restablecimiento de contraseña requiere conexión con Supabase.');
  const normalized = String(email ?? '').trim().toLowerCase();
  const { data, error } = await supabase.functions.invoke('manage-user-emails', {
    body: { action: 'reset_password', email: normalized, redirectTo: window.location.origin },
  });
  if (!error && data?.ok) return;
  const fallback = await supabase.auth.resetPasswordForEmail(normalized, { redirectTo: window.location.origin });
  if (fallback.error) throw new Error(localizeError(fallback.error));
}

export async function updatePassword(password) {
  if (!isSupabaseConfigured()) throw new Error('La actualización de contraseña requiere conexión con Supabase.');
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(localizeError(error));
  return data.user;
}

export async function getCurrentProfile(userId) {
  if (!isSupabaseConfigured() || !userId) return null;
  const { data, error } = await supabase.from('profiles')
    .select('id, user_code, full_name, role, avatar_initials, avatar_url, background_color_id, workday_start_time, workday_end_time, timezone, email_eod_enabled, inicio_layout_json')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(localizeError(error));
  if (!data || !['admin', 'designer'].includes(data.role)) {
    throw new Error('Esta cuenta no tiene acceso al equipo interno del ERP.');
  }
  return data;
}

export const getInternalProfile = getCurrentProfile;

export async function updateInternalProfile(userId, changes) {
  if (!isSupabaseConfigured()) return { id: userId, ...changes };
  const { data, error } = await supabase.from('profiles').update(changes).eq('id', userId).select('id, user_code, full_name, role, avatar_initials, avatar_url, background_color_id, timezone, workday_start_time, workday_end_time, email_eod_enabled, inicio_layout_json').single();
  if (error) throw new Error(localizeError(error));
  return data;
}


export async function listInternalProfiles() {
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await supabase.from('profiles').select('id, full_name, role, avatar_initials, avatar_url, background_color_id').in('role', ['admin', 'designer']).order('full_name');
  if (error) throw new Error(localizeError(error));
  return data ?? [];
}

export async function listBackgroundColors() {
  if (!isSupabaseConfigured()) return DEFAULT_BACKGROUND_COLORS.map((color) => ({ ...color }));
  const { data, error } = await supabase.from('background_colors').select('id, name, hex_color, position').order('position');
  if (error) throw new Error(localizeError(error));
  return data?.length ? data : DEFAULT_BACKGROUND_COLORS.map((color) => ({ ...color }));
}

export async function uploadProfileAvatar(userId, file) {
  if (!file) throw new Error('Elegí una foto para subir.');
  const allowed = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  if (!allowed[file.type]) throw new Error('La foto debe estar en formato JPG, PNG o WebP.');
  if (file.size > 2 * 1024 * 1024) throw new Error('La foto no puede pesar más de 2 MB.');
  if (!isSupabaseConfigured()) {
    const url = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('No se pudo leer la foto.')); reader.readAsDataURL(file); });
    return { profile: { id: userId, avatar_url: url }, avatar_url: url };
  }
  const path = `${userId}/avatar-${Date.now()}.${allowed[file.type]}`;
  const { data, error } = await supabase.storage.from('user-avatars').upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw new Error(localizeError(error));
  const { data: publicData } = supabase.storage.from('user-avatars').getPublicUrl(data.path);
  const avatar_url = publicData.publicUrl;
  const profile = await updateInternalProfile(userId, { avatar_url });
  return { profile, avatar_url };
}

export async function removeProfileAvatar(userId) {
  return updateInternalProfile(userId, { avatar_url: null });
}

export function onAuthStateChange(callback) {
  if (!isSupabaseConfigured()) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
  return () => data.subscription.unsubscribe();
}
