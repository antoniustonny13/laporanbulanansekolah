import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAGE_SIZE_OPTIONS,
  getVisiblePageNumbers,
  paginateItems,
  parsePageSizeOption,
} from './pagination';

test('PAGE_SIZE_OPTIONS includes all required sizes in exact order', () => {
  assert.deepEqual([...PAGE_SIZE_OPTIONS], ['all', 10, 25, 50, 100, 150, 200]);
});

test('parsePageSizeOption parses valid options and falls back to 10', () => {
  assert.equal(parsePageSizeOption('all'), 'all');
  assert.equal(parsePageSizeOption('10'), 10);
  assert.equal(parsePageSizeOption('25'), 25);
  assert.equal(parsePageSizeOption('50'), 50);
  assert.equal(parsePageSizeOption('100'), 100);
  assert.equal(parsePageSizeOption('150'), 150);
  assert.equal(parsePageSizeOption('200'), 200);
  assert.equal(parsePageSizeOption('invalid'), 10);
  assert.equal(parsePageSizeOption('15'), 10);
});

test('paginateItems handles empty array cleanly', () => {
  const res = paginateItems([], 2, 10);
  assert.deepEqual(res.items, []);
  assert.equal(res.page, 1);
  assert.equal(res.totalItems, 0);
  assert.equal(res.totalPages, 1);
  assert.equal(res.startIndex, 0);
  assert.equal(res.startItem, 0);
  assert.equal(res.endItem, 0);
  assert.equal(res.hasPrev, false);
  assert.equal(res.hasNext, false);
});

test('paginateItems slices pages accurately and clamps out-of-range pages', () => {
  const data = Array.from({ length: 24 }, (_, i) => i + 1);

  const page1 = paginateItems(data, 1, 10);
  assert.deepEqual(page1.items, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.startIndex, 0);
  assert.equal(page1.startItem, 1);
  assert.equal(page1.endItem, 10);
  assert.equal(page1.hasPrev, false);
  assert.equal(page1.hasNext, true);

  const page3 = paginateItems(data, 3, 10);
  assert.deepEqual(page3.items, [21, 22, 23, 24]);
  assert.equal(page3.startIndex, 20);
  assert.equal(page3.startItem, 21);
  assert.equal(page3.endItem, 24);
  assert.equal(page3.hasPrev, true);
  assert.equal(page3.hasNext, false);

  // Out-of-bounds high page clamps to last page
  const clampedHigh = paginateItems(data, 99, 10);
  assert.equal(clampedHigh.page, 3);
  assert.deepEqual(clampedHigh.items, [21, 22, 23, 24]);

  // Out-of-bounds low page clamps to 1
  const clampedLow = paginateItems(data, 0, 10);
  assert.equal(clampedLow.page, 1);
  assert.equal(clampedLow.items.length, 10);
});

test('paginateItems returns all items on page 1 when pageSize is all', () => {
  const data = Array.from({ length: 250 }, (_, i) => i + 1);
  const res = paginateItems(data, 3, 'all');
  assert.equal(res.items.length, 250);
  assert.equal(res.page, 1);
  assert.equal(res.totalPages, 1);
  assert.equal(res.startItem, 1);
  assert.equal(res.endItem, 250);
  assert.equal(res.hasPrev, false);
  assert.equal(res.hasNext, false);
});

test('getVisiblePageNumbers builds compact page lists with ellipses', () => {
  assert.deepEqual(getVisiblePageNumbers(1, 1), [1]);
  assert.deepEqual(getVisiblePageNumbers(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(getVisiblePageNumbers(1, 10), [1, 2, 'ellipsis', 10]);
  assert.deepEqual(getVisiblePageNumbers(5, 10), [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
  assert.deepEqual(getVisiblePageNumbers(10, 10), [1, 'ellipsis', 9, 10]);
});
