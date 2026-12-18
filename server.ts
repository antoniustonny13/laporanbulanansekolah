import 'dotenv/config';
import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import path from 'path';
import type { AddressInfo } from 'net';
import express, { type Request, type Response, type NextFunction } from 'express';
import QRCode from 'qrcode';
import {
  type IdentitasSekolah,
  type JenjangFilter,
  type JenjangSekolah,
  type MonthlyReportData,
  type OperatorAccount,
  type SheetSyncConfig,
  type SyncLogEntry,
  type UserRole,
  calcSiswaTingkatTotals,
  createEmptyIdentitas,
  createEmptyReport,
  formatPeriodeLabel,
} from './src/types/report.ts';
import {
  type SchoolDataRecord,
  aggregateSchoolReports,
  buildSchoolSummary,
  buildSingleSchoolReport,
  computeSchoolTrends,
  deriveSchoolId,
  normalizeJenjang,
  resolveAuthorizedSchoolScope,
  sanitizeSchoolId,
} from './src/utils/schoolScope.ts';
import {
  type RegisteredSchoolSignatories,
  syncIdentitasToSuratPengantar,
} from './src/utils/reportDefaults.ts';
import { isSafeExternalLogoUrl, normalizeLogoUrl } from './src/utils/logoUrl.ts';
import {
  buildSyncBreakdownFromReport,
  normalizeNpsnInput,
  normalizeSchoolIdInput,
} from './src/utils/sheetSyncProgress.ts';
import {
  buildCopiedPeriodPayload,
  summarizePeriodPayload,
} from './src/utils/periodCopy.ts';
import {
  evaluateSheetRegisterAuth,
  findMatchingSheetOperator,
  hasStoredPasswordHash,
  mergeSheetOperatorsIntoLocal,
  normalizeUsernameInput,
  serializeOperatorForSheet,
} from './src/utils/operatorSheetSync.ts';
import {
  resolveBootstrapAuthStatus,
  resolveRegisterSheetUrl,
} from './src/utils/desktopRegistration.ts';
import { validateSelfRegistrationInput } from './src/utils/operatorRegistration.ts';
import { resolveFrontendServeMode } from './src/utils/serverMode.ts';
import {
  buildOtpAuthUri,
  formatSecretForManualEntry,
  generateTotpSecret,
  verifyTotpCode,
} from './src/utils/totp.ts';

interface StoredOperator extends OperatorAccount {
  passwordHash: string;
  passwordSalt: string;
  totpSecret?: string;
  totpEnabled?: boolean;
  totpLastStep?: number;
}

interface LegacyDatabaseSchema {
  identitas?: IdentitasSekolah;
  reportsByPeriode?: Record<string, Omit<MonthlyReportData, 'identitas'>>;
  operators?: Partial<StoredOperator>[];
  syncLogs?: SyncLogEntry[];
  sheetConfig?: SheetSyncConfig;
}

interface DatabaseSchema {
  version: 2;
  schools: Record<string, SchoolDataRecord>;
  operators: StoredOperator[];
  syncLogs: SyncLogEntry[];
  sheetConfig: SheetSyncConfig;
}

interface SessionRecord {
  userId: string;
  expiresAt: number;
}

interface MfaChallengeRecord {
  userId: string;
  mode: 'verify' | 'enroll';
  pendingSecret?: string;
  expiresAt: number;
  attempts: number;
}

const DATA_DIR = path.resolve(
  process.env.SIMLAPOR_DATA_DIR || path.resolve(process.cwd(), '.data')
);
const DB_FILE = path.resolve(DATA_DIR, 'simlapor-db.json');

const VALID_ROLES: UserRole[] = [
  'admin_dinas',
  'kepala_sekolah',
  'operator_sekolah',
  'operator_sarpras',
];

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MFA_CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MFA_ENROLL_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_MFA_ATTEMPTS = 5;
const sessions = new Map<string, SessionRecord>();
const mfaChallenges = new Map<string, MfaChallengeRecord>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

async function buildTotpSetupPayload(secret: string, username: string) {
  const issuer = 'SIMLAPOR Satdik';
  const otpauthUrl = buildOtpAuthUri({
    secret,
    accountName: username,
    issuer,
  });
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
    width: 240,
    margin: 2,
    color: {
      dark: '#0F2544',
      light: '#FFFFFF',
    },
  });
  return {
    secret,
    formattedSecret: formatSecretForManualEntry(secret),
    otpauthUrl,
    qrDataUrl,
    accountName: username,
    issuer,
  };
}

function purgeExpiredMfaChallenges(now = Date.now()) {
  for (const [tok, rec] of mfaChallenges.entries()) {
    if (rec.expiresAt <= now) {
      mfaChallenges.delete(tok);
    }
  }
}

function defaultSheetConfig(title = 'Database Laporan Bulanan Satuan Pendidikan'): SheetSyncConfig {
  return {
    webAppUrl: '',
    spreadsheetUrl: '',
    spreadsheetTitle: title,
  };
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  if (!salt || !expectedHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function createEmptyDb(): DatabaseSchema {
  return {
    version: 2,
    schools: {},
    operators: [],
    syncLogs: [],
    sheetConfig: defaultSheetConfig(),
  };
}

function ensureSchoolRecord(
  database: DatabaseSchema,
  params: {
    schoolId: string;
    jenjang?: JenjangSekolah;
    npsn?: string;
    namaSekolah?: string;
  }
): SchoolDataRecord {
  const cleanId = sanitizeSchoolId(params.schoolId);
  if (!cleanId) {
    throw new Error('ID Sekolah tidak valid.');
  }
  const existing = database.schools[cleanId];
  if (existing) {
    if (params.jenjang && !existing.jenjang) {
      existing.jenjang = params.jenjang;
      existing.identitas.jenjang = params.jenjang;
    }
    if (params.npsn && !existing.identitas.npsn) {
      existing.identitas.npsn = params.npsn;
    }
    if (params.namaSekolah && !existing.identitas.namaSekolah) {
      existing.identitas.namaSekolah = params.namaSekolah;
    }
    return existing;
  }

  const jenjang = normalizeJenjang(params.jenjang, params.namaSekolah);
  const record: SchoolDataRecord = {
    schoolId: cleanId,
    jenjang,
    identitas: createEmptyIdentitas({
      schoolId: cleanId,
      jenjang,
      npsn: params.npsn || '',
      namaSekolah: params.namaSekolah || '',
    }),
    reportsByPeriode: {},
    syncLogs: [],
    sheetConfig: defaultSheetConfig(
      params.namaSekolah
        ? `Laporan Bulanan ${params.namaSekolah}`
        : 'Database Laporan Bulanan Satuan Pendidikan'
    ),
  };
  database.schools[cleanId] = record;
  return record;
}

function loadDb(): DatabaseSchema {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return createEmptyDb();
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema> & LegacyDatabaseSchema;

    const database: DatabaseSchema = {
      version: 2,
      schools: {},
      operators: [],
      syncLogs: Array.isArray(parsed.syncLogs) ? parsed.syncLogs : [],
      sheetConfig: parsed.sheetConfig ?? defaultSheetConfig(),
    };

    // Load v2 schools if present
    if (parsed.schools && typeof parsed.schools === 'object') {
      for (const [key, rawSchool] of Object.entries(parsed.schools)) {
        const sid = sanitizeSchoolId(rawSchool?.schoolId || key);
        if (!sid) continue;
        const jenjang = normalizeJenjang(
          rawSchool?.jenjang || rawSchool?.identitas?.jenjang,
          rawSchool?.identitas?.namaSekolah
        );
        database.schools[sid] = {
          schoolId: sid,
          jenjang,
          identitas: {
            ...createEmptyIdentitas({ schoolId: sid, jenjang }),
            ...(rawSchool?.identitas || {}),
            schoolId: sid,
            jenjang,
          },
          reportsByPeriode: rawSchool?.reportsByPeriode ?? {},
          syncLogs: Array.isArray(rawSchool?.syncLogs) ? rawSchool.syncLogs : [],
          sheetConfig: rawSchool?.sheetConfig ?? defaultSheetConfig(),
          updatedAt: rawSchool?.updatedAt,
        };
      }
    } else if (
      parsed.identitas?.namaSekolah ||
      parsed.identitas?.npsn ||
      (parsed.reportsByPeriode && Object.keys(parsed.reportsByPeriode).length > 0)
    ) {
      // Backward-compatible migration from v1 single-school schema
      const legacyId = deriveSchoolId({
        npsn: parsed.identitas?.npsn,
        namaSekolah: parsed.identitas?.namaSekolah,
        fallbackSeed: 'utama',
      });
      const legacyJenjang = normalizeJenjang(
        parsed.identitas?.jenjang,
        parsed.identitas?.namaSekolah
      );
      database.schools[legacyId] = {
        schoolId: legacyId,
        jenjang: legacyJenjang,
        identitas: {
          ...createEmptyIdentitas({ schoolId: legacyId, jenjang: legacyJenjang }),
          ...(parsed.identitas || {}),
          schoolId: legacyId,
          jenjang: legacyJenjang,
        },
        reportsByPeriode: parsed.reportsByPeriode ?? {},
        syncLogs: Array.isArray(parsed.syncLogs) ? parsed.syncLogs : [],
        sheetConfig: parsed.sheetConfig ?? defaultSheetConfig(),
      };
    }

    // Load and normalize operators with schoolId ownership
    const rawOps = Array.isArray(parsed.operators) ? parsed.operators : [];
    const firstSchoolId = Object.keys(database.schools)[0] || '';
    for (const rawOp of rawOps) {
      if (!rawOp?.id || !rawOp?.username) continue;
      const role: UserRole = VALID_ROLES.includes(rawOp.peran as UserRole)
        ? (rawOp.peran as UserRole)
        : 'operator_sekolah';

      let opSchoolId = '';
      let opJenjang: JenjangSekolah | undefined = undefined;
      if (role !== 'admin_dinas') {
        opSchoolId =
          sanitizeSchoolId(rawOp.schoolId) ||
          (rawOp.npsn || rawOp.namaSekolah
            ? deriveSchoolId({
                npsn: rawOp.npsn,
                namaSekolah: rawOp.namaSekolah,
                fallbackSeed: rawOp.username,
              })
            : firstSchoolId || deriveSchoolId({ fallbackSeed: rawOp.username }));
        opJenjang = normalizeJenjang(rawOp.jenjang, rawOp.namaSekolah);
        ensureSchoolRecord(database, {
          schoolId: opSchoolId,
          jenjang: opJenjang,
          npsn: rawOp.npsn,
          namaSekolah: rawOp.namaSekolah,
        });
      }

      database.operators.push({
        id: rawOp.id,
        username: rawOp.username,
        email: rawOp.email || `${rawOp.username}@satdik.sch.id`,
        nama: rawOp.nama || rawOp.username,
        peran: role,
        schoolId: opSchoolId,
        jenjang: opJenjang,
        npsn: rawOp.npsn || '',
        namaSekolah: rawOp.namaSekolah || '',
        jabatan: rawOp.jabatan || '',
        aktif: rawOp.aktif !== false,
        registered: rawOp.registered,
        registeredAt: rawOp.registeredAt,
        createdAt: rawOp.createdAt,
        lastLoginAt: rawOp.lastLoginAt,
        passwordHash: rawOp.passwordHash || '',
        passwordSalt: rawOp.passwordSalt || '',
        totpSecret: typeof rawOp.totpSecret === 'string' && rawOp.totpSecret.trim() ? rawOp.totpSecret.trim() : undefined,
        totpEnabled: Boolean(rawOp.totpEnabled && rawOp.totpSecret),
        totpLastStep: typeof rawOp.totpLastStep === 'number' ? rawOp.totpLastStep : undefined,
      });
    }

    return database;
  } catch {
    return createEmptyDb();
  }
}

function saveDb(database: DatabaseSchema) {
  if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid database path');
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(database, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

const db: DatabaseSchema = loadDb();

// Clean up any stale auto-seeded placeholder admin that has never logged in
const staleIdx = db.operators.findIndex(
  (o) => o.id === 'op-admin-root' && !o.lastLoginAt && db.operators.length === 1
);
if (staleIdx !== -1) {
  db.operators.splice(staleIdx, 1);
  saveDb(db);
}

function sanitizeUser(op: StoredOperator): OperatorAccount {
  return {
    id: op.id,
    username: op.username,
    email: op.email,
    nama: op.nama,
    peran: op.peran,
    schoolId: op.schoolId || '',
    jenjang: op.jenjang,
    npsn: op.npsn,
    namaSekolah: op.namaSekolah || '',
    jabatan: op.jabatan,
    aktif: op.aktif,
    totpEnabled: Boolean(op.totpEnabled && op.totpSecret),
    createdAt: op.createdAt,
    lastLoginAt: op.lastLoginAt,
  };
}

function isValidPeriode(p: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(p);
}

function getAllSchoolsList(): SchoolDataRecord[] {
  return Object.values(db.schools);
}

function getRegisteredSchoolSignatories(schoolId: string): RegisteredSchoolSignatories {
  const schoolOps = db.operators.filter((o) => o.schoolId === schoolId && o.aktif);
  const operatorAcc =
    schoolOps.find((o) => o.peran === 'operator_sekolah') ||
    schoolOps.find((o) => o.peran === 'operator_sarpras');
  const kepsekAcc = schoolOps.find((o) => o.peran === 'kepala_sekolah');
  return {
    namaOperator: operatorAcc?.nama || '',
    namaKepalaSekolah: kepsekAcc?.nama || '',
  };
}

// Strict SSRF-safe validation for Google Apps Script Web App URLs
function validateAppsScriptUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL Google Apps Script tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Google Apps Script wajib menggunakan protokol HTTPS.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'accounts.google.com') {
    throw new Error(
      'Google Apps Script meminta login Google. Pastikan Web App di-deploy dengan akses "Siapa saja (Anyone)", lalu simpan ulang URL.'
    );
  }
  const allowedHosts = new Set(['script.google.com', 'script.googleusercontent.com']);
  if (!allowedHosts.has(host)) {
    throw new Error(
      'Host tidak diizinkan. Gunakan URL resmi https://script.google.com/macros/s/.../exec.'
    );
  }
  return parsed;
}

function validateSpreadsheetDisplayUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('URL Google Sheets tidak valid.');
  }
  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'docs.google.com') {
    throw new Error(
      'Tautan spreadsheet harus berasal dari https://docs.google.com/spreadsheets/...'
    );
  }
  return parsed.toString();
}

