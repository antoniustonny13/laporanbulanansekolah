import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { AddressInfo } from 'net';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
  type IdentitasSekolah,
  type MonthlyReportData,
  type MonthlyTrendPoint,
  type OperatorAccount,
  type SheetSyncConfig,
  type SyncLogEntry,
  type UserRole,
  calcSiswaTingkatTotals,
  createEmptyIdentitas,
  createEmptyReport,
  formatPeriodeLabel,
} from './src/types/report.ts';

interface StoredOperator extends OperatorAccount {
  passwordHash: string;
  passwordSalt: string;
}

interface DatabaseSchema {
  identitas: IdentitasSekolah;
  reportsByPeriode: Record<string, Omit<MonthlyReportData, 'identitas'>>;
  operators: StoredOperator[];
  syncLogs: SyncLogEntry[];
  sheetConfig: SheetSyncConfig;
}

interface SessionRecord {
  userId: string;
  expiresAt: number;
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
const sessions = new Map<string, SessionRecord>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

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
    identitas: createEmptyIdentitas(),
    reportsByPeriode: {},
    operators: [],
    syncLogs: [],
    sheetConfig: {
      webAppUrl: '',
      spreadsheetUrl: '',
      spreadsheetTitle: 'Database Laporan Bulanan Satuan Pendidikan',
    },
  };
}

function loadDb(): DatabaseSchema {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return createEmptyDb();
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      identitas: parsed.identitas ?? createEmptyIdentitas(),
      reportsByPeriode: parsed.reportsByPeriode ?? {},
      operators: Array.isArray(parsed.operators) ? parsed.operators : [],
      syncLogs: Array.isArray(parsed.syncLogs) ? parsed.syncLogs : [],
      sheetConfig: parsed.sheetConfig ?? {
        webAppUrl: '',
        spreadsheetUrl: '',
        spreadsheetTitle: 'Database Laporan Bulanan Satuan Pendidikan',
      },
    };
  } catch {
    return createEmptyDb();
  }
}

function saveDb(db: DatabaseSchema) {
  if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid database path');
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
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
    npsn: op.npsn,
    namaSekolah: op.namaSekolah || '',
    jabatan: op.jabatan,
    aktif: op.aktif,
    createdAt: op.createdAt,
    lastLoginAt: op.lastLoginAt,
  };
}

function isValidPeriode(p: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(p);
}

function getOrBuildReport(periode: string): MonthlyReportData {
  const stored = db.reportsByPeriode[periode];
  if (stored) {
    return {
      ...stored,
      periode,
      identitas: db.identitas,
    };
  }
  const empty = createEmptyReport(periode);
  empty.identitas = db.identitas;
  return empty;
}

function computeMonthlyTrends(): MonthlyTrendPoint[] {
  const points: MonthlyTrendPoint[] = [];
  for (const [periode, rep] of Object.entries(db.reportsByPeriode)) {
    if (!rep.siswaTingkat || rep.siswaTingkat.length === 0) continue;
    const agg: MonthlyTrendPoint = {
      periode,
      label: formatPeriodeLabel(periode),
      awalTotal: 0,
      masukTotal: 0,
      keluarTotal: 0,
      akhirL: 0,
      akhirP: 0,
      akhirTotal: 0,
      totalRombel: 0,
    };
    for (const row of rep.siswaTingkat) {
      const t = calcSiswaTingkatTotals(row);
      agg.awalTotal += t.awalTotal;
      agg.masukTotal += t.masukTotal;
      agg.keluarTotal += t.keluarTotal;
      agg.akhirL += t.akhirL;
      agg.akhirP += t.akhirP;
      agg.akhirTotal += t.akhirTotal;
      agg.totalRombel += row.jumlahRombel;
    }
    points.push(agg);
  }
  return points.sort((a, b) => a.periode.localeCompare(b.periode));
}

