import {
  type GuruRow,
  type JenjangSekolah,
  type SaprasRuanganRow,
  type SaprasSaranaRow,
  type SiswaAgamaRow,
  type SiswaDoMengulangRow,
  type SiswaOapRow,
  type SiswaTingkatRow,
  type SuratPengantar,
  type TendikRow,
  calcSiswaTingkatTotals,
  createEmptySuratPengantar,
  formatPeriodeLabel,
} from '../types/report.ts';
import { toNum } from './numericInput.ts';

export interface PeriodPayloadShape {
  periode: string;
  schoolId?: string;
  jenjang?: JenjangSekolah;
  siswaTingkat: SiswaTingkatRow[];
  siswaAgama: SiswaAgamaRow[];
  siswaOap: SiswaOapRow[];
  siswaDoMengulang: SiswaDoMengulangRow[];
  guru: GuruRow[];
  tendik: TendikRow[];
  saprasRuangan: SaprasRuanganRow[];
  saprasSarana: SaprasSaranaRow[];
  suratPengantar: SuratPengantar;
}

export interface PeriodDataSummary {
  periode: string;
  label: string;
  hasAnyData: boolean;
  siswaKelasCount: number;
  siswaTotal: number;
  siswaRombel: number;
  guruCount: number;
  tendikCount: number;
  ruanganCount: number;
  saranaCount: number;
  saranaUnitTotal: number;
}

export function getPreviousPeriode(periode: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(periode || '').trim());
  if (!match) return periode;
  let year = Number(match[1]);
  let month = Number(match[2]) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function summarizePeriodPayload(
  periode: string,
  payload?: Partial<PeriodPayloadShape> | null
): PeriodDataSummary {
  const siswaTingkat = Array.isArray(payload?.siswaTingkat) ? payload.siswaTingkat : [];
  const guru = Array.isArray(payload?.guru) ? payload.guru : [];
  const tendik = Array.isArray(payload?.tendik) ? payload.tendik : [];
  const saprasRuangan = Array.isArray(payload?.saprasRuangan) ? payload.saprasRuangan : [];
  const saprasSarana = Array.isArray(payload?.saprasSarana) ? payload.saprasSarana : [];

  const siswaTotal = siswaTingkat.reduce(
    (acc, row) => acc + calcSiswaTingkatTotals(row).akhirTotal,
    0
  );
  const siswaRombel = siswaTingkat.reduce((acc, row) => acc + toNum(row.jumlahRombel), 0);
  const saranaUnitTotal = saprasSarana.reduce((acc, row) => acc + toNum(row.jumlah), 0);

  const hasAnyData =
    siswaTingkat.length > 0 ||
    guru.length > 0 ||
    tendik.length > 0 ||
    saprasRuangan.length > 0 ||
    saprasSarana.length > 0;

  return {
    periode,
    label: formatPeriodeLabel(periode),
    hasAnyData,
    siswaKelasCount: siswaTingkat.length,
    siswaTotal,
    siswaRombel,
    guruCount: guru.length,
    tendikCount: tendik.length,
    ruanganCount: saprasRuangan.length,
    saranaCount: saprasSarana.length,
    saranaUnitTotal,
  };
}

/**
 * Picks the best default source month to copy into `targetPeriode`:
 * 1. Immediate previous month if it has saved data.
 * 2. Most recent earlier month (< targetPeriode) with saved data.
 * 3. Any other saved month (!== targetPeriode) with data.
 * 4. Immediate previous month (YYYY-MM) as fallback.
 */
export function resolveDefaultSourcePeriode(
  targetPeriode: string,
  summaries: PeriodDataSummary[]
): string {
  const immediatePrev = getPreviousPeriode(targetPeriode);
  const withData = summaries
    .filter((s) => s.hasAnyData && s.periode !== targetPeriode)
    .sort((a, b) => b.periode.localeCompare(a.periode));

  if (withData.some((s) => s.periode === immediatePrev)) {
    return immediatePrev;
  }
  const latestEarlier = withData.find((s) => s.periode < targetPeriode);
  if (latestEarlier) {
    return latestEarlier.periode;
  }
  if (withData.length > 0) {
    return withData[0].periode;
  }
  return immediatePrev;
}

export function rollSiswaTingkatRowForNextMonth(row: SiswaTingkatRow): SiswaTingkatRow {
  const totals = calcSiswaTingkatTotals(row);
  const allLBlank = row.awalL === null && row.masukL === null && row.keluarL === null;
  const allPBlank = row.awalP === null && row.masukP === null && row.keluarP === null;

  return {
    ...row,
    awalL: allLBlank ? null : totals.akhirL,
    awalP: allPBlank ? null : totals.akhirP,
    masukL: null,
    masukP: null,
    keluarL: null,
    keluarP: null,
  };
}

export function buildCopiedPeriodPayload(
  source: PeriodPayloadShape,
  targetPeriode: string,
  schoolMeta: { schoolId: string; jenjang: JenjangSekolah },
  existingTargetSurat?: SuratPengantar | null
): PeriodPayloadShape {
  const cloned = structuredClone(source);
  const rolledTingkat = cloned.siswaTingkat.map(rollSiswaTingkatRowForNextMonth);
  const resetDoMengulang = cloned.siswaDoMengulang.map((row) => ({
    ...row,
    doL: null,
    doP: null,
    mengulangL: null,
    mengulangP: null,
  }));

  const targetSurat = existingTargetSurat
    ? structuredClone(existingTargetSurat)
    : createEmptySuratPengantar(targetPeriode);

  return {
    periode: targetPeriode,
    schoolId: schoolMeta.schoolId,
    jenjang: schoolMeta.jenjang,
    siswaTingkat: rolledTingkat,
    siswaAgama: cloned.siswaAgama,
    siswaOap: cloned.siswaOap,
    siswaDoMengulang: resetDoMengulang,
    guru: cloned.guru,
    tendik: cloned.tendik,
    saprasRuangan: cloned.saprasRuangan,
    saprasSarana: cloned.saprasSarana,
    suratPengantar: targetSurat,
  };
}
