const translations = [
  [/invalid login credentials|invalid email or password/i, 'El correo o la contraseña son incorrectos.'],
  [/email not confirmed|email.*not.*confirmed/i, 'Tenés que validar tu correo antes de iniciar sesión.'],
  [/user already registered|already registered/i, 'Ese usuario ya está registrado.'],
  [/password should be at least\s*(\d+)?/i, (_, n) => `La contraseña debe tener al menos ${n || 8} caracteres.`],
  [/new password should be different|same password/i, 'La nueva contraseña debe ser distinta de la anterior.'],
  [/token has expired|otp_expired|expired.*token/i, 'El enlace venció. Pedí uno nuevo e intentá otra vez.'],
  [/rate limit|too many requests/i, 'Hiciste demasiados intentos en poco tiempo. Esperá un momento y volvé a probar.'],
  [/permission denied|row-level security|row level security|rls/i, 'No tenés permiso para realizar esta acción.'],
  [/duplicate key|unique constraint|already exists/i, 'Ya existe un registro con esos datos.'],
  [/foreign key|violates.*constraint/i, 'No se puede completar la acción porque hay datos relacionados.'],
  [/failed to fetch|networkerror|network request failed|fetch failed/i, 'No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.'],
  [/payload too large|file size.*exceed|entity too large/i, 'El archivo supera el tamaño permitido.'],
  [/mime type|unsupported.*type|invalid.*file.*type/i, 'El formato del archivo no está permitido.'],
];

export function localizeError(error, fallback = 'Ocurrió un error inesperado. Volvé a intentarlo.') {
  const message = typeof error === 'string' ? error : error?.message || error?.error_description || error?.hint || '';
  if (!message) return fallback;
  for (const [pattern, translation] of translations) {
    const match = message.match(pattern);
    if (match) return typeof translation === 'function' ? translation(...match) : translation;
  }
  // Preserve clear messages already written in Spanish; unknown raw server text is never shown.
  if (/[áéíóúñ¿¡]/i.test(message) || /^(No |El |La |Los |Las |Una |Ingresá|Elegí|Esta cuenta|Ese correo|Solo se pueden|Solo se permite|Acceso denegado)/i.test(message)) return message;
  return fallback;
}