function getAvailablePeriods(): string[] {
  return Object.keys(db.reportsByPeriode).sort((a, b) => b.localeCompare(a));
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
  const allowedHosts = new Set(['script.google.com', 'script.googleusercontent.com']);
  if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
    throw new Error('Host tidak diizinkan. Gunakan URL resmi https://script.google.com/macros/s/.../exec.');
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
    throw new Error('Tautan spreadsheet harus berasal dari https://docs.google.com/spreadsheets/...');
  }
  return parsed.toString();
}

// Safe fetch following Google Apps Script 302 redirects ONLY to allowlisted Google hosts
async function safeAppsScriptFetch(
  targetUrl: string,
  init: RequestInit
): Promise<any> {
  const currentUrl = validateAppsScriptUrl(targetUrl).toString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    let res = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
      signal: controller.signal,
    });

    let hops = 0;
    while (res.status >= 300 && res.status < 400 && hops < 4) {
      const loc = res.headers.get('location');
      if (!loc) break;
      const nextUrl = validateAppsScriptUrl(loc).toString();
      // Apps Script redirects POST responses to GET on script.googleusercontent.com
      res = await fetch(nextUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });
      hops += 1;
    }

    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(
        'Respons dari Google Apps Script bukan JSON yang valid. Pastikan Web App di-deploy dengan akses "Anyone" dan kode Apps Script sudah sesuai template.'
      );
    }

    if (!res.ok || json?.ok === false) {
      throw new Error(json?.error || `Sinkronisasi Google Sheets gagal (HTTP ${res.status}).`);
    }
    return json;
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
    res.status(403).json({ error: 'Akses ditolak. Hanya Admin Dinas / Koordinator yang diizinkan.' });
    return;
  }
  next();
}

