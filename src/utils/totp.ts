import crypto from 'crypto';
import {
  formatSecretForManualEntry,
  normalizeTotpCodeInput,
  resolvePostLoginSection,
} from './totpClient';

export { formatSecretForManualEntry, normalizeTotpCodeInput, resolvePostLoginSection };

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const DEFAULT_ISSUER = 'SIMLAPOR Satdik';
const DEFAULT_PERIOD_SEC = 30;
const DEFAULT_DIGITS = 6;

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function base32Decode(rawSecret: string): Buffer {
  const cleaned = String(rawSecret || '')
    .toUpperCase()
    .replace(/[\s=-]+/g, '');
  if (!cleaned) {
    throw new Error('Kunci Authenticator kosong.');
  }

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) {
      throw new Error('Format kunci Base32 Authenticator tidak valid.');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generates a cryptographically strong 160-bit (20-byte) Base32 secret
 * compatible with Google Authenticator, Microsoft Authenticator, and Authy.
 */
export function generateTotpSecret(numBytes = 20): string {
  return base32Encode(crypto.randomBytes(numBytes));
}

export function buildOtpAuthUri(params: {
  secret: string;
  accountName: string;
  issuer?: string;
  periodSec?: number;
  digits?: number;
}): string {
  const issuer = (params.issuer || DEFAULT_ISSUER).trim();
  const account = String(params.accountName || 'operator').trim();
  const period = params.periodSec ?? DEFAULT_PERIOD_SEC;
  const digits = params.digits ?? DEFAULT_DIGITS;
  const cleanSecret = String(params.secret || '')
    .toUpperCase()
    .replace(/[\s-]+/g, '');

  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const query = new URLSearchParams({
    secret: cleanSecret,
    issuer,
    algorithm: 'SHA1',
    digits: String(digits),
    period: String(period),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

function generateHotpCode(key: Buffer, counter: number, digits = DEFAULT_DIGITS): string {
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const mod = 10 ** digits;
  return String(binary % mod).padStart(digits, '0');
}

export function generateTotpCode(
  secret: string,
  timestampMs = Date.now(),
  periodSec = DEFAULT_PERIOD_SEC,
  digits = DEFAULT_DIGITS
): { code: string; counter: number } {
  const key = base32Decode(secret);
  const counter = Math.floor(timestampMs / 1000 / periodSec);
  return {
    code: generateHotpCode(key, counter, digits),
    counter,
  };
}

export interface VerifyTotpResult {
  valid: boolean;
  matchedCounter?: number;
  replayed?: boolean;
}

/**
 * Verifies a 6-digit RFC 6238 TOTP code in constant time with +/- window drift
 * tolerance and counter-based replay protection.
 */
export function verifyTotpCode(params: {
  secret: string;
  code: string;
  timestampMs?: number;
  periodSec?: number;
  digits?: number;
  window?: number;
  lastAcceptedCounter?: number;
}): VerifyTotpResult {
  const digits = params.digits ?? DEFAULT_DIGITS;
  const periodSec = params.periodSec ?? DEFAULT_PERIOD_SEC;
  const window = params.window ?? 1;
  const normalizedCode = normalizeTotpCodeInput(params.code);

  if (!new RegExp(`^\\d{${digits}}$`).test(normalizedCode)) {
    return { valid: false };
  }

  let key: Buffer;
  try {
    key = base32Decode(params.secret);
  } catch {
    return { valid: false };
  }

  const nowMs = params.timestampMs ?? Date.now();
  const baseCounter = Math.floor(nowMs / 1000 / periodSec);
  const candidateBuf = Buffer.from(normalizedCode, 'utf8');

  let matchedCounter: number | undefined;
  for (let delta = -window; delta <= window; delta += 1) {
    const counter = baseCounter + delta;
    if (counter < 0) continue;
    const expected = generateHotpCode(key, counter, digits);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      matchedCounter = counter;
      break;
    }
  }

  if (matchedCounter === undefined) {
    return { valid: false };
  }

  if (
    typeof params.lastAcceptedCounter === 'number' &&
    matchedCounter <= params.lastAcceptedCounter
  ) {
    return { valid: false, replayed: true, matchedCounter };
  }

  return { valid: true, matchedCounter };
}

