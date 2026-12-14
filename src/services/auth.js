import { supabase } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../lib/supabase.js';
import { localizeError } from '../utils/errors.js';

export const DEFAULT_BACKGROUND_COLORS = [
  { id: 'BG-01', code: 'BG-01', name: 'Negro Vuné',    hex_color: '#1E1E1E', text_color: '#F6F3EC', position: 1,  is_default: true },
  { id: 'BG-02', code: 'BG-02', name: 'Marrón Tierra', hex_color: '#5B3321', text_color: '#F6F3EC', position: 2,  is_default: false },
  { id: 'BG-03', code: 'BG-03', name: 'Naranja Vuné',  hex_color: '#BC5727', text_color: '#F6F3EC', position: 3,  is_default: false },
  { id: 'BG-04', code: 'BG-04', name: 'Bordó Vuné',    hex_color: '#A1315B', text_color: '#F6F3EC', position: 4,  is_default: false },
  { id: 'BG-05', code: 'BG-05', name: 'Verde Oliva',   hex_color: '#6E7548', text_color: '#F6F3EC', position: 5,  is_default: false },
  { id: 'BG-06', code: 'BG-06', name: 'Celeste Vuné',  hex_color: '#32C8E1', text_color: '#1E1E1E', position: 6,  is_default: false },
  { id: 'BG-07', code: 'BG-07', name: 'Rosa Vuné',     hex_color: '#EFBDF9', text_color: '#1E1E1E', position: 7,  is_default: false },
  { id: 'BG-08', code: 'BG-08', name: 'Azul Petróleo', hex_color: '#1E5B70', text_color: '#F6F3EC', position: 8,  is_default: false },
  { id: 'BG-09', code: 'BG-09', name: 'Índigo Tinta',  hex_color: '#39487A', text_color: '#F6F3EC', position: 9,  is_default: false },
  { id: 'BG-10', code: 'BG-10', name: 'Ciruela',       hex_color: '#6E3562', text_color: '#F6F3EC', position: 10, is_default: false },
  { id: 'BG-11', code: 'BG-11', name: 'Terracota',     hex_color: '#C96D4B', text_color: '#F6F3EC', position: 11, is_default: false },
  { id: 'BG-12', code: 'BG-12', name: 'Mostaza Ocre',  hex_color: '#C89B3C', text_color: '#1E1E1E', position: 12, is_default: false },
  { id: 'BG-13', code: 'BG-13', name: 'Salvia',        hex_color: '#979E6C', text_color: '#1E1E1E', position: 13, is_default: false },
  { id: 'BG-14', code: 'BG-14', name: 'Turquesa Sur',  hex_color: '#2B8A8E', text_color: '#F6F3EC', position: 14, is_default: false },
  { id: 'BG-15', code: 'BG-15', name: 'Piedra Cálida', hex_color: '#6B655E', text_color: '#F6F3EC', position: 15, is_default: false },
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
  const { data, error } = await supabase.from('background_colors').select('id, code, name, hex_color, text_color, position, is_default').order('position');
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
