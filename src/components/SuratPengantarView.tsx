import { FileDown, Lock } from 'lucide-react';
import {
  type MonthlyReportData,
  type SuratPengantar,
  calcSiswaTingkatTotals,
  formatPeriodeLabel,
} from '../types/report';

interface SuratPengantarViewProps {
  report: MonthlyReportData;
  canEdit: boolean;
  onChange: (next: SuratPengantar) => void;
  onExportPdf: () => void;
}

export function SuratPengantarView({
  report,
  canEdit,
  onChange,
  onExportPdf,
}: SuratPengantarViewProps) {
  const sp = report.suratPengantar;
  const id = report.identitas;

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

  const addressLine = [
    id.alamatJalan,
    id.desaKelurahan ? `Desa/Kel. ${id.desaKelurahan}` : '',
    id.kecamatan ? `Kec. ${id.kecamatan}` : '',
    id.kabupatenKota,
    id.kodePos ? `Kode Pos ${id.kodePos}` : '',
  ]
    .filter(Boolean)
    .join(', ');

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

          <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={sp.namaKepalaSekolah}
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
                value={sp.nipKepalaSekolah}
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
                value={sp.namaOperator}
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
                value={sp.nipOperator}
                onChange={(e) => setField('nipOperator', e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>
        </div>

        {/* Live Institutional Document Preview */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-8 text-slate-900 space-y-5">
          {/* Kop Surat */}
          <div className="text-center pb-3 border-b-2 border-slate-900 space-y-0.5">
            <h3 className="text-base font-bold uppercase tracking-wide">
              {id.namaSekolah || 'NAMA SATUAN PENDIDIKAN'}
            </h3>
            {addressLine && <p className="text-xs text-slate-600">{addressLine}</p>}
            <p className="text-[11px] text-slate-500 font-mono">
              NPSN: {id.npsn || '-'} · Status: {id.statusSekolah} · Akreditasi: {id.akreditasi}
            </p>
          </div>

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
                  {sp.namaKepalaSekolah || '(.......................................)'}
                </p>
                <p className="font-mono text-[11px] text-slate-600 mt-0.5">
                  NIP. {sp.nipKepalaSekolah || '-'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
