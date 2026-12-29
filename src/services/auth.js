import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase.js';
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

const AVATAR_BUCKET = 'user-avatars';
const AVATAR_SIGNED_URL_TTL_SECONDS = 3600;
const AVATAR_CACHE_TTL_MS = 45 * 60 * 1000;
const avatarUrlCache = new Map();

export function extractAvatarPath(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const supabaseMatch = raw.match(/\/storage\/v1\/object\/(?:public|sign)\/user-avatars\/([^?#]+)/i);
  if (supabaseMatch) {
    try {
      const decoded = decodeURIComponent(supabaseMatch[1]).replace(/^\/+/, '');
      return decoded || null;
    } catch {
      const clean = supabaseMatch[1].replace(/^\/+/, '');
      return clean || null;
    }
  }
  if (/^(?:https?:|data:|blob:|\/\/|\/)/i.test(raw)) return null;
  const cleanPath = raw.split(/[?#]/)[0].replace(/^\/+/, '');
  return cleanPath || null;
}

export function clearAvatarUrlCache() {
  avatarUrlCache.clear();
}

export async function resolveAvatarUrls(items = []) {
  const result = new Map();
  const rawItems = Array.isArray(items) ? items : Array.from(items ?? []);
  const rawToPath = new Map();
  const uniquePaths = [];
  const seenPaths = new Set();

  for (const item of rawItems) {
    if (typeof item !== 'string') continue;
    const raw = item.trim();
    if (!raw) continue;
    const path = extractAvatarPath(raw);
    if (!path) continue;
    rawToPath.set(raw, path);
    if (!seenPaths.has(path)) {
      seenPaths.add(path);
      uniquePaths.push(path);
    }
  }

  if (uniquePaths.length === 0) return result;

  const now = Date.now();
  const pathToUrl = new Map();
  const pathsToSign = [];

  for (const path of uniquePaths) {
    const cached = avatarUrlCache.get(path);
    if (cached && cached.expiresAt > now) {
      pathToUrl.set(path, cached.signedUrl);
    } else {
      if (cached) avatarUrlCache.delete(path);
      pathsToSign.push(path);
    }
  }

  if (pathsToSign.length > 0) {
    if (!supabase) {
      for (const path of pathsToSign) pathToUrl.set(path, null);
    } else {
      try {
        const { data, error } = await supabase.storage
          .from(AVATAR_BUCKET)
          .createSignedUrls(pathsToSign, AVATAR_SIGNED_URL_TTL_SECONDS);
        if (error || !Array.isArray(data)) {
          for (const path of pathsToSign) pathToUrl.set(path, null);
        } else {
          const returnedByPath = new Map();
          data.forEach((entry, idx) => {
            const key = entry?.path || pathsToSign[idx];
            if (key) returnedByPath.set(key, entry);
          });
          for (const path of pathsToSign) {
            const entry = returnedByPath.get(path);
            const signedUrl = entry && !entry.error && entry.signedUrl ? entry.signedUrl : null;
            pathToUrl.set(path, signedUrl);
            if (signedUrl) {
              avatarUrlCache.set(path, { signedUrl, expiresAt: now + AVATAR_CACHE_TTL_MS });
            }
          }
        }
      } catch {
        for (const path of pathsToSign) pathToUrl.set(path, null);
      }
    }
  }

  for (const path of uniquePaths) {
    result.set(path, pathToUrl.get(path) ?? null);
  }
  for (const [raw, path] of rawToPath.entries()) {
    result.set(raw, pathToUrl.get(path) ?? null);
  }
  return result;
}

async function hydrateProfilesAvatars(profiles) {
  const list = Array.isArray(profiles) ? profiles : (profiles ? [profiles] : []);
  const urls = list.map((p) => p?.avatar_url).filter(Boolean);
  const urlMap = await resolveAvatarUrls(urls);
  return list.map((p) => {
    if (!p || !p.avatar_url) return p;
    const path = extractAvatarPath(p.avatar_url);
    if (!path) return p;
    const signed = urlMap.has(p.avatar_url)
      ? urlMap.get(p.avatar_url)
      : (urlMap.has(path) ? urlMap.get(path) : null);
    return { ...p, avatar_url: signed ?? null };
  });
}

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
    body: { action: 'reset_password', email: normalized },
  });
  if (!error && data?.ok) return;
  const fallbackOptions = typeof window !== 'undefined' ? { redirectTo: window.location.origin } : undefined;
  const fallback = await supabase.auth.resetPasswordForEmail(normalized, fallbackOptions);
  if (fallback.error) throw new Error(localizeError(fallback.error));
}

export async function updatePassword(password) {
  if (!isSupabaseConfigured()) throw new Error('La actualización de contraseña requiere conexión con Supabase.');
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(localizeError(error));
  return data.user;
}

const PROFILE_COLUMNS = 'id, user_code, full_name, role, avatar_initials, avatar_url, background_color_id, workday_start_time, workday_end_time, timezone, time_format, email_eod_enabled, inicio_layout_json, onboarding_completed_at';

export async function getCurrentProfile(userId) {
  if (!isSupabaseConfigured() || !userId) return null;
  const { data, error } = await supabase.from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(localizeError(error));
  if (!data || !['admin', 'designer'].includes(data.role)) {
    throw new Error('Esta cuenta no tiene acceso al equipo interno del ERP.');
  }
  const [hydrated] = await hydrateProfilesAvatars([data]);
  return hydrated;
}

export const getInternalProfile = getCurrentProfile;

export async function updateInternalProfile(userId, changes) {
  const client = requireSupabase();
  if (changes && 'time_format' in changes && !['24h', '12h'].includes(changes.time_format)) {
    throw new Error('El formato horario debe ser 24h o 12h.');
  }
  const { data, error } = await client.from('profiles').update(changes).eq('id', userId).select(PROFILE_COLUMNS).single();
  if (error) throw new Error(localizeError(error));
  const [hydrated] = await hydrateProfilesAvatars([data]);
  return hydrated;
}


export async function listInternalProfiles() {
  const client = requireSupabase();
  const { data, error } = await client.from('profiles').select('id, full_name, role, avatar_initials, avatar_url, background_color_id').in('role', ['admin', 'designer']).order('full_name');
  if (error) throw new Error(localizeError(error));
  return hydrateProfilesAvatars(data ?? []);
}

export async function listBackgroundColors() {
  const client = requireSupabase();
  const { data, error } = await client.from('background_colors').select('id, code, name, hex_color, text_color, position, is_default').order('position');
  if (error) throw new Error(localizeError(error));
  return data?.length ? data : DEFAULT_BACKGROUND_COLORS.map((color) => ({ ...color }));
}

export async function uploadProfileAvatar(userId, file) {
  if (!file) throw new Error('Elegí una foto para subir.');
  const allowed = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  if (!allowed[file.type]) throw new Error('La foto debe estar en formato JPG, PNG o WebP.');
  if (file.size > 2 * 1024 * 1024) throw new Error('La foto no puede pesar más de 2 MB.');
  const client = requireSupabase();
  clearAvatarUrlCache();
  const path = `${userId}/avatar-${Date.now()}.${allowed[file.type]}`;
  const { data, error } = await client.storage.from(AVATAR_BUCKET).upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw new Error(localizeError(error));
  const avatar_path = data?.path || path;
  const profile = await updateInternalProfile(userId, { avatar_url: avatar_path });
  return { profile, avatar_url: profile?.avatar_url ?? null, avatar_path };
}

export async function removeProfileAvatar(userId) {
  clearAvatarUrlCache();
  return updateInternalProfile(userId, { avatar_url: null });
}

export function onAuthStateChange(callback) {
  if (!isSupabaseConfigured()) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
  return () => data.subscription.unsubscribe();
}
