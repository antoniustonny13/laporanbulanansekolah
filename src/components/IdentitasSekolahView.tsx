import { useMemo, useState } from 'react';
import { FileDown, Image as ImageIcon, Lock, Search, Eye, Plus, X } from 'lucide-react';
import {
  JENJANG_OPTIONS,
  type IdentitasSekolah,
  type JenjangFilter,
  type JenjangSekolah,
  type SchoolSummaryItem,
} from '../types/report';
import { TablePagination, useTablePagination } from './TablePagination';
import { type LogoLoadStatus, SchoolLogoImage } from './SchoolLogoImage';
import { normalizeLogoUrl } from '../utils/logoUrl';

interface IdentitasSekolahViewProps {
  data: IdentitasSekolah;
  canEdit: boolean;
  isAggregateView?: boolean;
  activeJenjang?: JenjangFilter;
  filteredSchools?: SchoolSummaryItem[];
  onSelectSchool?: (schoolId: string) => void;
  onOpenNewSchool?: () => void;
  onChange: (next: IdentitasSekolah) => void;
  onExportPdf: () => void;
}

export function IdentitasSekolahView({
  data,
  canEdit,
  isAggregateView = false,
  activeJenjang = 'ALL',
  filteredSchools = [],
  onSelectSchool,
  onOpenNewSchool,
  onChange,
  onExportPdf,
}: IdentitasSekolahViewProps) {
  const [schoolQuery, setSchoolQuery] = useState('');
  const [logoPemdaStatus, setLogoPemdaStatus] = useState<LogoLoadStatus>('empty');
  const [logoStatus, setLogoStatus] = useState<LogoLoadStatus>('empty');

  const matchingSchools = useMemo(() => {
    const q = schoolQuery.trim().toLowerCase();
    if (!q) return filteredSchools;
    return filteredSchools.filter(
      (s) =>
        s.namaSekolah.toLowerCase().includes(q) ||
        s.npsn.toLowerCase().includes(q) ||
        s.schoolId.toLowerCase().includes(q) ||
        s.jenjang.toLowerCase().includes(q)
    );
  }, [filteredSchools, schoolQuery]);
  const pagination = useTablePagination(matchingSchools);

  const setField = <K extends keyof IdentitasSekolah>(key: K, value: IdentitasSekolah[K]) => {
    if (!canEdit) return;
    onChange({ ...data, [key]: value });
  };

  const inputClass =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50 disabled:text-slate-600';

  if (isAggregateView) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Bagian B · Rekap Identitas Satuan Pendidikan ·{' '}
              {activeJenjang === 'ALL' ? 'Semua Jenjang' : `Jenjang ${activeJenjang}`}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
              Daftar Identitas Sekolah ({filteredSchools.length})
            </h1>
          </div>
          {onOpenNewSchool && (
            <button
              type="button"
              onClick={onOpenNewSchool}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Sekolah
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
            placeholder="Cari nama sekolah, NPSN, atau ID..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {matchingSchools.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Belum ada satuan pendidikan yang sesuai filter jenjang ini.
              </p>
              {onOpenNewSchool && (
                <button
                  type="button"
                  onClick={onOpenNewSchool}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Sekolah &amp; Isi Identitas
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
                      <th className="py-2.5 px-4 font-semibold">Nama Satuan Pendidikan</th>
                      <th className="py-2.5 px-4 font-semibold">Jenjang</th>
                      <th className="py-2.5 px-4 font-semibold">NPSN / ID Sekolah</th>
                      <th className="py-2.5 px-4 font-semibold">Status Input</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Siswa</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Guru / Tendik</th>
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
                        <td className="py-3 px-4 font-mono">
                          <div className="text-slate-800">{s.npsn || '-'}</div>
                          <div className="text-[11px] text-slate-500">{s.schoolId}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-semibold ${
                              s.hasDataForPeriode ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {s.hasDataForPeriode ? 'Sudah Input' : 'Belum Input'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {s.totalSiswa.toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {s.totalGuru} / {s.totalTendik}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {onSelectSchool && (
                            <button
                              type="button"
                              onClick={() => onSelectSchool(s.schoolId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Buka Identitas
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
          <p className="text-xs font-medium text-slate-500">Bagian B · Profil Satuan Pendidikan</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Identitas Sekolah
          </h1>
        </div>
        <button
          type="button"
          onClick={onExportPdf}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileDown className="w-3.5 h-3.5" />
          Ekspor PDF Bagian B
        </button>
      </div>

      {!canEdit && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            Mode baca saja. Peran akun Anda tidak memiliki hak ubah pada bagian Identitas Sekolah.
          </span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {/* Identitas Dasar */}
        <section className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">01. Data Pokok Satuan Pendidikan</h2>
            {data.schoolId && (
              <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                ID Sekolah: {data.schoolId}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">NPSN</label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.npsn}
                onChange={(e) => setField('npsn', e.target.value)}
                placeholder="8 digit NPSN"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Jenjang Pendidikan
              </label>
              <select
                disabled={!canEdit}
                value={data.jenjang || 'SD'}
                onChange={(e) => setField('jenjang', e.target.value as JenjangSekolah)}
                className={inputClass}
              >
                {JENJANG_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nama Sekolah
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.namaSekolah}
                onChange={(e) => setField('namaSekolah', e.target.value)}
                placeholder="Contoh: SD Negeri Inpres 01 Abepura"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Status Sekolah
              </label>
              <select
                disabled={!canEdit}
                value={data.statusSekolah}
                onChange={(e) =>
                  setField('statusSekolah', e.target.value as 'Negeri' | 'Swasta')
                }
                className={inputClass}
              >
                <option value="Negeri">Negeri</option>
                <option value="Swasta">Swasta</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Akreditasi
              </label>
              <select
                disabled={!canEdit}
                value={data.akreditasi}
                onChange={(e) =>
                  setField('akreditasi', e.target.value as IdentitasSekolah['akreditasi'])
                }
                className={inputClass}
              >
                <option value="A">A (Unggul)</option>
                <option value="B">B (Baik)</option>
                <option value="C">C (Cukup)</option>
                <option value="Belum Terakreditasi">Belum Terakreditasi</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-800">
                Logo Kop Dokumen (Tampil Seimbang Kiri &amp; Kanan pada Semua Cetakan PDF)
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Mendukung tautan gambar langsung (PNG, JPG, WebP, SVG) maupun tautan berbagi Google Drive (pastikan akses file dibuka untuk umum).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Kiri: Logo Pemda */}
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2">
                <label
                  htmlFor="input-logo-pemda-url"
                  className="block text-xs font-medium text-slate-700"
                >
                  Link Logo Pemda / Dinas <span className="text-slate-500 font-normal">(Posisi Kiri)</span>
                </label>
                <div className="flex items-center gap-3">
                  <div
                    data-testid="identitas-logo-pemda-preview-box"
                    className="w-14 h-14 rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0 p-1.5"
                  >
                    {normalizeLogoUrl(data.logoPemdaUrl) && logoPemdaStatus !== 'error' ? (
                      <SchoolLogoImage
                        logoUrl={data.logoPemdaUrl}
                        alt="Logo Pemda / Dinas"
                        className="w-full h-full object-contain"
                        testId="identitas-logo-pemda-preview-img"
                        onStatusChange={setLogoPemdaStatus}
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        id="input-logo-pemda-url"
                        data-testid="input-logo-pemda-url"
                        type="text"
                        disabled={!canEdit}
                        value={data.logoPemdaUrl || ''}
                        onChange={(e) => setField('logoPemdaUrl', e.target.value)}
                        placeholder="https://.../logo-pemda.png atau link Google Drive"
                        className={`${inputClass} font-mono text-xs`}
                      />
                      {canEdit && data.logoPemdaUrl && (
                        <button
                          type="button"
                          onClick={() => setField('logoPemdaUrl', '')}
                          title="Hapus tautan logo Pemda"
                          className="p-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 bg-white border border-slate-300 rounded-lg transition-colors shrink-0 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {Boolean(data.logoPemdaUrl?.trim()) && !normalizeLogoUrl(data.logoPemdaUrl) && (
                      <p className="text-[11px] font-medium text-amber-700">
                        Format tautan belum valid. Gunakan alamat https:// atau link Google Drive.
                      </p>
                    )}
                    {Boolean(normalizeLogoUrl(data.logoPemdaUrl)) && logoPemdaStatus === 'error' && (
                      <p className="text-[11px] font-medium text-rose-700">
                        Logo Pemda gagal dimuat. Periksa kembali URL atau izin akses publik berkas.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Kanan: Logo Sekolah */}
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2">
                <label
                  htmlFor="input-logo-url"
                  className="block text-xs font-medium text-slate-700"
                >
                  Link Logo Sekolah <span className="text-slate-500 font-normal">(Posisi Kanan)</span>
                </label>
                <div className="flex items-center gap-3">
                  <div
                    data-testid="identitas-logo-preview-box"
                    className="w-14 h-14 rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0 p-1.5"
                  >
                    {normalizeLogoUrl(data.logoUrl) && logoStatus !== 'error' ? (
                      <SchoolLogoImage
                        logoUrl={data.logoUrl}
                        alt={`Logo ${data.namaSekolah || 'Sekolah'}`}
                        className="w-full h-full object-contain"
                        testId="identitas-logo-preview-img"
                        onStatusChange={setLogoStatus}
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        id="input-logo-url"
                        data-testid="input-logo-url"
                        type="text"
                        disabled={!canEdit}
                        value={data.logoUrl || ''}
                        onChange={(e) => setField('logoUrl', e.target.value)}
                        placeholder="https://.../logo-sekolah.png atau link Google Drive"
                        className={`${inputClass} font-mono text-xs`}
                      />
                      {canEdit && data.logoUrl && (
                        <button
                          type="button"
                          onClick={() => setField('logoUrl', '')}
                          title="Hapus tautan logo sekolah"
                          className="p-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 bg-white border border-slate-300 rounded-lg transition-colors shrink-0 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {Boolean(data.logoUrl?.trim()) && !normalizeLogoUrl(data.logoUrl) && (
                      <p className="text-[11px] font-medium text-amber-700">
                        Format tautan belum valid. Gunakan alamat https:// atau link Google Drive.
                      </p>
                    )}
                    {Boolean(normalizeLogoUrl(data.logoUrl)) && logoStatus === 'error' && (
                      <p className="text-[11px] font-medium text-rose-700">
                        Logo sekolah gagal dimuat. Periksa kembali URL atau izin akses publik berkas.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Kepala Sekolah & Operator Sekolah */}
        <section className="p-6 space-y-4 bg-blue-50/30">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              02. Kepala Sekolah &amp; Operator Sekolah
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Nama Kepala Sekolah, NIP, dan Operator Sekolah otomatis terisi ke Surat Pengantar serta kolom tanda tangan pada seluruh dokumen PDF yang diunduh.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.namaKepalaSekolah || ''}
                onChange={(e) => setField('namaKepalaSekolah', e.target.value)}
                placeholder="Nama lengkap & gelar Kepala Sekolah"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                NIP Kepala Sekolah
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.nipKepalaSekolah || ''}
                onChange={(e) => setField('nipKepalaSekolah', e.target.value)}
                placeholder="18 digit NIP Kepala Sekolah"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nama Operator Sekolah (OPS)
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.namaOperator || ''}
                onChange={(e) => setField('namaOperator', e.target.value)}
                placeholder="Otomatis dari akun Operator terdaftar"
                className={inputClass}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Terisi otomatis dari nama akun Operator Sekolah yang terdaftar; dapat disesuaikan jika perlu.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                NIP / NUPTK Operator Sekolah
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.nipOperator || ''}
                onChange={(e) => setField('nipOperator', e.target.value)}
                placeholder="NIP atau NUPTK Operator (opsional)"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>
        </section>

        {/* Alamat Sekolah */}
        <section className="p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">03. Alamat Sekolah</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Jalan / Nomor
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.alamatJalan}
                onChange={(e) => setField('alamatJalan', e.target.value)}
                placeholder="Nama jalan, nomor gedung, RT/RW"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Desa / Kelurahan
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.desaKelurahan}
                onChange={(e) => setField('desaKelurahan', e.target.value)}
                placeholder="Nama desa / kelurahan / kampung"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Kecamatan / Distrik
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.kecamatan}
                onChange={(e) => setField('kecamatan', e.target.value)}
                placeholder="Nama kecamatan / distrik"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Kabupaten / Kota
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.kabupatenKota}
                onChange={(e) => setField('kabupatenKota', e.target.value)}
                placeholder="Nama kabupaten / kota"
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Provinsi
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={data.provinsi}
                  onChange={(e) => setField('provinsi', e.target.value)}
                  placeholder="Nama provinsi"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Kode Pos
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={data.kodePos}
                  onChange={(e) => setField('kodePos', e.target.value)}
                  placeholder="5 digit"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Conditional Yayasan Section when Status = Swasta */}
        {data.statusSekolah === 'Swasta' && (
          <section className="p-6 space-y-4 bg-slate-50/70">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                04. Data Yayasan Penyelenggara (Khusus Sekolah Swasta)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ditampilkan otomatis karena status satuan pendidikan adalah Swasta.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nama Yayasan
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={data.namaYayasan}
                  onChange={(e) => setField('namaYayasan', e.target.value)}
                  placeholder="Contoh: Yayasan Pendidikan Kristen (YPK)"
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Alamat Yayasan — Jalan
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={data.yayasanJalan}
                  onChange={(e) => setField('yayasanJalan', e.target.value)}
                  placeholder="Nama jalan sekretariat yayasan"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Desa / Kelurahan Yayasan
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={data.yayasanDesaKelurahan}
                  onChange={(e) => setField('yayasanDesaKelurahan', e.target.value)}
                  placeholder="Desa / kelurahan yayasan"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kecamatan Yayasan
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={data.yayasanKecamatan}
                    onChange={(e) => setField('yayasanKecamatan', e.target.value)}
                    placeholder="Kecamatan"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kode Pos Yayasan
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={data.yayasanKodePos}
                    onChange={(e) => setField('yayasanKodePos', e.target.value)}
                    placeholder="5 digit"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Perizinan & Legalitas Tanah */}
        <section className="p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">
            {data.statusSekolah === 'Swasta' ? '05.' : '04.'} Legalitas Perizinan &amp; Kepemilikan Tanah
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nomor Izin Operasional
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.nmrIjinOperasional}
                onChange={(e) => setField('nmrIjinOperasional', e.target.value)}
                placeholder="Nomor SK Izin Operasional"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nomor Izin Pendirian
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.nmrIjinPendirian}
                onChange={(e) => setField('nmrIjinPendirian', e.target.value)}
                placeholder="Nomor SK Pendirian Sekolah"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Luas Tanah Sekolah (m²)
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.luasTanahSekolah}
                onChange={(e) => setField('luasTanahSekolah', e.target.value)}
                placeholder="Contoh: 2500"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nomor Sertifikat Tanah
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={data.nomorSertifikat}
                onChange={(e) => setField('nomorSertifikat', e.target.value)}
                placeholder="Nomor SHM / SHP / Sertifikat Hak Pakai"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Kepemilikan Sertifikat
              </label>
              <select
                disabled={!canEdit}
                value={data.kepemilikanSertifikat}
                onChange={(e) => setField('kepemilikanSertifikat', e.target.value)}
                className={inputClass}
              >
                <option value="Milik Pemerintah / Negara">Milik Pemerintah / Negara</option>
                <option value="Milik Yayasan">Milik Yayasan</option>
                <option value="Milik Sendiri">Milik Sendiri</option>
                <option value="Hibah / Hak Ulayat">Hibah / Hak Ulayat</option>
                <option value="Sewa / Pinjam Pakai">Sewa / Pinjam Pakai</option>
              </select>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
