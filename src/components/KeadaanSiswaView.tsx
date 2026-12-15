import { useState } from 'react';
import { Plus, Trash2, FileDown, Lock, Layers } from 'lucide-react';
import {
  type SiswaAgamaRow,
  type SiswaDoMengulangRow,
  type SiswaOapRow,
  type SiswaTingkatRow,
  calcSiswaTingkatTotals,
} from '../types/report';
import { TablePagination, useTablePagination } from './TablePagination';

interface KeadaanSiswaViewProps {
  siswaTingkat: SiswaTingkatRow[];
  siswaAgama: SiswaAgamaRow[];
  siswaOap: SiswaOapRow[];
  siswaDoMengulang: SiswaDoMengulangRow[];
  canEdit: boolean;
  onChangeTingkat: (rows: SiswaTingkatRow[]) => void;
  onChangeAgama: (rows: SiswaAgamaRow[]) => void;
  onChangeOap: (rows: SiswaOapRow[]) => void;
  onChangeDoMengulang: (rows: SiswaDoMengulangRow[]) => void;
  onExportPdf: () => void;
}

type SiswaTab = 'tingkat' | 'agama' | 'oap' | 'do';

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

const parseNonNeg = (val: string) => {
  const n = parseInt(val, 10);
  return Number.isNaN(n) || n < 0 ? 0 : n;
};

