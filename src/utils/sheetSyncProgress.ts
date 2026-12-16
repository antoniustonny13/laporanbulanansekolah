import {
  type MonthlyReportData,
  calcSiswaTingkatTotals,
  formatPeriodeLabel,
} from '../types/report.ts';
import { toNum } from './numericInput.ts';

export type SheetSyncMode = 'register_pull' | 'pull' | 'push';

export interface SheetSyncItemSummary {
  key: string;
  label: string;
  tabName: string;
  detail: string;
  count?: number;
}

export interface SheetSyncBreakdown {
  mode: SheetSyncMode;
  periode: string;
  periodeLabel: string;
  schoolId: string;
  schoolName: string;
  npsn: string;
  spreadsheetTitle?: string;
  pulledSchoolsCount?: number;
  items: SheetSyncItemSummary[];
}

export interface SyncProgressStep {
  key: string;
  label: string;
  tabName: string;
  detail?: string;
  status: 'pending' | 'active' | 'done' | 'error';
}

export function normalizeSchoolIdInput(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function normalizeNpsnInput(raw: string): string {
  return String(raw || '').replace(/[^a-zA-Z0-9]/g, '').trim().toLowerCase();
}

export function suggestSchoolIdFromNpsn(npsn: string): string {
  const clean = String(npsn || '').replace(/[^a-zA-Z0-9]/g, '').trim();
  return clean ? `sch-${clean}` : '';
}

export function computeStepPercent(completedCount: number, totalCount: number): number {
  if (totalCount <= 0) return 0;
  if (completedCount <= 0) return 0;
  if (completedCount >= totalCount) return 100;
  return Math.min(99, Math.round((completedCount / totalCount) * 100));
}

export function buildPendingSyncSteps(mode: SheetSyncMode): SyncProgressStep[] {
  const firstStep: SyncProgressStep =
    mode === 'register_pull'
      ? {
          key: 'verify',
          label: 'Verifikasi Akun, NPSN & ID Sekolah',
          tabName: 'Autentikasi',
          detail: 'Memeriksa data terdaftar oleh Admin',
          status: 'active',
        }
      : mode === 'pull'
        ? {
            key: 'connect',
            label: 'Menghubungkan ke Google Sheets',
            tabName: 'Apps Script',
            detail: 'Mengambil data terbaru dari spreadsheet',
            status: 'active',
          }
        : {
            key: 'connect',
            label: 'Menyiapkan & Mengirim ke Google Sheets',
            tabName: 'Apps Script',
            detail: 'Menulis perubahan ke tab spreadsheet',
            status: 'active',
          };

  const dataSteps: Omit<SyncProgressStep, 'status'>[] = [
    { key: 'identitas', label: 'Identitas Sekolah', tabName: 'Identitas_Sekolah' },
    { key: 'siswa_tingkat', label: 'Keadaan Siswa per Tingkat / Kelas', tabName: 'Siswa_Tingkat' },
    { key: 'siswa_agama', label: 'Keadaan Siswa Menurut Agama', tabName: 'Siswa_Agama' },
    { key: 'siswa_oap', label: 'Keadaan Siswa OAP', tabName: 'Siswa_OAP' },
    { key: 'siswa_do', label: 'Keadaan Siswa DO & Mengulang', tabName: 'Siswa_DO_Mengulang' },
    { key: 'guru', label: 'Data Tenaga Pendidik (Guru)', tabName: 'Data_Guru' },
    { key: 'tendik', label: 'Data Tenaga Kependidikan (Tendik)', tabName: 'Data_Tendik' },
    { key: 'sapras_ruangan', label: 'Sarpras — Prasarana Ruangan', tabName: 'Sapras_Ruangan' },
    { key: 'sapras_sarana', label: 'Sarpras — Sarana & Peralatan', tabName: 'Sapras_Sarana' },
    { key: 'surat', label: 'Surat Pengantar & Pengesahan', tabName: 'Surat_Pengantar' },
  ];

  if (mode === 'push') {
    dataSteps.push({
      key: 'operator_log',
      label: 'Pengguna Operator & Log Sinkronisasi',
      tabName: 'Log_Sinkronisasi',
    });
  }

  return [
    firstStep,
    ...dataSteps.map((step) => ({
      ...step,
      status: 'pending' as const,
    })),
  ];
}

export function buildSyncBreakdownFromReport(
  mode: SheetSyncMode,
  report: MonthlyReportData,
  opts?: {
    spreadsheetTitle?: string;
    pulledSchoolsCount?: number;
    operatorsCount?: number;
    schoolId?: string;
  }
): SheetSyncBreakdown {
  const id = report.identitas;
  const totalSiswaAkhir = (report.siswaTingkat || []).reduce(
    (sum, row) => sum + calcSiswaTingkatTotals(row).akhirTotal,
    0
  );
  const totalAgamaSiswa = (report.siswaAgama || []).reduce(
    (sum, r) =>
      sum +
      toNum(r.islamL) +
      toNum(r.islamP) +
      toNum(r.protestanL) +
      toNum(r.protestanP) +
      toNum(r.katolikL) +
      toNum(r.katolikP) +
      toNum(r.hinduL) +
      toNum(r.hinduP) +
      toNum(r.budhaL) +
      toNum(r.budhaP),
    0
  );
  const totalOap = (report.siswaOap || []).reduce(
    (sum, r) => sum + toNum(r.lakiLaki) + toNum(r.perempuan),
    0
  );
  const totalDoMengulang = (report.siswaDoMengulang || []).reduce(
    (sum, r) => sum + toNum(r.doL) + toNum(r.doP) + toNum(r.mengulangL) + toNum(r.mengulangP),
    0
  );
  const totalSaranaUnit = (report.saprasSarana || []).reduce(
    (sum, r) => sum + toNum(r.jumlah),
    0
  );

  const isMultiSchool =
    typeof opts?.pulledSchoolsCount === 'number' && opts.pulledSchoolsCount > 1;

  const identitasDetail = isMultiSchool
    ? `${opts?.pulledSchoolsCount} satuan pendidikan`
    : [id.namaSekolah || 'Belum diisi', id.npsn ? `NPSN ${id.npsn}` : '']
        .filter(Boolean)
        .join(' · ');

  const items: SheetSyncItemSummary[] = [
    {
      key: 'identitas',
      label: 'Identitas Sekolah',
      tabName: 'Identitas_Sekolah',
      detail: identitasDetail,
      count: isMultiSchool ? opts?.pulledSchoolsCount : id.namaSekolah ? 1 : 0,
    },
    {
      key: 'siswa_tingkat',
      label: 'Keadaan Siswa per Tingkat / Kelas',
      tabName: 'Siswa_Tingkat',
      detail:
        report.siswaTingkat.length > 0
          ? `${report.siswaTingkat.length} kelas · ${totalSiswaAkhir.toLocaleString('id-ID')} siswa akhir`
          : '0 baris',
      count: report.siswaTingkat.length,
    },
    {
      key: 'siswa_agama',
      label: 'Keadaan Siswa Menurut Agama',
      tabName: 'Siswa_Agama',
      detail:
        report.siswaAgama.length > 0
          ? `${report.siswaAgama.length} kelas · ${totalAgamaSiswa.toLocaleString('id-ID')} siswa`
          : '0 baris',
      count: report.siswaAgama.length,
    },
    {
      key: 'siswa_oap',
      label: 'Keadaan Siswa OAP',
      tabName: 'Siswa_OAP',
      detail:
        report.siswaOap.length > 0
          ? `${report.siswaOap.length} kelas · ${totalOap.toLocaleString('id-ID')} siswa OAP`
          : '0 baris',
      count: report.siswaOap.length,
    },
    {
      key: 'siswa_do',
      label: 'Keadaan Siswa DO & Mengulang',
      tabName: 'Siswa_DO_Mengulang',
      detail:
        report.siswaDoMengulang.length > 0
          ? `${report.siswaDoMengulang.length} kelas · ${totalDoMengulang.toLocaleString('id-ID')} siswa`
          : '0 baris',
      count: report.siswaDoMengulang.length,
    },
    {
      key: 'guru',
      label: 'Data Tenaga Pendidik (Guru)',
      tabName: 'Data_Guru',
      detail: `${report.guru.length} guru`,
      count: report.guru.length,
    },
    {
      key: 'tendik',
      label: 'Data Tenaga Kependidikan (Tendik)',
      tabName: 'Data_Tendik',
      detail: `${report.tendik.length} tendik`,
      count: report.tendik.length,
    },
    {
      key: 'sapras_ruangan',
      label: 'Sarpras — Prasarana Ruangan',
      tabName: 'Sapras_Ruangan',
      detail: `${report.saprasRuangan.length} ruangan`,
      count: report.saprasRuangan.length,
    },
    {
      key: 'sapras_sarana',
      label: 'Sarpras — Sarana & Peralatan',
      tabName: 'Sapras_Sarana',
      detail:
        report.saprasSarana.length > 0
          ? `${report.saprasSarana.length} jenis · ${totalSaranaUnit.toLocaleString('id-ID')} unit`
          : '0 jenis sarana',
      count: report.saprasSarana.length,
    },
    {
      key: 'surat',
      label: 'Surat Pengantar & Pengesahan',
      tabName: 'Surat_Pengantar',
      detail: report.suratPengantar?.nomorSurat
        ? `No. ${report.suratPengantar.nomorSurat}`
        : report.suratPengantar?.namaKepalaSekolah
          ? `Kepsek: ${report.suratPengantar.namaKepalaSekolah}`
          : 'Tersinkronisasi',
      count: 1,
    },
  ];

  if (mode === 'push') {
    const opCount = opts?.operatorsCount ?? 0;
    items.push({
      key: 'operator_log',
      label: 'Pengguna Operator & Log Sinkronisasi',
      tabName: 'Log_Sinkronisasi',
      detail: `${opCount} operator · 1 log tercatat`,
      count: opCount,
    });
  }

  return {
    mode,
    periode: report.periode,
    periodeLabel: formatPeriodeLabel(report.periode),
    schoolId: opts?.schoolId || report.schoolId || id.schoolId || '',
    schoolName: isMultiSchool
      ? `${opts?.pulledSchoolsCount} Satuan Pendidikan`
      : id.namaSekolah || opts?.schoolId || 'Satuan Pendidikan',
    npsn: id.npsn || '',
    spreadsheetTitle: opts?.spreadsheetTitle,
    pulledSchoolsCount: opts?.pulledSchoolsCount,
    items,
  };
}
