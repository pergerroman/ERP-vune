import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatCuit,
  isValidCuit,
  bindCuitInput,
  formatMoney,
  toArs,
  formatClockTime,
  formatDateTime,
  formatDurationHM,
  localDateKey,
  getContrastText,
  normalizeSafeHttpUrl,
} from '../src/utils/formatters.js';

test('formatCuit aplica máscara progresiva 00-00000000-0', () => {
  assert.equal(formatCuit(''), '');
  assert.equal(formatCuit(null), '');
  assert.equal(formatCuit('2'), '2');
  assert.equal(formatCuit('20'), '20');
  assert.equal(formatCuit('201'), '20-1');
  assert.equal(formatCuit('201234'), '20-1234');
  assert.equal(formatCuit('2012345678'), '20-12345678');
  assert.equal(formatCuit('20123456789'), '20-12345678-9');
  assert.equal(formatCuit('20-12.345.678/999'), '20-12345678-9');
});

test('isValidCuit valida vacío opcional y formato de 11 dígitos', () => {
  assert.equal(isValidCuit(''), true);
  assert.equal(isValidCuit('   '), true);
  assert.equal(isValidCuit('20-12345678-9'), true);
  assert.equal(isValidCuit('20123456789'), true);
  assert.equal(isValidCuit('20-1234'), false);
  assert.equal(isValidCuit('2012345678'), false);
  assert.equal(isValidCuit('201234567890'), false);
  assert.equal(isValidCuit('abc'), false);
});

test('bindCuitInput aplica máscara en carga, input, blur y limpia listeners', () => {
  assert.equal(typeof bindCuitInput(null), 'function');

  const listeners = new Map();
  const mockInput = {
    value: '20123456789',
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type, fn) {
      if (listeners.get(type) === fn) listeners.delete(type);
    },
  };

  const cleanup = bindCuitInput(mockInput);
  assert.equal(mockInput.value, '20-12345678-9');
  assert.equal(listeners.has('input'), true);
  assert.equal(listeners.has('blur'), true);

  mockInput.value = '3071122334';
  listeners.get('input')();
  assert.equal(mockInput.value, '30-71122334');

  mockInput.value = '30711223345';
  listeners.get('blur')();
  assert.equal(mockInput.value, '30-71122334-5');

  cleanup();
  assert.equal(listeners.size, 0);
});

test('formatMoney formatea ARS y USD/U$D con decimales es-AR y negativos', () => {
  assert.equal(formatMoney(0), '$ 0,00');
  assert.equal(formatMoney(0, 'ARS'), '$ 0,00');
  assert.equal(formatMoney(1234567.89, 'ARS'), '$ 1.234.567,89');
  assert.equal(formatMoney(-500.5, 'ARS'), '-$ 500,50');

  assert.equal(formatMoney(0, 'USD'), 'U$D 0,00');
  assert.equal(formatMoney(123456789, 'USD'), 'U$D 123.456.789,00');
  assert.equal(formatMoney(9876.5, 'U$D'), 'U$D 9.876,50');
  assert.equal(formatMoney(-42.1, 'usd'), '-U$D 42,10');
  assert.equal(formatMoney(Number.NaN, 'USD'), 'U$D 0,00');
});

test('toArs convierte USD con tipo de cambio válido y retorna null si falta o es <= 0', () => {
  assert.equal(toArs(1500, 'ARS', null), 1500);
  assert.equal(toArs(0, 'ARS', 1200), 0);
  assert.equal(toArs(null, 'ARS', 1200), 0);

  assert.equal(toArs(100, 'USD', 1200), 120000);
  assert.equal(toArs(50, 'U$D', 1100.5), 55025);
  assert.equal(toArs(0, 'USD', 1200), 0);

  assert.equal(toArs(100, 'USD', null), null);
  assert.equal(toArs(100, 'USD', 0), null);
  assert.equal(toArs(100, 'USD', -500), null);
  assert.equal(toArs(100, 'U$D', Number.NaN), null);
});

test('formatClockTime respeta formato 24h por defecto vs 12h y maneja fechas inválidas', () => {
  assert.equal(formatClockTime(null), '—');
  assert.equal(formatClockTime('fecha-invalida'), '—');

  const afternoonUtc = '2026-12-17T17:30:00.000Z'; // 14:30 en America/Argentina/Buenos_Aires (UTC-3)
  assert.equal(formatClockTime(afternoonUtc), '14:30');
  assert.equal(formatClockTime(afternoonUtc, '24h'), '14:30');

  const formatted12h = formatClockTime(afternoonUtc, '12h');
  assert.match(formatted12h, /0?2:30/);
  assert.match(formatted12h.toLowerCase(), /p/);

  const formattedFallbackTz = formatClockTime(afternoonUtc, '24h', 'Invalid/Timezone');
  assert.match(formattedFallbackTz, /^\d{2}:\d{2}$/);
});

test('formatDateTime combina fecha es-AR con hora según formato', () => {
  assert.equal(formatDateTime(null), '—');
  assert.equal(formatDateTime('invalid'), '—');
  const dt = formatDateTime('2026-12-17T17:30:00.000Z', '24h');
  assert.match(dt, /17/);
  assert.match(dt, /2026/);
  assert.match(dt, /14:30/);
});

test('formatDurationHM formatea segundos en HH:MM sin negativos', () => {
  assert.equal(formatDurationHM(0), '00:00');
  assert.equal(formatDurationHM(59), '00:00');
  assert.equal(formatDurationHM(60), '00:01');
  assert.equal(formatDurationHM(3660), '01:01');
  assert.equal(formatDurationHM(360000), '100:00');
  assert.equal(formatDurationHM(-120), '00:00');
  assert.equal(formatDurationHM(Number.NaN), '00:00');
});

test('localDateKey genera YYYY-MM-DD local o string vacío si es inválida', () => {
  assert.equal(localDateKey(new Date(2026, 0, 5, 23, 59, 59)), '2026-01-05');
  assert.equal(localDateKey(new Date(2026, 11, 17, 0, 0, 0)), '2026-12-17');
  assert.equal(localDateKey('invalid-date'), '');
});

test('getContrastText selecciona #1E1E1E o #F6F3EC según luminancia WCAG', () => {
  assert.equal(getContrastText('#1E1E1E'), '#F6F3EC');
  assert.equal(getContrastText('#000'), '#F6F3EC');
  assert.equal(getContrastText('#5B3321'), '#F6F3EC');
  assert.equal(getContrastText('#F6F3EC'), '#1E1E1E');
  assert.equal(getContrastText('#fff'), '#1E1E1E');
  assert.equal(getContrastText('#EFBDF9'), '#1E1E1E');
  assert.equal(getContrastText('#32C8E1'), '#1E1E1E');
  assert.equal(getContrastText('invalido'), '#1E1E1E');
});

test('normalizeSafeHttpUrl acepta enlaces http/https válidos y rechaza esquemas inseguros', () => {
  assert.equal(normalizeSafeHttpUrl(''), '');
  assert.equal(normalizeSafeHttpUrl('   '), '');
  assert.equal(
    normalizeSafeHttpUrl('https://drive.google.com/drive/folders/15hlqz7u1AY31Z7nPgsbKloJZN_m0ERHe'),
    'https://drive.google.com/drive/folders/15hlqz7u1AY31Z7nPgsbKloJZN_m0ERHe'
  );
  assert.equal(normalizeSafeHttpUrl('javascript:alert(1)'), null);
  assert.equal(normalizeSafeHttpUrl('ftp://example.com/folder'), null);
  assert.equal(normalizeSafeHttpUrl('no-es-url'), null);
});
