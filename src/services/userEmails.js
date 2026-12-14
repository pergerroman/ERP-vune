import { requireSupabase } from '../lib/supabase.js';
import { localizeError } from '../utils/errors.js';

export async function listUserEmails(userId) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('user_emails')
    .select('id, email, is_primary, is_verified, verified_at, created_at')
    .eq('user_id', userId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true });
  if (error) throw new Error(localizeError(error));
  return data ?? [];
}

export async function addSecondaryEmail(email) {
  const supabase = requireSupabase();
  const normalized = String(email || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(normalized)) throw new Error('Ingresá un correo válido.');
  const { data, error } = await supabase.functions.invoke('manage-user-emails', { body: { action: 'add_email', email: normalized } });
  if (error) throw new Error(localizeError(error));
  if (data?.error) throw new Error(localizeError(data.error, 'No se pudo agregar el correo.'));
  return data;
}

export async function resendEmailVerification(email) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.functions.invoke('manage-user-emails', { body: { action: 'resend_verification', email } });
  if (error) throw new Error(localizeError(error));
  if (data?.error) throw new Error(localizeError(data.error, 'No se pudo reenviar el enlace.'));
  return data;
}

export async function removeSecondaryEmail(id) {
  const supabase = requireSupabase();
  const { error, data } = await supabase.from('user_emails').delete().eq('id', id).eq('is_primary', false).select('id');
  if (error) throw new Error(localizeError(error));
  if (!data?.length) throw new Error('No se pudo quitar el correo alternativo.');
}

export async function verifySecondaryEmailToken(token) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.functions.invoke('manage-user-emails', { body: { action: 'verify_token', token } });
  if (error) throw new Error(localizeError(error));
  if (data?.error) throw new Error(localizeError(data.error, 'No se pudo validar el correo.'));
  return data;
}
