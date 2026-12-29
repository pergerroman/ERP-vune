import { normalizeHex } from './colors.js';

export const DEFAULT_TIMEZONE = 'America/Argentina/Buenos_Aires';

const PURE_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PARTS_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

function buildValidatedLocalNoon(year, month, day) {
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    parsed.getFullYear() !== year
    || parsed.getMonth() !== month - 1
    || parsed.getDate() !== day
  ) {
    return new Date(Number.NaN);
  }
  return parsed;
}

export function parseLocalDate(input) {
  if (input === null || input === undefined || input === '') return new Date(Number.NaN);
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? new Date(Number.NaN) : new Date(input.getTime());
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return new Date(Number.NaN);
    const match = PURE_DATE_RE.exec(trimmed);
    if (match) {
      return buildValidatedLocalNoon(Number(match[1]), Number(match[2]), Number(match[3]));
    }
    return new Date(trimmed);
  }
  return new Date(input);
}

function getZonedDateTimeParts(date, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hour = Number(byType.hour) === 24 ? 0 : Number(byType.hour);
  return {
    year: Number(byType.year),
    month: Number(byType.month),
    day: Number(byType.day),
    hour,
    minute: Number(byType.minute),
    second: Number(byType.second),
  };
}

function getZonedPartsAsUtcMs(utcMs, timezone) {
  const p = getZonedDateTimeParts(new Date(utcMs), timezone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
}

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

export function localDateKey(date = new Date(), timezone = null) {
  if (date === null || date === '') return '';
  if (typeof date === 'string') {
    const trimmed = date.trim();
    if (!trimmed) return '';
    if (PURE_DATE_RE.test(trimmed)) {
      const parsed = parseLocalDate(trimmed);
      return Number.isNaN(parsed.getTime()) ? '' : trimmed;
    }
  }
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  if (timezone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(d);
      const year = parts.find((part) => part.type === 'year')?.value;
      const month = parts.find((part) => part.type === 'month')?.value;
      const day = parts.find((part) => part.type === 'day')?.value;
      if (year && month && day) return `${year}-${month}-${day}`;
    } catch {
      // Fallback al calendario local si la zona horaria es inválida
    }
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatTimeInputInTimezone(dateInput, timezone = DEFAULT_TIMEZONE) {
  if (!dateInput) return '';
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || DEFAULT_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const rawHour = parts.find((part) => part.type === 'hour')?.value ?? '00';
    const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
    const minute = (parts.find((part) => part.type === 'minute')?.value ?? '00').padStart(2, '0');
    return `${hour}:${minute}`;
  } catch {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

export function parseZonedDateTime(dateStr, timeStr, timezone = DEFAULT_TIMEZONE) {
  const dateMatch = PURE_DATE_RE.exec(String(dateStr ?? '').trim());
  const timeMatch = TIME_PARTS_RE.exec(String(timeStr ?? '').trim());
  if (!dateMatch || !timeMatch) return new Date(Number.NaN);

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = timeMatch[3] ? Number(timeMatch[3]) : 0;

  if (
    Number.isNaN(buildValidatedLocalNoon(year, month, day).getTime())
    || hour < 0 || hour > 23
    || minute < 0 || minute > 59
    || second < 0 || second > 59
  ) {
    return new Date(Number.NaN);
  }

  const targetTz = timezone || DEFAULT_TIMEZONE;
  const targetUtcGuess = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  try {
    const offset1 = getZonedPartsAsUtcMs(targetUtcGuess, targetTz) - targetUtcGuess;
    const pass1 = targetUtcGuess - offset1;
    const offset2 = getZonedPartsAsUtcMs(pass1, targetTz) - pass1;
    return new Date(targetUtcGuess - offset2);
  } catch {
    return new Date(year, month - 1, day, hour, minute, second, 0);
  }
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
