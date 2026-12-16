import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area,
  Cell,
} from 'recharts';
import {
  RefreshCw,
  UploadCloud,
  ExternalLink,
  FileDown,
  Copy,
  Settings,
  Search,
  Eye,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import {
  type JenjangFilter,
  type MonthlyReportData,
  type MonthlyTrendPoint,
  type NavSection,
  type SchoolSummaryItem,
  type SheetSyncConfig,
  type SyncLogEntry,
  calcSiswaTingkatTotals,
  formatPeriodeLabel,
} from '../types/report';
import { toNum } from '../utils/numericInput';
import { TablePagination, useTablePagination } from './TablePagination';

interface DashboardViewProps {
  report: MonthlyReportData;
  sheetConfig: SheetSyncConfig;
  monthlyTrends: MonthlyTrendPoint[];
  syncLogs: SyncLogEntry[];
  availablePeriods: string[];
  hasUnsavedChanges: boolean;
  isSyncing: boolean;
  canPush: boolean;
  isAdmin?: boolean;
  isAggregateView?: boolean;
  activeJenjang?: JenjangFilter;
  filteredSchools?: SchoolSummaryItem[];
  onSelectSchool?: (schoolId: string) => void;
  onPull: () => void;
  onRequestPush: () => void;
  onOpenSheetSettings: () => void;
  onNavigate: (section: NavSection) => void;
  onExportFullPdf: () => void;
  onCopyFromPreviousMonth?: (sourcePeriode: string) => void;
}

const KONDISI_COLORS: Record<string, string> = {
  Baik: '#0D9488',
  'Rusak Ringan': '#154C8A',
  'Rusak Sedang': '#D97706',
  'Rusak Berat': '#DC2626',
};

function formatDateTime(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function DashboardView({
  report,
  sheetConfig,
  monthlyTrends,
  syncLogs,
  availablePeriods,
  hasUnsavedChanges,
  isSyncing,
  canPush,
  isAdmin = false,
  isAggregateView = false,
  activeJenjang = 'ALL',
  filteredSchools = [],
  onSelectSchool,
  onPull,
  onRequestPush,
  onOpenSheetSettings,
  onNavigate,
  onExportFullPdf,
  onCopyFromPreviousMonth,
}: DashboardViewProps) {
  const [schoolSearch, setSchoolSearch] = useState('');
  const syncPagination = useTablePagination(syncLogs);

  const visibleSchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    if (!q) return filteredSchools;
    return filteredSchools.filter(
      (s) =>
        s.namaSekolah.toLowerCase().includes(q) ||
        s.npsn.toLowerCase().includes(q) ||
        s.schoolId.toLowerCase().includes(q) ||
        s.jenjang.toLowerCase().includes(q)
    );
  }, [filteredSchools, schoolSearch]);
  const schoolPagination = useTablePagination(visibleSchools);

  // Compute real live metrics from current report
  const siswaTotals = report.siswaTingkat.reduce(
    (acc, r) => {
      const t = calcSiswaTingkatTotals(r);
      acc.rombel += toNum(r.jumlahRombel);
      acc.awal += t.awalTotal;
      acc.masuk += t.masukTotal;
      acc.keluar += t.keluarTotal;
      acc.akhirL += t.akhirL;
      acc.akhirP += t.akhirP;
      acc.akhir += t.akhirTotal;
      return acc;
    },
    { rombel: 0, awal: 0, masuk: 0, keluar: 0, akhirL: 0, akhirP: 0, akhir: 0 }
  );

  const guruTersertifikasi = report.guru.filter((g) => g.sertifikasi === 'Sudah').length;
  const oapTotal = report.siswaOap.reduce(
    (s, r) => s + toNum(r.lakiLaki) + toNum(r.perempuan),
    0
  );
  const doTotal = report.siswaDoMengulang.reduce(
    (s, r) => s + toNum(r.doL) + toNum(r.doP),
    0
  );
  const mengulangTotal = report.siswaDoMengulang.reduce(
    (s, r) => s + toNum(r.mengulangL) + toNum(r.mengulangP),
    0
  );

  const kelasChartData = report.siswaTingkat.map((r) => {
    const t = calcSiswaTingkatTotals(r);
    const label = isAggregateView && r._schoolName
      ? `${r.kelas || '-'} (${r._schoolName.slice(0, 12)})`
      : r.kelas || '-';
    return {
      kelas: label,
      'Laki-laki': t.akhirL,
      Perempuan: t.akhirP,
      Total: t.akhirTotal,
    };
  });

  const agamaTotals = report.siswaAgama.reduce(
    (acc, r) => {
      acc.Islam += toNum(r.islamL) + toNum(r.islamP);
      acc.Protestan += toNum(r.protestanL) + toNum(r.protestanP);
      acc.Katolik += toNum(r.katolikL) + toNum(r.katolikP);
      acc.Hindu += toNum(r.hinduL) + toNum(r.hinduP);
      acc.Buddha += toNum(r.budhaL) + toNum(r.budhaP);
      return acc;
    },
    { Islam: 0, Protestan: 0, Katolik: 0, Hindu: 0, Buddha: 0 }
  );
  const agamaChartData = Object.entries(agamaTotals).map(([agama, jumlah]) => ({
    agama,
    jumlah,
  }));
  const hasAgamaData = agamaChartData.some((d) => d.jumlah > 0);

  const ruangKondisiMap: Record<string, number> = {
    Baik: 0,
    'Rusak Ringan': 0,
    'Rusak Sedang': 0,
    'Rusak Berat': 0,
  };
  report.saprasRuangan.forEach((r) => {
    ruangKondisiMap[r.kondisi] = (ruangKondisiMap[r.kondisi] ?? 0) + 1;
  });
  const kondisiChartData = Object.entries(ruangKondisiMap).map(([kondisi, jumlah]) => ({
    kondisi,
    jumlah,
  }));

  const ruangBaik = ruangKondisiMap.Baik;
  const totalSaranaUnit = report.saprasSarana.reduce((s, r) => s + toNum(r.jumlah), 0);
  const lastSync = syncLogs[0] ?? null;

  const isCurrentPeriodEmpty =
    report.siswaTingkat.length === 0 &&
    report.guru.length === 0 &&
    report.tendik.length === 0 &&
    report.saprasRuangan.length === 0;

  const prevPeriodCandidate = availablePeriods.find((p) => p !== report.periode);

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Bagian A · Ringkasan Laporan Bulanan · {formatPeriodeLabel(report.periode)}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            {isAggregateView
              ? activeJenjang === 'ALL'
                ? 'Rekapitulasi Semua Jenjang Pendidikan'
                : `Rekapitulasi Jenjang ${activeJenjang}`
              : report.identitas.namaSekolah || 'Satuan Pendidikan Belum Diisi'}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
            {isAggregateView ? (
              <>
                <span className="font-semibold text-blue-700">
                  {filteredSchools.length} Sekolah Terdaftar
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-medium">
                  {filteredSchools.filter((s) => s.hasDataForPeriode).length} Sudah Input Data
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {filteredSchools.filter((s) => !s.hasDataForPeriode).length} Belum Input
                </span>
              </>
            ) : (
              <>
                <span className="font-mono">NPSN: {report.identitas.npsn || '-'}</span>
                <span aria-hidden="true">·</span>
                <span>Jenjang: {report.identitas.jenjang || 'SD'}</span>
                <span aria-hidden="true">·</span>
                <span>Status: {report.identitas.statusSekolah}</span>
                <span aria-hidden="true">·</span>
                <span>Akreditasi: {report.identitas.akreditasi}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isAggregateView &&
            isCurrentPeriodEmpty &&
            prevPeriodCandidate &&
            onCopyFromPreviousMonth &&
            canPush && (
              <button
                type="button"
                onClick={() => onCopyFromPreviousMonth(prevPeriodCandidate)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Salin Data {formatPeriodeLabel(prevPeriodCandidate)}
              </button>
            )}
          <button
            type="button"
            onClick={onExportFullPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Unduh PDF Lengkap
          </button>
        </div>
      </div>

      {/* Pengisian Data Awal Checklist (Single School Mode when any core item is incomplete) */}
      {!isAggregateView &&
        canPush &&
        (() => {
          const setupSteps: {
            id: NavSection;
            label: string;
            done: boolean;
            detail: string;
          }[] = [
            {
              id: 'identitas',
              label: 'Identitas & Kepsek',
              done: Boolean(
                report.identitas.namaSekolah &&
                  report.identitas.namaKepalaSekolah &&
                  report.identitas.nipKepalaSekolah
              ),
              detail:
                report.identitas.namaKepalaSekolah
                  ? `Kepsek: ${report.identitas.namaKepalaSekolah}`
                  : 'Isi Kepsek & NIP untuk PDF',
            },
            {
              id: 'siswa',
              label: 'Data Awal Siswa',
              done: report.siswaTingkat.length > 0,
              detail:
                report.siswaTingkat.length > 0
                  ? `${report.siswaTingkat.length} kelas terdata`
                  : 'Pilih template SD/SMP/SMA',
            },
            {
              id: 'guru',
              label: 'Data Awal Guru',
              done: report.guru.length > 0,
              detail:
                report.guru.length > 0 ? `${report.guru.length} guru` : 'Input cepat banyak baris',
            },
            {
              id: 'tendik',
              label: 'Data Awal Tendik',
              done: report.tendik.length > 0,
              detail:
                report.tendik.length > 0
                  ? `${report.tendik.length} tendik`
                  : 'Input cepat staf & OPS',
            },
            {
              id: 'sapras',
              label: 'Data Awal Sarpras',
              done: report.saprasRuangan.length > 0 || report.saprasSarana.length > 0,
              detail:
                report.saprasRuangan.length > 0 || report.saprasSarana.length > 0
                  ? `${report.saprasRuangan.length} ruang · ${report.saprasSarana.length} sarana`
                  : 'Template ruangan & sarana',
            },
          ];
          const remaining = setupSteps.filter((s) => !s.done).length;
          if (remaining === 0) return null;
          return (
            <div
              data-testid="initial-setup-checklist"
              className="bg-white border border-blue-200 rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Pengisian Data Awal Satuan Pendidikan
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Lengkapi data awal Identitas (Kepala Sekolah &amp; NIP), Siswa, Guru, Tendik, dan Sarpras untuk periode {formatPeriodeLabel(report.periode)}.
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md">
                  {setupSteps.length - remaining}/{setupSteps.length} siap
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {setupSteps.map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => onNavigate(step.id)}
                    className={`text-left p-3 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                      step.done
                        ? 'bg-emerald-50/50 border-emerald-200 hover:bg-emerald-50'
                        : 'bg-slate-50 border-slate-200 hover:border-blue-300 hover:bg-blue-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-slate-900">{step.label}</span>
                      {step.done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 truncate">{step.detail}</p>
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

      {/* KPI 4-Column Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Siswa Akhir Bulan</span>
            <button
              type="button"
              onClick={() => onNavigate('siswa')}
              className="text-xs font-semibold text-[#154c8a] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kelola
            </button>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-bold text-[#0F2544] font-mono tabular-nums">
              {siswaTotals.akhir.toLocaleString('id-ID')}
            </div>
            <div className="mt-2 text-xs text-slate-600 flex items-center gap-2 font-mono tabular-nums">
              <span>L: {siswaTotals.akhirL}</span>
              <span aria-hidden="true">·</span>
              <span>P: {siswaTotals.akhirP}</span>
              <span aria-hidden="true">·</span>
              <span>{siswaTotals.rombel} Rombel</span>
            </div>
            <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              Masuk +{siswaTotals.masuk} / Keluar -{siswaTotals.keluar}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Tenaga Pendidik (Guru)</span>
            <button
              type="button"
              onClick={() => onNavigate('guru')}
              className="text-xs font-semibold text-[#154c8a] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kelola
            </button>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-bold text-[#0F2544] font-mono tabular-nums">
              {report.guru.length.toLocaleString('id-ID')}
            </div>
            <div className="mt-2 text-xs text-slate-600 flex items-center gap-2 font-mono tabular-nums">
              <span className="text-[#0d7a6c] font-semibold">
                Sertifikasi: {guruTersertifikasi}
              </span>
              <span aria-hidden="true">·</span>
              <span>Belum: {report.guru.length - guruTersertifikasi}</span>
            </div>
            <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              Rasio Siswa/Guru:{' '}
              {report.guru.length > 0
                ? `${(siswaTotals.akhir / report.guru.length).toFixed(1)} : 1`
                : '-'}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Tendik &amp; Indikator Khusus</span>
            <button
              type="button"
              onClick={() => onNavigate('tendik')}
              className="text-xs font-semibold text-[#154c8a] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kelola
            </button>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-bold text-[#0F2544] font-mono tabular-nums">
              {report.tendik.length.toLocaleString('id-ID')}
            </div>
            <div className="mt-2 text-xs text-slate-600 flex items-center gap-2 font-mono tabular-nums">
              <span>Siswa OAP: {oapTotal}</span>
              <span aria-hidden="true">·</span>
              <span>DO: {doTotal}</span>
            </div>
            <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              Mengulang: {mengulangTotal} siswa
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Prasarana &amp; Sarana</span>
            <button
              type="button"
              onClick={() => onNavigate('sapras')}
              className="text-xs font-semibold text-[#154c8a] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kelola
            </button>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-bold text-[#0F2544] font-mono tabular-nums">
              {report.saprasRuangan.length.toLocaleString('id-ID')}
              <span className="text-sm font-sans font-normal text-slate-500 ml-1.5">ruang</span>
            </div>
            <div className="mt-2 text-xs text-slate-600 flex items-center gap-2 font-mono tabular-nums">
              <span className="text-[#0d7a6c] font-semibold">Baik: {ruangBaik}</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700">
                Rusak: {report.saprasRuangan.length - ruangBaik}
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              Total Sarana: {totalSaranaUnit.toLocaleString('id-ID')} unit
            </div>
          </div>
        </div>
      </div>

      {/* Admin Aggregate School Monitoring Table */}
      {isAdmin && isAggregateView && (
        <div
          data-testid="admin-school-summary-table"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Rekap Input Satuan Pendidikan (
                {activeJenjang === 'ALL' ? 'Semua Jenjang' : `Jenjang ${activeJenjang}`})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik Lihat Detail untuk memeriksa data lengkap Bagian A–U milik sekolah tertentu.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={schoolSearch}
                onChange={(e) => {
                  setSchoolSearch(e.target.value);
                  schoolPagination.setPage(1);
                }}
                placeholder="Cari sekolah atau NPSN..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {visibleSchools.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Belum ada sekolah terdaftar pada filter jenjang ini.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">No</th>
                      <th className="py-2.5 px-4 font-semibold">Satuan Pendidikan</th>
                      <th className="py-2.5 px-4 font-semibold">Jenjang</th>
                      <th className="py-2.5 px-4 font-semibold">NPSN</th>
                      <th className="py-2.5 px-4 font-semibold">Status Input</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Siswa</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Guru</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Tendik</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Ruangan</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {schoolPagination.items.map((s, i) => (
                      <tr key={s.schoolId} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono text-slate-500">
                          {schoolPagination.startIndex + i + 1}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-900">{s.namaSekolah}</div>
                          <div className="text-[11px] font-mono text-slate-400">{s.schoolId}</div>
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="inline-block px-2 py-0.5 text-[11px] font-mono font-semibold bg-blue-50 text-blue-800 rounded">
                            {s.jenjang}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-700">{s.npsn || '-'}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`text-xs font-semibold ${
                              s.hasDataForPeriode ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {s.hasDataForPeriode ? 'Sudah Input' : 'Belum Input'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {s.totalSiswa.toLocaleString('id-ID')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {s.totalGuru}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {s.totalTendik}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {s.totalRuangan}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {onSelectSchool && (
                            <button
                              type="button"
                              onClick={() => onSelectSchool(s.schoolId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Lihat Detail
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination
                page={schoolPagination.page}
                pageSize={schoolPagination.pageSize}
                totalItems={schoolPagination.totalItems}
                totalPages={schoolPagination.totalPages}
                startItem={schoolPagination.startItem}
                endItem={schoolPagination.endItem}
                hasPrev={schoolPagination.hasPrev}
                hasNext={schoolPagination.hasNext}
                onPageChange={schoolPagination.setPage}
                onPageSizeChange={schoolPagination.setPageSize}
                itemLabel="sekolah"
              />
            </>
          )}
        </div>
      )}

      {/* Sync Status Bar (Single School & Admin Aggregate Mode) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
              <span>Status Sinkronisasi Google Sheets</span>
              <span aria-hidden="true" className="text-slate-300">/</span>
              <span
                className={
                  !sheetConfig.webAppUrl
                    ? 'text-slate-600 text-xs font-semibold'
                    : hasUnsavedChanges
                      ? 'text-amber-700 text-xs font-semibold'
                      : 'text-emerald-700 text-xs font-semibold'
                }
              >
                {!sheetConfig.webAppUrl
                  ? 'URL Google Sheet belum dihubungkan'
                  : hasUnsavedChanges
                    ? 'Ada perubahan lokal belum disimpan / dikirim'
                    : 'Terhubung & siap sinkronisasi'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span>
                Spreadsheet:{' '}
                {sheetConfig.spreadsheetUrl ? (
                  <a
                    href={sheetConfig.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-700 font-medium hover:underline inline-flex items-center gap-1"
                  >
                    {sheetConfig.spreadsheetTitle}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <strong className="font-medium text-slate-800">
                    {sheetConfig.spreadsheetTitle || 'Belum diatur'}
                  </strong>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Sinkronisasi terakhir:{' '}
                <strong className="font-mono font-medium text-slate-800">
                  {lastSync
                    ? `${lastSync.aksi} (${formatDateTime(lastSync.timestamp)}) oleh ${lastSync.operatorEmail}`
                    : 'Belum ada riwayat kirim/tarik'}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSheetSettings}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              Atur Koneksi Sheet
            </button>
            <button
              type="button"
              onClick={onPull}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isAggregateView ? 'Tarik Data Semua Sekolah' : 'Tarik Data Sheet'}
            </button>
            {!isAggregateView && (
              <button
                type="button"
                onClick={onRequestPush}
                disabled={isSyncing || !canPush}
                title={!canPush ? 'Peran Anda tidak memiliki izin mengirim perubahan.' : undefined}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#154c8a] hover:bg-[#103b6d] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Kirim Data ke Sheet
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Student Trend */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Tren Statistik Siswa Bulanan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekapitulasi jumlah siswa akhir bulan, masuk, dan keluar per periode di Google Sheet
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
              {monthlyTrends.length} periode
            </span>
          </div>

          {monthlyTrends.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-700">
                Belum ada riwayat bulanan pada Google Sheet
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Tambahkan data pada menu Keadaan Siswa lalu kirim ke Google Sheet untuk melihat
                grafik tren antar bulan.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('siswa')}
                className="mt-4 px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
              >
                Input Keadaan Siswa
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrends} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#CBD5E1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="akhirTotal"
                    name="Akhir Bulan"
                    stroke="#154C8A"
                    fill="#DBEAFE"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="masukTotal"
                    name="Masuk"
                    stroke="#0D9488"
                    fill="#CCFBF1"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="keluarTotal"
                    name="Keluar"
                    stroke="#DC2626"
                    fill="#FEE2E2"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Students per Class (L vs P) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Komposisi Siswa per Tingkat / Kelas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan siswa Laki-laki dan Perempuan akhir bulan ({formatPeriodeLabel(report.periode)})
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
              {kelasChartData.length} kelas
            </span>
          </div>

          {kelasChartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-700">
                Data siswa per kelas belum diisi untuk {formatPeriodeLabel(report.periode)}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('siswa')}
                className="mt-4 px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
              >
                Tambah Baris Kelas
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={kelasChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="kelas" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#CBD5E1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Laki-laki" fill="#154C8A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Perempuan" fill="#0D9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2: Agama & Kondisi Sarpras */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Distribusi Siswa Menurut Agama
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Akumulasi seluruh kelas pada periode {formatPeriodeLabel(report.periode)}
            </p>
          </div>
          {!hasAgamaData ? (
            <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-700">Belum ada data siswa menurut agama</p>
              <button
                type="button"
                onClick={() => onNavigate('siswa')}
                className="mt-3 px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
              >
                Isi Data Agama Siswa
              </button>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={agamaChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="agama" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#CBD5E1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="jumlah" name="Jumlah Siswa" fill="#0F2544" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Kondisi Prasarana Ruangan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klasifikasi kondisi fisik ruangan (Baik, Rusak Ringan, Sedang, Berat)
            </p>
          </div>
          {report.saprasRuangan.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-700">Belum ada data ruangan sarpras</p>
              <button
                type="button"
                onClick={() => onNavigate('sapras')}
                className="mt-3 px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
              >
                Input Data Sarpras
              </button>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={kondisiChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="kondisi" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#CBD5E1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="jumlah" name="Jumlah Ruangan" radius={[4, 4, 0, 0]}>
                    {kondisiChartData.map((entry) => (
                      <Cell key={entry.kondisi} fill={KONDISI_COLORS[entry.kondisi] ?? '#1D4ED8'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Sync History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Riwayat Sinkronisasi Terakhir</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan langsung dari tab <span className="font-mono">Log_Sinkronisasi</span> di Google Sheets
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {syncLogs.length} catatan
          </span>
        </div>

        {syncLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada riwayat sinkronisasi tercatat pada spreadsheet ini.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Waktu</th>
                    <th className="py-2.5 px-4 font-semibold">Aksi</th>
                    <th className="py-2.5 px-4 font-semibold">Periode</th>
                    <th className="py-2.5 px-4 font-semibold">Operator</th>
                    <th className="py-2.5 px-4 font-semibold">Ringkasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {syncPagination.items.map((log, i) => (
                    <tr key={`${log.timestamp}-${syncPagination.startIndex + i}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 font-semibold whitespace-nowrap">
                        <span
                          className={
                            log.aksi === 'KIRIM'
                              ? 'text-blue-700'
                              : log.aksi === 'TARIK'
                                ? 'text-emerald-700'
                                : 'text-slate-700'
                          }
                        >
                          {log.aksi}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {log.periode === '-' ? '-' : formatPeriodeLabel(log.periode)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                        {log.operatorEmail}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{log.ringkasan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={syncPagination.page}
              pageSize={syncPagination.pageSize}
              totalItems={syncPagination.totalItems}
              totalPages={syncPagination.totalPages}
              startItem={syncPagination.startItem}
              endItem={syncPagination.endItem}
              hasPrev={syncPagination.hasPrev}
              hasNext={syncPagination.hasNext}
              onPageChange={syncPagination.setPage}
              onPageSizeChange={syncPagination.setPageSize}
              itemLabel="catatan"
            />
          </>
        )}
      </div>
    </div>
  );
}
