import { DEFAULT_TIMEZONE, parseLocalDate } from './formatters.js';

export function escapeHtml(value = '') {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function formatDate(date, options = { day: '2-digit', month: 'short', year: 'numeric' }, timezone = DEFAULT_TIMEZONE) {
  if (!date) return '—';
  const fmtOptions = options || { day: '2-digit', month: 'short', year: 'numeric' };
  const raw = typeof date === 'string' ? date.trim() : '';
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const localNoon = parseLocalDate(raw);
    if (Number.isNaN(localNoon.getTime())) return '—';
    return new Intl.DateTimeFormat('es-AR', fmtOptions).format(localNoon);
  }
  const parsed = date instanceof Date ? date : parseLocalDate(date);
  if (Number.isNaN(parsed.getTime())) return '—';
  const resolvedTz = fmtOptions.timeZone || timezone || DEFAULT_TIMEZONE;
  try {
    return new Intl.DateTimeFormat('es-AR', { ...fmtOptions, timeZone: resolvedTz }).format(parsed);
  } catch {
    return new Intl.DateTimeFormat('es-AR', fmtOptions).format(parsed);
  }
}
