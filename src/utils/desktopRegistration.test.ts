import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveBootstrapAuthStatus,
  resolveInitialAuthCardMode,
  resolveRegisterSheetUrl,
} from './desktopRegistration';

function mockValidateAppsScriptUrl(raw: string): string {
  const parsed = new URL(raw.trim());
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Google Apps Script wajib menggunakan protokol HTTPS.');
  }
  if (!['script.google.com', 'script.googleusercontent.com'].includes(parsed.hostname.toLowerCase())) {
    throw new Error('Host tidak diizinkan.');
  }
  return parsed.toString();
}

const VALID_URL_A = 'https://script.google.com/macros/s/AKfycb111111/exec';
const VALID_URL_B = 'https://script.google.com/macros/s/AKfycb222222/exec';

test('resolveInitialAuthCardMode opens operator registration directly when needsSetup is true', () => {
  assert.equal(resolveInitialAuthCardMode(true), 'register');
  assert.equal(resolveInitialAuthCardMode(false), 'login');
});

test('resolveBootstrapAuthStatus on fresh Windows exe laptop (no operators, no sheet URL)', () => {
  const status = resolveBootstrapAuthStatus([], false);
  assert.equal(status.needsSetup, true);
  assert.equal(status.hasAdmin, false);
  assert.equal(status.hasAnyOperator, false);
  assert.equal(status.hasSheetConnection, false);
  assert.equal(status.allowCustomSheetUrlOnRegister, true);
});

test('resolveBootstrapAuthStatus on school laptop after registration (no admin, 1 active school operator)', () => {
  const status = resolveBootstrapAuthStatus(
    [{ peran: 'operator_sekolah', aktif: true }],
    true
  );
  assert.equal(status.needsSetup, false);
  assert.equal(status.hasAdmin, false);
  assert.equal(status.hasAnyOperator, true);
  assert.equal(status.allowCustomSheetUrlOnRegister, true);
});

test('resolveBootstrapAuthStatus on multi-tenant Admin server with configured sheet URL locks custom URL override', () => {
  const status = resolveBootstrapAuthStatus(
    [
      { peran: 'admin_dinas', aktif: true },
      { peran: 'operator_sekolah', aktif: true },
    ],
    true
  );
  assert.equal(status.needsSetup, false);
  assert.equal(status.hasAdmin, true);
  assert.equal(status.allowCustomSheetUrlOnRegister, false);
});

test('resolveRegisterSheetUrl requires URL when neither configured nor requested', () => {
  const res = resolveRegisterSheetUrl({
    configuredUrl: '',
    requestedUrl: '',
    hasAdmin: false,
    validateUrlFn: mockValidateAppsScriptUrl,
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 400);
    assert.match(res.error, /URL Google Apps Script belum diatur/i);
  }
});

test('resolveRegisterSheetUrl accepts valid Apps Script URL on fresh laptop and marks it for persistence', () => {
  const res = resolveRegisterSheetUrl({
    configuredUrl: '',
    requestedUrl: VALID_URL_A,
    hasAdmin: false,
    validateUrlFn: mockValidateAppsScriptUrl,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.webAppUrl, VALID_URL_A);
    assert.equal(res.shouldPersistGlobal, true);
    assert.equal(res.shouldPersistSchool, true);
  }
});

test('resolveRegisterSheetUrl rejects non-Google or http URLs (SSRF guard)', () => {
  const badUrls = [
    'http://127.0.0.1:3000/exec',
    'https://evil.example.com/macros/s/abc/exec',
    'javascript:alert(1)',
  ];
  for (const bad of badUrls) {
    const res = resolveRegisterSheetUrl({
      configuredUrl: '',
      requestedUrl: bad,
      hasAdmin: false,
      validateUrlFn: mockValidateAppsScriptUrl,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.status, 400);
    }
  }
});

test('resolveRegisterSheetUrl blocks overriding configured URL on multi-tenant Admin server', () => {
  const res = resolveRegisterSheetUrl({
    configuredUrl: VALID_URL_A,
    requestedUrl: VALID_URL_B,
    hasAdmin: true,
    validateUrlFn: mockValidateAppsScriptUrl,
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 403);
    assert.match(res.error, /dikunci oleh Admin Dinas/i);
  }
});

test('resolveRegisterSheetUrl allows updating URL on school-only desktop laptop without Admin', () => {
  const res = resolveRegisterSheetUrl({
    configuredUrl: VALID_URL_A,
    requestedUrl: VALID_URL_B,
    hasAdmin: false,
    validateUrlFn: mockValidateAppsScriptUrl,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.webAppUrl, VALID_URL_B);
    assert.equal(res.shouldPersistGlobal, true);
    assert.equal(res.shouldPersistSchool, true);
  }
});