function extractAppsScriptHtmlHint(html: string): string {
  if (/Script function not found:\s*doGet/i.test(html)) {
    return 'Fungsi doGet belum ada pada Google Apps Script Anda. Salin ulang kode template terbaru ke Code.gs lalu buat Versi Baru pada Deployment Web App.';
  }
  if (/Page Not Found|Halaman Tidak Ditemukan|404/i.test(html)) {
    return 'URL Web App Google Apps Script tidak ditemukan (404). Periksa kembali URL Deployment (/exec) pada Pengaturan Google Sheet.';
  }
  if (/ServiceLogin|accounts\.google\.com|Sign in/i.test(html)) {
    return 'Google Apps Script meminta login Google. Pastikan Web App di-deploy dengan akses "Siapa saja (Anyone)".';
  }
  if (/Exception:|TypeError:|ReferenceError:|SyntaxError:/i.test(html)) {
    return 'Terjadi galat pada kode Google Apps Script. Pastikan seluruh isi Code.gs sudah diperbarui dari template terbaru dan di-deploy sebagai Versi Baru.';
  }
  return 'Respons dari Google Apps Script bukan JSON yang valid. Pastikan Web App di-deploy dengan akses "Siapa saja (Anyone)" dan kode Code.gs sudah diperbarui.';
}

// Safe fetch following Google Apps Script 302 redirects ONLY to allowlisted Google hosts
async function safeAppsScriptFetch(targetUrl: string, init: RequestInit): Promise<any> {
  let currentUrl = validateAppsScriptUrl(targetUrl).toString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    let res = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
      signal: controller.signal,
    });

    let hops = 0;
    while (res.status >= 300 && res.status < 400 && hops < 6) {
      const loc = res.headers.get('location');
      if (!loc) break;
      const resolvedLoc = new URL(loc, currentUrl).toString();
      const nextUrl = validateAppsScriptUrl(resolvedLoc).toString();
      currentUrl = nextUrl;
      res = await fetch(nextUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });
      hops += 1;
    }

    if (res.status >= 300 && res.status < 400) {
      throw new Error('Terlalu banyak pengalihan (redirect) dari Google Apps Script.');
    }

    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(extractAppsScriptHtmlHint(text));
    }

    if (!res.ok || json?.ok === false) {
      throw new Error(json?.error || `Sinkronisasi Google Sheets gagal (HTTP ${res.status}).`);
    }
    return json;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        'Koneksi ke Google Apps Script terlalu lama (timeout 30 detik). Silakan coba tarik/kirim ulang beberapa saat lagi.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

interface AuthedRequest extends Request {
  currentUser?: StoredOperator;
  sessionToken?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login diperlukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const sess = sessions.get(token);
  if (!sess || sess.expiresAt < Date.now()) {
    sessions.delete(token);
    res.status(401).json({ error: 'Sesi login telah kedaluwarsa. Silakan masuk kembali.' });
    return;
  }
  const op = db.operators.find((u) => u.id === sess.userId);
  if (!op || !op.aktif) {
    sessions.delete(token);
    res.status(403).json({ error: 'Akun operator tidak ditemukan atau telah dinonaktifkan.' });
    return;
  }
  req.currentUser = op;
  req.sessionToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.currentUser || req.currentUser.peran !== 'admin_dinas') {
    res
      .status(403)
      .json({ error: 'Akses ditolak. Hanya Admin Dinas / Koordinator yang diizinkan.' });
    return;
  }
  next();
}

