import {
  JENJANG_OPTIONS,
  type IdentitasSekolah,
  type JenjangFilter,
  type JenjangSekolah,
  type MonthlyReportData,
  type MonthlyTrendPoint,
  type OperatorAccount,
  type SchoolSummaryItem,
  type SheetSyncConfig,
  type SyncLogEntry,
  calcSiswaTingkatTotals,
  createEmptyReport,
  formatPeriodeLabel,
  inferJenjangFromName,
} from '../types/report.ts';
import { toNum } from './numericInput.ts';
import {
  type RegisteredSchoolSignatories,
  enrichSingleSchoolSignatories,
} from './reportDefaults.ts';

export interface SchoolDataRecord {
  schoolId: string;
  jenjang: JenjangSekolah;
  identitas: IdentitasSekolah;
  reportsByPeriode: Record<string, Omit<MonthlyReportData, 'identitas'>>;
  syncLogs: SyncLogEntry[];
  sheetConfig: SheetSyncConfig;
  updatedAt?: string;
}

export function normalizeJenjang(raw?: unknown, fallbackName?: string): JenjangSekolah {
  const upper = String(raw || '').trim().toUpperCase();
  if ((JENJANG_OPTIONS as string[]).includes(upper)) {
    return upper as JenjangSekolah;
  }
  return inferJenjangFromName(fallbackName);
}

export function normalizeJenjangFilter(raw?: unknown): JenjangFilter {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'ALL' || upper === '' || upper === 'SEMUA') return 'ALL';
  if ((JENJANG_OPTIONS as string[]).includes(upper)) {
    return upper as JenjangSekolah;
  }
  return 'ALL';
}

