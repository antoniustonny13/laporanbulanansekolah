import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  formatSecretForManualEntry,
  generateTotpCode,
  generateTotpSecret,
  resolvePostLoginSection,
  verifyTotpCode,
} from './totp';

test('Base32 encode/decode round-trip and RFC 4648 test vectors match', () => {
  assert.equal(base32Encode(Buffer.from('12345678901234567890', 'ascii')), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(
    base32Decode('GEZD GNBV GY3T QOJQ GEZD GNBV GY3T QOJQ').toString('ascii'),
    '12345678901234567890'
  );
});

test('RFC 6238 SHA-1 official test vector matches exact 6-digit TOTP output', () => {
  // RFC 6238 Appendix B: secret = "12345678901234567890" (Base32: GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ)
  // At T = 59s -> 8-digit TOTP is 94287082 -> 6-digit TOTP is 287082
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  const { code, counter } = generateTotpCode(secret, 59 * 1000);
  assert.equal(counter, 1);
  assert.equal(code, '287082');

  // At T = 1111111109s -> 8-digit TOTP is 07081804 -> 6-digit TOTP is 081804
  const vec2 = generateTotpCode(secret, 1111111109 * 1000);
  assert.equal(vec2.code, '081804');
});

test('verifyTotpCode accepts current and +/-1 window codes, rejects wrong codes, and blocks replay', () => {
  const secret = generateTotpSecret();
  assert.equal(secret.length, 32);

  const now = 1_760_000_000_000;
  const current = generateTotpCode(secret, now);
  const previous = generateTotpCode(secret, now - 30_000);
  const expired = generateTotpCode(secret, now - 90_000);

  // Accepts formatted code with spaces
  const okCurrent = verifyTotpCode({
    secret,
    code: `${current.code.slice(0, 3)} ${current.code.slice(3)}`,
    timestampMs: now,
  });
  assert.equal(okCurrent.valid, true);
  assert.equal(okCurrent.matchedCounter, current.counter);

  // Accepts +/- 1 time step (30s drift)
  const okPrev = verifyTotpCode({
    secret,
    code: previous.code,
    timestampMs: now,
  });
  assert.equal(okPrev.valid, true);

  // Rejects code outside window
  const badExpired = verifyTotpCode({
    secret,
    code: expired.code,
    timestampMs: now,
  });
  assert.equal(badExpired.valid, false);

  // Rejects malformed / non-6-digit codes
  assert.equal(verifyTotpCode({ secret, code: '12345', timestampMs: now }).valid, false);
  assert.equal(verifyTotpCode({ secret, code: 'abcdef', timestampMs: now }).valid, false);

  // Blocks replay of same or older counter
  const replayed = verifyTotpCode({
    secret,
    code: current.code,
    timestampMs: now,
    lastAcceptedCounter: current.counter,
  });
  assert.equal(replayed.valid, false);
  assert.equal(replayed.replayed, true);
});

test('buildOtpAuthUri and formatSecretForManualEntry produce Google Authenticator compatible output', () => {
  const secret = 'JBSWY3DPEHPK3PXP';
  const uri = buildOtpAuthUri({
    secret,
    accountName: 'op.60302772',
    issuer: 'SIMLAPOR Satdik',
  });
  assert.match(uri, /^otpauth:\/\/totp\/SIMLAPOR%20Satdik:op\.60302772\?/);
  assert.match(uri, /secret=JBSWY3DPEHPK3PXP/);
  assert.match(uri, /issuer=SIMLAPOR\+Satdik|issuer=SIMLAPOR%20Satdik/);
  assert.match(uri, /digits=6/);
  assert.match(uri, /period=30/);
  assert.equal(formatSecretForManualEntry(secret), 'JBSW Y3DP EHPK 3PXP');
});

test('resolvePostLoginSection routes school operators directly to data entry pages', () => {
  assert.equal(resolvePostLoginSection('operator_sekolah'), 'identitas');
  assert.equal(resolvePostLoginSection('kepala_sekolah'), 'identitas');
  assert.equal(resolvePostLoginSection('operator_sarpras'), 'sapras');
  assert.equal(resolvePostLoginSection('admin_dinas'), 'dashboard');
});