export async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // --- AUTH ROUTES ---
  app.get('/api/auth/status', (_req, res) => {
    const admin = db.operators.find((o) => o.peran === 'admin_dinas' && o.aktif);
    const firstSchool = Object.values(db.schools)[0];
    const hasSheetConnection = Boolean(getEffectiveSheetConfig(undefined, true).webAppUrl);
    const bootstrap = resolveBootstrapAuthStatus(db.operators, hasSheetConnection);
    res.json({
      needsSetup: bootstrap.needsSetup,
      hasAdmin: bootstrap.hasAdmin,
      totalUsers: db.operators.length,
      schoolName:
        admin?.namaSekolah ||
        firstSchool?.identitas?.namaSekolah ||
        'Portal SIMLAPOR Satdik',
      hasSheetConnection: bootstrap.hasSheetConnection,
      allowCustomSheetUrlOnRegister: bootstrap.allowCustomSheetUrlOnRegister,
    });
  });

  // One-time atomic first-run admin setup (locked permanently once any active operator exists)
  app.post('/api/auth/setup', async (req, res) => {
    const hasAnyActiveAccount = db.operators.some((o) => o.aktif !== false);
    if (hasAnyActiveAccount) {
      res.status(409).json({
        error:
          'Sistem sudah diaktifkan di perangkat ini. Silakan masuk menggunakan username dan kata sandi Anda.',
      });
      return;
    }

    const { username, nama, email, password, npsn, namaSekolah } = req.body ?? {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanNama = String(nama || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');

    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
      res.status(400).json({
        error:
          'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    if (cleanNama.length < 2 || cleanNama.length > 100) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi (2–100 karakter).' });
      return;
    }
    if (cleanPass.length < 6 || cleanPass.length > 128) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const { hash, salt } = hashPassword(cleanPass);
    const totpSecret = generateTotpSecret();
    const nowIso = new Date().toISOString();
    const cleanNpsn = String(npsn || '').trim().slice(0, 20);
    const cleanSekolah = String(namaSekolah || '').trim().slice(0, 120);

    const newAdmin: StoredOperator = {
      id: `op-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUser,
      email: cleanEmail || `${cleanUser}@satdik.sch.id`,
      nama: cleanNama,
      peran: 'admin_dinas',
      schoolId: '',
      npsn: cleanNpsn,
      namaSekolah: cleanSekolah,
      jabatan: 'Admin Dinas / Koordinator',
      aktif: true,
      createdAt: nowIso,
      passwordHash: hash,
      passwordSalt: salt,
      totpSecret,
      totpEnabled: true,
    };

    db.operators.push(newAdmin);
    if (cleanNpsn || cleanSekolah) {
      const initialSchoolId = deriveSchoolId({
        npsn: cleanNpsn,
        namaSekolah: cleanSekolah,
        fallbackSeed: 'utama',
      });
      ensureSchoolRecord(db, {
        schoolId: initialSchoolId,
        npsn: cleanNpsn,
        namaSekolah: cleanSekolah,
      });
    }
    saveDb(db);

    const totpSetup = await buildTotpSetupPayload(totpSecret, newAdmin.username);

    res.status(201).json({
      ok: true,
      requiresTotpScan: true,
      user: sanitizeUser(newAdmin),
      totpSetup,
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const identifier = normalizeUsernameInput(req.body?.identifier || req.body?.username);
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      res.status(400).json({ error: 'Username/email dan kata sandi wajib diisi.' });
      return;
    }

    const rateKey = `${req.ip || 'local'}:${identifier}`;
    const attempt = loginAttempts.get(rateKey);
    const now = Date.now();
    if (attempt && attempt.resetAt > now && attempt.count >= 10) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan login gagal. Coba lagi dalam beberapa menit.',
      });
      return;
    }

    const user = db.operators.find(
      (o) => o.username.toLowerCase() === identifier || o.email.toLowerCase() === identifier
    );

    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      const nextCount = attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
      loginAttempts.set(rateKey, { count: nextCount, resetAt: now + 15 * 60 * 1000 });
      res.status(401).json({ error: 'Username/email atau kata sandi salah.' });
      return;
    }

    if (!user.aktif) {
      res.status(403).json({
        error: 'Akun operator Anda sedang dinonaktifkan. Hubungi Admin Dinas / Koordinator.',
      });
      return;
    }

    if (user.peran !== 'admin_dinas' && user.registered === false) {
      res.status(403).json({
        error:
          'Sekolah belum melakukan registrasi & tarik data awal dari Google Sheet. Silakan klik tombol "Registrasi Sekolah" terlebih dahulu.',
        requiresRegistration: true,
      });
      return;
    }

    loginAttempts.delete(rateKey);
    purgeExpiredMfaChallenges(now);

    const challengeToken = crypto.randomBytes(32).toString('hex');
    const userPreview = {
      nama: user.nama,
      username: user.username,
      peran: user.peran,
      namaSekolah: user.namaSekolah || '',
      jenjang: user.jenjang,
    };

    if (user.totpEnabled && user.totpSecret) {
      mfaChallenges.set(challengeToken, {
        userId: user.id,
        mode: 'verify',
        expiresAt: now + MFA_CHALLENGE_TTL_MS,
        attempts: 0,
      });
      res.json({
        requiresTotp: true,
        challengeToken,
        userPreview,
      });
      return;
    }

    // Legacy / reset account without TOTP secret: enroll once with QR barcode before issuing session
    const pendingSecret = generateTotpSecret();
    mfaChallenges.set(challengeToken, {
      userId: user.id,
      mode: 'enroll',
      pendingSecret,
      expiresAt: now + MFA_ENROLL_TTL_MS,
      attempts: 0,
    });
    const totpSetup = await buildTotpSetupPayload(pendingSecret, user.username);
    res.json({
      requiresTotpSetup: true,
      challengeToken,
      totpSetup,
      userPreview,
    });
  });

  // --- VERIFY 6-DIGIT TOTP AUTHENTICATOR CODE TO COMPLETE LOGIN ---
  app.post('/api/auth/verify-totp', (req, res) => {
    const challengeToken = String(req.body?.challengeToken || '').trim();
    const code = String(req.body?.code || '').trim();

    if (!challengeToken || !code) {
      res.status(400).json({ error: 'Token tantangan dan kode Authenticator 6 digit wajib diisi.' });
      return;
    }

    const now = Date.now();
    purgeExpiredMfaChallenges(now);

    const challenge = mfaChallenges.get(challengeToken);
    if (!challenge || challenge.expiresAt <= now) {
      mfaChallenges.delete(challengeToken);
      res.status(401).json({
        error: 'Sesi verifikasi Authenticator sudah kedaluwarsa. Silakan ulangi login.',
      });
      return;
    }

    const user = db.operators.find((o) => o.id === challenge.userId);
    if (!user || !user.aktif) {
      mfaChallenges.delete(challengeToken);
      res.status(403).json({ error: 'Akun operator tidak ditemukan atau telah dinonaktifkan.' });
      return;
    }

    const rateKey = `totp:${req.ip || 'local'}:${user.id}`;
    const rateAttempt = loginAttempts.get(rateKey);
    if (rateAttempt && rateAttempt.resetAt > now && rateAttempt.count >= 12) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan kode Authenticator gagal. Coba lagi beberapa menit lagi.',
      });
      return;
    }

    const secret = challenge.mode === 'enroll' ? challenge.pendingSecret : user.totpSecret;
    if (!secret) {
      mfaChallenges.delete(challengeToken);
      res.status(400).json({ error: 'Konfigurasi Authenticator belum tersedia. Silakan ulangi login.' });
      return;
    }

    const result = verifyTotpCode({
      secret,
      code,
      timestampMs: now,
      window: 1,
      lastAcceptedCounter: challenge.mode === 'verify' ? user.totpLastStep : undefined,
    });

    if (!result.valid) {
      challenge.attempts += 1;
      const nextRateCount = rateAttempt && rateAttempt.resetAt > now ? rateAttempt.count + 1 : 1;
      loginAttempts.set(rateKey, { count: nextRateCount, resetAt: now + 15 * 60 * 1000 });

      if (challenge.attempts >= MAX_MFA_ATTEMPTS) {
        mfaChallenges.delete(challengeToken);
        res.status(429).json({
          error: 'Terlalu banyak percobaan kode Authenticator yang salah. Silakan ulangi login.',
        });
        return;
      }

      if (result.replayed) {
        res.status(401).json({
          error: 'Kode Authenticator ini baru saja digunakan. Tunggu kode 6 digit berikutnya (30 detik).',
        });
        return;
      }

      res.status(401).json({
        error: 'Kode Authenticator 6 digit tidak valid. Pastikan jam perangkat sesuai dan masukkan kode terbaru.',
      });
      return;
    }

    // Consume single-use MFA challenge and issue real session token
    mfaChallenges.delete(challengeToken);
    loginAttempts.delete(rateKey);

    if (challenge.mode === 'enroll' && challenge.pendingSecret) {
      user.totpSecret = challenge.pendingSecret;
      user.totpEnabled = true;
    }
    user.totpLastStep = result.matchedCounter;
    user.lastLoginAt = new Date().toISOString();
    saveDb(db);

    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS });

    res.json({
      token,
      user: sanitizeUser(user),
    });
  });

  // --- SELF-SERVICE OPERATOR REGISTRATION (MATCHING DATABASE + INSTANT LOGIN) ---
  app.post('/api/auth/register', async (req, res) => {
    const validated = validateSelfRegistrationInput(req.body ?? {});
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const input = validated.data;
    const rateKey = `selfreg:${req.ip || 'local'}:${input.username}`;
    const attempt = loginAttempts.get(rateKey);
    const now = Date.now();
    if (attempt && attempt.resetAt > now && attempt.count >= 10) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan pendaftaran. Coba lagi dalam beberapa menit.',
      });
      return;
    }

    if (db.operators.some((o) => o.username.toLowerCase() === input.username)) {
      const nextCount = attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
      loginAttempts.set(rateKey, { count: nextCount, resetAt: now + 15 * 60 * 1000 });
      res.status(409).json({
        error: `Username "${input.username}" sudah terdaftar. Silakan masuk melalui halaman login atau gunakan username lain.`,
      });
      return;
    }

    const isDefaultEmail = input.email === `${input.username}@satdik.sch.id`;
    if (
      !isDefaultEmail &&
      db.operators.some((o) => o.email.toLowerCase() === input.email)
    ) {
      res.status(409).json({
        error: `Email "${input.email}" sudah terdaftar pada akun lain.`,
      });
      return;
    }

    // Optional Google Apps Script URL validation (never blocks local registration if omitted)
    const candidateSchool = db.schools[input.schoolId];
    const existingCfg = getEffectiveSheetConfig(candidateSchool, true);
    const hasAdmin = db.operators.some((o) => o.peran === 'admin_dinas' && o.aktif !== false);
    let resolvedWebAppUrl = existingCfg.webAppUrl || '';
    let persistGlobalUrl = false;
    let persistSchoolUrl = false;

    if (input.webAppUrl) {
      const urlRes = resolveRegisterSheetUrl({
        configuredUrl: existingCfg.webAppUrl,
        requestedUrl: input.webAppUrl,
        hasAdmin,
        validateUrlFn: (raw) => validateAppsScriptUrl(raw).toString(),
      });
      if (!urlRes.ok) {
        res.status(urlRes.status).json({ error: urlRes.error });
        return;
      }
      resolvedWebAppUrl = urlRes.webAppUrl;
      persistGlobalUrl = urlRes.shouldPersistGlobal;
      persistSchoolUrl = urlRes.shouldPersistSchool;
    }

    const nowIso = new Date().toISOString();
    const school = ensureSchoolRecord(db, {
      schoolId: input.schoolId,
      jenjang: input.jenjang,
      npsn: input.npsn,
      namaSekolah: input.namaSekolah,
    });
    school.jenjang = input.jenjang;
    school.identitas.jenjang = input.jenjang;
    if (input.npsn && !school.identitas.npsn) school.identitas.npsn = input.npsn;
    if (input.namaSekolah && !school.identitas.namaSekolah) {
      school.identitas.namaSekolah = input.namaSekolah;
    }
    if (input.peran === 'operator_sekolah' && !school.identitas.namaOperator) {
      school.identitas.namaOperator = input.nama;
    } else if (input.peran === 'kepala_sekolah' && !school.identitas.namaKepalaSekolah) {
      school.identitas.namaKepalaSekolah = input.nama;
    }

    if (resolvedWebAppUrl) {
      if (persistSchoolUrl || !school.sheetConfig.webAppUrl) {
        school.sheetConfig.webAppUrl = resolvedWebAppUrl;
        school.sheetConfig.updatedAt = nowIso;
        school.sheetConfig.updatedBy = input.username;
      }
      if (persistGlobalUrl || (!db.sheetConfig.webAppUrl && !hasAdmin)) {
        db.sheetConfig.webAppUrl = resolvedWebAppUrl;
        db.sheetConfig.updatedAt = nowIso;
        db.sheetConfig.updatedBy = input.username;
      }
    }

    const { hash, salt } = hashPassword(input.password);
    const totpSecret = generateTotpSecret();
    const created: StoredOperator = {
      id: `op-${crypto.randomUUID().slice(0, 8)}`,
      username: input.username,
      email: input.email,
      nama: input.nama,
      peran: input.peran,
      schoolId: school.schoolId,
      jenjang: input.jenjang,
      npsn: input.npsn,
      namaSekolah: input.namaSekolah,
      jabatan: input.jabatan,
      aktif: true,
      registered: true,
      registeredAt: nowIso,
      createdAt: nowIso,
      passwordHash: hash,
      passwordSalt: salt,
      totpSecret,
      totpEnabled: true,
    };

    db.operators.push(created);
    school.updatedAt = nowIso;
    saveDb(db);
    loginAttempts.delete(rateKey);

    // Sync the newly registered operator to Google Sheet database (merge-safe, non-blocking; never sends TOTP secret)
    let sheetSynced = false;
    let sheetSyncWarning: string | undefined;
    if (resolvedWebAppUrl) {
      const serialized = serializeOperatorForSheet(created);
      if (serialized) {
        try {
          await safeAppsScriptFetch(resolvedWebAppUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'register_operator',
              schoolId: school.schoolId,
              schoolName: school.identitas.namaSekolah || input.namaSekolah,
              jenjang: school.jenjang,
              npsn: school.identitas.npsn || input.npsn,
              operator: serialized,
            }),
          });
          sheetSynced = true;
        } catch (err: any) {
          sheetSyncWarning =
            err?.message ||
            'Akun berhasil dibuat lokal, namun sinkronisasi ke database Google Sheet tertunda.';
        }
      }
    }

    const totpSetup = await buildTotpSetupPayload(totpSecret, created.username);

    // Do NOT issue session token yet — operator must scan Authenticator barcode then log in with 6-digit TOTP
    res.status(201).json({
      ok: true,
      requiresTotpScan: true,
      user: sanitizeUser(created),
      totpSetup,
      sheetSynced,
      sheetSyncWarning,
    });
  });

  // --- SCHOOL REGISTRATION + INITIAL GOOGLE SHEET PULL ---
  app.post('/api/auth/register-pull', async (req, res) => {
    const rawUsername = normalizeUsernameInput(req.body?.username);
    const password = String(req.body?.password || '');
    const rawSchoolId = normalizeSchoolIdInput(String(req.body?.schoolId || ''));
    const rawNpsn = normalizeNpsnInput(String(req.body?.npsn || ''));
    const requestedPeriode = String(req.body?.periode || '').trim();
    const nowDate = new Date();
    const targetPeriode = isValidPeriode(requestedPeriode)
      ? requestedPeriode
      : `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;

    if (!rawNpsn || !rawSchoolId || !rawUsername || !password) {
      res.status(400).json({
        error: 'NPSN Sekolah, ID Sekolah, Username, dan Kata Sandi wajib diisi lengkap.',
      });
      return;
    }

    const rateKey = `reg:${req.ip || 'local'}:${rawUsername}`;
    const attempt = loginAttempts.get(rateKey);
    const now = Date.now();
    if (attempt && attempt.resetAt > now && attempt.count >= 10) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan registrasi gagal. Coba lagi dalam beberapa menit.',
      });
      return;
    }

    const recordFailedAttempt = () => {
      const nextCount = attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
      loginAttempts.set(rateKey, { count: nextCount, resetAt: now + 15 * 60 * 1000 });
    };

    let user = db.operators.find(
      (o) => o.username.toLowerCase() === rawUsername || o.email.toLowerCase() === rawUsername
    );
    const localPasswordOk = Boolean(
      user && verifyPassword(password, user.passwordSalt, user.passwordHash)
    );

    if (user && localPasswordOk) {
      if (!user.aktif) {
        res.status(403).json({
          error: 'Akun operator ini sedang dinonaktifkan. Hubungi Admin Dinas / Koordinator.',
        });
        return;
      }
      if (user.peran === 'admin_dinas') {
        res.status(400).json({
          error: 'Akun Admin Dinas tidak perlu registrasi sekolah. Silakan langsung masuk melalui halaman login.',
        });
        return;
      }
      const expectedSchoolId = normalizeSchoolIdInput(user.schoolId || '');
      if (!expectedSchoolId || rawSchoolId !== expectedSchoolId) {
        res.status(400).json({
          error:
            'ID Sekolah tidak sesuai dengan data yang didaftarkan oleh Admin. Periksa kembali ID Sekolah Anda.',
        });
        return;
      }
      const existingSchool = db.schools[expectedSchoolId];
      const expectedNpsn = normalizeNpsnInput(
        user.npsn || existingSchool?.identitas?.npsn || ''
      );
      if (expectedNpsn && rawNpsn !== expectedNpsn) {
        res.status(400).json({
          error:
            'NPSN Sekolah tidak sesuai dengan data yang didaftarkan oleh Admin. Periksa kembali NPSN Anda.',
        });
        return;
      }
    }

    const candidateSchool = db.schools[rawSchoolId];
    const activeConfig = getEffectiveSheetConfig(candidateSchool, true);
    const hasAdmin = db.operators.some((o) => o.peran === 'admin_dinas' && o.aktif !== false);
    const requestedWebAppUrl = String(req.body?.webAppUrl || '').trim();
    const sheetUrlResolution = resolveRegisterSheetUrl({
      configuredUrl: activeConfig.webAppUrl,
      requestedUrl: requestedWebAppUrl,
      hasAdmin,
      validateUrlFn: (raw) => validateAppsScriptUrl(raw).toString(),
    });
    if (!sheetUrlResolution.ok) {
      res.status(sheetUrlResolution.status).json({ error: sheetUrlResolution.error });
      return;
    }

    try {
      const url = new URL(sheetUrlResolution.webAppUrl);
      url.searchParams.set('action', 'pull');
      url.searchParams.set('periode', targetPeriode);
      url.searchParams.set('schoolId', rawSchoolId);
      const cleanNpsnParam = String(req.body?.npsn || candidateSchool?.identitas?.npsn || user?.npsn || '').trim();
      if (cleanNpsnParam) {
        url.searchParams.set('npsn', cleanNpsnParam);
      }

      const data = await safeAppsScriptFetch(url.toString(), { method: 'GET' });
      const pulledIdentitas =
        data.identitas && typeof data.identitas === 'object' ? data.identitas : null;
      const pulledReport =
        data.report && typeof data.report === 'object' ? data.report : null;
      const sheetOp = findMatchingSheetOperator(data.operators, {
        username: rawUsername,
        schoolId: rawSchoolId,
        npsn: rawNpsn,
      });

      // If local credentials were missing or stale, verify against encrypted password hash in Google Sheet
      if (!localPasswordOk) {
        const authCheck = evaluateSheetRegisterAuth({
          sheetOperators: data.operators,
          sheetOp,
          hasSchoolDataInSheet: Boolean(pulledIdentitas || pulledReport),
          verifyPasswordFn: (salt, hash) => verifyPassword(password, salt, hash),
        });
        if (!authCheck.ok) {
          if (authCheck.countAsFailedAttempt) recordFailedAttempt();
          res.status(authCheck.status).json({ error: authCheck.error });
          return;
        }

        const verifiedOp = authCheck.sheetOp;
        mergeSheetOperatorsIntoLocal(
          db.operators,
          [verifiedOp],
          {
            schoolId: rawSchoolId,
            jenjang: verifiedOp.jenjang,
            npsn: cleanNpsnParam || verifiedOp.npsn,
            namaSekolah: pulledIdentitas?.namaSekolah || verifiedOp.namaSekolah,
          },
          () => `op-${crypto.randomUUID().slice(0, 8)}`
        );
        user = db.operators.find((o) => o.username.toLowerCase() === verifiedOp.username.toLowerCase());
      }

      if (!user) {
        recordFailedAttempt();
        res.status(401).json({
          error: 'Username atau kata sandi tidak sesuai dengan akun yang didaftarkan Admin.',
        });
        return;
      }

      loginAttempts.delete(rateKey);

      const school =
        db.schools[rawSchoolId] ||
        ensureSchoolRecord(db, {
          schoolId: rawSchoolId,
          jenjang: user.jenjang,
          npsn: user.npsn || cleanNpsnParam,
          namaSekolah: pulledIdentitas?.namaSekolah || user.namaSekolah,
        });

      if (data.found === false || (!pulledIdentitas && !pulledReport && !sheetOp)) {
        res.status(404).json({
          error: `Data untuk sekolah ${school.identitas.namaSekolah || school.schoolId} (NPSN ${cleanNpsnParam}) pada periode ${formatPeriodeLabel(targetPeriode)} belum ditemukan di Google Sheet. Pastikan data sudah tersedia di Google Sheet atau pilih periode yang sesuai.`,
        });
        return;
      }

      if (pulledIdentitas || pulledReport) {
        applyPulledSchoolPayload(school, targetPeriode, pulledIdentitas, pulledReport);
      }

      if (Array.isArray(data.operators) && data.operators.length > 0) {
        mergeSheetOperatorsIntoLocal(
          db.operators,
          data.operators,
          {
            schoolId: school.schoolId,
            jenjang: school.jenjang,
            npsn: school.identitas.npsn || cleanNpsnParam,
            namaSekolah: school.identitas.namaSekolah || user.namaSekolah,
          },
          () => `op-${crypto.randomUUID().slice(0, 8)}`
        );
      }

      const nowIso = new Date().toISOString();
      // Only persist the Google Apps Script URL AFTER operator credentials & school data are verified
      if (sheetUrlResolution.shouldPersistSchool) {
        school.sheetConfig.webAppUrl = sheetUrlResolution.webAppUrl;
        school.sheetConfig.updatedAt = nowIso;
        school.sheetConfig.updatedBy = user.username;
      }
      if (sheetUrlResolution.shouldPersistGlobal) {
        db.sheetConfig.webAppUrl = sheetUrlResolution.webAppUrl;
        db.sheetConfig.updatedAt = nowIso;
        db.sheetConfig.updatedBy = user.username;
      }
      if (data.spreadsheetTitle && typeof data.spreadsheetTitle === 'string') {
        school.sheetConfig.spreadsheetTitle = data.spreadsheetTitle;
        if (sheetUrlResolution.shouldPersistGlobal) {
          db.sheetConfig.spreadsheetTitle = data.spreadsheetTitle;
        }
      }
      if (data.spreadsheetUrl && typeof data.spreadsheetUrl === 'string') {
        try {
          const validDispUrl = validateSpreadsheetDisplayUrl(data.spreadsheetUrl);
          school.sheetConfig.spreadsheetUrl = validDispUrl;
          if (sheetUrlResolution.shouldPersistGlobal) {
            db.sheetConfig.spreadsheetUrl = validDispUrl;
          }
        } catch {
          // ignore non-standard url
        }
      }

      user.registered = true;
      user.registeredAt = nowIso;

      const builtReport = buildSingleSchoolReport(
        school,
        targetPeriode,
        getRegisteredSchoolSignatories(school.schoolId)
      );
      const syncSummary = buildSyncBreakdownFromReport('register_pull', builtReport, {
        spreadsheetTitle:
          data.spreadsheetTitle || activeConfig.spreadsheetTitle || 'Google Sheets',
        schoolId: school.schoolId,
      });

      school.syncLogs.unshift({
        timestamp: nowIso,
        periode: targetPeriode,
        aksi: 'TARIK',
        operatorEmail: `${user.nama} (@${user.username})`,
        operatorPeran: user.peran,
        ringkasan: `Registrasi sekolah & tarik data ${formatPeriodeLabel(targetPeriode)} (Siswa ${builtReport.siswaTingkat.length} kls · Guru ${builtReport.guru.length} · Tendik ${builtReport.tendik.length})`,
        schoolId: school.schoolId,
        schoolName: school.identitas.namaSekolah || school.schoolId,
      });
      school.syncLogs = school.syncLogs.slice(0, 100);
      school.updatedAt = nowIso;
      saveDb(db);

      // If Google Sheet didn't have this operator's encrypted password hash yet, backfill it cleanly
      if (!hasStoredPasswordHash(sheetOp)) {
        void syncOperatorsToGoogleSheet([school.schoolId]);
      }

      res.json({
        ok: true,
        username: user.username,
        schoolId: school.schoolId,
        schoolName: school.identitas.namaSekolah || user.namaSekolah || school.schoolId,
        npsn: school.identitas.npsn || user.npsn,
        periode: targetPeriode,
        syncSummary,
      });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || 'Gagal menarik data sekolah dari Google Sheets.',
      });
    }
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.sessionToken) {
      sessions.delete(req.sessionToken);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.currentUser!) });
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    const user = req.currentUser!;
    if (!verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
      res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
      return;
    }
    const { hash, salt } = hashPassword(newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    saveDb(db);
    if (user.peran !== 'admin_dinas' && user.schoolId) {
      await syncOperatorsToGoogleSheet([user.schoolId]);
    }
    res.json({ ok: true });
  });

  // --- OPERATOR USER MANAGEMENT ROUTES (STRICTLY ADMIN DINAS ONLY) ---
  app.get('/api/users', requireAuth, requireAdmin, (_req, res) => {
    res.json({
      operators: db.operators.map(sanitizeUser),
    });
  });

  app.post('/api/users/sync-sheet', requireAuth, requireAdmin, async (_req: AuthedRequest, res) => {
    const result = await syncOperatorsToGoogleSheet();
    if (!result.synced) {
      res.status(result.statusCode || 400).json({
        error:
          result.warning ||
          'Gagal menyinkronkan akun operator ke Google Sheet. Pastikan URL Apps Script sudah diatur dan Code.gs sudah diperbarui.',
      });
      return;
    }
    res.json({
      ok: true,
      syncedSchools: result.syncedSchools,
      syncedOperators: result.syncedOperators,
      message: `Berhasil menyinkronkan ${result.syncedOperators} akun operator (${result.syncedSchools} sekolah) beserta kata sandi terenkripsi ke Google Sheet.`,
    });
  });

  app.post('/api/users/pull-sheet', requireAuth, requireAdmin, async (_req: AuthedRequest, res) => {
    const activeConfig = getEffectiveSheetConfig(undefined, true);
    if (!activeConfig.webAppUrl) {
      res.status(400).json({
        error:
          'URL Google Apps Script belum diatur. Buka menu "Atur Koneksi Sheet" untuk menyimpan URL Web App Google Sheet terlebih dahulu.',
      });
      return;
    }

    try {
      const url = new URL(validateAppsScriptUrl(activeConfig.webAppUrl).toString());
      url.searchParams.set('action', 'list_operators');
      url.searchParams.set('mode', 'operators');

      let data = await safeAppsScriptFetch(url.toString(), { method: 'GET' });
      let pulledRawOperators: any[] = [];

      if (data?.mode === 'operators' && Array.isArray(data.operators)) {
        pulledRawOperators = data.operators;
      } else {
        // Backward-compatible fallback for older Code.gs deployments that only support mode=all
        const allUrl = new URL(validateAppsScriptUrl(activeConfig.webAppUrl).toString());
        allUrl.searchParams.set('action', 'pull');
        allUrl.searchParams.set('mode', 'all');
        data = await safeAppsScriptFetch(allUrl.toString(), { method: 'GET' });
        if (Array.isArray(data?.operators) && data.operators.length > 0) {
          pulledRawOperators = data.operators;
        } else if (Array.isArray(data?.schools)) {
          for (const sch of data.schools) {
            if (Array.isArray(sch?.operators)) {
              for (const op of sch.operators) {
                pulledRawOperators.push({
                  ...op,
                  schoolId: op.schoolId || sch.schoolId || '',
                  namaSekolah: op.namaSekolah || sch.identitas?.namaSekolah || '',
                  npsn: op.npsn || sch.identitas?.npsn || '',
                  jenjang: op.jenjang || sch.identitas?.jenjang || '',
                });
              }
            }
          }
        }
      }

      if (pulledRawOperators.length === 0) {
        res.json({
          ok: true,
          pulledCount: 0,
          totalOperators: db.operators.length,
          operators: db.operators.map(sanitizeUser),
          message:
            'Belum ada akun operator sekolah yang terdaftar pada database Google Sheet. Pastikan operator sudah mendaftar dan skrip Code.gs sudah diperbarui.',
        });
        return;
      }

      const { mergedCount } = mergeSheetOperatorsIntoLocal(
        db.operators,
        pulledRawOperators,
        { schoolId: '' },
        () => `op-${crypto.randomUUID().slice(0, 8)}`,
        { allowWithoutPasswordHash: true }
      );

      // Ensure school records exist for all pulled school-level operators
      for (const op of db.operators) {
        if (op.peran !== 'admin_dinas' && op.schoolId) {
          const schoolRec = ensureSchoolRecord(db, {
            schoolId: op.schoolId,
            jenjang: op.jenjang,
            npsn: op.npsn,
            namaSekolah: op.namaSekolah,
          });
          if (op.jenjang) {
            schoolRec.jenjang = op.jenjang;
            schoolRec.identitas.jenjang = op.jenjang;
          }
          if (op.npsn && !schoolRec.identitas.npsn) schoolRec.identitas.npsn = op.npsn;
          if (op.namaSekolah && !schoolRec.identitas.namaSekolah) {
            schoolRec.identitas.namaSekolah = op.namaSekolah;
          }
        }
      }

      saveDb(db);

      res.json({
        ok: true,
        pulledCount: mergedCount,
        totalOperators: db.operators.length,
        operators: db.operators.map(sanitizeUser),
        message: `Berhasil menarik ${mergedCount} akun operator dari database Google Sheet.`,
      });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || 'Gagal menarik daftar akun operator dari database Google Sheet.',
      });
    }
  });

  app.post('/api/users', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const {
      username,
      email,
      nama,
      peran,
      schoolId,
      jenjang,
      npsn,
      namaSekolah,
      jabatan,
      password,
      aktif,
    } = req.body ?? {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanNama = String(nama || '').trim();
    const cleanPass = String(password || '');
    const cleanRole = VALID_ROLES.includes(peran) ? (peran as UserRole) : 'operator_sekolah';
    const cleanNpsn = String(npsn || '').trim().slice(0, 20);
    const cleanSekolah = String(namaSekolah || '').trim().slice(0, 120);

    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
      res.status(400).json({
        error:
          'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    if (cleanNama.length < 2 || cleanNama.length > 100) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi (2–100 karakter).' });
      return;
    }
    if (cleanPass.length < 6 || cleanPass.length > 128) {
      res.status(400).json({ error: 'Kata sandi operator minimal 6 karakter.' });
      return;
    }
    if (db.operators.some((o) => o.username.toLowerCase() === cleanUser)) {
      res.status(409).json({ error: `Username "${cleanUser}" sudah digunakan.` });
      return;
    }
    if (cleanEmail && db.operators.some((o) => o.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: `Email "${cleanEmail}" sudah terdaftar.` });
      return;
    }

    let resolvedSchoolId = '';
    let resolvedJenjang: JenjangSekolah | undefined = undefined;
    if (cleanRole !== 'admin_dinas') {
      if (!schoolId && !cleanNpsn && !cleanSekolah) {
        res.status(400).json({
          error:
            'Akun tingkat sekolah wajib memiliki ID Sekolah, NPSN, atau Nama Satuan Pendidikan agar kepemilikan data terisolasi.',
        });
        return;
      }
      resolvedSchoolId = deriveSchoolId({
        schoolId: String(schoolId || ''),
        npsn: cleanNpsn,
        namaSekolah: cleanSekolah,
        fallbackSeed: cleanUser,
      });
      resolvedJenjang = normalizeJenjang(jenjang, cleanSekolah);
      const schoolRec = ensureSchoolRecord(db, {
        schoolId: resolvedSchoolId,
        jenjang: resolvedJenjang,
        npsn: cleanNpsn,
        namaSekolah: cleanSekolah,
      });
      schoolRec.jenjang = resolvedJenjang;
      schoolRec.identitas.jenjang = resolvedJenjang;
      if (cleanNpsn && !schoolRec.identitas.npsn) schoolRec.identitas.npsn = cleanNpsn;
      if (cleanSekolah && !schoolRec.identitas.namaSekolah) {
        schoolRec.identitas.namaSekolah = cleanSekolah;
      }
    }

    const { hash, salt } = hashPassword(cleanPass);
    const created: StoredOperator = {
      id: `op-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUser,
      email: cleanEmail || `${cleanUser}@satdik.sch.id`,
      nama: cleanNama,
      peran: cleanRole,
      schoolId: resolvedSchoolId,
      jenjang: resolvedJenjang,
      npsn: cleanNpsn,
      namaSekolah: cleanSekolah,
      jabatan: String(jabatan || 'Operator Sekolah').trim().slice(0, 100),
      aktif: aktif !== false,
      registered: cleanRole === 'admin_dinas' ? true : false,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.operators.push(created);
    saveDb(db);

    let sheetSynced = false;
    let sheetSyncWarning: string | undefined;
    if (resolvedSchoolId) {
      const syncRes = await syncOperatorsToGoogleSheet([resolvedSchoolId]);
      sheetSynced = syncRes.synced;
      sheetSyncWarning = syncRes.warning;
    }

    res.status(201).json({
      operator: sanitizeUser(created),
      sheetSynced,
      sheetSyncWarning,
    });
  });

  app.put('/api/users/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const target = db.operators.find((o) => o.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna operator tidak ditemukan.' });
      return;
    }

    const prevSchoolId = target.schoolId;
    const { nama, email, peran, schoolId, jenjang, npsn, namaSekolah, jabatan, aktif } =
      req.body ?? {};
    const nextRole =
      peran !== undefined && VALID_ROLES.includes(peran) ? (peran as UserRole) : target.peran;
    const nextAktif = typeof aktif === 'boolean' ? aktif : target.aktif;

    const isDemotingOrDisablingAdmin =
      target.peran === 'admin_dinas' && (nextRole !== 'admin_dinas' || !nextAktif);
    if (isDemotingOrDisablingAdmin) {
      const otherActiveAdmins = db.operators.filter(
        (o) => o.id !== target.id && o.peran === 'admin_dinas' && o.aktif
      );
      if (otherActiveAdmins.length === 0) {
        res.status(400).json({
          error: 'Minimal harus ada 1 akun Admin Dinas yang aktif.',
        });
        return;
      }
    }

    if (typeof nama === 'string' && nama.trim().length >= 2) {
      target.nama = nama.trim().slice(0, 100);
    }
    if (typeof email === 'string' && email.trim()) {
      const cleanEmail = email.trim().toLowerCase();
      if (db.operators.some((o) => o.id !== target.id && o.email.toLowerCase() === cleanEmail)) {
        res.status(409).json({ error: `Email "${cleanEmail}" sudah digunakan akun lain.` });
        return;
      }
      target.email = cleanEmail;
    }
    if (typeof npsn === 'string') target.npsn = npsn.trim().slice(0, 20);
    if (typeof namaSekolah === 'string') target.namaSekolah = namaSekolah.trim().slice(0, 120);
    if (typeof jabatan === 'string') target.jabatan = jabatan.trim().slice(0, 100);
    target.peran = nextRole;
    target.aktif = nextAktif;

    if (nextRole === 'admin_dinas') {
      target.schoolId = '';
      target.jenjang = undefined;
    } else {
      const nextSchoolId = deriveSchoolId({
        schoolId: typeof schoolId === 'string' && schoolId.trim() ? schoolId : target.schoolId,
        npsn: target.npsn,
        namaSekolah: target.namaSekolah,
        fallbackSeed: target.username,
      });
      const nextJenjang = normalizeJenjang(jenjang || target.jenjang, target.namaSekolah);
      target.schoolId = nextSchoolId;
      target.jenjang = nextJenjang;
      const schoolRec = ensureSchoolRecord(db, {
        schoolId: nextSchoolId,
        jenjang: nextJenjang,
        npsn: target.npsn,
        namaSekolah: target.namaSekolah,
      });
      schoolRec.jenjang = nextJenjang;
      schoolRec.identitas.jenjang = nextJenjang;
      if (target.npsn) schoolRec.identitas.npsn = target.npsn;
      if (target.namaSekolah) schoolRec.identitas.namaSekolah = target.namaSekolah;
    }

    if (!target.aktif) {
      for (const [tok, sess] of sessions.entries()) {
        if (sess.userId === target.id) sessions.delete(tok);
      }
    }

    saveDb(db);

    const affectedSchools = Array.from(
      new Set([prevSchoolId, target.schoolId].filter((s): s is string => Boolean(s)))
    );
    let sheetSynced = false;
    let sheetSyncWarning: string | undefined;
    if (affectedSchools.length > 0) {
      const syncRes = await syncOperatorsToGoogleSheet(affectedSchools);
      sheetSynced = syncRes.synced;
      sheetSyncWarning = syncRes.warning;
    }

    res.json({ operator: sanitizeUser(target), sheetSynced, sheetSyncWarning });
  });

  app.post(
    '/api/users/:id/reset-password',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res) => {
      const target = db.operators.find((o) => o.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Pengguna operator tidak ditemukan.' });
        return;
      }
      const newPassword = String(req.body?.newPassword || '');
      if (newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
        return;
      }
      const { hash, salt } = hashPassword(newPassword);
      target.passwordHash = hash;
      target.passwordSalt = salt;
      for (const [tok, sess] of sessions.entries()) {
        if (sess.userId === target.id && tok !== req.sessionToken) {
          sessions.delete(tok);
        }
      }
      saveDb(db);

      let sheetSynced = false;
      let sheetSyncWarning: string | undefined;
      if (target.peran !== 'admin_dinas' && target.schoolId) {
        const syncRes = await syncOperatorsToGoogleSheet([target.schoolId]);
        sheetSynced = syncRes.synced;
        sheetSyncWarning = syncRes.warning;
      }
      res.json({ ok: true, sheetSynced, sheetSyncWarning });
    }
  );

  app.post(
    '/api/users/:id/reset-totp',
    requireAuth,
    requireAdmin,
    (req: AuthedRequest, res) => {
      const target = db.operators.find((o) => o.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Pengguna operator tidak ditemukan.' });
        return;
      }
      target.totpSecret = undefined;
      target.totpEnabled = false;
      target.totpLastStep = undefined;
      for (const [tok, sess] of sessions.entries()) {
        if (sess.userId === target.id && tok !== req.sessionToken) {
          sessions.delete(tok);
        }
      }
      saveDb(db);
      res.json({
        ok: true,
        message: `Authenticator untuk @${target.username} berhasil direset. Pengguna akan memindai barcode baru saat login berikutnya.`,
      });
    }
  );

  app.delete('/api/users/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const idx = db.operators.findIndex((o) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengguna operator tidak ditemukan.' });
      return;
    }
    const target = db.operators[idx];
    if (target.id === req.currentUser!.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang aktif digunakan.' });
      return;
    }
    if (target.peran === 'admin_dinas') {
      const otherAdmins = db.operators.filter(
        (o) => o.id !== target.id && o.peran === 'admin_dinas' && o.aktif
      );
      if (otherAdmins.length === 0) {
        res.status(400).json({ error: 'Minimal harus ada 1 akun Admin Dinas yang aktif.' });
        return;
      }
    }
    db.operators.splice(idx, 1);
    for (const [tok, sess] of sessions.entries()) {
      if (sess.userId === target.id) sessions.delete(tok);
    }
    saveDb(db);
    if (target.peran !== 'admin_dinas' && target.schoolId) {
      await syncOperatorsToGoogleSheet([target.schoolId]);
    }
    res.json({ ok: true });
  });

  // --- SCHOOL DIRECTORY ROUTE (ADMIN DINAS) ---
  app.post('/api/schools', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const {
      namaSekolah,
      npsn,
      jenjang,
      namaKepalaSekolah,
      nipKepalaSekolah,
      periode,
    } = req.body ?? {};
    const cleanSekolah = String(namaSekolah || '').trim().slice(0, 120);
    const cleanNpsn = String(npsn || '').trim().slice(0, 20);
    const cleanKepsek = String(namaKepalaSekolah || '').trim().slice(0, 120);
    const cleanNipKepsek = String(nipKepalaSekolah || '').trim().slice(0, 40);

    if (cleanSekolah.length < 2) {
      res.status(400).json({ error: 'Nama Satuan Pendidikan wajib diisi (minimal 2 karakter).' });
      return;
    }

    const resolvedJenjang = normalizeJenjang(jenjang, cleanSekolah);
    const resolvedSchoolId = deriveSchoolId({
      npsn: cleanNpsn,
      namaSekolah: cleanSekolah,
      fallbackSeed: crypto.randomUUID().slice(0, 6),
    });

    const school = ensureSchoolRecord(db, {
      schoolId: resolvedSchoolId,
      jenjang: resolvedJenjang,
      npsn: cleanNpsn,
      namaSekolah: cleanSekolah,
    });
    school.jenjang = resolvedJenjang;
    school.identitas.jenjang = resolvedJenjang;
    school.identitas.namaSekolah = cleanSekolah;
    if (cleanNpsn) school.identitas.npsn = cleanNpsn;
    if (cleanKepsek) school.identitas.namaKepalaSekolah = cleanKepsek;
    if (cleanNipKepsek) school.identitas.nipKepalaSekolah = cleanNipKepsek;
    school.updatedAt = new Date().toISOString();

    saveDb(db);
    const targetPeriode = isValidPeriode(String(periode || ''))
      ? String(periode)
      : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

    res.status(201).json({
      schoolId: school.schoolId,
      school: buildSchoolSummary(school, targetPeriode),
    });
  });

  // --- MONTHLY REPORT ROUTES (STRICT SCHOOL OWNERSHIP ISOLATION) ---
  app.get('/api/reports/periods-summary', requireAuth, (req: AuthedRequest, res) => {
    let scope;
    try {
      scope = resolveAuthorizedSchoolScope(
        req.currentUser!,
        String(req.query.schoolId || ''),
        ''
      );
    } catch (err: any) {
      res.status(403).json({ error: err?.message || 'Akses sekolah tidak valid.' });
      return;
    }

    if (scope.mode !== 'single') {
      res.json({ schoolId: 'ALL', periods: [] });
      return;
    }

    const school = db.schools[scope.schoolId];
    if (!school) {
      res.json({ schoolId: scope.schoolId, periods: [] });
      return;
    }

    const periods = Object.entries(school.reportsByPeriode)
      .map(([p, payload]) => summarizePeriodPayload(p, payload))
      .sort((a, b) => b.periode.localeCompare(a.periode));

    res.json({ schoolId: school.schoolId, periods });
  });

  app.get('/api/reports/:periode', requireAuth, (req: AuthedRequest, res) => {
    const periode = String(req.params.periode || '');
    if (!isValidPeriode(periode)) {
      res.status(400).json({ error: 'Format periode harus YYYY-MM.' });
      return;
    }

    let scope;
    try {
      scope = resolveAuthorizedSchoolScope(
        req.currentUser!,
        String(req.query.schoolId || ''),
        String(req.query.jenjang || '')
      );
    } catch (err: any) {
      res.status(403).json({ error: err?.message || 'Akses sekolah tidak valid.' });
      return;
    }

    const isAdmin = req.currentUser!.peran === 'admin_dinas';

    if (scope.mode === 'aggregate') {
      const agg = aggregateSchoolReports(getAllSchoolsList(), periode, scope.jenjangFilter);
      res.json({
        report: agg.report,
        monthlyTrends: agg.monthlyTrends,
        availablePeriods: agg.availablePeriods,
        syncLogs: agg.syncLogs,
        sheetConfig: getEffectiveSheetConfig(undefined, isAdmin),
        scopeMode: 'aggregate',
        activeSchoolId: 'ALL',
        activeJenjang: scope.jenjangFilter,
        schools: agg.allSummaries,
        filteredSchools: agg.filteredSummaries,
      });
      return;
    }

    // Single-school mode (forced for school roles, optional for admin_dinas)
    let school = db.schools[scope.schoolId];
    if (!school) {
      if (isAdmin) {
        res.status(404).json({ error: 'Data satuan pendidikan yang dipilih tidak ditemukan.' });
        return;
      }
      school = ensureSchoolRecord(db, {
        schoolId: scope.schoolId,
        jenjang: req.currentUser!.jenjang,
        npsn: req.currentUser!.npsn,
        namaSekolah: req.currentUser!.namaSekolah,
      });
      saveDb(db);
    }

    const allSummaries = isAdmin
      ? getAllSchoolsList()
          .map((s) => buildSchoolSummary(s, periode))
          .sort((a, b) => a.namaSekolah.localeCompare(b.namaSekolah))
      : [];
    const filteredSummaries = isAdmin
      ? allSummaries.filter(
          (s) => scope.jenjangFilter === 'ALL' || s.jenjang === scope.jenjangFilter
        )
      : [];

    const periodSummaries = Object.entries(school.reportsByPeriode)
      .map(([p, payload]) => summarizePeriodPayload(p, payload))
      .sort((a, b) => b.periode.localeCompare(a.periode));

    res.json({
      report: buildSingleSchoolReport(school, periode, getRegisteredSchoolSignatories(school.schoolId)),
      monthlyTrends: computeSchoolTrends([school]),
      availablePeriods: Object.keys(school.reportsByPeriode).sort((a, b) => b.localeCompare(a)),
      periodSummaries,
      syncLogs: school.syncLogs.slice(0, 40),
      sheetConfig: getEffectiveSheetConfig(school, isAdmin),
      scopeMode: 'single',
      activeSchoolId: school.schoolId,
      activeJenjang: isAdmin ? scope.jenjangFilter : (school.jenjang as JenjangFilter),
      schools: allSummaries,
      filteredSchools: filteredSummaries,
    });
  });

  app.put('/api/reports/:periode', requireAuth, (req: AuthedRequest, res) => {
    const periode = String(req.params.periode || '');
    if (!isValidPeriode(periode)) {
      res.status(400).json({ error: 'Format periode harus YYYY-MM.' });
      return;
    }
    const incoming = req.body?.report as MonthlyReportData | undefined;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Payload laporan tidak valid.' });
      return;
    }

    let scope;
    try {
      scope = resolveAuthorizedSchoolScope(
        req.currentUser!,
        String(req.body?.schoolId || req.query.schoolId || ''),
        ''
      );
    } catch (err: any) {
      res.status(403).json({ error: err?.message || 'Akses sekolah tidak valid.' });
      return;
    }

    if (scope.mode !== 'single') {
      res.status(400).json({
        error: 'Pilih salah satu satuan pendidikan terlebih dahulu sebelum menyimpan perubahan.',
      });
      return;
    }

    let school = db.schools[scope.schoolId];
    if (!school) {
      if (req.currentUser!.peran === 'admin_dinas') {
        res.status(404).json({ error: 'Satuan pendidikan tidak ditemukan.' });
        return;
      }
      school = ensureSchoolRecord(db, {
        schoolId: scope.schoolId,
        jenjang: req.currentUser!.jenjang,
        npsn: req.currentUser!.npsn,
        namaSekolah: req.currentUser!.namaSekolah,
      });
    }

    const role = req.currentUser!.peran;
    const registeredSignatories = getRegisteredSchoolSignatories(school.schoolId);
    const existing = buildSingleSchoolReport(school, periode, registeredSignatories);

    const nextIdentitas: IdentitasSekolah =
      role === 'admin_dinas' || role === 'operator_sekolah'
        ? {
            ...existing.identitas,
            ...(incoming.identitas ?? {}),
            schoolId: school.schoolId,
            logoPemdaUrl:
              typeof incoming.identitas?.logoPemdaUrl === 'string'
                ? incoming.identitas.logoPemdaUrl.trim().slice(0, 500_000)
                : existing.identitas.logoPemdaUrl || '',
            logoUrl:
              typeof incoming.identitas?.logoUrl === 'string'
                ? incoming.identitas.logoUrl.trim().slice(0, 500_000)
                : existing.identitas.logoUrl || '',
            jenjang: normalizeJenjang(
              incoming.identitas?.jenjang || school.jenjang,
              incoming.identitas?.namaSekolah || school.identitas.namaSekolah
            ),
          }
        : { ...existing.identitas };

    const rawNextSurat =
      role === 'admin_dinas' || role === 'operator_sekolah' || role === 'kepala_sekolah'
        ? incoming.suratPengantar ?? existing.suratPengantar
        : existing.suratPengantar;

    const syncedSurat = syncIdentitasToSuratPengantar(
      existing.identitas,
      nextIdentitas,
      rawNextSurat
    );

    // If Kepala Sekolah fills/updates signatories in Surat Pengantar and Identitas is empty, mirror to school profile
    if (role === 'kepala_sekolah') {
      if (!nextIdentitas.namaKepalaSekolah && syncedSurat.namaKepalaSekolah) {
        nextIdentitas.namaKepalaSekolah = syncedSurat.namaKepalaSekolah;
      }
      if (!nextIdentitas.nipKepalaSekolah && syncedSurat.nipKepalaSekolah) {
        nextIdentitas.nipKepalaSekolah = syncedSurat.nipKepalaSekolah;
      }
    }

    const nextReport: MonthlyReportData = {
      periode,
      schoolId: school.schoolId,
      jenjang: nextIdentitas.jenjang || school.jenjang,
      identitas: nextIdentitas,
      siswaTingkat:
        role === 'admin_dinas' || role === 'operator_sekolah'
          ? Array.isArray(incoming.siswaTingkat)
            ? incoming.siswaTingkat
            : existing.siswaTingkat
          : existing.siswaTingkat,
      siswaAgama:
        role === 'admin_dinas' || role === 'operator_sekolah'
          ? Array.isArray(incoming.siswaAgama)
            ? incoming.siswaAgama
            : existing.siswaAgama
          : existing.siswaAgama,
      siswaOap:
        role === 'admin_dinas' || role === 'operator_sekolah'
          ? Array.isArray(incoming.siswaOap)
            ? incoming.siswaOap
            : existing.siswaOap
          : existing.siswaOap,
      siswaDoMengulang:
        role === 'admin_dinas' || role === 'operator_sekolah'
          ? Array.isArray(incoming.siswaDoMengulang)
            ? incoming.siswaDoMengulang
            : existing.siswaDoMengulang
          : existing.siswaDoMengulang,
      guru:
        role === 'admin_dinas' || role === 'operator_sekolah'
          ? Array.isArray(incoming.guru)
            ? incoming.guru
            : existing.guru
          : existing.guru,
      tendik:
        role === 'admin_dinas' || role === 'operator_sekolah'
          ? Array.isArray(incoming.tendik)
            ? incoming.tendik
            : existing.tendik
          : existing.tendik,
      saprasRuangan:
        role === 'admin_dinas' || role === 'operator_sekolah' || role === 'operator_sarpras'
          ? Array.isArray(incoming.saprasRuangan)
            ? incoming.saprasRuangan
            : existing.saprasRuangan
          : existing.saprasRuangan,
      saprasSarana:
        role === 'admin_dinas' || role === 'operator_sekolah' || role === 'operator_sarpras'
          ? Array.isArray(incoming.saprasSarana)
            ? incoming.saprasSarana
            : existing.saprasSarana
          : existing.saprasSarana,
      suratPengantar: syncedSurat,
    };

    school.identitas = nextIdentitas;
    school.jenjang = nextIdentitas.jenjang || school.jenjang;
    school.updatedAt = new Date().toISOString();
    const { identitas: _omit, ...periodPayload } = nextReport;
    school.reportsByPeriode[periode] = periodPayload;

    // Keep linked school operators' displayed schoolName/jenjang/npsn fresh
    for (const op of db.operators) {
      if (op.schoolId === school.schoolId) {
        op.jenjang = school.jenjang;
        if (nextIdentitas.namaSekolah) op.namaSekolah = nextIdentitas.namaSekolah;
        if (nextIdentitas.npsn) op.npsn = nextIdentitas.npsn;
      }
    }

    saveDb(db);

    const periodSummaries = Object.entries(school.reportsByPeriode)
      .map(([p, payload]) => summarizePeriodPayload(p, payload))
      .sort((a, b) => b.periode.localeCompare(a.periode));

    res.json({
      report: buildSingleSchoolReport(school, periode, registeredSignatories),
      monthlyTrends: computeSchoolTrends([school]),
      availablePeriods: Object.keys(school.reportsByPeriode).sort((a, b) => b.localeCompare(a)),
      periodSummaries,
    });
  });

  app.post('/api/reports/:periode/copy-from', requireAuth, (req: AuthedRequest, res) => {
    const role = req.currentUser!.peran;
    if (role !== 'admin_dinas' && role !== 'operator_sekolah') {
      res.status(403).json({ error: 'Peran Anda tidak diizinkan menyalin data antar periode.' });
      return;
    }

    let scope;
    try {
      scope = resolveAuthorizedSchoolScope(
        req.currentUser!,
        String(req.body?.schoolId || req.query.schoolId || ''),
        ''
      );
    } catch (err: any) {
      res.status(403).json({ error: err?.message || 'Akses sekolah tidak valid.' });
      return;
    }

    if (scope.mode !== 'single') {
      res.status(400).json({ error: 'Pilih salah satu sekolah untuk menyalin data.' });
      return;
    }

    const school = db.schools[scope.schoolId];
    if (!school) {
      res.status(404).json({ error: 'Satuan pendidikan tidak ditemukan.' });
      return;
    }

    const targetPeriode = String(req.params.periode || '');
    const sourcePeriode = String(req.body?.sourcePeriode || '');
    if (!isValidPeriode(targetPeriode) || !isValidPeriode(sourcePeriode)) {
      res.status(400).json({ error: 'Format periode tidak valid.' });
      return;
    }
    if (sourcePeriode === targetPeriode) {
      res.status(400).json({ error: 'Bulan sumber dan bulan tujuan tidak boleh sama.' });
      return;
    }
    const source = school.reportsByPeriode[sourcePeriode];
    const sourceSummary = summarizePeriodPayload(sourcePeriode, source);
    if (!source || !sourceSummary.hasAnyData) {
      res.status(404).json({
        error: `Belum ada data siswa, guru, tendik, atau sarpras pada periode ${formatPeriodeLabel(sourcePeriode)} untuk disalin.`,
      });
      return;
    }

    const copiedPayload = buildCopiedPeriodPayload(
      source,
      targetPeriode,
      { schoolId: school.schoolId, jenjang: school.jenjang },
      school.reportsByPeriode[targetPeriode]?.suratPengantar
    );
    school.reportsByPeriode[targetPeriode] = copiedPayload;
    school.updatedAt = new Date().toISOString();
    saveDb(db);

    const periodSummaries = Object.entries(school.reportsByPeriode)
      .map(([p, payload]) => summarizePeriodPayload(p, payload))
      .sort((a, b) => b.periode.localeCompare(a.periode));

    res.json({
      report: buildSingleSchoolReport(school, targetPeriode, getRegisteredSchoolSignatories(school.schoolId)),
      monthlyTrends: computeSchoolTrends([school]),
      availablePeriods: Object.keys(school.reportsByPeriode).sort((a, b) => b.localeCompare(a)),
      periodSummaries,
      copiedSummary: summarizePeriodPayload(targetPeriode, copiedPayload),
    });
  });

  // --- GOOGLE SHEETS APPS SCRIPT SYNC ROUTES (SCOPED PER SCHOOL) ---
  app.get('/api/sheets/config', requireAuth, (req: AuthedRequest, res) => {
    let scope;
    try {
      scope = resolveAuthorizedSchoolScope(
        req.currentUser!,
        String(req.query.schoolId || ''),
        ''
      );
    } catch (err: any) {
      res.status(403).json({ error: err?.message || 'Akses sekolah tidak valid.' });
      return;
    }
    if (scope.mode === 'single' && db.schools[scope.schoolId]) {
      res.json({ sheetConfig: db.schools[scope.schoolId].sheetConfig });
      return;
    }
    res.json({ sheetConfig: db.sheetConfig });
  });

  app.put('/api/sheets/config', requireAuth, (req: AuthedRequest, res) => {
    const role = req.currentUser!.peran;
    if (role !== 'admin_dinas' && role !== 'operator_sekolah') {
      res.status(403).json({
        error: 'Hanya Admin Dinas atau Operator Sekolah yang dapat mengubah koneksi Google Sheets.',
      });
      return;
    }

    let scope;
    try {
      scope = resolveAuthorizedSchoolScope(
        req.currentUser!,
        String(req.body?.schoolId || ''),
        ''
      );
    } catch (err: any) {
      res.status(403).json({ error: err?.message || 'Akses sekolah tidak valid.' });
      return;
    }

    const webAppUrlRaw = String(req.body?.webAppUrl || '').trim();
    const spreadsheetUrlRaw = String(req.body?.spreadsheetUrl || '').trim();
    const spreadsheetTitle = String(req.body?.spreadsheetTitle || '').trim().slice(0, 140);

    try {
      const validWebApp = webAppUrlRaw ? validateAppsScriptUrl(webAppUrlRaw).toString() : '';
      const validSheetUrl = validateSpreadsheetDisplayUrl(spreadsheetUrlRaw);
      const nextCfg: SheetSyncConfig = {
        webAppUrl: validWebApp,
        spreadsheetUrl: validSheetUrl,
        spreadsheetTitle: spreadsheetTitle || 'Database Laporan Bulanan Satuan Pendidikan',
        updatedAt: new Date().toISOString(),
        updatedBy: req.currentUser!.username,
      };
      if (scope.mode === 'single') {
        const school =
          db.schools[scope.schoolId] ||
          ensureSchoolRecord(db, {
            schoolId: scope.schoolId,
            jenjang: req.currentUser!.jenjang,
            npsn: req.currentUser!.npsn,
            namaSekolah: req.currentUser!.namaSekolah,
          });
        school.sheetConfig = nextCfg;
        if (req.currentUser!.peran === 'admin_dinas' && nextCfg.webAppUrl) {
          db.sheetConfig = { ...nextCfg };
        }
      } else {
        db.sheetConfig = nextCfg;
      }
      saveDb(db);
      res.json({ sheetConfig: nextCfg });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Konfigurasi Google Sheet tidak valid.' });
    }
  });

  function getEffectiveSheetConfig(
    school?: SchoolDataRecord,
    _isAdmin?: boolean
  ): SheetSyncConfig {
    if (school?.sheetConfig?.webAppUrl) return school.sheetConfig;
    if (db.sheetConfig?.webAppUrl) return db.sheetConfig;
    const configuredSchool = getAllSchoolsList().find((s) => Boolean(s.sheetConfig?.webAppUrl));
    if (configuredSchool) return configuredSchool.sheetConfig;
    const envWebApp = String(process.env.SIMLAPOR_SHEET_WEBAPP_URL || '').trim();
    if (envWebApp) {
      try {
        const validEnvUrl = validateAppsScriptUrl(envWebApp).toString();
        return {
          ...defaultSheetConfig(),
          webAppUrl: validEnvUrl,
        };
      } catch {
        // Ignore invalid env URL
      }
    }
    return school?.sheetConfig || db.sheetConfig;
  }

  async function syncOperatorsToGoogleSheet(targetSchoolIds?: string[]): Promise<{
    synced: boolean;
    syncedSchools: number;
    syncedOperators: number;
    statusCode?: number;
    warning?: string;
  }> {
    const activeConfig = getEffectiveSheetConfig(undefined, true);
    if (!activeConfig.webAppUrl) {
      return {
        synced: false,
        syncedSchools: 0,
        syncedOperators: 0,
        statusCode: 400,
        warning: 'URL Google Apps Script belum diatur oleh Admin.',
      };
    }

    const schoolIdsToSync =
      targetSchoolIds && targetSchoolIds.length > 0
        ? Array.from(new Set(targetSchoolIds.filter(Boolean)))
        : Array.from(
            new Set(
              db.operators
                .filter((o) => o.peran !== 'admin_dinas' && Boolean(o.schoolId))
                .map((o) => o.schoolId)
            )
          );

    if (schoolIdsToSync.length === 0) {
      return {
        synced: true,
        syncedSchools: 0,
        syncedOperators: 0,
      };
    }

    const schoolsPayload = schoolIdsToSync.map((sid) => {
      const sch = db.schools[sid];
      const ops = db.operators
        .filter((o) => o.peran !== 'admin_dinas' && o.schoolId === sid)
        .map(serializeOperatorForSheet)
        .filter((x): x is NonNullable<typeof x> => x !== null);
      return {
        schoolId: sid,
        schoolName: sch?.identitas?.namaSekolah || ops[0]?.namaSekolah || sid,
        operators: ops,
      };
    });

    const totalOps = schoolsPayload.reduce((acc, g) => acc + g.operators.length, 0);

    try {
      await safeAppsScriptFetch(activeConfig.webAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync_operators',
          schools: schoolsPayload,
        }),
      });
      return {
        synced: true,
        syncedSchools: schoolsPayload.length,
        syncedOperators: totalOps,
      };
    } catch (err: any) {
      return {
        synced: false,
        syncedSchools: 0,
        syncedOperators: 0,
        statusCode: 502,
        warning: err?.message || 'Gagal menyinkronkan akun operator ke Google Sheet.',
      };
    }
  }

  function applyPulledSchoolPayload(
    school: SchoolDataRecord,
    periode: string,
    pulledIdentitas: any,
    pulledReport: any
  ): void {
    const existingIdentitas = school.identitas;
    if (pulledIdentitas && typeof pulledIdentitas === 'object') {
      const mergedIdentitas: IdentitasSekolah = {
        ...createEmptyIdentitas({ schoolId: school.schoolId, jenjang: school.jenjang }),
        ...existingIdentitas,
        ...pulledIdentitas,
        schoolId: school.schoolId,
        jenjang: normalizeJenjang(
          pulledIdentitas.jenjang || school.jenjang,
          pulledIdentitas.namaSekolah || existingIdentitas.namaSekolah
        ),
        logoPemdaUrl:
          typeof pulledIdentitas.logoPemdaUrl === 'string' && pulledIdentitas.logoPemdaUrl.trim() !== ''
            ? pulledIdentitas.logoPemdaUrl.trim()
            : existingIdentitas.logoPemdaUrl || '',
        logoUrl:
          typeof pulledIdentitas.logoUrl === 'string' && pulledIdentitas.logoUrl.trim() !== ''
            ? pulledIdentitas.logoUrl.trim()
            : existingIdentitas.logoUrl || '',
      };
      school.identitas = mergedIdentitas;
      school.jenjang = mergedIdentitas.jenjang || school.jenjang;
    }

    if (pulledReport && typeof pulledReport === 'object') {
      const base = createEmptyReport(periode, {
        schoolId: school.schoolId,
        jenjang: school.jenjang,
        namaSekolah: school.identitas.namaSekolah,
        npsn: school.identitas.npsn,
        namaKepalaSekolah: school.identitas.namaKepalaSekolah,
        nipKepalaSekolah: school.identitas.nipKepalaSekolah,
        namaOperator: school.identitas.namaOperator,
        nipOperator: school.identitas.nipOperator,
        logoPemdaUrl: school.identitas.logoPemdaUrl,
        logoUrl: school.identitas.logoUrl,
      });
      const existingPeriodReport = school.reportsByPeriode[periode];
      school.reportsByPeriode[periode] = {
        periode,
        schoolId: school.schoolId,
        jenjang: school.jenjang,
        siswaTingkat: Array.isArray(pulledReport.siswaTingkat)
          ? pulledReport.siswaTingkat
          : base.siswaTingkat,
        siswaAgama: Array.isArray(pulledReport.siswaAgama)
          ? pulledReport.siswaAgama
          : base.siswaAgama,
        siswaOap: Array.isArray(pulledReport.siswaOap)
          ? pulledReport.siswaOap
          : base.siswaOap,
        siswaDoMengulang: Array.isArray(pulledReport.siswaDoMengulang)
          ? pulledReport.siswaDoMengulang
          : base.siswaDoMengulang,
        guru: Array.isArray(pulledReport.guru) ? pulledReport.guru : base.guru,
        tendik: Array.isArray(pulledReport.tendik) ? pulledReport.tendik : base.tendik,
        saprasRuangan: Array.isArray(pulledReport.saprasRuangan)
          ? pulledReport.saprasRuangan
          : base.saprasRuangan,
        saprasSarana: Array.isArray(pulledReport.saprasSarana)
          ? pulledReport.saprasSarana
          : base.saprasSarana,
        suratPengantar: pulledReport.suratPengantar
          ? {
              ...base.suratPengantar,
              ...(existingPeriodReport?.suratPengantar || {}),
              ...pulledReport.suratPengantar,
              isiPembuka:
                pulledReport.suratPengantar.isiPembuka ||
                existingPeriodReport?.suratPengantar?.isiPembuka ||
                base.suratPengantar.isiPembuka,
              isiPenutup:
                pulledReport.suratPengantar.isiPenutup ||
                existingPeriodReport?.suratPengantar?.isiPenutup ||
                base.suratPengantar.isiPenutup,
            }
          : existingPeriodReport?.suratPengantar || base.suratPengantar,
      };
    }
  }

  function findOrCreatePulledSchool(rawSchoolId: string, pulledIdentitas: any): SchoolDataRecord {
    const cleanId = String(rawSchoolId || pulledIdentitas?.schoolId || '').trim().toLowerCase();
    const cleanNpsn = String(pulledIdentitas?.npsn || '').replace(/[^a-zA-Z0-9]/g, '').trim();
    const namaSekolah = String(pulledIdentitas?.namaSekolah || '').trim();

    if (cleanId && db.schools[cleanId]) {
      return db.schools[cleanId];
    }
    if (cleanNpsn) {
      const byNpsn = getAllSchoolsList().find(
        (s) => String(s.identitas.npsn || '').replace(/[^a-zA-Z0-9]/g, '').trim() === cleanNpsn
      );
      if (byNpsn) return byNpsn;
    }
    const targetSchoolId = deriveSchoolId({
      schoolId: cleanId || undefined,
      npsn: cleanNpsn || undefined,
      namaSekolah: namaSekolah || undefined,
    });
    return ensureSchoolRecord(db, {
      schoolId: targetSchoolId,
      jenjang: normalizeJenjang(pulledIdentitas?.jenjang, namaSekolah),
      npsn: cleanNpsn,
      namaSekolah: namaSekolah || targetSchoolId,
    });
  }

  app.post('/api/sheets/pull', requireAuth, async (req: AuthedRequest, res) => {
    const periode = String(req.body?.periode || '');
    if (!isValidPeriode(periode)) {
      res.status(400).json({ error: 'Format periode harus YYYY-MM.' });
      return;
    }

    let scope;
    try {
      scope = resolveAuthorizedSchoolScope(
        req.currentUser!,
        String(req.body?.schoolId || ''),
        String(req.body?.jenjang || '')
      );
    } catch (err: any) {
      res.status(403).json({ error: err?.message || 'Akses sekolah tidak valid.' });
      return;
    }

    const isAdmin = req.currentUser!.peran === 'admin_dinas';

    // Admin Dinas aggregate mode: pull ALL schools from shared Google Sheet
    if (scope.mode === 'aggregate') {
      const activeConfig = getEffectiveSheetConfig(undefined, isAdmin);
      if (!activeConfig.webAppUrl) {
        res.status(400).json({
          error: 'URL Google Apps Script belum diatur. Buka Pengaturan Google Sheet terlebih dahulu.',
        });
        return;
      }

      try {
        const url = new URL(validateAppsScriptUrl(activeConfig.webAppUrl).toString());
        url.searchParams.set('action', 'pull');
        url.searchParams.set('mode', 'all');
        url.searchParams.set('schoolId', 'ALL');
        url.searchParams.set('periode', periode);

        const data = await safeAppsScriptFetch(url.toString(), { method: 'GET' });
        const incomingList: Array<{
          schoolId?: string;
          identitas?: any;
          report?: any;
          operators?: any[];
        }> = [];

        if (Array.isArray(data.schools)) {
          for (const item of data.schools) {
            if (item && (item.identitas || item.report || (Array.isArray(item.operators) && item.operators.length > 0))) {
              incomingList.push(item);
            }
          }
        } else if (data.identitas || data.report) {
          incomingList.push({
            schoolId: data.schoolId || data.identitas?.schoolId || data.report?.schoolId,
            identitas: data.identitas || data.report?.identitas,
            report: data.report,
            operators: Array.isArray(data.operators) ? data.operators : [],
          });
        }

        if (incomingList.length === 0) {
          res.status(404).json({
            error: `Belum ada data satuan pendidikan pada periode ${formatPeriodeLabel(periode)} di Google Sheets. Pastikan sekolah sudah mengirim data atau perbarui kode Code.gs Anda.`,
          });
          return;
        }

        let pulledCount = 0;
        const nowIso = new Date().toISOString();
        for (const item of incomingList) {
          const idObj = item.identitas || item.report?.identitas || null;
          const school = findOrCreatePulledSchool(item.schoolId || '', idObj);
          if (idObj || item.report) {
            applyPulledSchoolPayload(school, periode, idObj, item.report || null);
          }
          if (Array.isArray(item.operators) && item.operators.length > 0) {
            mergeSheetOperatorsIntoLocal(
              db.operators,
              item.operators,
              {
                schoolId: school.schoolId,
                jenjang: school.jenjang,
                npsn: school.identitas.npsn,
                namaSekolah: school.identitas.namaSekolah,
              },
              () => `op-${crypto.randomUUID().slice(0, 8)}`
            );
          }
          school.syncLogs.unshift({
            timestamp: nowIso,
            periode,
            aksi: 'TARIK',
            operatorEmail: `${req.currentUser!.nama} (@${req.currentUser!.username})`,
            operatorPeran: req.currentUser!.peran,
            ringkasan: `Tarik data periode ${formatPeriodeLabel(periode)} dari Google Sheets`,
            schoolId: school.schoolId,
            schoolName: school.identitas.namaSekolah || school.schoolId,
          });
          school.syncLogs = school.syncLogs.slice(0, 100);
          school.updatedAt = nowIso;
          pulledCount += 1;
        }

        if (data.spreadsheetTitle && typeof data.spreadsheetTitle === 'string') {
          db.sheetConfig.spreadsheetTitle = data.spreadsheetTitle;
        }
        if (data.spreadsheetUrl && typeof data.spreadsheetUrl === 'string') {
          try {
            db.sheetConfig.spreadsheetUrl = validateSpreadsheetDisplayUrl(data.spreadsheetUrl);
          } catch {
            // ignore non-standard url
          }
        }
        if (!db.sheetConfig.webAppUrl && activeConfig.webAppUrl) {
          db.sheetConfig.webAppUrl = activeConfig.webAppUrl;
        }
        saveDb(db);

        const agg = aggregateSchoolReports(getAllSchoolsList(), periode, scope.jenjangFilter);
        const effCfg = getEffectiveSheetConfig(undefined, isAdmin);
        const syncSummary = buildSyncBreakdownFromReport('pull', agg.report, {
          spreadsheetTitle: data.spreadsheetTitle || effCfg.spreadsheetTitle,
          pulledSchoolsCount: pulledCount,
          schoolId: 'ALL',
        });
        res.json({
          report: agg.report,
          monthlyTrends: agg.monthlyTrends,
          availablePeriods: agg.availablePeriods,
          syncLogs: agg.syncLogs,
          sheetConfig: effCfg,
          scopeMode: 'aggregate',
          activeSchoolId: 'ALL',
          activeJenjang: scope.jenjangFilter,
          schools: agg.allSummaries,
          filteredSchools: agg.filteredSummaries,
          pulledCount,
          syncSummary,
        });
      } catch (err: any) {
        res.status(502).json({
          error: err?.message || 'Gagal menarik data dari Google Sheets.',
        });
      }
      return;
    }

    const school = db.schools[scope.schoolId];
    if (!school) {
      res.status(404).json({ error: 'Satuan pendidikan tidak ditemukan.' });
      return;
    }

    const activeConfig = getEffectiveSheetConfig(school, isAdmin);
    if (!activeConfig.webAppUrl) {
      res.status(400).json({
        error: 'URL Google Apps Script belum diatur. Buka Pengaturan Google Sheet terlebih dahulu.',
      });
      return;
    }

    try {
      const url = new URL(validateAppsScriptUrl(activeConfig.webAppUrl).toString());
      url.searchParams.set('action', 'pull');
      url.searchParams.set('periode', periode);
      url.searchParams.set('schoolId', school.schoolId);
      if (school.identitas.npsn) {
        url.searchParams.set('npsn', school.identitas.npsn);
      }

      const data = await safeAppsScriptFetch(url.toString(), { method: 'GET' });
      const pulledIdentitas = data.identitas && typeof data.identitas === 'object' ? data.identitas : null;
      const pulledReport = data.report && typeof data.report === 'object' ? data.report : null;

      if (data.found === false || (!pulledIdentitas && !pulledReport)) {
        res.status(404).json({
          error: `Data untuk ${school.identitas.namaSekolah || school.schoolId} pada periode ${formatPeriodeLabel(periode)} belum ditemukan di Google Sheets. Pastikan periode sesuai dan data sudah dikirim atau diisi pada tab Google Sheets.`,
        });
        return;
      }

      applyPulledSchoolPayload(school, periode, pulledIdentitas, pulledReport);
      if (Array.isArray(data.operators) && data.operators.length > 0) {
        mergeSheetOperatorsIntoLocal(
          db.operators,
          data.operators,
          {
            schoolId: school.schoolId,
            jenjang: school.jenjang,
            npsn: school.identitas.npsn,
            namaSekolah: school.identitas.namaSekolah,
          },
          () => `op-${crypto.randomUUID().slice(0, 8)}`
        );
      }

      if (data.spreadsheetTitle && typeof data.spreadsheetTitle === 'string') {
        school.sheetConfig.spreadsheetTitle = data.spreadsheetTitle;
        if (!school.sheetConfig.webAppUrl && db.sheetConfig.webAppUrl) {
          db.sheetConfig.spreadsheetTitle = data.spreadsheetTitle;
        }
      }
      if (data.spreadsheetUrl && typeof data.spreadsheetUrl === 'string') {
        try {
          const validSheetUrl = validateSpreadsheetDisplayUrl(data.spreadsheetUrl);
          school.sheetConfig.spreadsheetUrl = validSheetUrl;
          if (!school.sheetConfig.webAppUrl && db.sheetConfig.webAppUrl) {
            db.sheetConfig.spreadsheetUrl = validSheetUrl;
          }
        } catch {
          // ignore non-standard url
        }
      }

      const logEntry: SyncLogEntry = {
        timestamp: new Date().toISOString(),
        periode,
        aksi: 'TARIK',
        operatorEmail: `${req.currentUser!.nama} (@${req.currentUser!.username})`,
        operatorPeran: req.currentUser!.peran,
        ringkasan: pulledReport
          ? `Tarik data periode ${formatPeriodeLabel(periode)} (Siswa ${school.reportsByPeriode[periode]?.siswaTingkat.length ?? 0} kls · Guru ${school.reportsByPeriode[periode]?.guru.length ?? 0} · Tendik ${school.reportsByPeriode[periode]?.tendik.length ?? 0})`
          : `Tarik identitas sekolah periode ${formatPeriodeLabel(periode)} dari Google Sheets`,
        schoolId: school.schoolId,
        schoolName: school.identitas.namaSekolah || school.schoolId,
      };
      school.syncLogs.unshift(logEntry);
      school.syncLogs = school.syncLogs.slice(0, 100);
      school.updatedAt = new Date().toISOString();
      saveDb(db);

      const allSummaries = isAdmin
        ? getAllSchoolsList()
            .map((s) => buildSchoolSummary(s, periode))
            .sort((a, b) => a.namaSekolah.localeCompare(b.namaSekolah))
        : [];
      const filteredSummaries = isAdmin
        ? allSummaries.filter(
            (s) => scope.jenjangFilter === 'ALL' || s.jenjang === scope.jenjangFilter
          )
        : [];

      const builtSingleReport = buildSingleSchoolReport(
        school,
        periode,
        getRegisteredSchoolSignatories(school.schoolId)
      );
      const effSingleCfg = getEffectiveSheetConfig(school, isAdmin);
      const syncSummary = buildSyncBreakdownFromReport('pull', builtSingleReport, {
        spreadsheetTitle: data.spreadsheetTitle || effSingleCfg.spreadsheetTitle,
        schoolId: school.schoolId,
      });

      const periodSummaries = Object.entries(school.reportsByPeriode)
        .map(([p, payload]) => summarizePeriodPayload(p, payload))
        .sort((a, b) => b.periode.localeCompare(a.periode));

      res.json({
        report: builtSingleReport,
        monthlyTrends: computeSchoolTrends([school]),
        availablePeriods: Object.keys(school.reportsByPeriode).sort((a, b) => b.localeCompare(a)),
        periodSummaries,
        syncLogs: school.syncLogs.slice(0, 40),
        sheetConfig: effSingleCfg,
        scopeMode: 'single',
        activeSchoolId: school.schoolId,
        activeJenjang: isAdmin ? scope.jenjangFilter : (school.jenjang as JenjangFilter),
        schools: allSummaries,
        filteredSchools: filteredSummaries,
        pulledCount: 1,
        syncSummary,
      });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || 'Gagal menarik data dari Google Sheets.',
      });
    }
  });

  app.post('/api/sheets/push', requireAuth, async (req: AuthedRequest, res) => {
    const periode = String(req.body?.periode || '');
    if (!isValidPeriode(periode)) {
      res.status(400).json({ error: 'Format periode harus YYYY-MM.' });
      return;
    }

    let scope;
    try {
      scope = resolveAuthorizedSchoolScope(
        req.currentUser!,
        String(req.body?.schoolId || ''),
        ''
      );
    } catch (err: any) {
      res.status(403).json({ error: err?.message || 'Akses sekolah tidak valid.' });
      return;
    }

    if (scope.mode !== 'single') {
      res.status(400).json({
        error: 'Pilih salah satu satuan pendidikan terlebih dahulu untuk mengirim data ke Google Sheets.',
      });
      return;
    }

    const school = db.schools[scope.schoolId];
    if (!school) {
      res.status(404).json({ error: 'Satuan pendidikan tidak ditemukan.' });
      return;
    }

    const activeConfig = getEffectiveSheetConfig(school, req.currentUser!.peran === 'admin_dinas');
    if (!activeConfig.webAppUrl) {
      res.status(400).json({
        error: 'URL Google Apps Script belum diatur. Buka Pengaturan Google Sheet terlebih dahulu.',
      });
      return;
    }

    const report = buildSingleSchoolReport(
      school,
      periode,
      getRegisteredSchoolSignatories(school.schoolId)
    );
    const logEntry: SyncLogEntry = {
      timestamp: new Date().toISOString(),
      periode,
      aksi: 'KIRIM',
      operatorEmail: `${req.currentUser!.nama} (@${req.currentUser!.username})`,
      operatorPeran: req.currentUser!.peran,
      ringkasan: `Siswa ${report.siswaTingkat.length} kls · Guru ${report.guru.length} · Tendik ${report.tendik.length} · Ruang ${report.saprasRuangan.length} · Sarana ${report.saprasSarana.length}`,
      schoolId: school.schoolId,
      schoolName: school.identitas.namaSekolah || school.schoolId,
    };

    const scopedOperators = db.operators
      .filter((o) => o.peran !== 'admin_dinas' && o.schoolId === school.schoolId)
      .map(serializeOperatorForSheet)
      .filter((x): x is NonNullable<typeof x> => x !== null);

    try {
      await safeAppsScriptFetch(activeConfig.webAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'push',
          periode,
          schoolId: school.schoolId,
          report,
          operators: scopedOperators,
          logEntry,
        }),
      });

      school.syncLogs.unshift(logEntry);
      school.syncLogs = school.syncLogs.slice(0, 100);
      saveDb(db);

      const syncSummary = buildSyncBreakdownFromReport('push', report, {
        spreadsheetTitle: activeConfig.spreadsheetTitle,
        operatorsCount: scopedOperators.length,
        schoolId: school.schoolId,
      });

      res.json({
        ok: true,
        logEntry,
        syncLogs: school.syncLogs.slice(0, 40),
        syncSummary,
      });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || 'Gagal mengirim data ke Google Sheets.',
      });
    }
  });

  // --- SAFE SCHOOL LOGO PROXY (FOR CORS-FREE PREVIEW & PDF EXPORT) ---
  const ALLOWED_LOGO_MIME = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
    'image/svg+xml',
  ]);
  const MAX_LOGO_BYTES = 3 * 1024 * 1024; // 3 MB

  async function assertPublicHost(urlStr: string): Promise<URL> {
    if (!isSafeExternalLogoUrl(urlStr)) {
      throw new Error('URL logo tidak diizinkan (alamat lokal/privat diblokir).');
    }
    const parsed = new URL(urlStr);
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) {
      throw new Error('Domain URL logo tidak dapat ditemukan.');
    }
    for (const rec of records) {
      const checkHost = rec.address.includes(':') ? `[${rec.address}]` : rec.address;
      if (!isSafeExternalLogoUrl(`http://${checkHost}/`)) {
        throw new Error('URL logo mengarah ke jaringan lokal/privat yang diblokir.');
      }
    }
    return parsed;
  }

  async function fetchSafeExternalLogo(initialUrl: string): Promise<{
    dataUrl: string;
    mimeType: string;
  }> {
    let currentUrl = initialUrl;
    for (let hop = 0; hop <= 3; hop += 1) {
      await assertPublicHost(currentUrl);
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent': 'SIMLAPOR-Satdik/1.0',
          Accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/*;q=0.8',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location || hop === 3) {
          throw new Error('Terlalu banyak pengalihan URL pada tautan logo.');
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      if (!response.ok) {
        throw new Error(`Gambar logo tidak dapat diakses (HTTP ${response.status}).`);
      }

      const rawContentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_LOGO_MIME.has(rawContentType)) {
        throw new Error('Tautan tidak mengembalikan berkas gambar (PNG/JPG/WebP/GIF/SVG).');
      }

      const contentLengthHeader = Number(response.headers.get('content-length') || 0);
      if (contentLengthHeader > MAX_LOGO_BYTES) {
        throw new Error('Ukuran gambar logo melebihi batas maksimal 3 MB.');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Gagal membaca isi gambar logo.');
      }
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_LOGO_BYTES) {
            await reader.cancel();
            throw new Error('Ukuran gambar logo melebihi batas maksimal 3 MB.');
          }
          chunks.push(value);
        }
      }

      const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      const mimeType = rawContentType === 'image/jpg' ? 'image/jpeg' : rawContentType;
      return {
        dataUrl: `data:${mimeType};base64,${buf.toString('base64')}`,
        mimeType,
      };
    }
    throw new Error('Gagal mengambil gambar logo.');
  }

  app.get('/api/logo-proxy', requireAuth, async (req: AuthedRequest, res) => {
    const rawUrl = String(req.query.url || '').trim();
    const normalized = normalizeLogoUrl(rawUrl);
    if (!normalized) {
      res.status(400).json({ error: 'Format tautan logo tidak valid.' });
      return;
    }

    if (normalized.startsWith('data:image/')) {
      if (normalized.length > 4 * 1024 * 1024) {
        res.status(400).json({ error: 'Ukuran data gambar logo terlalu besar.' });
        return;
      }
      const mimeMatch = normalized.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/i);
      res.json({
        dataUrl: normalized,
        mimeType: mimeMatch?.[1]?.toLowerCase() || 'image/png',
      });
      return;
    }

    try {
      const result = await fetchSafeExternalLogo(normalized);
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.json(result);
    } catch (err: any) {
      res.status(400).json({
        error: err?.message || 'Gagal memuat gambar logo dari tautan yang diberikan.',
      });
    }
  });

  // Mount Vite in dev (including AI Studio dev previews where K_SERVICE is set)
  // or serve static dist in production / Cloud Run / Electron when dist/index.html exists
  const distDir = path.resolve(
    process.env.SIMLAPOR_DIST_DIR || path.resolve(process.cwd(), 'dist')
  );
  const distIndexPath = path.resolve(distDir, 'index.html');
  const hasDistIndex = fs.existsSync(distIndexPath);
  const serveMode = resolveFrontendServeMode({
    nodeEnv: process.env.NODE_ENV,
    kService: process.env.K_SERVICE,
    simlaporDistDir: process.env.SIMLAPOR_DIST_DIR,
    simlaporEmbedded: process.env.SIMLAPOR_EMBEDDED,
    hasDistIndex,
  });

  if (serveMode === 'vite') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (!hasDistIndex) {
      throw new Error(
        `Berkas frontend tidak ditemukan di ${distIndexPath}. Jalankan "npm run build" terlebih dahulu.`
      );
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  const HOST = process.env.HOST || '0.0.0.0';
  const rawPort = process.env.PORT;
  const PORT = rawPort !== undefined && rawPort !== '' ? Number(rawPort) : 3000;

  return new Promise<{ server: ReturnType<typeof app.listen>; port: number }>((resolve) => {
    const server = app.listen(PORT, HOST, () => {
      const addr = server.address() as AddressInfo | null;
      const actualPort = addr ? addr.port : PORT;
      console.log(`SIMLAPOR Satdik server running on http://${HOST}:${actualPort}`);
      resolve({ server, port: actualPort });
    });
  });
}

if (process.env.SIMLAPOR_EMBEDDED !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start SIMLAPOR Satdik server:', err);
    process.exit(1);
  });
}
