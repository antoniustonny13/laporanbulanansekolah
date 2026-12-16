import {
  ROLE_LABELS,
  type JenjangSekolah,
  type UserRole,
} from '../types/report.ts';
import { deriveSchoolId, normalizeJenjang } from './schoolScope.ts';
import { normalizeUsernameInput } from './operatorSheetSync.ts';
import { normalizeNpsnInput } from './sheetSyncProgress.ts';

export const SELF_REGISTER_ROLES: UserRole[] = [
  'operator_sekolah',
  'kepala_sekolah',
  'operator_sarpras',
];

export interface SelfRegisterInput {
  username?: unknown;
  password?: unknown;
  confirmPassword?: unknown;
  nama?: unknown;
  email?: unknown;
  peran?: unknown;
  jenjang?: unknown;
  npsn?: unknown;
  namaSekolah?: unknown;
  schoolId?: unknown;
  jabatan?: unknown;
  webAppUrl?: unknown;
}

export interface ValidatedSelfRegisterData {
  username: string;
  password: string;
  nama: string;
  email: string;
  peran: UserRole;
  jenjang: JenjangSekolah;
  npsn: string;
  namaSekolah: string;
  schoolId: string;
  jabatan: string;
  webAppUrl: string;
}

export type SelfRegisterValidationResult =
  | { ok: true; data: ValidatedSelfRegisterData }
  | { ok: false; error: string };

export function validateSelfRegistrationInput(
  raw: SelfRegisterInput
): SelfRegisterValidationResult {
  const username = normalizeUsernameInput(raw.username);
  const password = String(raw.password || '');
  const hasConfirm = raw.confirmPassword !== undefined;
  const confirmPassword = String(raw.confirmPassword || '');
  const nama = String(raw.nama || '').trim().slice(0, 100);
  const rawEmail = String(raw.email || '').trim().toLowerCase().slice(0, 120);
  const rawPeran = String(raw.peran || 'operator_sekolah').trim().toLowerCase();
  const npsnClean = String(raw.npsn || '').trim().slice(0, 20);
  const npsnNorm = normalizeNpsnInput(npsnClean);
  const namaSekolah = String(raw.namaSekolah || '').trim().slice(0, 120);
  const rawSchoolId = String(raw.schoolId || '').trim();
  const rawJabatan = String(raw.jabatan || '').trim().slice(0, 100);
  const webAppUrl = String(raw.webAppUrl || '').trim();

  if (rawPeran === 'admin_dinas' || rawPeran === 'admin') {
    return {
      ok: false,
      error:
        'Pendaftaran mandiri hanya tersedia untuk akun tingkat sekolah (Operator Sekolah, Kepala Sekolah, atau Operator Sarpras).',
    };
  }

  if (!SELF_REGISTER_ROLES.includes(rawPeran as UserRole)) {
    return {
      ok: false,
      error: 'Peran akses tidak valid. Pilih Operator Sekolah, Kepala Sekolah, atau Operator Sarpras.',
    };
  }
  const peran = rawPeran as UserRole;

  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return {
      ok: false,
      error:
        'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
    };
  }

  if (nama.length < 2) {
    return { ok: false, error: 'Nama lengkap wajib diisi (minimal 2 karakter).' };
  }

  if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return { ok: false, error: 'Format alamat email tidak valid.' };
  }

  if (npsnNorm.length < 4) {
    return { ok: false, error: 'NPSN sekolah wajib diisi (minimal 4 karakter/digit).' };
  }

  if (namaSekolah.length < 3) {
    return { ok: false, error: 'Nama satuan pendidikan wajib diisi (minimal 3 karakter).' };
  }

  if (password.length < 6 || password.length > 128) {
    return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
  }

  if (hasConfirm && password !== confirmPassword) {
    return { ok: false, error: 'Konfirmasi kata sandi tidak cocok.' };
  }

  const jenjang = normalizeJenjang(
    typeof raw.jenjang === 'string' ? raw.jenjang : undefined,
    namaSekolah
  );
  const schoolId = deriveSchoolId({
    schoolId: rawSchoolId,
    npsn: npsnClean,
    namaSekolah,
    fallbackSeed: username,
  });

  return {
    ok: true,
    data: {
      username,
      password,
      nama,
      email: rawEmail || `${username}@satdik.sch.id`,
      peran,
      jenjang,
      npsn: npsnClean,
      namaSekolah,
      schoolId,
      jabatan: rawJabatan || ROLE_LABELS[peran] || 'Operator Sekolah',
      webAppUrl,
    },
  };
}
