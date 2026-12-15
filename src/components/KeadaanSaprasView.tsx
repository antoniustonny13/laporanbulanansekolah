import { useState } from 'react';
import { Plus, Trash2, FileDown, Lock, Layers } from 'lucide-react';
import {
  type JenjangSekolah,
  type KondisiSapras,
  type SaprasRuanganRow,
  type SaprasSaranaRow,
} from '../types/report';
import {
  formatNumericInputValue,
  parseBlankFloat,
  parseBlankInt,
  toNum,
} from '../utils/numericInput';
import {
  createInitialSaprasRuangan,
  createInitialSaprasSarana,
} from '../utils/reportDefaults';
import { TablePagination, useTablePagination } from './TablePagination';

interface KeadaanSaprasViewProps {
  ruangan: SaprasRuanganRow[];
  sarana: SaprasSaranaRow[];
  jenjang?: JenjangSekolah;
  canEdit: boolean;
  isAggregateView?: boolean;
  onOpenDataEntry?: () => void;
  onChangeRuangan: (rows: SaprasRuanganRow[]) => void;
  onChangeSarana: (rows: SaprasSaranaRow[]) => void;
  onExportPdf: () => void;
}

const KONDISI_OPTIONS: KondisiSapras[] = [
  'Baik',
  'Rusak Ringan',
  'Rusak Sedang',
  'Rusak Berat',
];

const KONDISI_TEXT_COLOR: Record<KondisiSapras, string> = {
  Baik: 'text-emerald-700 font-semibold',
  'Rusak Ringan': 'text-blue-700 font-semibold',
  'Rusak Sedang': 'text-amber-700 font-semibold',
  'Rusak Berat': 'text-red-700 font-semibold',
};

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

function computeLuas(panjang: number | null, lebar: number | null): number | null {
  if (panjang === null || lebar === null) return null;
  return Number((panjang * lebar).toFixed(2));
}