export function KeadaanSiswaView({
  siswaTingkat,
  siswaAgama,
  siswaOap,
  siswaDoMengulang,
  canEdit,
  onChangeTingkat,
  onChangeAgama,
  onChangeOap,
  onChangeDoMengulang,
  onExportPdf,
}: KeadaanSiswaViewProps) {
  const [activeTab, setActiveTab] = useState<SiswaTab>('tingkat');

  const tingkatPagination = useTablePagination(siswaTingkat);
  const agamaPagination = useTablePagination(siswaAgama);
  const oapPagination = useTablePagination(siswaOap);
  const doPagination = useTablePagination(siswaDoMengulang);

  const numInputClass =
    'w-14 px-1.5 py-1 text-right text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50 disabled:text-slate-600';

  const textInputClass =
    'w-28 px-2 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50 disabled:text-slate-600';

  const applyClassTemplate = (kelasList: string[]) => {
    if (!canEdit) return;
    onChangeTingkat(
      kelasList.map((kelas) => ({
        id: makeId('st'),
        kelas,
        jumlahRombel: 1,
        awalL: 0,
        awalP: 0,
        masukL: 0,
        masukP: 0,
        keluarL: 0,
        keluarP: 0,
      }))
    );
    onChangeAgama(
      kelasList.map((kelas) => ({
        id: makeId('sa'),
        kelas,
        islamL: 0, islamP: 0,
        protestanL: 0, protestanP: 0,
        katolikL: 0, katolikP: 0,
        hinduL: 0, hinduP: 0,
        budhaL: 0, budhaP: 0,
      }))
    );
    onChangeOap(
      kelasList.map((kelas) => ({
        id: makeId('oap'),
        kelas,
        lakiLaki: 0,
        perempuan: 0,
      }))
    );
    onChangeDoMengulang(
      kelasList.map((kelas) => ({
        id: makeId('do'),
        kelas,
        doL: 0, doP: 0,
        mengulangL: 0, mengulangP: 0,
      }))
    );
  };

  // Totals for C1
  const c1Totals = siswaTingkat.reduce(
    (acc, r) => {
      const t = calcSiswaTingkatTotals(r);
      acc.rombel += r.jumlahRombel;
      acc.awalL += r.awalL; acc.awalP += r.awalP; acc.awalTotal += t.awalTotal;
      acc.masukL += r.masukL; acc.masukP += r.masukP; acc.masukTotal += t.masukTotal;
      acc.keluarL += r.keluarL; acc.keluarP += r.keluarP; acc.keluarTotal += t.keluarTotal;
      acc.akhirL += t.akhirL; acc.akhirP += t.akhirP; acc.akhirTotal += t.akhirTotal;
      return acc;
    },
    {
      rombel: 0,
      awalL: 0, awalP: 0, awalTotal: 0,
      masukL: 0, masukP: 0, masukTotal: 0,
      keluarL: 0, keluarP: 0, keluarTotal: 0,
      akhirL: 0, akhirP: 0, akhirTotal: 0,
    }
  );

  // Totals for C2
  const c2Totals = siswaAgama.reduce(
    (acc, r) => {
      acc.islamL += r.islamL; acc.islamP += r.islamP;
      acc.protestanL += r.protestanL; acc.protestanP += r.protestanP;
      acc.katolikL += r.katolikL; acc.katolikP += r.katolikP;
      acc.hinduL += r.hinduL; acc.hinduP += r.hinduP;
      acc.budhaL += r.budhaL; acc.budhaP += r.budhaP;
      return acc;
    },
    {
      islamL: 0, islamP: 0,
      protestanL: 0, protestanP: 0,
      katolikL: 0, katolikP: 0,
      hinduL: 0, hinduP: 0,
      budhaL: 0, budhaP: 0,
    }
  );

  // Totals for C3
  const c3Totals = siswaOap.reduce(
    (acc, r) => {
      acc.l += r.lakiLaki;
      acc.p += r.perempuan;
      return acc;
    },
    { l: 0, p: 0 }
  );

  // Totals for C4
  const c4Totals = siswaDoMengulang.reduce(
    (acc, r) => {
      acc.doL += r.doL; acc.doP += r.doP;
      acc.mL += r.mengulangL; acc.mP += r.mengulangP;
      return acc;
    },
    { doL: 0, doP: 0, mL: 0, mP: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Bagian C · Rekapitulasi Peserta Didik</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Keadaan Siswa
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Ekspor PDF Bagian C
          </button>
        </div>
      </div>

      {!canEdit && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>Mode baca saja. Peran Anda tidak memiliki hak ubah pada data Keadaan Siswa.</span>
        </div>
      )}

      {/* Segmented Sub-Tab Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'tingkat', label: 'Menurut Tingkat / Kelas' },
              { id: 'agama', label: 'Menurut Agama / Kelas' },
              { id: 'oap', label: 'Siswa OAP' },
              { id: 'do', label: 'Drop Out & Mengulang' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {canEdit && siswaTingkat.length === 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 inline-flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              Inisialisasi baris kelas kosong:
            </span>
            <button
              type="button"
              onClick={() => applyClassTemplate(['Kelas I', 'Kelas II', 'Kelas III', 'Kelas IV', 'Kelas V', 'Kelas VI'])}
              className="px-2.5 py-1.5 font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap cursor-pointer"
            >
              SD (I–VI)
            </button>
            <button
              type="button"
              onClick={() => applyClassTemplate(['Kelas VII', 'Kelas VIII', 'Kelas IX'])}
              className="px-2.5 py-1.5 font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap cursor-pointer"
            >
              SMP (VII–IX)
            </button>
            <button
              type="button"
              onClick={() => applyClassTemplate(['Kelas X', 'Kelas XI', 'Kelas XII'])}
              className="px-2.5 py-1.5 font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap cursor-pointer"
            >
              SMA/SMK (X–XII)
            </button>
          </div>
        )}
      </div>

      {/* C1: Menurut Tingkat / Kelas */}
      {activeTab === 'tingkat' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Keadaan Siswa Menurut Tingkat / Kelas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Kolom Jumlah dan Akhir Bulan (Awal + Masuk − Keluar) dihitung otomatis secara langsung.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const next = [
                    ...siswaTingkat,
                    {
                      id: makeId('st'),
                      kelas: `Kelas ${siswaTingkat.length + 1}`,
                      jumlahRombel: 1,
                      awalL: 0, awalP: 0,
                      masukL: 0, masukP: 0,
                      keluarL: 0, keluarP: 0,
                    },
                  ];
                  onChangeTingkat(next);
                  tingkatPagination.goToLastPageForCount(next.length);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Kelas
              </button>
            )}
          </div>

          {siswaTingkat.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">
                Belum ada baris kelas pada periode ini
              </p>
              <p className="text-xs text-slate-500">
                Gunakan tombol Tambah Kelas atau pilih jenjang SD / SMP / SMA di atas untuk memulai.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th rowSpan={2} className="py-2.5 px-3 text-left font-semibold border-r border-slate-200">Kelas</th>
                    <th rowSpan={2} className="py-2.5 px-2 text-center font-semibold border-r border-slate-200">Rombel</th>
                    <th colSpan={3} className="py-1.5 px-2 text-center font-semibold border-b border-r border-slate-200">Awal Bulan</th>
                    <th colSpan={3} className="py-1.5 px-2 text-center font-semibold border-b border-r border-slate-200">Masuk</th>
                    <th colSpan={3} className="py-1.5 px-2 text-center font-semibold border-b border-r border-slate-200">Keluar</th>
                    <th colSpan={3} className="py-1.5 px-2 text-center font-semibold border-b border-slate-200 bg-blue-50/60 text-blue-900">Akhir Bulan</th>
                    {canEdit && <th rowSpan={2} className="py-2 px-2 w-10" />}
                  </tr>
                  <tr className="text-[11px] text-slate-500">
                    <th className="py-1.5 px-2 text-center">L</th>
                    <th className="py-1.5 px-2 text-center">P</th>
                    <th className="py-1.5 px-2 text-center border-r border-slate-200 font-semibold text-slate-700">Jml</th>
                    <th className="py-1.5 px-2 text-center">L</th>
                    <th className="py-1.5 px-2 text-center">P</th>
                    <th className="py-1.5 px-2 text-center border-r border-slate-200 font-semibold text-slate-700">Jml</th>
                    <th className="py-1.5 px-2 text-center">L</th>
                    <th className="py-1.5 px-2 text-center">P</th>
                    <th className="py-1.5 px-2 text-center border-r border-slate-200 font-semibold text-slate-700">Jml</th>
                    <th className="py-1.5 px-2 text-center bg-blue-50/40">L</th>
                    <th className="py-1.5 px-2 text-center bg-blue-50/40">P</th>
                    <th className="py-1.5 px-2 text-center bg-blue-50/40 font-semibold text-blue-900">Jml</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tingkatPagination.items.map((row) => {
                    const t = calcSiswaTingkatTotals(row);
                    const update = (patch: Partial<SiswaTingkatRow>) =>
                      onChangeTingkat(
                        siswaTingkat.map((r) => (r.id === row.id ? { ...r, ...patch } : r))
                      );
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="py-2 px-3 border-r border-slate-100">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={row.kelas}
                            onChange={(e) => update({ kelas: e.target.value })}
                            className={textInputClass}
                          />
                        </td>
                        <td className="py-2 px-2 text-center border-r border-slate-100">
                          <input
                            type="number"
                            min={0}
                            disabled={!canEdit}
                            value={row.jumlahRombel}
                            onChange={(e) => update({ jumlahRombel: parseNonNeg(e.target.value) })}
                            className={numInputClass}
                          />
                        </td>
                        <td className="py-2 px-1.5 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.awalL} onChange={(e) => update({ awalL: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-1.5 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.awalP} onChange={(e) => update({ awalP: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-slate-800 border-r border-slate-100">{t.awalTotal}</td>
                        <td className="py-2 px-1.5 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.masukL} onChange={(e) => update({ masukL: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-1.5 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.masukP} onChange={(e) => update({ masukP: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700 border-r border-slate-100">{t.masukTotal}</td>
                        <td className="py-2 px-1.5 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.keluarL} onChange={(e) => update({ keluarL: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-1.5 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.keluarP} onChange={(e) => update({ keluarP: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-red-700 border-r border-slate-100">{t.keluarTotal}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums bg-blue-50/30 text-slate-800">{t.akhirL}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums bg-blue-50/30 text-slate-800">{t.akhirP}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums bg-blue-50/30 font-bold text-blue-900">{t.akhirTotal}</td>
                        {canEdit && (
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              aria-label={`Hapus ${row.kelas}`}
                              onClick={() => onChangeTingkat(siswaTingkat.filter((r) => r.id !== row.id))}
                              className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-100 border-t border-slate-300 font-bold text-slate-900 font-mono tabular-nums">
                  <tr>
                    <td className="py-2.5 px-3 font-sans border-r border-slate-200">JUMLAH TOTAL</td>
                    <td className="py-2.5 px-2 text-right border-r border-slate-200">{c1Totals.rombel}</td>
                    <td className="py-2.5 px-2 text-right">{c1Totals.awalL}</td>
                    <td className="py-2.5 px-2 text-right">{c1Totals.awalP}</td>
                    <td className="py-2.5 px-2 text-right border-r border-slate-200">{c1Totals.awalTotal}</td>
                    <td className="py-2.5 px-2 text-right">{c1Totals.masukL}</td>
                    <td className="py-2.5 px-2 text-right">{c1Totals.masukP}</td>
                    <td className="py-2.5 px-2 text-right border-r border-slate-200 text-emerald-700">{c1Totals.masukTotal}</td>
                    <td className="py-2.5 px-2 text-right">{c1Totals.keluarL}</td>
                    <td className="py-2.5 px-2 text-right">{c1Totals.keluarP}</td>
                    <td className="py-2.5 px-2 text-right border-r border-slate-200 text-red-700">{c1Totals.keluarTotal}</td>
                    <td className="py-2.5 px-2 text-right bg-blue-100/50">{c1Totals.akhirL}</td>
                    <td className="py-2.5 px-2 text-right bg-blue-100/50">{c1Totals.akhirP}</td>
                    <td className="py-2.5 px-2 text-right bg-blue-100/50 text-blue-900">{c1Totals.akhirTotal}</td>
                    {canEdit && <td />}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {siswaTingkat.length > 0 && (
            <TablePagination
              page={tingkatPagination.page}
              pageSize={tingkatPagination.pageSize}
              totalItems={tingkatPagination.totalItems}
              totalPages={tingkatPagination.totalPages}
              startItem={tingkatPagination.startItem}
              endItem={tingkatPagination.endItem}
              hasPrev={tingkatPagination.hasPrev}
              hasNext={tingkatPagination.hasNext}
              onPageChange={tingkatPagination.setPage}
              onPageSizeChange={tingkatPagination.setPageSize}
              itemLabel="kelas"
            />
          )}
        </div>
      )}

      {/* C2: Menurut Agama */}
      {activeTab === 'agama' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Keadaan Siswa Menurut Agama / Kelas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekapitulasi jumlah siswa Laki-laki dan Perempuan per agama untuk setiap kelas.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const next = [
                    ...siswaAgama,
                    {
                      id: makeId('sa'),
                      kelas: `Kelas ${siswaAgama.length + 1}`,
                      islamL: 0, islamP: 0,
                      protestanL: 0, protestanP: 0,
                      katolikL: 0, katolikP: 0,
                      hinduL: 0, hinduP: 0,
                      budhaL: 0, budhaP: 0,
                    },
                  ];
                  onChangeAgama(next);
                  agamaPagination.goToLastPageForCount(next.length);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Kelas
              </button>
            )}
          </div>

          {siswaAgama.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Belum ada baris kelas pada tabel agama. Klik &ldquo;Tambah Kelas&rdquo; untuk memulai.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th rowSpan={2} className="py-2.5 px-3 text-left font-semibold border-r border-slate-200">Kelas</th>
                    <th colSpan={3} className="py-1.5 px-2 text-center font-semibold border-b border-r border-slate-200">Islam</th>
                    <th colSpan={3} className="py-1.5 px-2 text-center font-semibold border-b border-r border-slate-200">Protestan</th>
                    <th colSpan={3} className="py-1.5 px-2 text-center font-semibold border-b border-r border-slate-200">Katolik</th>
                    <th colSpan={3} className="py-1.5 px-2 text-center font-semibold border-b border-r border-slate-200">Hindu</th>
                    <th colSpan={3} className="py-1.5 px-2 text-center font-semibold border-b border-slate-200">Buddha</th>
                    {canEdit && <th rowSpan={2} className="py-2 px-2 w-10" />}
                  </tr>
                  <tr className="text-[11px] text-slate-500">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <th key={`l-${i}`} className="py-1.5 px-1.5 text-center">L</th>
                    )).flatMap((_, i) => [
                      <th key={`al-${i}`} className="py-1.5 px-1.5 text-center">L</th>,
                      <th key={`ap-${i}`} className="py-1.5 px-1.5 text-center">P</th>,
                      <th key={`aj-${i}`} className={`py-1.5 px-1.5 text-center font-semibold text-slate-700 ${i < 4 ? 'border-r border-slate-200' : ''}`}>Jml</th>,
                    ])}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {agamaPagination.items.map((row) => {
                    const update = (patch: Partial<SiswaAgamaRow>) =>
                      onChangeAgama(siswaAgama.map((r) => (r.id === row.id ? { ...r, ...patch } : r)));
                    const groups: [keyof SiswaAgamaRow, keyof SiswaAgamaRow][] = [
                      ['islamL', 'islamP'],
                      ['protestanL', 'protestanP'],
                      ['katolikL', 'katolikP'],
                      ['hinduL', 'hinduP'],
                      ['budhaL', 'budhaP'],
                    ];
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="py-2 px-3 border-r border-slate-100">
                          <input type="text" disabled={!canEdit} value={row.kelas} onChange={(e) => update({ kelas: e.target.value })} className={textInputClass} />
                        </td>
                        {groups.map(([kL, kP], idx) => {
                          const vL = row[kL] as number;
                          const vP = row[kP] as number;
                          return [
                            <td key={kL} className="py-2 px-1 text-center">
                              <input type="number" min={0} disabled={!canEdit} value={vL} onChange={(e) => update({ [kL]: parseNonNeg(e.target.value) })} className={numInputClass} />
                            </td>,
                            <td key={kP} className="py-2 px-1 text-center">
                              <input type="number" min={0} disabled={!canEdit} value={vP} onChange={(e) => update({ [kP]: parseNonNeg(e.target.value) })} className={numInputClass} />
                            </td>,
                            <td key={`${kL}-sum`} className={`py-2 px-2 text-right font-mono tabular-nums font-semibold text-slate-800 ${idx < 4 ? 'border-r border-slate-100' : ''}`}>
                              {vL + vP}
                            </td>,
                          ];
                        })}
                        {canEdit && (
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              aria-label={`Hapus ${row.kelas}`}
                              onClick={() => onChangeAgama(siswaAgama.filter((r) => r.id !== row.id))}
                              className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-100 border-t border-slate-300 font-bold text-slate-900 font-mono tabular-nums">
                  <tr>
                    <td className="py-2.5 px-3 font-sans border-r border-slate-200">JUMLAH TOTAL</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.islamL}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.islamP}</td>
                    <td className="py-2.5 px-2 text-right border-r border-slate-200">{c2Totals.islamL + c2Totals.islamP}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.protestanL}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.protestanP}</td>
                    <td className="py-2.5 px-2 text-right border-r border-slate-200">{c2Totals.protestanL + c2Totals.protestanP}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.katolikL}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.katolikP}</td>
                    <td className="py-2.5 px-2 text-right border-r border-slate-200">{c2Totals.katolikL + c2Totals.katolikP}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.hinduL}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.hinduP}</td>
                    <td className="py-2.5 px-2 text-right border-r border-slate-200">{c2Totals.hinduL + c2Totals.hinduP}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.budhaL}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.budhaP}</td>
                    <td className="py-2.5 px-2 text-right">{c2Totals.budhaL + c2Totals.budhaP}</td>
                    {canEdit && <td />}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {siswaAgama.length > 0 && (
            <TablePagination
              page={agamaPagination.page}
              pageSize={agamaPagination.pageSize}
              totalItems={agamaPagination.totalItems}
              totalPages={agamaPagination.totalPages}
              startItem={agamaPagination.startItem}
              endItem={agamaPagination.endItem}
              hasPrev={agamaPagination.hasPrev}
              hasNext={agamaPagination.hasNext}
              onPageChange={agamaPagination.setPage}
              onPageSizeChange={agamaPagination.setPageSize}
              itemLabel="kelas"
            />
          )}
        </div>
      )}

      {/* C3: Siswa OAP */}
      {activeTab === 'oap' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Siswa Orang Asli Papua (OAP)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Jumlah siswa OAP menurut kelas dan jenis kelamin (Laki-laki, Perempuan, Jumlah).
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const next = [
                    ...siswaOap,
                    { id: makeId('oap'), kelas: `Kelas ${siswaOap.length + 1}`, lakiLaki: 0, perempuan: 0 },
                  ];
                  onChangeOap(next);
                  oapPagination.goToLastPageForCount(next.length);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Kelas
              </button>
            )}
          </div>

          {siswaOap.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Belum ada data siswa OAP untuk periode ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full max-w-2xl text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 text-left font-semibold">Kelas</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Laki-laki (L)</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Perempuan (P)</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Jumlah</th>
                    {canEdit && <th className="py-2.5 px-3 w-12" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {oapPagination.items.map((row) => {
                    const update = (patch: Partial<SiswaOapRow>) =>
                      onChangeOap(siswaOap.map((r) => (r.id === row.id ? { ...r, ...patch } : r)));
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="py-2 px-4">
                          <input type="text" disabled={!canEdit} value={row.kelas} onChange={(e) => update({ kelas: e.target.value })} className={textInputClass} />
                        </td>
                        <td className="py-2 px-4 text-right">
                          <input type="number" min={0} disabled={!canEdit} value={row.lakiLaki} onChange={(e) => update({ lakiLaki: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-4 text-right">
                          <input type="number" min={0} disabled={!canEdit} value={row.perempuan} onChange={(e) => update({ perempuan: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                          {row.lakiLaki + row.perempuan}
                        </td>
                        {canEdit && (
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              aria-label={`Hapus ${row.kelas}`}
                              onClick={() => onChangeOap(siswaOap.filter((r) => r.id !== row.id))}
                              className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-100 border-t border-slate-300 font-bold text-slate-900 font-mono tabular-nums">
                  <tr>
                    <td className="py-2.5 px-4 font-sans">JUMLAH TOTAL</td>
                    <td className="py-2.5 px-4 text-right">{c3Totals.l}</td>
                    <td className="py-2.5 px-4 text-right">{c3Totals.p}</td>
                    <td className="py-2.5 px-4 text-right text-blue-900">{c3Totals.l + c3Totals.p}</td>
                    {canEdit && <td />}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {siswaOap.length > 0 && (
            <TablePagination
              page={oapPagination.page}
              pageSize={oapPagination.pageSize}
              totalItems={oapPagination.totalItems}
              totalPages={oapPagination.totalPages}
              startItem={oapPagination.startItem}
              endItem={oapPagination.endItem}
              hasPrev={oapPagination.hasPrev}
              hasNext={oapPagination.hasNext}
              onPageChange={oapPagination.setPage}
              onPageSizeChange={oapPagination.setPageSize}
              itemLabel="kelas"
            />
          )}
        </div>
      )}

      {/* C4: Drop Out & Mengulang */}
      {activeTab === 'do' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Siswa Drop Out (DO) dan Mengulang
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekapitulasi siswa putus sekolah (DO) dan siswa mengulang per kelas.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const next = [
                    ...siswaDoMengulang,
                    {
                      id: makeId('do'),
                      kelas: `Kelas ${siswaDoMengulang.length + 1}`,
                      doL: 0, doP: 0,
                      mengulangL: 0, mengulangP: 0,
                    },
                  ];
                  onChangeDoMengulang(next);
                  doPagination.goToLastPageForCount(next.length);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Kelas
              </button>
            )}
          </div>

          {siswaDoMengulang.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Belum ada data siswa Drop Out &amp; Mengulang untuk periode ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full max-w-3xl text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th rowSpan={2} className="py-2.5 px-4 text-left font-semibold border-r border-slate-200">Kelas</th>
                    <th colSpan={3} className="py-1.5 px-3 text-center font-semibold border-b border-r border-slate-200">Drop Out (DO)</th>
                    <th colSpan={3} className="py-1.5 px-3 text-center font-semibold border-b border-slate-200">Mengulang</th>
                    {canEdit && <th rowSpan={2} className="py-2 px-3 w-12" />}
                  </tr>
                  <tr className="text-[11px] text-slate-500">
                    <th className="py-1.5 px-2 text-center">L</th>
                    <th className="py-1.5 px-2 text-center">P</th>
                    <th className="py-1.5 px-2 text-center border-r border-slate-200 font-semibold text-slate-700">Jml</th>
                    <th className="py-1.5 px-2 text-center">L</th>
                    <th className="py-1.5 px-2 text-center">P</th>
                    <th className="py-1.5 px-2 text-center font-semibold text-slate-700">Jml</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doPagination.items.map((row) => {
                    const update = (patch: Partial<SiswaDoMengulangRow>) =>
                      onChangeDoMengulang(
                        siswaDoMengulang.map((r) => (r.id === row.id ? { ...r, ...patch } : r))
                      );
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="py-2 px-4 border-r border-slate-100">
                          <input type="text" disabled={!canEdit} value={row.kelas} onChange={(e) => update({ kelas: e.target.value })} className={textInputClass} />
                        </td>
                        <td className="py-2 px-2 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.doL} onChange={(e) => update({ doL: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-2 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.doP} onChange={(e) => update({ doP: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-red-700 border-r border-slate-100">
                          {row.doL + row.doP}
                        </td>
                        <td className="py-2 px-2 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.mengulangL} onChange={(e) => update({ mengulangL: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-2 text-center">
                          <input type="number" min={0} disabled={!canEdit} value={row.mengulangP} onChange={(e) => update({ mengulangP: parseNonNeg(e.target.value) })} className={numInputClass} />
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-amber-700">
                          {row.mengulangL + row.mengulangP}
                        </td>
                        {canEdit && (
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              aria-label={`Hapus ${row.kelas}`}
                              onClick={() => onChangeDoMengulang(siswaDoMengulang.filter((r) => r.id !== row.id))}
                              className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-100 border-t border-slate-300 font-bold text-slate-900 font-mono tabular-nums">
                  <tr>
                    <td className="py-2.5 px-4 font-sans border-r border-slate-200">JUMLAH TOTAL</td>
                    <td className="py-2.5 px-2 text-right">{c4Totals.doL}</td>
                    <td className="py-2.5 px-2 text-right">{c4Totals.doP}</td>
                    <td className="py-2.5 px-3 text-right border-r border-slate-200 text-red-700">{c4Totals.doL + c4Totals.doP}</td>
                    <td className="py-2.5 px-2 text-right">{c4Totals.mL}</td>
                    <td className="py-2.5 px-2 text-right">{c4Totals.mP}</td>
                    <td className="py-2.5 px-3 text-right text-amber-700">{c4Totals.mL + c4Totals.mP}</td>
                    {canEdit && <td />}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {siswaDoMengulang.length > 0 && (
            <TablePagination
              page={doPagination.page}
              pageSize={doPagination.pageSize}
              totalItems={doPagination.totalItems}
              totalPages={doPagination.totalPages}
              startItem={doPagination.startItem}
              endItem={doPagination.endItem}
              hasPrev={doPagination.hasPrev}
              hasNext={doPagination.hasNext}
              onPageChange={doPagination.setPage}
              onPageSizeChange={doPagination.setPageSize}
              itemLabel="kelas"
            />
          )}
        </div>
      )}
    </div>
  );
}