export function sanitizeSchoolId(raw?: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

export function deriveSchoolId(input: {
  schoolId?: string;
  npsn?: string;
  namaSekolah?: string;
  fallbackSeed?: string;
}): string {
  const explicit = sanitizeSchoolId(input.schoolId);
  if (explicit && explicit !== 'all' && explicit !== 'dinas') {
    return explicit;
  }
  const cleanNpsn = String(input.npsn || '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  if (cleanNpsn.length >= 4) {
    return `sch-${cleanNpsn}`;
  }
  const slugName = sanitizeSchoolId(input.namaSekolah).slice(0, 28);
  if (slugName.length >= 3) {
    return `sch-${slugName}`;
  }
  const seed = sanitizeSchoolId(input.fallbackSeed || 'default');
  return `sch-${seed || 'default'}`;
}

export type AuthorizedScope =
  | { mode: 'single'; schoolId: string; jenjangFilter: JenjangFilter }
  | { mode: 'aggregate'; schoolId: 'ALL'; jenjangFilter: JenjangFilter };

/**
 * Enforces strict multi-tenant school ownership:
 * - Non-admin roles (operator_sekolah, kepala_sekolah, operator_sarpras) are ALWAYS
 *   confined to their own `user.schoolId` regardless of any requested schoolId/jenjang.
 * - Admin Dinas can inspect either an aggregated Jenjang view ('ALL') or any specific schoolId.
 */
export function resolveAuthorizedSchoolScope(
  user: Pick<OperatorAccount, 'peran' | 'schoolId' | 'jenjang'>,
  requestedSchoolId?: string,
  requestedJenjang?: string
): AuthorizedScope {
  if (user.peran !== 'admin_dinas') {
    const ownSchoolId = sanitizeSchoolId(user.schoolId);
    if (!ownSchoolId) {
      throw new Error('Akun sekolah Anda belum terhubung dengan ID Sekolah. Hubungi Admin Dinas.');
    }
    return {
      mode: 'single',
      schoolId: ownSchoolId,
      jenjangFilter: user.jenjang || 'ALL',
    };
  }

  const jenjangFilter = normalizeJenjangFilter(requestedJenjang);
  const reqId = String(requestedSchoolId || '').trim();
  if (reqId && reqId.toUpperCase() !== 'ALL') {
    const cleanId = sanitizeSchoolId(reqId);
    if (cleanId) {
      return {
        mode: 'single',
        schoolId: cleanId,
        jenjangFilter,
      };
    }
  }

  return {
    mode: 'aggregate',
    schoolId: 'ALL',
    jenjangFilter,
  };
}

/**
 * When Admin Dinas logs in and only 1 school exists in the database, select it directly
 * so data entry is immediately unlocked instead of defaulting to a read-only aggregate view.
 */
export function resolveDefaultAdminSchoolId(
  schools: Pick<SchoolSummaryItem, 'schoolId'>[]
): string {
  if (schools.length === 1) {
    return schools[0].schoolId;
  }
  return 'ALL';
}

export type OpenEntryAction =
  | { type: 'select'; schoolId: string }
  | { type: 'pick' }
  | { type: 'create' };

/**
 * Determines what happens when Admin Dinas clicks "Buka Pengisian Data" or "+ Tambah" while in aggregate mode:
 * - 1 school available: immediately select that school to unlock editing
 * - >1 schools available: open school picker modal
 * - 0 schools available: open create-new-school modal
 */
export function resolveOpenEntryAction(
  schools: Pick<SchoolSummaryItem, 'schoolId'>[]
): OpenEntryAction {
  if (schools.length === 1) {
    return { type: 'select', schoolId: schools[0].schoolId };
  }
  if (schools.length > 1) {
    return { type: 'pick' };
  }
  return { type: 'create' };
}

export function buildSingleSchoolReport(
  school: SchoolDataRecord,
  periode: string,
  registeredSignatories?: RegisteredSchoolSignatories
): MonthlyReportData {
  const stored = school.reportsByPeriode[periode];
  const identitas: IdentitasSekolah = {
    ...school.identitas,
    schoolId: school.schoolId,
    jenjang: school.jenjang,
    namaKepalaSekolah: school.identitas.namaKepalaSekolah || '',
    nipKepalaSekolah: school.identitas.nipKepalaSekolah || '',
    namaOperator: school.identitas.namaOperator || '',
    nipOperator: school.identitas.nipOperator || '',
    logoPemdaUrl: school.identitas.logoPemdaUrl || '',
    logoUrl: school.identitas.logoUrl || '',
  };
  const baseReport: MonthlyReportData = stored
    ? {
        ...stored,
        periode,
        schoolId: school.schoolId,
        jenjang: school.jenjang,
        identitas,
      }
    : (() => {
        const empty = createEmptyReport(periode, {
          schoolId: school.schoolId,
          jenjang: school.jenjang,
          npsn: identitas.npsn,
          namaSekolah: identitas.namaSekolah,
        });
        empty.identitas = identitas;
        return empty;
      })();

  return enrichSingleSchoolSignatories(baseReport, registeredSignatories);
}

export function buildSchoolSummary(
  school: SchoolDataRecord,
  periode: string
): SchoolSummaryItem {
  const rep = school.reportsByPeriode[periode];
  let totalSiswa = 0;
  let totalRombel = 0;
  if (rep?.siswaTingkat) {
    for (const r of rep.siswaTingkat) {
      const t = calcSiswaTingkatTotals(r);
      totalSiswa += t.akhirTotal;
      totalRombel += toNum(r.jumlahRombel);
    }
  }
  const totalGuru = rep?.guru?.length ?? 0;
  const totalTendik = rep?.tendik?.length ?? 0;
  const totalRuangan = rep?.saprasRuangan?.length ?? 0;
  const totalSarana = (rep?.saprasSarana ?? []).reduce((s, item) => s + toNum(item.jumlah), 0);
  const hasDataForPeriode = Boolean(
    rep &&
      (rep.siswaTingkat.length > 0 ||
        rep.guru.length > 0 ||
        rep.tendik.length > 0 ||
        rep.saprasRuangan.length > 0 ||
        rep.saprasSarana.length > 0 ||
        Boolean(rep.suratPengantar?.nomorSurat))
  );

  return {
    schoolId: school.schoolId,
    npsn: school.identitas.npsn || '',
    namaSekolah: school.identitas.namaSekolah || `Sekolah (${school.schoolId})`,
    jenjang: school.jenjang,
    statusSekolah: school.identitas.statusSekolah || 'Negeri',
    akreditasi: school.identitas.akreditasi || 'Belum Terakreditasi',
    kecamatan: school.identitas.kecamatan || '',
    kabupatenKota: school.identitas.kabupatenKota || '',
    hasDataForPeriode,
    totalSiswa,
    totalRombel,
    totalGuru,
    totalTendik,
    totalRuangan,
    totalSarana,
    nomorSurat: rep?.suratPengantar?.nomorSurat || '',
    updatedAt: school.updatedAt,
  };
}

export function computeSchoolTrends(schools: SchoolDataRecord[]): MonthlyTrendPoint[] {
  const byPeriode = new Map<string, MonthlyTrendPoint>();
  for (const school of schools) {
    for (const [periode, rep] of Object.entries(school.reportsByPeriode)) {
      if (!rep.siswaTingkat || rep.siswaTingkat.length === 0) continue;
      let agg = byPeriode.get(periode);
      if (!agg) {
        agg = {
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
        byPeriode.set(periode, agg);
      }
      for (const row of rep.siswaTingkat) {
        const t = calcSiswaTingkatTotals(row);
        agg.awalTotal += t.awalTotal;
        agg.masukTotal += t.masukTotal;
        agg.keluarTotal += t.keluarTotal;
        agg.akhirL += t.akhirL;
        agg.akhirP += t.akhirP;
        agg.akhirTotal += t.akhirTotal;
        agg.totalRombel += toNum(row.jumlahRombel);
      }
    }
  }
  return Array.from(byPeriode.values()).sort((a, b) => a.periode.localeCompare(b.periode));
}

export function aggregateSchoolReports(
  allSchools: SchoolDataRecord[],
  periode: string,
  jenjangFilter: JenjangFilter
): {
  report: MonthlyReportData;
  monthlyTrends: MonthlyTrendPoint[];
  availablePeriods: string[];
  syncLogs: SyncLogEntry[];
  filteredSummaries: SchoolSummaryItem[];
  allSummaries: SchoolSummaryItem[];
} {
  const allSummaries = allSchools
    .map((s) => buildSchoolSummary(s, periode))
    .sort((a, b) => a.namaSekolah.localeCompare(b.namaSekolah));

  const matchedSchools =
    jenjangFilter === 'ALL'
      ? allSchools
      : allSchools.filter((s) => s.jenjang === jenjangFilter);

  const filteredSummaries = allSummaries.filter(
    (s) => jenjangFilter === 'ALL' || s.jenjang === jenjangFilter
  );

  const labelJenjang =
    jenjangFilter === 'ALL' ? 'Semua Jenjang (SD, SMP, SMA, SMK)' : `Jenjang ${jenjangFilter}`;

  const report = createEmptyReport(periode, {
    schoolId: 'ALL',
    jenjang: jenjangFilter === 'ALL' ? undefined : jenjangFilter,
    npsn: `${matchedSchools.length} Sekolah`,
    namaSekolah: `Rekapitulasi Dinas · ${labelJenjang}`,
  });

  const periodSet = new Set<string>();
  const combinedLogs: SyncLogEntry[] = [];

  for (const school of matchedSchools) {
    const meta = {
      _schoolId: school.schoolId,
      _schoolName: school.identitas.namaSekolah || school.schoolId,
      _jenjang: school.jenjang,
      _npsn: school.identitas.npsn || '',
    };

    for (const p of Object.keys(school.reportsByPeriode)) {
      periodSet.add(p);
    }

    for (const log of school.syncLogs || []) {
      combinedLogs.push({
        ...log,
        schoolId: school.schoolId,
        schoolName: meta._schoolName,
      });
    }

    const rep = school.reportsByPeriode[periode];
    if (!rep) continue;

    for (const r of rep.siswaTingkat || []) {
      report.siswaTingkat.push({ ...r, id: `${school.schoolId}::${r.id}`, ...meta });
    }
    for (const r of rep.siswaAgama || []) {
      report.siswaAgama.push({ ...r, id: `${school.schoolId}::${r.id}`, ...meta });
    }
    for (const r of rep.siswaOap || []) {
      report.siswaOap.push({ ...r, id: `${school.schoolId}::${r.id}`, ...meta });
    }
    for (const r of rep.siswaDoMengulang || []) {
      report.siswaDoMengulang.push({ ...r, id: `${school.schoolId}::${r.id}`, ...meta });
    }
    for (const r of rep.guru || []) {
      report.guru.push({ ...r, id: `${school.schoolId}::${r.id}`, ...meta });
    }
    for (const r of rep.tendik || []) {
      report.tendik.push({ ...r, id: `${school.schoolId}::${r.id}`, ...meta });
    }
    for (const r of rep.saprasRuangan || []) {
      report.saprasRuangan.push({ ...r, id: `${school.schoolId}::${r.id}`, ...meta });
    }
    for (const r of rep.saprasSarana || []) {
      report.saprasSarana.push({ ...r, id: `${school.schoolId}::${r.id}`, ...meta });
    }
  }

  combinedLogs.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

  return {
    report,
    monthlyTrends: computeSchoolTrends(matchedSchools),
    availablePeriods: Array.from(periodSet).sort((a, b) => b.localeCompare(a)),
    syncLogs: combinedLogs.slice(0, 60),
    filteredSummaries,
    allSummaries,
  };
}
