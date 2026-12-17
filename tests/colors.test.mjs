import test from 'node:test';
import assert from 'node:assert/strict';

import { PALETTE_30, normalizeHex, isValidHex } from '../src/utils/colors.js';

test('PALETTE_30 contiene exactamente 30 colores únicos con código y hex válido', () => {
  assert.equal(Array.isArray(PALETTE_30), true);
  assert.equal(PALETTE_30.length, 30);

  const hexSet = new Set();
  const codeSet = new Set();

  for (const entry of PALETTE_30) {
    assert.equal(typeof entry.code, 'string');
    assert.ok(entry.code.trim().length > 0);
    assert.equal(typeof entry.name, 'string');
    assert.ok(entry.name.trim().length > 0);
    assert.equal(isValidHex(entry.hex), true, `Hex inválido en paleta: ${entry.hex}`);
    assert.equal(entry.hex, entry.hex.toUpperCase());

    hexSet.add(entry.hex);
    codeSet.add(entry.code);
  }

  assert.equal(hexSet.size, 30);
  assert.equal(codeSet.size, 30);

  for (const anchor of ['#1E1E1E', '#5B3321', '#BC5727', '#979E6C', '#A1315B', '#32C8E1', '#EFBDF9']) {
    assert.equal(hexSet.has(anchor), true, `Falta color ancla Vuné: ${anchor}`);
  }
});

test('normalizeHex normaliza hex de 3 y 6 dígitos a #RRGGBB o retorna null si es inválido', () => {
  assert.equal(normalizeHex('#abc'), '#AABBCC');
  assert.equal(normalizeHex('abc'), '#AABBCC');
  assert.equal(normalizeHex('  #a1b2c3  '), '#A1B2C3');
  assert.equal(normalizeHex('32c8e1'), '#32C8E1');

  assert.equal(normalizeHex(''), null);
  assert.equal(normalizeHex('#'), null);
  assert.equal(normalizeHex('#ab'), null);
  assert.equal(normalizeHex('#abcd'), null);
  assert.equal(normalizeHex('#1234567'), null);
  assert.equal(normalizeHex('#GGGGGG'), null);
  assert.equal(normalizeHex('rojo'), null);
  assert.equal(normalizeHex(null), null);
  assert.equal(normalizeHex(undefined), null);
  assert.equal(normalizeHex(123456), null);
});

test('isValidHex valida únicamente strings #RRGGBB', () => {
  assert.equal(isValidHex('#1E1E1E'), true);
  assert.equal(isValidHex('#abcdef'), true);
  assert.equal(isValidHex('  #32C8E1  '), true);

  assert.equal(isValidHex('1E1E1E'), false);
  assert.equal(isValidHex('#abc'), false);
  assert.equal(isValidHex('#12345G'), false);
  assert.equal(isValidHex(''), false);
  assert.equal(isValidHex(null), false);
  assert.equal(isValidHex(123), false);
});
