import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatNullableCell,
  formatNumericInputValue,
  parseBlankFloat,
  parseBlankInt,
  toNum,
} from './numericInput';
import { calcSiswaTingkatTotals } from '../types/report';

test('formatNumericInputValue renders blank string for null/undefined and preserves 0', () => {
  assert.equal(formatNumericInputValue(null), '');
  assert.equal(formatNumericInputValue(undefined), '');
  assert.equal(formatNumericInputValue(0), '0');
  assert.equal(formatNumericInputValue(25), '25');
});

test('parseBlankInt returns null for blank input instead of snapping to zero', () => {
  assert.equal(parseBlankInt(''), null);
  assert.equal(parseBlankInt('   '), null);
  assert.equal(parseBlankInt('0'), 0);
  assert.equal(parseBlankInt('42'), 42);
  assert.equal(parseBlankInt('-5'), 0);
  assert.equal(parseBlankInt('abc'), null);
});

test('parseBlankFloat returns null for blank input and clamps optional max', () => {
  assert.equal(parseBlankFloat(''), null);
  assert.equal(parseBlankFloat('7.5'), 7.5);
  assert.equal(parseBlankFloat('150', 100), 100);
  assert.equal(parseBlankFloat('-3'), 0);
});

test('toNum and calcSiswaTingkatTotals safely treat blank (null) values as 0 in totals', () => {
  assert.equal(toNum(null), 0);
  assert.equal(toNum(undefined), 0);
  assert.equal(toNum(12), 12);
  assert.equal(formatNullableCell(null), '-');
  assert.equal(formatNullableCell(0), '0');

  const totals = calcSiswaTingkatTotals({
    id: 'row-1',
    kelas: 'Kelas I',
    jumlahRombel: null,
    awalL: 10,
    awalP: null,
    masukL: null,
    masukP: 2,
    keluarL: 1,
    keluarP: null,
  });
  assert.deepEqual(totals, {
    awalTotal: 10,
    masukTotal: 2,
    keluarTotal: 1,
    akhirL: 9,
    akhirP: 2,
    akhirTotal: 11,
  });
});
