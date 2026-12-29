import { normalizeHex } from './colors.js';

const DEFAULT_TIMEZONE = 'America/Argentina/Buenos_Aires';

export function formatCuit(raw = '') {
  const digits = String(raw ?? '').replace(/\D/g, '').slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return digits;
  if (digits.length <= 10) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`;
}

export function isValidCuit(raw = '') {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return true;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length !== 11) return false;
  return /^\d{2}-\d{8}-\d$/.test(formatCuit(digits));
}

export function bindCuitInput(input) {
  if (!input || typeof input.addEventListener !== 'function') return () => {};
  const apply = () => {
    const formatted = formatCuit(input.value);
    if (input.value !== formatted) input.value = formatted;
  };
  if (input.value) apply();
  input.addEventListener('input', apply);
  input.addEventListener('blur', apply);
  return () => {
    input.removeEventListener('input', apply);
    input.removeEventListener('blur', apply);
  };
}

export function formatMoney(amount, currency = 'ARS') {
  const numeric = Number(amount);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  const upper = String(currency ?? 'ARS').trim().toUpperCase();
  const symbol = upper === 'USD' || upper === 'U$D' ? 'U$D' : '$';
  return safe < 0 ? `-${symbol} ${formatted}` : `${symbol} ${formatted}`;
}

export function toArs(amount, currency = 'ARS', usdArsRate = null) {
  const numeric = Number(amount) || 0;
  const upper = String(currency ?? 'ARS').trim().toUpperCase();
  if (upper === 'USD' || upper === 'U$D') {
    const rate = Number(usdArsRate);
    return Number.isFinite(rate) && rate > 0 ? numeric * rate : null;
  }
  return numeric;
}

export function formatClockTime(dateInput, timeFormat = '24h', timezone = DEFAULT_TIMEZONE) {
  if (!dateInput) return '—';
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  const baseOptions = timeFormat === '12h'
    ? { hour: '2-digit', minute: '2-digit', hour12: true }
    : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  try {
    return new Intl.DateTimeFormat('es-AR', { ...baseOptions, timeZone: timezone || DEFAULT_TIMEZONE }).format(date);
  } catch {
    return new Intl.DateTimeFormat('es-AR', baseOptions).format(date);
  }
}

export function formatDateTime(dateInput, timeFormat = '24h', timezone = DEFAULT_TIMEZONE) {
  if (!dateInput) return '—';
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  const dateOptions = { day: '2-digit', month: 'short', year: 'numeric' };
  let dateLabel;
  try {
    dateLabel = new Intl.DateTimeFormat('es-AR', { ...dateOptions, timeZone: timezone || DEFAULT_TIMEZONE }).format(date);
  } catch {
    dateLabel = new Intl.DateTimeFormat('es-AR', dateOptions).format(date);
  }
  return `${dateLabel} ${formatClockTime(date, timeFormat, timezone)}`;
}

export function formatDurationHM(totalSeconds) {
  const mins = Math.max(0, Math.floor((Number(totalSeconds) || 0) / 60));
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function localDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function relativeLuminance(hex) {
  const channels = [1, 3, 5].map((offset) => {
    const srgb = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

const LUMINANCE_INK = relativeLuminance('#1E1E1E');
const LUMINANCE_CREAM = relativeLuminance('#F6F3EC');

export function getContrastText(hexColor) {
  const normalized = normalizeHex(hexColor);
  if (!normalized) return '#1E1E1E';
  const lum = relativeLuminance(normalized);
  const contrastInk = (Math.max(lum, LUMINANCE_INK) + 0.05) / (Math.min(lum, LUMINANCE_INK) + 0.05);
  const contrastCream = (Math.max(lum, LUMINANCE_CREAM) + 0.05) / (Math.min(lum, LUMINANCE_CREAM) + 0.05);
  return contrastInk >= contrastCream ? '#1E1E1E' : '#F6F3EC';
}

export function normalizeSafeHttpUrl(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function sanitizeCsvCell(value) {
  const str = String(value ?? '');
  if (/^[\s]*[=+\-@\t\r]/.test(str) && !/^-?\d+(\.\d+)?$/.test(str)) {
    return `'${str}`;
  }
  return str;
}
