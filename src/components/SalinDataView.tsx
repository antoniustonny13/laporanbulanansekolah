import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  FileText,
  GraduationCap,
  Info,
  Loader2,
  Users,
  Warehouse,
} from 'lucide-react';
import {
  BULAN_ID,
  type NavSection,
  formatPeriodeLabel,
} from '../types/report';
import {
  type PeriodDataSummary,
  getPreviousPeriode,
  resolveDefaultSourcePeriode,
} from '../utils/periodCopy';
import { ConfirmDialog } from './ConfirmDialog';

interface SalinDataViewProps {
  activePeriode: string;
  schoolName: string;
  npsn: string;
  jenjang?: string;
  periodSummaries: PeriodDataSummary[];
  canCopy: boolean;
  isAggregateView: boolean;
  isCopying: boolean;
  onOpenDataEntry?: () => void;
  onNavigate: (section: NavSection) => void;
  onExecuteCopy: (
    sourcePeriode: string,
    targetPeriode: string
  ) => Promise<PeriodDataSummary | null>;
}

export function SalinDataView({
  activePeriode,
  schoolName,
  npsn,
  jenjang,
  periodSummaries,
  canCopy,
  isAggregateView,
  isCopying,
  onOpenDataEntry,
  onNavigate,
  onExecuteCopy,
}: SalinDataViewProps) {
  const [targetPeriode, setTargetPeriode] = useState<string>(activePeriode);
  const [sourcePeriode, setSourcePeriode] = useState<string>(() =>
    resolveDefaultSourcePeriode(activePeriode, periodSummaries)
  );
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [lastCopied, setLastCopied] = useState<{
    sourcePeriode: string;
    targetPeriode: string;
    summary: PeriodDataSummary;
  } | null>(null);

  // Keep target synced when the user switches active period in sidebar
  useEffect(() => {
    setTargetPeriode(activePeriode);
  }, [activePeriode]);

  // Re-pick smart default source month when targetPeriode changes or summaries load
  useEffect(() => {
    setSourcePeriode((current) => {
      const currentHasData = periodSummaries.some(
        (p) => p.periode === current && p.hasAnyData && p.periode !== targetPeriode
      );
      if (current && current !== targetPeriode && currentHasData) {
        return current;
      }
      return resolveDefaultSourcePeriode(targetPeriode, periodSummaries);
    });
  }, [targetPeriode, periodSummaries]);

  const summaryMap = useMemo(() => {
    const map = new Map<string, PeriodDataSummary>();
    for (const item of periodSummaries) {
      map.set(item.periode, item);
    }
    return map;
  }, [periodSummaries]);

  const periodsWithData = useMemo(
    () =>
      periodSummaries
        .filter((p) => p.hasAnyData)
        .sort((a, b) => b.periode.localeCompare(a.periode)),
    [periodSummaries]
  );

  const sourceSummary = summaryMap.get(sourcePeriode) ?? null;
  const targetSummary = summaryMap.get(targetPeriode) ?? null;
  const immediatePrev = getPreviousPeriode(targetPeriode);

  const [sourceYear, sourceMonth] = sourcePeriode.split('-');
  const [targetYear, targetMonth] = targetPeriode.split('-');

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const years = new Set<number>([
      currentYear - 2,
      currentYear - 1,
      currentYear,
      currentYear + 1,
    ]);
    if (sourceYear) years.add(Number(sourceYear));
    if (targetYear) years.add(Number(targetYear));
    for (const item of periodSummaries) {
      const y = Number(item.periode.split('-')[0]);
      if (y) years.add(y);
    }
    return Array.from(years)
      .filter((y) => !Number.isNaN(y))
      .sort((a, b) => a - b);
  }, [currentYear, sourceYear, targetYear, periodSummaries]);

  const isSamePeriode = sourcePeriode === targetPeriode;
  const sourceHasData = Boolean(sourceSummary?.hasAnyData);
  const targetHasData = Boolean(targetSummary?.hasAnyData);
  const canSubmit = canCopy && !isAggregateView && !isCopying && !isSamePeriode && sourceHasData;

  const runCopy = async () => {
    setConfirmOverwriteOpen(false);
    const copied = await onExecuteCopy(sourcePeriode, targetPeriode);
    if (copied) {
      setLastCopied({
        sourcePeriode,
        targetPeriode,
        summary: copied,
      });
    }
  };

  const handleCopyClick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (targetHasData) {
      setConfirmOverwriteOpen(true);
      return;
    }
    void runCopy();
  };

  const selectClass =
    'w-full px-3 py-2.5 text-sm font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600';

  return (
    <div className="space-y-6" data-testid="salin-data-view">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Salin Data Antar Bulan · {schoolName || 'Satuan Pendidikan'}
            {npsn ? ` (NPSN ${npsn})` : ''}
            {jenjang ? ` · ${jenjang}` : ''}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Salin Data dari Bulan Sebelumnya
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Jika tidak ada perubahan data pada bulan berjalan, pilih bulan sumber di bawah lalu
            klik <strong>Salin Data</strong>. Seluruh data Keadaan Siswa, Keadaan Guru, Keadaan
            Tendik, dan Keadaan Sarpras akan otomatis terisi.
          </p>
        </div>
      </div>

      {/* Aggregate Mode Notice (Admin viewing all schools) */}
      {isAggregateView ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Building2 className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1">
              <p className="font-bold text-sm">Pilih Satu Sekolah Terlebih Dahulu</p>
              <p className="leading-relaxed">
                Anda sedang berada pada tampilan gabungan semua sekolah. Pilih satu satuan
                pendidikan pada filter di atas agar dapat menyalin data antar bulan untuk sekolah
                tersebut.
              </p>
            </div>
          </div>
          {onOpenDataEntry && (
            <button
              type="button"
              onClick={onOpenDataEntry}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pilih Sekolah
            </button>
          )}
        </div>
      ) : !canCopy ? (
        <div className="bg-slate-100 border border-slate-200 rounded-xl p-6 flex items-start gap-3">
          <Info className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 space-y-1">
            <p className="font-bold text-sm text-slate-900">Akses Salin Data Terbatas</p>
            <p className="leading-relaxed">
              Penyalinan seluruh data bulanan (Siswa, Guru, Tendik, dan Sarpras) hanya dapat
              dilakukan oleh <strong>Operator Sekolah</strong> atau <strong>Admin Dinas</strong>.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Post-Copy Success Banner */}
          {lastCopied && (
            <div
              role="status"
              data-testid="salin-success-banner"
              className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-emerald-900">
                    Data {formatPeriodeLabel(lastCopied.sourcePeriode)} Berhasil Disalin ke{' '}
                    {formatPeriodeLabel(lastCopied.targetPeriode)}!
                  </h2>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    Seluruh data otomatis terisi:{' '}
                    <strong>{lastCopied.summary.siswaTotal} siswa</strong> (
                    {lastCopied.summary.siswaKelasCount} tingkat),{' '}
                    <strong>{lastCopied.summary.guruCount} guru</strong>,{' '}
                    <strong>{lastCopied.summary.tendikCount} tendik</strong>,{' '}
                    <strong>{lastCopied.summary.ruanganCount} ruangan</strong>, dan{' '}
                    <strong>{lastCopied.summary.saranaCount} jenis sarana</strong>. Anda dapat
                    langsung meninjau setiap bagian atau melanjutkan ke Surat Pengantar.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-8">
                <button
                  type="button"
                  onClick={() => onNavigate('siswa')}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer"
                >
                  Lihat Keadaan Siswa
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('guru')}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer"
                >
                  Lihat Keadaan Guru
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('tendik')}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer"
                >
                  Lihat Keadaan Tendik
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('sapras')}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer"
                >
                  Lihat Keadaan Sarpras
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('surat')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Lanjut ke Surat Pengantar
                </button>
              </div>
            </div>
          )}

          {/* Main Copy Form Card */}
          <form
            onSubmit={handleCopyClick}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
          >
            <div className="grid grid-cols-1 lg:grid-cols-11 gap-5 items-start">
              {/* Source Period Selector */}
              <div className="lg:col-span-5 space-y-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="salin-source-month"
                    className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5 text-blue-700" />
                    Dari Bulan (Sumber Data)
                  </label>
                  {sourcePeriode !== immediatePrev && (
                    <button
                      type="button"
                      onClick={() => setSourcePeriode(immediatePrev)}
                      className="text-[11px] font-semibold text-blue-700 hover:text-blue-800 underline cursor-pointer"
                    >
                      Pilih {formatPeriodeLabel(immediatePrev)}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-2">
                  <select
                    id="salin-source-month"
                    aria-label="Pilih bulan sumber"
                    value={sourceMonth}
                    onChange={(e) => {
                      setLastCopied(null);
                      setSourcePeriode(`${sourceYear}-${e.target.value}`);
                    }}
                    className={`col-span-3 ${selectClass}`}
                  >
                    {BULAN_ID.map((name, idx) => {
                      const val = String(idx + 1).padStart(2, '0');
                      const candidate = `${sourceYear}-${val}`;
                      const has = summaryMap.get(candidate)?.hasAnyData;
                      return (
                        <option key={val} value={val}>
                          {name}
                          {has ? ' (Ada Data)' : ''}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    id="salin-source-year"
                    aria-label="Pilih tahun sumber"
                    value={sourceYear}
                    onChange={(e) => {
                      setLastCopied(null);
                      setSourcePeriode(`${e.target.value}-${sourceMonth}`);
                    }}
                    className={`col-span-2 ${selectClass} font-mono`}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="text-xs">
                  {sourceHasData ? (
                    <span
                      data-testid="source-status-ready"
                      className="inline-flex items-center gap-1.5 text-emerald-700 font-medium"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Data {formatPeriodeLabel(sourcePeriode)} tersedia &amp; siap disalin
                    </span>
                  ) : (
                    <span
                      data-testid="source-status-empty"
                      className="inline-flex items-center gap-1.5 text-amber-700 font-medium"
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      Belum ada data tersimpan pada {formatPeriodeLabel(sourcePeriode)}
                    </span>
                  )}
                </div>
              </div>

              {/* Center Arrow */}
              <div className="lg:col-span-1 flex items-center justify-center lg:pt-10">
                <div className="w-9 h-9 rounded-full bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center">
                  <ArrowRight className="w-4 h-4 rotate-90 lg:rotate-0" />
                </div>
              </div>

              {/* Target Period Selector */}
              <div className="lg:col-span-5 space-y-2.5 p-4 rounded-xl bg-blue-50/40 border border-blue-200">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="salin-target-month"
                    className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5 text-blue-700" />
                    Ke Bulan (Bulan Berjalan / Tujuan)
                  </label>
                  <span className="text-[11px] font-mono text-blue-700 font-semibold">
                    Tujuan
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-2">
                  <select
                    id="salin-target-month"
                    aria-label="Pilih bulan tujuan"
                    value={targetMonth}
                    onChange={(e) => {
                      setLastCopied(null);
                      setTargetPeriode(`${targetYear}-${e.target.value}`);
                    }}
                    className={`col-span-3 ${selectClass}`}
                  >
                    {BULAN_ID.map((name, idx) => {
                      const val = String(idx + 1).padStart(2, '0');
                      const candidate = `${targetYear}-${val}`;
                      const has = summaryMap.get(candidate)?.hasAnyData;
                      return (
                        <option key={val} value={val}>
                          {name}
                          {has ? ' (Terisi)' : ' (Kosong)'}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    id="salin-target-year"
                    aria-label="Pilih tahun tujuan"
                    value={targetYear}
                    onChange={(e) => {
                      setLastCopied(null);
                      setTargetPeriode(`${e.target.value}-${targetMonth}`);
                    }}
                    className={`col-span-2 ${selectClass} font-mono`}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="text-xs">
                  {targetHasData ? (
                    <span
                      data-testid="target-status-filled"
                      className="inline-flex items-center gap-1.5 text-amber-800 font-medium"
                    >
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                      Sudah ada data pada {formatPeriodeLabel(targetPeriode)} (akan diperbarui)
                    </span>
                  ) : (
                    <span
                      data-testid="target-status-empty"
                      className="inline-flex items-center gap-1.5 text-emerald-700 font-medium"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Bulan {formatPeriodeLabel(targetPeriode)} masih kosong — siap diisi otomatis
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 4-Card Live Preview of Source Data */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Rincian Data yang Akan Disalin Otomatis ({formatPeriodeLabel(sourcePeriode)})
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">Keadaan Siswa</span>
                    <Users className="w-4 h-4 text-blue-700" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                    {sourceSummary ? sourceSummary.siswaTotal : 0}
                    <span className="text-xs font-sans font-normal text-slate-500 ml-1">
                      siswa
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {sourceSummary
                      ? `${sourceSummary.siswaKelasCount} tingkat · ${sourceSummary.siswaRombel} rombel · Agama, OAP & DO ikut disalin`
                      : 'Belum ada data siswa'}
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">Keadaan Guru</span>
                    <GraduationCap className="w-4 h-4 text-blue-700" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                    {sourceSummary ? sourceSummary.guruCount : 0}
                    <span className="text-xs font-sans font-normal text-slate-500 ml-1">
                      guru
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Daftar guru, NIP, golongan, sertifikasi, dan pendidikan tersalin otomatis.
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">Keadaan Tendik</span>
                    <Briefcase className="w-4 h-4 text-blue-700" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                    {sourceSummary ? sourceSummary.tendikCount : 0}
                    <span className="text-xs font-sans font-normal text-slate-500 ml-1">
                      tendik
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Seluruh data tenaga kependidikan dan operator tersalin otomatis.
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">Keadaan Sarpras</span>
                    <Warehouse className="w-4 h-4 text-blue-700" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                    {sourceSummary ? sourceSummary.ruanganCount : 0}
                    <span className="text-xs font-sans font-normal text-slate-500 ml-1">
                      ruang
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {sourceSummary
                      ? `${sourceSummary.saranaCount} jenis sarana (${sourceSummary.saranaUnitTotal} unit) ikut tersalin.`
                      : 'Belum ada data ruangan & sarana'}
                  </p>
                </div>
              </div>
            </div>

            {/* Inline Guard Messages */}
            {isSamePeriode && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900"
              >
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Bulan sumber dan bulan tujuan tidak boleh sama. Pilih bulan sebelumnya pada
                  dropdown <strong>Dari Bulan</strong>.
                </span>
              </div>
            )}

            {!isSamePeriode && !sourceHasData && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700"
              >
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Belum ada data tersimpan pada <strong>{formatPeriodeLabel(sourcePeriode)}</strong>.
                  {periodsWithData.length > 0
                    ? ' Pilih salah satu bulan yang sudah memiliki data pada tabel riwayat di bawah.'
                    : ' Silakan isi data awal terlebih dahulu pada menu Keadaan Siswa, Guru, Tendik, atau Sarpras.'}
                </span>
              </div>
            )}

            {/* Submit Bar */}
            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Jumlah siswa akhir pada bulan sumber otomatis menjadi siswa awal pada{' '}
                <strong className="text-slate-700">{formatPeriodeLabel(targetPeriode)}</strong>,
                sedangkan kolom masuk/keluar dikosongkan agar siap diisi jika ada mutasi baru.
              </p>
              <button
                type="submit"
                disabled={!canSubmit}
                data-testid="salin-data-submit-btn"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isCopying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menyalin Data...</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Salin Data ke {formatPeriodeLabel(targetPeriode)}</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Available Months Quick-Pick Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Daftar Bulan yang Memiliki Data Tersimpan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik <strong>Pilih sebagai Sumber</strong> untuk langsung memilih bulan tersebut
                  pada form di atas.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {periodsWithData.length} periode
              </span>
            </div>

            {periodsWithData.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700">
                  Belum ada data bulanan yang tersimpan untuk sekolah ini.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Isi terlebih dahulu data Keadaan Siswa, Guru, Tendik, atau Sarpras pada salah
                  satu bulan, atau tarik data dari Google Sheet, agar dapat disalin ke bulan
                  berikutnya.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('siswa')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                >
                  Isi Keadaan Siswa Sekarang
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="px-5 py-3">Periode</th>
                      <th className="px-4 py-3 text-right">Siswa</th>
                      <th className="px-4 py-3 text-right">Rombel</th>
                      <th className="px-4 py-3 text-right">Guru</th>
                      <th className="px-4 py-3 text-right">Tendik</th>
                      <th className="px-4 py-3 text-right">Ruangan</th>
                      <th className="px-4 py-3 text-right">Sarana</th>
                      <th className="px-5 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {periodsWithData.map((row) => {
                      const isSelectedSource = row.periode === sourcePeriode;
                      const isTarget = row.periode === targetPeriode;
                      return (
                        <tr
                          key={row.periode}
                          className={isSelectedSource ? 'bg-blue-50/50' : 'hover:bg-slate-50'}
                        >
                          <td className="px-5 py-3 font-semibold text-slate-900 whitespace-nowrap">
                            {row.label}
                            {isTarget && (
                              <span className="ml-2 text-[10px] font-medium text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                                Bulan Tujuan
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                            {row.siswaTotal}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                            {row.siswaRombel}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                            {row.guruCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                            {row.tendikCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                            {row.ruanganCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                            {row.saranaCount}
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isTarget}
                              onClick={() => {
                                setLastCopied(null);
                                setSourcePeriode(row.periode);
                              }}
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                isSelectedSource
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-white text-blue-700 border border-blue-200 hover:bg-blue-50'
                              }`}
                            >
                              {isSelectedSource ? 'Dipilih' : 'Pilih Sumber'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Overwrite Confirmation Dialog when target month already has data */}
      <ConfirmDialog
        open={confirmOverwriteOpen}
        title={`Perbarui Data ${formatPeriodeLabel(targetPeriode)}?`}
        description={`Bulan ${formatPeriodeLabel(targetPeriode)} sudah memiliki data tersimpan. Menyalin dari ${formatPeriodeLabel(sourcePeriode)} akan menimpa data Keadaan Siswa, Guru, Tendik, dan Sarpras pada bulan tujuan dengan data dari bulan sumber. Lanjutkan?`}
        confirmLabel="Ya, Salin & Perbarui"
        onConfirm={() => {
          void runCopy();
        }}
        onCancel={() => setConfirmOverwriteOpen(false)}
      />
    </div>
  );
}
