import { isSupabaseConfigured, supabase } from '../lib/supabase.js';
import { localizeError } from '../utils/errors.js';

const demoEmails = [
  { id: 'demo-mail-1', email: 'roman@estudiovune.com', is_primary: true, is_verified: true },
  { id: 'demo-mail-2', email: 'pergerroman20@gmail.com', is_primary: false, is_verified: true },
];

export async function listUserEmails(userId) {
  if (!isSupabaseConfigured()) return demoEmails.map((item) => ({ ...item }));
  const { data, error } = await supabase.from('user_emails')
    .select('id, email, is_primary, is_verified, verified_at, created_at')
    .eq('user_id', userId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true });
  if (error) throw new Error(localizeError(error));
  return data ?? [];
}

export async function addSecondaryEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(normalized)) throw new Error('Ingresá un correo válido.');
  if (!isSupabaseConfigured()) {
    if (demoEmails.length >= 3) throw new Error('La cuenta ya tiene el máximo de 3 correos.');
    if (demoEmails.some((item) => item.email.toLowerCase() === normalized)) throw new Error('Ese correo ya está asociado a la cuenta.');
    demoEmails.push({ id: `demo-mail-${Date.now()}`, email: normalized, is_primary: false, is_verified: false });
    return { email: normalized, is_verified: false };
  }
  const { data, error } = await supabase.functions.invoke('manage-user-emails', { body: { action: 'add_email', email: normalized } });
  if (error) throw new Error(localizeError(error));
  if (data?.error) throw new Error(localizeError(data.error, 'No se pudo agregar el correo.'));
  return data;
}

export async function resendEmailVerification(email) {
  if (!isSupabaseConfigured()) return { demo: true };
  const { data, error } = await supabase.functions.invoke('manage-user-emails', { body: { action: 'resend_verification', email } });
  if (error) throw new Error(localizeError(error));
  if (data?.error) throw new Error(localizeError(data.error, 'No se pudo reenviar el enlace.'));
  return data;
}

export async function removeSecondaryEmail(id) {
  if (!isSupabaseConfigured()) {
    const index = demoEmails.findIndex((item) => item.id === id && !item.is_primary);
    if (index < 0) throw new Error('Solo se pueden quitar correos alternativos.');
    demoEmails.splice(index, 1);
    return;
  }
  const { error, data } = await supabase.from('user_emails').delete().eq('id', id).eq('is_primary', false).select('id');
  if (error) throw new Error(localizeError(error));
  if (!data?.length) throw new Error('No se pudo quitar el correo alternativo.');
}

export async function verifySecondaryEmailToken(token) {
  if (!isSupabaseConfigured()) throw new Error('La validación de correos requiere conexión con Supabase.');
  const { data, error } = await supabase.functions.invoke('manage-user-emails', { body: { action: 'verify_token', token } });
  if (error) throw new Error(localizeError(error));
  if (data?.error) throw new Error(localizeError(data.error, 'No se pudo validar el correo.'));
  return data;
}
