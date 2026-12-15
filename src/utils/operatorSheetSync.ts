import { type JenjangSekolah, type OperatorAccount, type UserRole } from '../types/report';
import { deriveSchoolId, normalizeJenjang } from './schoolScope';
import { normalizeNpsnInput, normalizeSchoolIdInput } from './sheetSyncProgress';

export interface StoredOperatorLike extends OperatorAccount {
  passwordHash: string;
  passwordSalt: string;
}

export interface SheetOperatorRecord {
  id?: string;
  username: string;
  email: string;
  nama: string;
  peran: UserRole;
  schoolId: string;
  jenjang?: JenjangSekolah;
  npsn: string;
  namaSekolah?: string;
  jabatan: string;
  aktif: boolean;
  registered?: boolean;
  registeredAt?: string;
  createdAt?: string;
  passwordHash?: string;
  passwordSalt?: string;
}

const SCHOOL_SYNC_ROLES: UserRole[] = [
  'kepala_sekolah',
  'operator_sekolah',
  'operator_sarpras',
];

function sanitizeSyncRole(raw: unknown): UserRole | null {
  const val = String(raw || '').trim() as UserRole;
  return SCHOOL_SYNC_ROLES.includes(val) ? val : null;
}

/**
 * Prepares an operator record for syncing to Google Sheet's _SIMLAPOR_JSON store.
 * Includes ONLY the salted irreversible scrypt hash + salt (never plaintext password)
 * and never exports admin_dinas credentials.
 */
export function serializeOperatorForSheet(
  op: StoredOperatorLike
): SheetOperatorRecord | null {
  const role = sanitizeSyncRole(op.peran);
  if (!role || !op.schoolId) return null;
  return {
    id: op.id,
    username: String(op.username || '').trim().toLowerCase(),
    email: String(op.email || '').trim().toLowerCase(),
    nama: String(op.nama || '').trim(),
    peran: role,
    schoolId: normalizeSchoolIdInput(op.schoolId),
    jenjang: op.jenjang,
    npsn: String(op.npsn || '').trim(),
    namaSekolah: String(op.namaSekolah || '').trim(),
    jabatan: String(op.jabatan || '').trim(),
    aktif: op.aktif !== false,
    registered: op.registered,
    registeredAt: op.registeredAt,
    createdAt: op.createdAt,
    passwordHash: String(op.passwordHash || '').trim(),
    passwordSalt: String(op.passwordSalt || '').trim(),
  };
}

export function hasStoredPasswordHash(
  op?: { passwordHash?: string; passwordSalt?: string } | null
): boolean {
  return Boolean(
    op &&
      typeof op.passwordHash === 'string' &&
      op.passwordHash.trim().length >= 32 &&
      typeof op.passwordSalt === 'string' &&
      op.passwordSalt.trim().length >= 8
  );
}

/**
 * Finds a school-level operator in the list pulled from Google Sheet that matches
 * the submitted username/email, schoolId, and NPSN.
 */
export function findMatchingSheetOperator(
  sheetOperators: unknown,
  query: { username: string; schoolId: string; npsn: string }
): SheetOperatorRecord | null {
  if (!Array.isArray(sheetOperators)) return null;
  const cleanUser = String(query.username || '').trim().toLowerCase();
  const cleanSchoolId = normalizeSchoolIdInput(query.schoolId);
  const cleanNpsn = normalizeNpsnInput(query.npsn);
  if (!cleanUser || !cleanSchoolId) return null;

  for (const raw of sheetOperators) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const role = sanitizeSyncRole(rec.peran);
    if (!role) continue; // Never match admin_dinas from external sheet

    const opUser = String(rec.username || '').trim().toLowerCase();
    const opEmail = String(rec.email || '').trim().toLowerCase();
    if (opUser !== cleanUser && (!opEmail || opEmail !== cleanUser)) continue;

    const opNpsn = normalizeNpsnInput(String(rec.npsn || ''));
    const opSchoolId = normalizeSchoolIdInput(
      String(rec.schoolId || '') || (opNpsn ? `sch-${opNpsn}` : '')
    );
    if (opSchoolId && opSchoolId !== cleanSchoolId) continue;
    if (cleanNpsn && opNpsn && opNpsn !== cleanNpsn) continue;

    return {
      id: typeof rec.id === 'string' ? rec.id : undefined,
      username: opUser,
      email: opEmail || `${opUser}@satdik.sch.id`,
      nama: String(rec.nama || opUser).trim(),
      peran: role,
      schoolId: opSchoolId || cleanSchoolId,
      jenjang: rec.jenjang ? normalizeJenjang(String(rec.jenjang), String(rec.namaSekolah || '')) : undefined,
      npsn: String(rec.npsn || query.npsn || '').trim(),
      namaSekolah: String(rec.namaSekolah || '').trim(),
      jabatan: String(rec.jabatan || 'Operator Sekolah').trim(),
      aktif: rec.aktif !== false && String(rec.aktif).toUpperCase() !== 'TIDAK',
      registered: typeof rec.registered === 'boolean' ? rec.registered : undefined,
      registeredAt: typeof rec.registeredAt === 'string' ? rec.registeredAt : undefined,
      createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : undefined,
      passwordHash: typeof rec.passwordHash === 'string' ? rec.passwordHash.trim() : '',
      passwordSalt: typeof rec.passwordSalt === 'string' ? rec.passwordSalt.trim() : '',
    };
  }
  return null;
}

