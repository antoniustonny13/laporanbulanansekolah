import test from 'node:test';
import assert from 'node:assert/strict';
import { canViewSheetConnectionGuide } from './report';

test('canViewSheetConnectionGuide shows guide only to admin_dinas and hides it for school-level roles', () => {
  assert.equal(canViewSheetConnectionGuide('admin_dinas'), true);
  assert.equal(canViewSheetConnectionGuide('operator_sekolah'), false);
  assert.equal(canViewSheetConnectionGuide('kepala_sekolah'), false);
  assert.equal(canViewSheetConnectionGuide('operator_sarpras'), false);
});