export function KeadaanSaprasView({
  ruangan,
  sarana,
  jenjang,
  canEdit,
  isAggregateView = false,
  onOpenDataEntry,
  onChangeRuangan,
  onChangeSarana,
  onExportPdf,
}: KeadaanSaprasViewProps) {
  const [subTab, setSubTab] = useState<'ruangan' | 'sarana'>('ruangan');
  const [kondisiFilter, setKondisiFilter] = useState<'all' | KondisiSapras>('all');

  const filteredRuangan =
    kondisiFilter === 'all' ? ruangan : ruangan.filter((r) => r.kondisi === kondisiFilter);
  const filteredSarana =
    kondisiFilter === 'all' ? sarana : sarana.filter((s) => s.kondisi === kondisiFilter);

  const ruanganPagination = useTablePagination(filteredRuangan);
  const saranaPagination = useTablePagination(filteredSarana);

  const totalLuas = filteredRuangan.reduce((s, r) => s + toNum(r.luas), 0);
  const totalUnitSarana = filteredSarana.reduce((s, r) => s + toNum(r.jumlah), 0);

  const handleAddRuangan = () => {
    if (!canEdit) return;
    const next: SaprasRuanganRow[] = [
      ...ruangan,
      {
        id: makeId('ruang'),
        namaRuangan: '',
        panjang: null,
        lebar: null,
        luas: null,
        kondisi: 'Baik',
        persentaseKerusakan: null,
      },
    ];
    onChangeRuangan(next);
    const nextFilteredCount =
      kondisiFilter === 'all' || kondisiFilter === 'Baik'
        ? filteredRuangan.length + 1
        : filteredRuangan.length;
    ruanganPagination.goToLastPageForCount(nextFilteredCount);
  };

  const handleAddSarana = () => {
    if (!canEdit) return;
    const next: SaprasSaranaRow[] = [
      ...sarana,
      {
        id: makeId('sarana'),
        jenisSarana: '',
        namaRuangan: ruangan[0]?.namaRuangan || '',
        jumlah: null,
        kondisi: 'Baik',
      },
    ];
    onChangeSarana(next);
    const nextFilteredCount =
      kondisiFilter === 'all' || kondisiFilter === 'Baik'
        ? filteredSarana.length + 1
        : filteredSarana.length;
    saranaPagination.goToLastPageForCount(nextFilteredCount);
  };

  const inputClass =
    'w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50 disabled:text-slate-600';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Bagian F · Sarana &amp; Prasarana · {ruangan.length} Ruangan · {sarana.length} Jenis Sarana
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Keadaan Sarpras
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Ekspor PDF Sarpras
          </button>
          {canEdit ? (
            <button
              type="button"
              data-testid="btn-tambah-sapras-header"
              onClick={subTab === 'ruangan' ? handleAddRuangan : handleAddSarana}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {subTab === 'ruangan' ? 'Tambah Ruangan' : 'Tambah Sarana'}
            </button>
          ) : isAggregateView && onOpenDataEntry ? (
            <button
              type="button"
              data-testid="btn-open-entry-sapras"
              onClick={onOpenDataEntry}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah / Buka Pengisian Sarpras
            </button>
          ) : null}
        </div>
      </div>

      {!canEdit && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              {isAggregateView
                ? 'Mode rekap gabungan lintas sekolah. Klik Buka Pengisian Data untuk memilih atau menambahkan sekolah lalu langsung input data Sarpras.'
                : 'Mode baca saja. Peran Anda tidak memiliki hak ubah pada data Sarpras.'}
            </span>
          </div>
          {isAggregateView && onOpenDataEntry && (
            <button
              type="button"
              onClick={onOpenDataEntry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              Buka Pengisian Data
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab('ruangan')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'ruangan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Prasarana / Ruangan ({ruangan.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sarana')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'sarana' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sarana / Peralatan ({sarana.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Filter Kondisi:</span>
          <select
            value={kondisiFilter}
            onChange={(e) => {
              setKondisiFilter(e.target.value as 'all' | KondisiSapras);
              ruanganPagination.setPage(1);
              saranaPagination.setPage(1);
            }}
            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Semua Kondisi</option>
            {KONDISI_OPTIONS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ruangan Table */}
      {subTab === 'ruangan' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Data Prasarana / Ruangan Sekolah
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Luas Ruangan (m²) dihitung otomatis saat Panjang dan Lebar diisi.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={handleAddRuangan}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Ruangan
              </button>
            )}
          </div>

          {filteredRuangan.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-xs text-slate-600">
                {ruangan.length === 0
                  ? 'Belum ada data ruangan prasarana untuk periode ini.'
                  : 'Belum ada data ruangan prasarana yang sesuai filter kondisi.'}
              </p>
              {canEdit && ruangan.length === 0 ? (
                <div className="space-y-3 pt-1">
                  <div>
                    <button
                      type="button"
                      onClick={handleAddRuangan}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Ruangan Baru
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="text-slate-500 inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5" />
                      Atau Pengisian Awal Ruangan:
                    </span>
                    {(
                      [
                        { id: 'SD', label: 'Template Ruangan SD' },
                        { id: 'SMP', label: 'Template Ruangan SMP' },
                        { id: 'SMA', label: 'Template Ruangan SMA' },
                        { id: 'SMK', label: 'Template Ruangan SMK' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeRuangan(createInitialSaprasRuangan(opt.id))}
                        className={`px-3 py-1.5 font-semibold rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                          jenjang === opt.id
                            ? 'text-white bg-blue-700 hover:bg-blue-800'
                            : 'text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : isAggregateView && ruangan.length === 0 && onOpenDataEntry ? (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={onOpenDataEntry}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah / Buka Pengisian Sarpras
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold w-10">No</th>
                    {isAggregateView && <th className="py-2.5 px-3 font-semibold min-w-[160px]">Sekolah / Jenjang</th>}
                    <th className="py-2.5 px-3 font-semibold">Nama Ruangan</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-24">Panjang (m)</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-24">Lebar (m)</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-24">Luas (m²)</th>
                    <th className="py-2.5 px-3 font-semibold w-40">Kondisi</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-32">% Kerusakan</th>
                    {canEdit && <th className="py-2.5 px-3 w-10" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ruanganPagination.items.map((r, idx) => {
                    const update = (patch: Partial<SaprasRuanganRow>) =>
                      onChangeRuangan(ruangan.map((item) => (item.id === r.id ? { ...item, ...patch } : item)));
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                          {ruanganPagination.startIndex + idx + 1}
                        </td>
                        {isAggregateView && (
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-800">{r._schoolName || '-'}</div>
                            {r._jenjang && (
                              <div className="text-[11px] font-mono text-blue-700">{r._jenjang}</div>
                            )}
                          </td>
                        )}
                        <td className="py-2.5 px-3 min-w-[200px]">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={r.namaRuangan}
                            placeholder="Contoh: Ruang Kelas I / Perpustakaan"
                            onChange={(e) => update({ namaRuangan: e.target.value })}
                            className={inputClass}
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            placeholder="-"
                            aria-label={`Panjang ${r.namaRuangan || idx + 1}`}
                            disabled={!canEdit}
                            value={formatNumericInputValue(r.panjang)}
                            onChange={(e) => {
                              const panjang = parseBlankFloat(e.target.value);
                              update({ panjang, luas: computeLuas(panjang, r.lebar) });
                            }}
                            className={`${inputClass} text-right font-mono tabular-nums`}
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            placeholder="-"
                            aria-label={`Lebar ${r.namaRuangan || idx + 1}`}
                            disabled={!canEdit}
                            value={formatNumericInputValue(r.lebar)}
                            onChange={(e) => {
                              const lebar = parseBlankFloat(e.target.value);
                              update({ lebar, luas: computeLuas(r.panjang, lebar) });
                            }}
                            className={`${inputClass} text-right font-mono tabular-nums`}
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {r.luas === null || r.luas === undefined ? '-' : r.luas.toLocaleString('id-ID')}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            disabled={!canEdit}
                            value={r.kondisi}
                            onChange={(e) => {
                              const kondisi = e.target.value as KondisiSapras;
                              const nextPct =
                                kondisi === 'Baik'
                                  ? null
                                  : kondisi === 'Rusak Ringan'
                                    ? Math.max(1, toNum(r.persentaseKerusakan) || 15)
                                    : kondisi === 'Rusak Sedang'
                                      ? Math.max(31, toNum(r.persentaseKerusakan) || 40)
                                      : Math.max(51, toNum(r.persentaseKerusakan) || 65);
                              update({
                                kondisi,
                                persentaseKerusakan: nextPct === null ? null : Math.min(100, nextPct),
                              });
                            }}
                            className={`${inputClass} ${KONDISI_TEXT_COLOR[r.kondisi]}`}
                          >
                            {KONDISI_OPTIONS.map((k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              placeholder="-"
                              aria-label={`Persentase kerusakan ${r.namaRuangan || idx + 1}`}
                              disabled={!canEdit}
                              value={formatNumericInputValue(r.persentaseKerusakan)}
                              onChange={(e) =>
                                update({
                                  persentaseKerusakan: parseBlankFloat(e.target.value, 100),
                                })
                              }
                              className={`${inputClass} w-20 text-right font-mono tabular-nums`}
                            />
                            <span className="text-slate-500 font-mono">%</span>
                          </div>
                        </td>
                        {canEdit && (
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              aria-label={`Hapus ${r.namaRuangan}`}
                              onClick={() => onChangeRuangan(ruangan.filter((item) => item.id !== r.id))}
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
                <tfoot className="bg-slate-100 border-t border-slate-300 font-bold text-slate-900">
                  <tr>
                    <td colSpan={isAggregateView ? 5 : 4} className="py-2.5 px-3">
                      TOTAL LUAS PRASARANA ({filteredRuangan.length} Ruangan)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {totalLuas.toLocaleString('id-ID')} m²
                    </td>
                    <td colSpan={canEdit ? 3 : 2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {filteredRuangan.length > 0 && (
            <TablePagination
              page={ruanganPagination.page}
              pageSize={ruanganPagination.pageSize}
              totalItems={ruanganPagination.totalItems}
              totalPages={ruanganPagination.totalPages}
              startItem={ruanganPagination.startItem}
              endItem={ruanganPagination.endItem}
              hasPrev={ruanganPagination.hasPrev}
              hasNext={ruanganPagination.hasNext}
              onPageChange={ruanganPagination.setPage}
              onPageSizeChange={ruanganPagination.setPageSize}
              itemLabel="ruangan"
            />
          )}
        </div>
      )}

      {/* Sarana Table */}
      {subTab === 'sarana' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Data Sarana / Peralatan Sekolah
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar jenis sarana, lokasi ruangan, jumlah unit, dan kondisi fisik.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={handleAddSarana}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Sarana
              </button>
            )}
          </div>

          {filteredSarana.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-xs text-slate-600">
                {sarana.length === 0
                  ? 'Belum ada data sarana peralatan untuk periode ini.'
                  : 'Belum ada data sarana peralatan yang sesuai filter kondisi.'}
              </p>
              {canEdit && sarana.length === 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAddSarana}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Sarana Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSarana(createInitialSaprasSarana())}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Pengisian Awal Sarana Standar
                  </button>
                </div>
              ) : isAggregateView && sarana.length === 0 && onOpenDataEntry ? (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={onOpenDataEntry}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah / Buka Pengisian Sarpras
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold w-10">No</th>
                    {isAggregateView && <th className="py-2.5 px-3 font-semibold min-w-[160px]">Sekolah / Jenjang</th>}
                    <th className="py-2.5 px-3 font-semibold">Jenis Sarana</th>
                    <th className="py-2.5 px-3 font-semibold">Nama Ruangan</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-28">Jumlah</th>
                    <th className="py-2.5 px-3 font-semibold w-44">Kondisi</th>
                    {canEdit && <th className="py-2.5 px-3 w-10" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {saranaPagination.items.map((s, idx) => {
                    const update = (patch: Partial<SaprasSaranaRow>) =>
                      onChangeSarana(sarana.map((item) => (item.id === s.id ? { ...item, ...patch } : item)));
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                          {saranaPagination.startIndex + idx + 1}
                        </td>
                        {isAggregateView && (
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-800">{s._schoolName || '-'}</div>
                            {s._jenjang && (
                              <div className="text-[11px] font-mono text-blue-700">{s._jenjang}</div>
                            )}
                          </td>
                        )}
                        <td className="py-2.5 px-3 min-w-[200px]">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={s.jenisSarana}
                            placeholder="Contoh: Meja Siswa / Papan Tulis / Komputer"
                            onChange={(e) => update({ jenisSarana: e.target.value })}
                            className={inputClass}
                          />
                        </td>
                        <td className="py-2.5 px-3 min-w-[180px]">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={s.namaRuangan}
                            placeholder="Lokasi ruangan"
                            onChange={(e) => update({ namaRuangan: e.target.value })}
                            className={inputClass}
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={0}
                            placeholder="-"
                            aria-label={`Jumlah ${s.jenisSarana || idx + 1}`}
                            disabled={!canEdit}
                            value={formatNumericInputValue(s.jumlah)}
                            onChange={(e) =>
                              update({ jumlah: parseBlankInt(e.target.value) })
                            }
                            className={`${inputClass} text-right font-mono tabular-nums`}
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            disabled={!canEdit}
                            value={s.kondisi}
                            onChange={(e) => update({ kondisi: e.target.value as KondisiSapras })}
                            className={`${inputClass} ${KONDISI_TEXT_COLOR[s.kondisi]}`}
                          >
                            {KONDISI_OPTIONS.map((k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </select>
                        </td>
                        {canEdit && (
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              aria-label={`Hapus ${s.jenisSarana}`}
                              onClick={() => onChangeSarana(sarana.filter((item) => item.id !== s.id))}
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
                <tfoot className="bg-slate-100 border-t border-slate-300 font-bold text-slate-900">
                  <tr>
                    <td colSpan={isAggregateView ? 4 : 3} className="py-2.5 px-3">
                      TOTAL UNIT SARANA ({filteredSarana.length} Jenis)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {totalUnitSarana.toLocaleString('id-ID')}
                    </td>
                    <td colSpan={canEdit ? 2 : 1} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {filteredSarana.length > 0 && (
            <TablePagination
              page={saranaPagination.page}
              pageSize={saranaPagination.pageSize}
              totalItems={saranaPagination.totalItems}
              totalPages={saranaPagination.totalPages}
              startItem={saranaPagination.startItem}
              endItem={saranaPagination.endItem}
              hasPrev={saranaPagination.hasPrev}
              hasNext={saranaPagination.hasNext}
              onPageChange={saranaPagination.setPage}
              onPageSizeChange={saranaPagination.setPageSize}
              itemLabel="sarana"
            />
          )}
        </div>
      )}
    </div>
  );
}
