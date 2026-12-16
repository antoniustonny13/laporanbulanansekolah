import { useMemo, useState } from 'react';
import { FileDown, Lock, Search, Eye, Plus } from 'lucide-react';
import {
  type JenjangFilter,
  type MonthlyReportData,
  type SchoolSummaryItem,
  type SuratPengantar,
  calcSiswaTingkatTotals,
  formatPeriodeLabel,
} from '../types/report';
import { TablePagination, useTablePagination } from './TablePagination';
import { resolveReportSignatories } from '../utils/reportDefaults';
import { SchoolLogoImage } from './SchoolLogoImage';
import { normalizeLogoUrl } from '../utils/logoUrl';
import { buildKopLaporanLines } from '../utils/kopLaporan';

interface SuratPengantarViewProps {
  report: MonthlyReportData;
  canEdit: boolean;
  isAggregateView?: boolean;
  activeJenjang?: JenjangFilter;
  filteredSchools?: SchoolSummaryItem[];
  onSelectSchool?: (schoolId: string) => void;
  onOpenDataEntry?: () => void;
  onChange: (next: SuratPengantar) => void;
  onExportPdf: () => void;
}

export function SuratPengantarView({
  report,
  canEdit,
  isAggregateView = false,
  activeJenjang = 'ALL',
  filteredSchools = [],
  onSelectSchool,
  onOpenDataEntry,
  onChange,
  onExportPdf,
}: SuratPengantarViewProps) {
  const [schoolQuery, setSchoolQuery] = useState('');
  const sp = report.suratPengantar;
  const id = report.identitas;
  const sig = resolveReportSignatories(report);

  const matchingSchools = useMemo(() => {
    const q = schoolQuery.trim().toLowerCase();
    if (!q) return filteredSchools;
    return filteredSchools.filter(
      (s) =>
        s.namaSekolah.toLowerCase().includes(q) ||
        s.npsn.toLowerCase().includes(q) ||
        s.jenjang.toLowerCase().includes(q)
    );
  }, [filteredSchools, schoolQuery]);
  const pagination = useTablePagination(matchingSchools);

  const setField = <K extends keyof SuratPengantar>(key: K, value: SuratPengantar[K]) => {
    if (!canEdit) return;
    onChange({ ...sp, [key]: value });
  };

  const totalSiswa = report.siswaTingkat.reduce(
    (acc, r) => acc + calcSiswaTingkatTotals(r).akhirTotal,
    0
  );

  const inputClass =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50 disabled:text-slate-600';

  const kop = buildKopLaporanLines(id, {
    fallbackSchoolName: 'NAMA SATUAN PENDIDIKAN',
    metaSeparator: ' · ',
  });

  if (isAggregateView) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Dokumen Resmi Per Sekolah · {formatPeriodeLabel(report.periode)} ·{' '}
              {activeJenjang === 'ALL' ? 'Semua Jenjang' : `Jenjang ${activeJenjang}`}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
              Surat Pengantar Laporan Bulanan
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Surat Pengantar bersifat khusus per satuan pendidikan. Pilih atau tambah sekolah untuk mengisi dan mencetak Surat Pengantar resminya.
            </p>
          </div>
          {onOpenDataEntry && (
            <button
              type="button"
              onClick={onOpenDataEntry}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Buka Pengisian Surat
            </button>
          )}
        </div>

        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={schoolQuery}
            onChange={(e) => {
              setSchoolQuery(e.target.value);
              pagination.setPage(1);
            }}
            placeholder="Cari nama sekolah atau NPSN..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {matchingSchools.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Belum ada sekolah terdaftar pada filter jenjang ini.
              </p>
              {onOpenDataEntry && (
                <button
                  type="button"
                  onClick={onOpenDataEntry}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Sekolah &amp; Isi Surat
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">No</th>
                      <th className="py-2.5 px-4 font-semibold">Nama Sekolah</th>
                      <th className="py-2.5 px-4 font-semibold">Jenjang</th>
                      <th className="py-2.5 px-4 font-semibold">NPSN</th>
                      <th className="py-2.5 px-4 font-semibold">Status Input</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Siswa / Guru</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagination.items.map((s, idx) => (
                      <tr key={s.schoolId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-slate-500">
                          {pagination.startIndex + idx + 1}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{s.namaSekolah}</td>
                        <td className="py-3 px-4">
                          <span className="inline-block px-2 py-0.5 text-[11px] font-mono font-semibold bg-blue-50 text-blue-800 rounded">
                            {s.jenjang}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">{s.npsn || '-'}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-semibold ${
                              s.hasDataForPeriode ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {s.hasDataForPeriode ? 'Sudah Input' : 'Belum Input'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {s.totalSiswa} / {s.totalGuru}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {onSelectSchool && (
                            <button
                              type="button"
                              onClick={() => onSelectSchool(s.schoolId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Lihat Surat
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination
                page={pagination.page}
                pageSize={pagination.pageSize}
                totalItems={pagination.totalItems}
                totalPages={pagination.totalPages}
                startItem={pagination.startItem}
                endItem={pagination.endItem}
                hasPrev={pagination.hasPrev}
                hasNext={pagination.hasNext}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                itemLabel="sekolah"
              />
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Dokumen Resmi · Periode {formatPeriodeLabel(report.periode)}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Surat Pengantar Laporan Bulanan
          </h1>
        </div>
        <button
          type="button"
          onClick={onExportPdf}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileDown className="w-3.5 h-3.5" />
          Unduh PDF Surat Pengantar
        </button>
      </div>

      {!canEdit && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>Mode baca saja. Peran Anda tidak memiliki hak ubah pada Surat Pengantar.</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Editor Column */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Pengaturan Isi Surat Pengantar</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Surat</label>
              <input
                type="text"
                disabled={!canEdit}
                value={sp.nomorSurat}
                onChange={(e) => setField('nomorSurat', e.target.value)}
                placeholder="Contoh: 421.2/045/SDN-01/2026"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tempat &amp; Tanggal Surat
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={sp.tempatTanggal}
                onChange={(e) => setField('tempatTanggal', e.target.value)}
                placeholder="Contoh: Jayapura, 31 Desember 2026"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Lampiran</label>
              <input
                type="text"
                disabled={!canEdit}
                value={sp.lampiran}
                onChange={(e) => setField('lampiran', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kepada Yth.</label>
              <input
                type="text"
                disabled={!canEdit}
                value={sp.tujuanYth}
                onChange={(e) => setField('tujuanYth', e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Perihal</label>
              <input
                type="text"
                disabled={!canEdit}
                value={sp.perihal}
                onChange={(e) => setField('perihal', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Tujuan</label>
              <input
                type="text"
                disabled={!canEdit}
                value={sp.tujuanAlamat}
                onChange={(e) => setField('tujuanAlamat', e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Paragraf Pembuka</label>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={sp.isiPembuka}
              onChange={(e) => setField('isiPembuka', e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Paragraf Penutup</label>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={sp.isiPenutup}
              onChange={(e) => setField('isiPenutup', e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <p className="text-[11px] text-blue-700 bg-blue-50 border border-blue-100 rounded-md px-3 py-2">
              Data Kepala Sekolah, NIP, dan Operator Sekolah otomatis terisi dari menu Identitas Sekolah &amp; akun Operator terdaftar untuk seluruh ekspor PDF.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Kepala Sekolah
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sp.namaKepalaSekolah || sig.namaKepalaSekolah}
                  onChange={(e) => setField('namaKepalaSekolah', e.target.value)}
                  placeholder="Nama lengkap & gelar"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  NIP Kepala Sekolah
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sp.nipKepalaSekolah || sig.nipKepalaSekolah}
                  onChange={(e) => setField('nipKepalaSekolah', e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Operator Sekolah
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sp.namaOperator || sig.namaOperator}
                  onChange={(e) => setField('namaOperator', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  NIP / NUPTK Operator
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sp.nipOperator || sig.nipOperator}
                  onChange={(e) => setField('nipOperator', e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Live Institutional Document Preview */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-8 text-slate-900 space-y-5">
          {/* Kop Surat */}
          {(() => {
            const hasPemda = Boolean(normalizeLogoUrl(id.logoPemdaUrl));
            const hasSekolah = Boolean(normalizeLogoUrl(id.logoUrl));
            const hasAnyLogo = hasPemda || hasSekolah;
            return (
              <div
                data-testid="surat-kop-preview"
                className="pb-3 border-b-2 border-slate-900 flex items-center gap-3"
              >
                {hasAnyLogo && (
                  <div className="w-16 h-16 shrink-0 flex items-center justify-center">
                    {hasPemda && (
                      <SchoolLogoImage
                        logoUrl={id.logoPemdaUrl}
                        alt="Logo Pemda"
                        className="max-w-full max-h-full object-contain"
                        testId="surat-kop-logo-pemda-img"
                      />
                    )}
                  </div>
                )}
                <div className="flex-1 text-center space-y-0.5 min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-800 leading-tight">
                    {kop.pemerintah}
                  </p>
                  <p className="text-sm font-bold uppercase tracking-wide text-slate-900 leading-tight">
                    {kop.dinas}
                  </p>
                  <h3 className="text-base font-extrabold uppercase tracking-wide text-slate-900 leading-snug">
                    {kop.namaSekolah}
                  </h3>
                  {kop.alamat && <p className="text-xs text-slate-600">{kop.alamat}</p>}
                  <p className="text-[11px] text-slate-500 font-mono">{kop.metaLine}</p>
                </div>
                {hasAnyLogo && (
                  <div className="w-16 h-16 shrink-0 flex items-center justify-center">
                    {hasSekolah && (
                      <SchoolLogoImage
                        logoUrl={id.logoUrl}
                        alt={`Logo ${id.namaSekolah || 'Sekolah'}`}
                        className="max-w-full max-h-full object-contain"
                        testId="surat-kop-logo-sekolah-img"
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="flex items-start justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="flex gap-2">
                <span className="w-16 text-slate-500">Nomor</span>
                <span className="font-mono">: {sp.nomorSurat || '-'}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-16 text-slate-500">Lampiran</span>
                <span>: {sp.lampiran || '-'}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-16 text-slate-500">Perihal</span>
                <span className="font-semibold">: {sp.perihal || '-'}</span>
              </div>
            </div>
            <div className="text-right text-slate-700 shrink-0">
              {sp.tempatTanggal || 'Tempat, Tanggal'}
            </div>
          </div>

          <div className="text-xs space-y-0.5">
            <p>Kepada Yth.</p>
            <p className="font-bold">{sp.tujuanYth || 'Kepala Dinas Pendidikan'}</p>
            <p>{sp.tujuanAlamat || 'di Tempat'}</p>
          </div>

          <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
            {sp.isiPembuka}
          </p>

          <table className="w-full text-xs border border-slate-200 border-collapse">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="py-1.5 px-2.5 text-left border border-slate-200 w-8">No</th>
                <th className="py-1.5 px-2.5 text-left border border-slate-200">Lampiran Laporan</th>
                <th className="py-1.5 px-2.5 text-right border border-slate-200">Rekap</th>
              </tr>
            </thead>
            <tbody className="text-slate-700">
              <tr>
                <td className="py-1.5 px-2.5 border border-slate-200 font-mono">1</td>
                <td className="py-1.5 px-2.5 border border-slate-200">Identitas Sekolah</td>
                <td className="py-1.5 px-2.5 border border-slate-200 text-right font-mono">{id.npsn || '-'}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-2.5 border border-slate-200 font-mono">2</td>
                <td className="py-1.5 px-2.5 border border-slate-200">Keadaan Siswa (Tingkat, Agama, OAP, DO)</td>
                <td className="py-1.5 px-2.5 border border-slate-200 text-right font-mono">{totalSiswa} siswa</td>
              </tr>
              <tr>
                <td className="py-1.5 px-2.5 border border-slate-200 font-mono">3</td>
                <td className="py-1.5 px-2.5 border border-slate-200">Keadaan Guru</td>
                <td className="py-1.5 px-2.5 border border-slate-200 text-right font-mono">{report.guru.length} orang</td>
              </tr>
              <tr>
                <td className="py-1.5 px-2.5 border border-slate-200 font-mono">4</td>
                <td className="py-1.5 px-2.5 border border-slate-200">Keadaan Tenaga Kependidikan</td>
                <td className="py-1.5 px-2.5 border border-slate-200 text-right font-mono">{report.tendik.length} orang</td>
              </tr>
              <tr>
                <td className="py-1.5 px-2.5 border border-slate-200 font-mono">5</td>
                <td className="py-1.5 px-2.5 border border-slate-200">Keadaan Sarana &amp; Prasarana</td>
                <td className="py-1.5 px-2.5 border border-slate-200 text-right font-mono">
                  {report.saprasRuangan.length} ruang · {report.saprasSarana.length} sarana
                </td>
              </tr>
            </tbody>
          </table>

          <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
            {sp.isiPenutup}
          </p>

          <div className="pt-4 flex justify-end">
            <div className="w-56 text-xs space-y-14">
              <p>Kepala Sekolah,</p>
              <div>
                <p className="font-bold underline">
                  {sig.namaKepalaSekolah || '(.......................................)'}
                </p>
                <p className="font-mono text-[11px] text-slate-600 mt-0.5">
                  NIP. {sig.nipKepalaSekolah || '-'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
