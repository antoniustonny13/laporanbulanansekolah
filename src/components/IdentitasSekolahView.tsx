import { FileDown, Lock } from 'lucide-react';
import { type IdentitasSekolah } from '../types/report';

interface IdentitasSekolahViewProps {
  data: IdentitasSekolah;
  canEdit: boolean;
  onChange: (next: IdentitasSekolah) => void;
  onExportPdf: () => void;
}

export function IdentitasSekolahView({
  data,
  canEdit,
  onChange,
  onExportPdf,
}: IdentitasSekolahViewProps) {
  const setField = <K extends keyof IdentitasSekolah>(key: K, value: IdentitasSekolah[K]) => {
    if (!canEdit) return;
    onChange({ ...data, [key]: value });
  };

  const inputClass =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50 disabled:text-slate-600';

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
          <h2 className="text-sm font-bold text-slate-900">01. Data Pokok Satuan Pendidikan</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
        </section>

        {/* Alamat Sekolah */}
        <section className="p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">02. Alamat Sekolah</h2>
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
                03. Data Yayasan Penyelenggara (Khusus Sekolah Swasta)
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
            {data.statusSekolah === 'Swasta' ? '04.' : '03.'} Legalitas Perizinan &amp; Kepemilikan Tanah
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