/**
 * Safely merges non-admin school operators pulled from Google Sheet into local DB.
 * - Never creates, modifies, or escalates any admin_dinas account.
 * - Preserves existing local password hashes if the incoming sheet record lacks one.
 * - Updates local password hash when the incoming sheet record carries a valid salted hash.
 */
export function mergeSheetOperatorsIntoLocal(
  localOperators: StoredOperatorLike[],
  sheetOperators: unknown,
  fallbackSchool: {
    schoolId: string;
    jenjang?: JenjangSekolah;
    npsn?: string;
    namaSekolah?: string;
  },
  idFactory: () => string
): { mergedCount: number } {
  if (!Array.isArray(sheetOperators) || sheetOperators.length === 0) {
    return { mergedCount: 0 };
  }

  let mergedCount = 0;
  for (const raw of sheetOperators) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const role = sanitizeSyncRole(rec.peran);
    if (!role) continue; // Strict boundary: never import admin_dinas from Google Sheet

    const cleanUser = String(rec.username || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) continue;

    const incomingHash = typeof rec.passwordHash === 'string' ? rec.passwordHash.trim() : '';
    const incomingSalt = typeof rec.passwordSalt === 'string' ? rec.passwordSalt.trim() : '';
    const hasIncomingCreds = hasStoredPasswordHash({
      passwordHash: incomingHash,
      passwordSalt: incomingSalt,
    });

    const cleanNpsn = String(rec.npsn || fallbackSchool.npsn || '').trim();
    const cleanSekolah = String(rec.namaSekolah || fallbackSchool.namaSekolah || '').trim();
    const resolvedSchoolId = deriveSchoolId({
      schoolId: String(rec.schoolId || fallbackSchool.schoolId || ''),
      npsn: cleanNpsn,
      namaSekolah: cleanSekolah,
      fallbackSeed: cleanUser,
    });
    const resolvedJenjang = normalizeJenjang(
      String(rec.jenjang || fallbackSchool.jenjang || ''),
      cleanSekolah
    );
    const aktif = rec.aktif !== false && String(rec.aktif).toUpperCase() !== 'TIDAK';

    const existing = localOperators.find((o) => o.username.toLowerCase() === cleanUser);
    if (existing) {
      if (existing.peran === 'admin_dinas') continue; // Never touch local admin accounts
      if (existing.schoolId && existing.schoolId !== resolvedSchoolId) continue; // Respect school ownership
      existing.nama = String(rec.nama || existing.nama).trim();
      if (rec.email) existing.email = String(rec.email).trim().toLowerCase();
      existing.peran = role;
      existing.schoolId = resolvedSchoolId;
      existing.jenjang = resolvedJenjang;
      if (cleanNpsn) existing.npsn = cleanNpsn;
      if (cleanSekolah) existing.namaSekolah = cleanSekolah;
      if (rec.jabatan) existing.jabatan = String(rec.jabatan).trim();
      existing.aktif = aktif;
      if (hasIncomingCreds) {
        existing.passwordHash = incomingHash;
        existing.passwordSalt = incomingSalt;
      }
      mergedCount += 1;
    } else if (hasIncomingCreds) {
      // Only create a brand-new local operator if it carries a valid salted password hash
      localOperators.push({
        id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : idFactory(),
        username: cleanUser,
        email: String(rec.email || `${cleanUser}@satdik.sch.id`).trim().toLowerCase(),
        nama: String(rec.nama || cleanUser).trim(),
        peran: role,
        schoolId: resolvedSchoolId,
        jenjang: resolvedJenjang,
        npsn: cleanNpsn,
        namaSekolah: cleanSekolah,
        jabatan: String(rec.jabatan || 'Operator Sekolah').trim(),
        aktif,
        registered: typeof rec.registered === 'boolean' ? rec.registered : false,
        registeredAt: typeof rec.registeredAt === 'string' ? rec.registeredAt : undefined,
        createdAt:
          typeof rec.createdAt === 'string' && rec.createdAt
            ? rec.createdAt
            : new Date().toISOString(),
        passwordHash: incomingHash,
        passwordSalt: incomingSalt,
      });
      mergedCount += 1;
    }
  }

  return { mergedCount };
}
