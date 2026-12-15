import { useState } from 'react';
import { FileDown, FileSpreadsheet, FileText, Eye, Loader2 } from 'lucide-react';
import {
  type JenjangFilter,
  type MonthlyReportData,
  type SchoolSummaryItem,
  calcSiswaTingkatTotals,
  formatPeriodeLabel,
} from '../types/report';
import { toNum } from '../utils/numericInput';
import { resolveReportSignatories } from '../utils/reportDefaults';
import { normalizeLogoUrl } from '../utils/logoUrl';
import {
  type ExportSectionKey,
  exportReportPdf,
  exportSectionCsv,
} from '../services/pdfExport';
import { TablePagination, useTablePagination } from './TablePagination';
import { SchoolLogoImage } from './SchoolLogoImage';

interface PusatUnduhanViewProps {
  report: MonthlyReportData;
  isAggregateView?: boolean;
  activeJenjang?: JenjangFilter;
  filteredSchools?: SchoolSummaryItem[];
  onSelectSchool?: (schoolId: string) => void;
}

export function PusatUnduhanView({
  report,
  isAggregateView = false,
  activeJenjang = 'ALL',
  filteredSchools = [],
  onSelectSchool,
}: PusatUnduhanViewProps) {
  const schoolPagination = useTablePagination(filteredSchools);
  const [exportingKey, setExportingKey] = useState<ExportSectionKey | null>(null);

  const totalSiswa = report.siswaTingkat.reduce(
    (acc, r) => acc + calcSiswaTingkatTotals(r).akhirTotal,
    0
  );
  const totalUnitSarana = report.saprasSarana.reduce((s, r) => s + toNum(r.jumlah), 0);
  const sig = resolveReportSignatories(report);
  const hasLogoPemda = Boolean(normalizeLogoUrl(report.identitas.logoPemdaUrl));
  const hasLogoSekolah = Boolean(normalizeLogoUrl(report.identitas.logoUrl));
  const hasAnyLogo = hasLogoPemda || hasLogoSekolah;
  const logoStatusLabel =
    hasLogoPemda && hasLogoSekolah
      ? 'Logo Pemda (Kiri) & Sekolah (Kanan) aktif'
      : hasLogoPemda
        ? 'Logo Pemda (Kiri) aktif'
        : hasLogoSekolah
          ? 'Logo Sekolah (Kanan) aktif'
          : 'Belum diatur di Identitas';

  const handleExportPdf = async (section: ExportSectionKey) => {
    if (exportingKey) return;
    setExportingKey(section);
    try {
      await exportReportPdf(report, section);
    } finally {
      setExportingKey(null);
    }
  };

  const items: {
    code: string;
    key: ExportSectionKey;
    title: string;
    description: string;
    summary: string;
    orientation: string;
    csvKey?: 'C' | 'D' | 'E' | 'sapras';
  }[] = [
    {
      code: 'Bagian A',
      key: 'A',
      title: 'Ringkasan Eksekutif & Rekapitulasi Dashboard',
      description: 'Ikhtisar indikator utama siswa, guru, tendik, OAP, DO/mengulang, dan sarpras bulanan.',
      summary: `Periode ${formatPeriodeLabel(report.periode)}`,
      orientation: 'A4 Potret',
    },
    {
      code: 'Bagian B',
      key: 'B',
      title: 'Identitas Satuan Pendidikan',
      description: 'NPSN, alamat lengkap, status negeri/swasta (beserta data yayasan), akreditasi, izin & sertifikat tanah.',
      summary: report.identitas.namaSekolah || 'Belum diisi',
      orientation: 'A4 Potret',
    },
    {
      code: 'Bagian C',
      key: 'C',
      title: 'Laporan Keadaan Siswa (4 Tabel Lengkap)',
      description: 'Menurut Tingkat/Kelas, Menurut Agama/Kelas, Siswa OAP, serta Siswa Drop Out & Mengulang.',
      summary: `${report.siswaTingkat.length} kelas · ${totalSiswa} siswa akhir bulan`,
      orientation: 'A4 Lanskap',
      csvKey: 'C',
    },
    {
      code: 'Bagian D',
      key: 'D',
      title: 'Daftar Keadaan Guru',
      description: 'Biodata lengkap, NIP, NIK, NUPTK, Karpeg, Pangkat/Golongan, SK CPNS/PNS/PPPK, Sertifikasi & Ijazah.',
      summary: `${report.guru.length} guru terdata`,
      orientation: 'A4 Lanskap',
      csvKey: 'D',
    },
    {
      code: 'Bagian E',
      key: 'E',
      title: 'Daftar Keadaan Tenaga Kependidikan (Tendik)',
      description: 'Biodata lengkap, NIP, NIK, NUPTK, Karpeg, Pangkat/Golongan, SK CPNS/PNS, Ijazah & TMT Tugas.',
      summary: `${report.tendik.length} tendik terdata`,
      orientation: 'A4 Lanskap',
      csvKey: 'E',
    },
    {
      code: 'Sarpras',
      key: 'sapras',
      title: 'Keadaan Sarana dan Prasarana',
      description: 'Daftar Ruangan (panjang, lebar, luas, kondisi, % kerusakan) serta Daftar Sarana peralatan.',
      summary: `${report.saprasRuangan.length} ruangan · ${totalUnitSarana} unit sarana`,
      orientation: 'A4 Lanskap',
      csvKey: 'sapras',
    },
    {
      code: 'Pengantar',
      key: 'surat',
      title: 'Surat Pengantar Resmi Berkop Sekolah',
      description: 'Surat pengantar penyampaian laporan bulanan ke Dinas Pendidikan lengkap dengan kolom tanda tangan.',
      summary: report.suratPengantar.nomorSurat || 'Nomor surat belum diisi',
      orientation: 'A4 Potret',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Arsip &amp; Ekspor Dokumen · {formatPeriodeLabel(report.periode)}
            {isAggregateView
              ? ` · ${activeJenjang === 'ALL' ? 'Rekap Semua Jenjang' : `Rekap Jenjang ${activeJenjang}`}`
              : ''}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Pusat Unduhan (A, B, C, D, E)
          </h1>
        </div>
      </div>

      {/* Primary Bundle Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isAggregateView
                ? `Paket Rekap Gabungan (${activeJenjang === 'ALL' ? 'Semua Jenjang' : `Jenjang ${activeJenjang}`})`
                : 'Paket Laporan Bulanan Lengkap (Surat Pengantar + Bagian A s.d. E + Sarpras)'}
            </h2>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
              Menggabungkan seluruh dokumen laporan bulanan periode{' '}
              <strong className="font-semibold text-slate-900">
                {formatPeriodeLabel(report.periode)}
              </strong>{' '}
              ke dalam satu berkas PDF siap cetak dengan tata letak potret dan lanskap otomatis.
            </p>
            {!isAggregateView && (
              <div
                data-testid="pdf-signatories-preview"
                className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5"
              >
                <span>
                  Kepala Sekolah:{' '}
                  <strong className="text-slate-900">
                    {sig.namaKepalaSekolah || '(Belum diisi di Identitas)'}
                  </strong>
                  {sig.nipKepalaSekolah ? (
                    <span className="font-mono text-slate-500"> · NIP. {sig.nipKepalaSekolah}</span>
                  ) : null}
                </span>
                <span aria-hidden="true" className="text-slate-300">|</span>
                <span>
                  Operator:{' '}
                  <strong className="text-slate-900">
                    {sig.namaOperator || '(Belum terdaftar)'}
                  </strong>
                  {sig.nipOperator ? (
                    <span className="font-mono text-slate-500"> · NIP. {sig.nipOperator}</span>
                  ) : null}
                </span>
                <span aria-hidden="true" className="text-slate-300">|</span>
                <span className="inline-flex items-center gap-1.5">
                  {hasLogoPemda && (
                    <SchoolLogoImage
                      logoUrl={report.identitas.logoPemdaUrl}
                      alt="Logo Pemda"
                      className="w-4 h-4 object-contain"
                      testId="unduhan-logo-pemda-thumb"
                    />
                  )}
                  {hasLogoSekolah && (
                    <SchoolLogoImage
                      logoUrl={report.identitas.logoUrl}
                      alt="Logo Sekolah"
                      className="w-4 h-4 object-contain"
                      testId="unduhan-logo-thumb"
                    />
                  )}
                  Logo Kop:{' '}
                  <strong className={hasAnyLogo ? 'text-emerald-700' : 'text-slate-500'}>
                    {logoStatusLabel}
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={exportingKey !== null}
          onClick={() => void handleExportPdf('lengkap')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {exportingKey === 'lengkap' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileDown className="w-4 h-4" />
          )}
          {exportingKey === 'lengkap' ? 'Menyiapkan PDF...' : 'Unduh Paket PDF Lengkap'}
        </button>
      </div>

      {/* Individual Downloads Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">Unduh Per Bagian Laporan</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih masing-masing bagian A sampai E, Sarpras, atau Surat Pengantar untuk diunduh terpisah.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {items.map((item) => (
            <div
              key={item.key}
              className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-blue-700">{item.code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.orientation}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-700">{item.summary}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                <p className="text-xs text-slate-600">{item.description}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.csvKey && (
                  <button
                    type="button"
                    onClick={() => exportSectionCsv(report, item.csvKey!)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    CSV
                  </button>
                )}
                <button
                  type="button"
                  disabled={exportingKey !== null}
                  onClick={() => void handleExportPdf(item.key)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {exportingKey === item.key ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" />
                  )}
                  {exportingKey === item.key ? 'Menyiapkan...' : 'Unduh PDF'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Per-School Quick Picker for Admin Aggregate Mode */}
      {isAggregateView && filteredSchools.length > 0 && onSelectSchool && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Buka Pusat Unduhan Per Sekolah ({filteredSchools.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih sekolah untuk mengunduh laporan lengkap individual berkop sekolah tersebut.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Sekolah</th>
                  <th className="py-2.5 px-4 font-semibold">Jenjang</th>
                  <th className="py-2.5 px-4 font-semibold">NPSN</th>
                  <th className="py-2.5 px-4 font-semibold">Status Input</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schoolPagination.items.map((s) => (
                  <tr key={s.schoolId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{s.namaSekolah}</td>
                    <td className="py-2.5 px-4 font-mono text-blue-700">{s.jenjang}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-700">{s.npsn || '-'}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`font-semibold ${
                          s.hasDataForPeriode ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {s.hasDataForPeriode ? 'Sudah Input' : 'Belum Input'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectSchool(s.schoolId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Pilih Sekolah
                      </button>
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
        </div>
      )}
    </div>
  );
}