export async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // --- AUTH ROUTES ---
  app.get('/api/auth/status', (_req, res) => {
    const hasAdmin = db.operators.some((o) => o.peran === 'admin_dinas' && o.aktif);
    res.json({
      needsSetup: !hasAdmin,
      totalUsers: db.operators.length,
      schoolName: db.identitas.namaSekolah || '',
    });
  });

  // One-time atomic first-run admin setup (locked permanently once an admin exists)
  app.post('/api/auth/setup', (req, res) => {
    const hasAdmin = db.operators.some((o) => o.peran === 'admin_dinas' && o.aktif);
    if (hasAdmin) {
      res.status(409).json({
        error: 'Akun Admin sudah terdaftar. Silakan masuk menggunakan username dan kata sandi Anda.',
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
        error: 'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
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
    const nowIso = new Date().toISOString();
    const newAdmin: StoredOperator = {
      id: `op-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUser,
      email: cleanEmail || `${cleanUser}@satdik.sch.id`,
      nama: cleanNama,
      peran: 'admin_dinas',
      npsn: String(npsn || '').trim().slice(0, 20),
      namaSekolah: String(namaSekolah || '').trim().slice(0, 120),
      jabatan: 'Admin Pengelola Laporan Bulanan',
      aktif: true,
      createdAt: nowIso,
      lastLoginAt: nowIso,
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.operators.push(newAdmin);
    if (newAdmin.npsn && !db.identitas.npsn) {
      db.identitas.npsn = newAdmin.npsn;
    }
    if (newAdmin.namaSekolah && !db.identitas.namaSekolah) {
      db.identitas.namaSekolah = newAdmin.namaSekolah;
    }
    saveDb(db);

    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { userId: newAdmin.id, expiresAt: Date.now() + SESSION_TTL_MS });

    res.status(201).json({
      token,
      user: sanitizeUser(newAdmin),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const identifier = String(req.body?.identifier || req.body?.username || '').trim().toLowerCase();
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

    loginAttempts.delete(rateKey);
    user.lastLoginAt = new Date().toISOString();
    saveDb(db);

    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS });

    res.json({
      token,
      user: sanitizeUser(user),
    });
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

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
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
    res.json({ ok: true });
  });

  // --- OPERATOR USER MANAGEMENT ROUTES ---
  app.get('/api/users', requireAuth, (_req, res) => {
    res.json({
      operators: db.operators.map(sanitizeUser),
    });
  });

  app.post('/api/users', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const { username, email, nama, peran, npsn, namaSekolah, jabatan, password, aktif } =
      req.body ?? {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanNama = String(nama || '').trim();
    const cleanPass = String(password || '');
    const cleanRole = VALID_ROLES.includes(peran) ? (peran as UserRole) : 'operator_sekolah';

    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
      res.status(400).json({
        error: 'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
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

    const { hash, salt } = hashPassword(cleanPass);
    const created: StoredOperator = {
      id: `op-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUser,
      email: cleanEmail || `${cleanUser}@satdik.sch.id`,
      nama: cleanNama,
      peran: cleanRole,
      npsn: String(npsn || '').trim().slice(0, 20),
      namaSekolah: String(namaSekolah || '').trim().slice(0, 120),
      jabatan: String(jabatan || 'Operator Sekolah').trim().slice(0, 100),
      aktif: aktif !== false,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.operators.push(created);
    saveDb(db);
    res.status(201).json({ operator: sanitizeUser(created) });
  });

  app.put('/api/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const target = db.operators.find((o) => o.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna operator tidak ditemukan.' });
      return;
    }

    const { nama, email, peran, npsn, namaSekolah, jabatan, aktif } = req.body ?? {};
    const nextRole =
      peran !== undefined && VALID_ROLES.includes(peran) ? (peran as UserRole) : target.peran;
    const nextAktif = typeof aktif === 'boolean' ? aktif : target.aktif;

    // Prevent locking out the last active admin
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

    // Revoke sessions if user was deactivated
    if (!target.aktif) {
      for (const [tok, sess] of sessions.entries()) {
        if (sess.userId === target.id) sessions.delete(tok);
      }
    }

    saveDb(db);
    res.json({ operator: sanitizeUser(target) });
  });

  app.post('/api/users/:id/reset-password', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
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
    // Invalidate existing sessions for target user
    for (const [tok, sess] of sessions.entries()) {
      if (sess.userId === target.id && tok !== req.sessionToken) {
        sessions.delete(tok);
      }
    }
    saveDb(db);
    res.json({ ok: true });
  });

  app.delete('/api/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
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
    res.json({ ok: true });
  });

  // --- MONTHLY REPORT ROUTES ---
  app.get('/api/reports/:periode', requireAuth, (req, res) => {
    const periode = String(req.params.periode || '');
    if (!isValidPeriode(periode)) {
      res.status(400).json({ error: 'Format periode harus YYYY-MM.' });
      return;
    }
    res.json({
      report: getOrBuildReport(periode),
      monthlyTrends: computeMonthlyTrends(),
      availablePeriods: getAvailablePeriods(),
      syncLogs: db.syncLogs.slice(0, 40),
      sheetConfig: db.sheetConfig,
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

    const role = req.currentUser!.peran;
    const existing = getOrBuildReport(periode);

    // Server-side RBAC field merging so roles can only modify permitted sections
    const nextReport: MonthlyReportData = {
      periode,
      identitas:
        role === 'admin_dinas' || role === 'operator_sekolah'
          ? incoming.identitas ?? existing.identitas
          : existing.identitas,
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
      suratPengantar:
        role === 'admin_dinas' || role === 'operator_sekolah' || role === 'kepala_sekolah'
          ? incoming.suratPengantar ?? existing.suratPengantar
          : existing.suratPengantar,
    };

    db.identitas = nextReport.identitas;
    const { identitas: _omit, ...periodPayload } = nextReport;
    db.reportsByPeriode[periode] = periodPayload;
    saveDb(db);

    res.json({
      report: nextReport,
      monthlyTrends: computeMonthlyTrends(),
      availablePeriods: getAvailablePeriods(),
    });
  });

  app.post('/api/reports/:periode/copy-from', requireAuth, (req: AuthedRequest, res) => {
    const role = req.currentUser!.peran;
    if (role !== 'admin_dinas' && role !== 'operator_sekolah') {
      res.status(403).json({ error: 'Peran Anda tidak diizinkan menyalin data antar periode.' });
      return;
    }
    const targetPeriode = String(req.params.periode || '');
    const sourcePeriode = String(req.body?.sourcePeriode || '');
    if (!isValidPeriode(targetPeriode) || !isValidPeriode(sourcePeriode)) {
      res.status(400).json({ error: 'Format periode tidak valid.' });
      return;
    }
    const source = db.reportsByPeriode[sourcePeriode];
    if (!source) {
      res.status(404).json({ error: 'Data periode sumber tidak ditemukan.' });
      return;
    }

    const rolledTingkat = source.siswaTingkat.map((r) => {
      const t = calcSiswaTingkatTotals(r);
      return {
        ...r,
        awalL: t.akhirL,
        awalP: t.akhirP,
        masukL: 0,
        masukP: 0,
        keluarL: 0,
        keluarP: 0,
      };
    });

    const targetBase = createEmptyReport(targetPeriode);
    db.reportsByPeriode[targetPeriode] = {
      periode: targetPeriode,
      siswaTingkat: rolledTingkat,
      siswaAgama: source.siswaAgama,
      siswaOap: source.siswaOap,
      siswaDoMengulang: source.siswaDoMengulang.map((r) => ({
        ...r,
        doL: 0,
        doP: 0,
        mengulangL: 0,
        mengulangP: 0,
      })),
      guru: source.guru,
      tendik: source.tendik,
      saprasRuangan: source.saprasRuangan,
      saprasSarana: source.saprasSarana,
      suratPengantar: targetBase.suratPengantar,
    };
    saveDb(db);

    res.json({
      report: getOrBuildReport(targetPeriode),
      monthlyTrends: computeMonthlyTrends(),
      availablePeriods: getAvailablePeriods(),
    });
  });

  // --- GOOGLE SHEETS APPS SCRIPT SYNC ROUTES (NO GOOGLE SIGN-IN REQUIRED) ---
  app.get('/api/sheets/config', requireAuth, (_req, res) => {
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
    const webAppUrlRaw = String(req.body?.webAppUrl || '').trim();
    const spreadsheetUrlRaw = String(req.body?.spreadsheetUrl || '').trim();
    const spreadsheetTitle = String(req.body?.spreadsheetTitle || '').trim().slice(0, 140);

    try {
      const validWebApp = webAppUrlRaw ? validateAppsScriptUrl(webAppUrlRaw).toString() : '';
      const validSheetUrl = validateSpreadsheetDisplayUrl(spreadsheetUrlRaw);
      db.sheetConfig = {
        webAppUrl: validWebApp,
        spreadsheetUrl: validSheetUrl,
        spreadsheetTitle: spreadsheetTitle || 'Database Laporan Bulanan Satuan Pendidikan',
        updatedAt: new Date().toISOString(),
        updatedBy: req.currentUser!.username,
      };
      saveDb(db);
      res.json({ sheetConfig: db.sheetConfig });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Konfigurasi Google Sheet tidak valid.' });
    }
  });

  app.post('/api/sheets/pull', requireAuth, async (req: AuthedRequest, res) => {
    const periode = String(req.body?.periode || '');
    if (!isValidPeriode(periode)) {
      res.status(400).json({ error: 'Format periode harus YYYY-MM.' });
      return;
    }
    if (!db.sheetConfig.webAppUrl) {
      res.status(400).json({
        error: 'URL Google Apps Script belum diatur. Buka Pengaturan Google Sheet terlebih dahulu.',
      });
      return;
    }

    try {
      const url = new URL(validateAppsScriptUrl(db.sheetConfig.webAppUrl).toString());
      url.searchParams.set('action', 'pull');
      url.searchParams.set('periode', periode);

      const data = await safeAppsScriptFetch(url.toString(), { method: 'GET' });

      if (data.identitas && typeof data.identitas === 'object') {
        db.identitas = { ...createEmptyIdentitas(), ...data.identitas };
      }
      if (data.report && typeof data.report === 'object') {
        const base = createEmptyReport(periode);
        db.reportsByPeriode[periode] = {
          periode,
          siswaTingkat: Array.isArray(data.report.siswaTingkat) ? data.report.siswaTingkat : base.siswaTingkat,
          siswaAgama: Array.isArray(data.report.siswaAgama) ? data.report.siswaAgama : base.siswaAgama,
          siswaOap: Array.isArray(data.report.siswaOap) ? data.report.siswaOap : base.siswaOap,
          siswaDoMengulang: Array.isArray(data.report.siswaDoMengulang)
            ? data.report.siswaDoMengulang
            : base.siswaDoMengulang,
          guru: Array.isArray(data.report.guru) ? data.report.guru : base.guru,
          tendik: Array.isArray(data.report.tendik) ? data.report.tendik : base.tendik,
          saprasRuangan: Array.isArray(data.report.saprasRuangan)
            ? data.report.saprasRuangan
            : base.saprasRuangan,
          saprasSarana: Array.isArray(data.report.saprasSarana)
            ? data.report.saprasSarana
            : base.saprasSarana,
          suratPengantar: data.report.suratPengantar
            ? { ...base.suratPengantar, ...data.report.suratPengantar }
            : base.suratPengantar,
        };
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

      const logEntry: SyncLogEntry = {
        timestamp: new Date().toISOString(),
        periode,
        aksi: 'TARIK',
        operatorEmail: `${req.currentUser!.nama} (@${req.currentUser!.username})`,
        operatorPeran: req.currentUser!.peran,
        ringkasan: `Tarik data periode ${formatPeriodeLabel(periode)} dari Google Sheets`,
      };
      db.syncLogs.unshift(logEntry);
      db.syncLogs = db.syncLogs.slice(0, 100);
      saveDb(db);

      res.json({
        report: getOrBuildReport(periode),
        monthlyTrends: computeMonthlyTrends(),
        availablePeriods: getAvailablePeriods(),
        syncLogs: db.syncLogs.slice(0, 40),
        sheetConfig: db.sheetConfig,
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
    if (!db.sheetConfig.webAppUrl) {
      res.status(400).json({
        error: 'URL Google Apps Script belum diatur. Buka Pengaturan Google Sheet terlebih dahulu.',
      });
      return;
    }

    const report = getOrBuildReport(periode);
    const logEntry: SyncLogEntry = {
      timestamp: new Date().toISOString(),
      periode,
      aksi: 'KIRIM',
      operatorEmail: `${req.currentUser!.nama} (@${req.currentUser!.username})`,
      operatorPeran: req.currentUser!.peran,
      ringkasan: `Siswa ${report.siswaTingkat.length} kls · Guru ${report.guru.length} · Tendik ${report.tendik.length} · Ruang ${report.saprasRuangan.length} · Sarana ${report.saprasSarana.length}`,
    };

    try {
      await safeAppsScriptFetch(db.sheetConfig.webAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'push',
          periode,
          report,
          operators: db.operators.map(sanitizeUser),
          logEntry,
        }),
      });

      db.syncLogs.unshift(logEntry);
      db.syncLogs = db.syncLogs.slice(0, 100);
      saveDb(db);

      res.json({
        ok: true,
        logEntry,
        syncLogs: db.syncLogs.slice(0, 40),
      });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || 'Gagal mengirim data ke Google Sheets.',
      });
    }
  });

  // Mount Vite in dev or serve static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(
      process.env.SIMLAPOR_DIST_DIR || path.resolve(process.cwd(), 'dist')
    );
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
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
  startServer();
}
