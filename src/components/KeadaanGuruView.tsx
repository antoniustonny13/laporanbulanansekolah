import { useState, useMemo } from 'react';
import { Plus, Search, Pencil, Trash2, FileDown, X, Lock, Layers } from 'lucide-react';
import { type GuruRow } from '../types/report';
import { createBlankGuruBatch, createBlankGuruRow } from '../utils/reportDefaults';
import { TablePagination, useTablePagination } from './TablePagination';

interface KeadaanGuruViewProps {
  rows: GuruRow[];
  canEdit: boolean;
  isAggregateView?: boolean;
  onOpenDataEntry?: () => void;
  onChange: (next: GuruRow[]) => void;
  onExportPdf: () => void;
}

function emptyGuru(): GuruRow {
  return {
    id: `guru-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    nama: '',
    tempatLahir: '',
    tanggalLahir: '',
    nip: '',
    jk: 'L',
    nik: '',
    nuptk: '',
    karpeg: '',
    pangkat: '',
    golongan: '',
    skCpns: '',
    tmtCpns: '',
    skPns: '',
    skPppk: '',
    tmtPnsPppk: '',
    sertifikasi: 'Belum',
    bidangSertifikasi: '',
    ijazahTerakhir: 'S1',
    prodi: '',
    tmtTugasSekolah: '',
  };
}

export function KeadaanGuruView({
  rows,
  canEdit,
  isAggregateView = false,
  onOpenDataEntry,
  onChange,
  onExportPdf,
}: KeadaanGuruViewProps) {
  const [query, setQuery] = useState('');
  const [sertifFilter, setSertifFilter] = useState<'all' | 'Sudah' | 'Belum'>('all');
  const [editing, setEditing] = useState<GuruRow | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [quickRows, setQuickRows] = useState<GuruRow[] | null>(null);

  const effectiveCanEdit = canEdit && !isAggregateView;

  const openQuickEntry = () => {
    setQuickRows(createBlankGuruBatch(5));
  };

  const handleSaveQuickRows = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRows) return;
    const valid = quickRows
      .filter((r) => r.nama.trim().length > 0)
      .map((r) => ({
        ...r,
        nama: r.nama.trim(),
        bidangSertifikasi: r.sertifikasi === 'Sudah' ? r.bidangSertifikasi.trim() : '',
      }));
    if (valid.length === 0) return;
    onChange([...rows, ...valid]);
    setQuickRows(null);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (sertifFilter !== 'all' && r.sertifikasi !== sertifFilter) return false;
      if (!q) return true;
      return (
        r.nama.toLowerCase().includes(q) ||
        r.nip.toLowerCase().includes(q) ||
        r.nuptk.toLowerCase().includes(q) ||
        r.bidangSertifikasi.toLowerCase().includes(q) ||
        (r._schoolName || '').toLowerCase().includes(q) ||
        (r._jenjang || '').toLowerCase().includes(q)
      );
    });
  }, [rows, query, sertifFilter]);

  const pagination = useTablePagination(filtered);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.nama.trim()) return;
    const cleaned: GuruRow = {
      ...editing,
      bidangSertifikasi: editing.sertifikasi === 'Sudah' ? editing.bidangSertifikasi : '',
    };
    if (isNew) {
      onChange([...rows, cleaned]);
    } else {
      onChange(rows.map((r) => (r.id === cleaned.id ? cleaned : r)));
    }
    setEditing(null);
  };

  const inputClass =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600';

  const sudahCount = rows.filter((r) => r.sertifikasi === 'Sudah').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Bagian D · Pendidik · {rows.length} Guru · Tersertifikasi: {sudahCount}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Keadaan Guru
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Ekspor PDF Bagian D
          </button>
          {effectiveCanEdit ? (
            <>
              <button
                type="button"
                onClick={openQuickEntry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                Pengisian Awal Cepat
              </button>
              <button
                type="button"
                data-testid="btn-tambah-guru"
                onClick={() => {
                  setIsNew(true);
                  setEditing(emptyGuru());
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Guru
              </button>
            </>
          ) : isAggregateView && onOpenDataEntry ? (
            <button
              type="button"
              data-testid="btn-open-entry-guru"
              onClick={onOpenDataEntry}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah / Buka Pengisian Guru
            </button>
          ) : null}
        </div>
      </div>

      {!effectiveCanEdit && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              {isAggregateView
                ? 'Mode Rekap Admin. Klik Buka Pengisian Data untuk memilih atau menambahkan sekolah lalu langsung input data guru.'
                : 'Mode baca saja. Peran Anda tidak memiliki hak ubah pada data Guru.'}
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

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              pagination.setPage(1);
            }}
            placeholder={
              isAggregateView
                ? 'Cari nama guru, sekolah, jenjang, atau NIP...'
                : 'Cari nama, NIP, NUPTK, atau bidang...'
            }
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              { id: 'all', label: `Semua (${rows.length})` },
              { id: 'Sudah', label: `Sudah Sertifikasi (${sudahCount})` },
              { id: 'Belum', label: `Belum (${rows.length - sudahCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setSertifFilter(f.id);
                pagination.setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sertifFilter === f.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              {rows.length === 0
                ? 'Belum ada data guru untuk periode ini'
                : 'Tidak ada data guru yang sesuai dengan pencarian'}
            </p>
            {effectiveCanEdit && rows.length === 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={openQuickEntry}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Pengisian Awal Cepat (Banyak Baris)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsNew(true);
                    setEditing(emptyGuru());
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Data Guru Lengkap
                </button>
              </div>
            ) : isAggregateView && rows.length === 0 && onOpenDataEntry ? (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onOpenDataEntry}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah / Buka Pengisian Guru
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">No</th>
                  {isAggregateView && (
                    <th className="py-2.5 px-3 font-semibold">Sekolah / Jenjang</th>
                  )}
                  <th className="py-2.5 px-3 font-semibold">Nama &amp; TTL</th>
                  <th className="py-2.5 px-3 font-semibold">JK</th>
                  <th className="py-2.5 px-3 font-semibold">NIP / NIK</th>
                  <th className="py-2.5 px-3 font-semibold">NUPTK / Karpeg</th>
                  <th className="py-2.5 px-3 font-semibold">Pangkat / Gol</th>
                  <th className="py-2.5 px-3 font-semibold">SK CPNS / PNS / PPPK</th>
                  <th className="py-2.5 px-3 font-semibold">Sertifikasi</th>
                  <th className="py-2.5 px-3 font-semibold">Ijazah / Prodi</th>
                  <th className="py-2.5 px-3 font-semibold">TMT Sekolah</th>
                  {effectiveCanEdit && <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagination.items.map((g, idx) => (
                  <tr key={g.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-500">
                      {pagination.startIndex + idx + 1}
                    </td>
                    {isAggregateView && (
                      <td className="py-3 px-3 min-w-[160px]">
                        <div className="font-semibold text-slate-900">
                          {g._schoolName || '-'}
                        </div>
                        <div className="text-[11px] font-mono text-blue-700 mt-0.5">
                          {g._jenjang || '-'} {g._npsn ? `· ${g._npsn}` : ''}
                        </div>
                      </td>
                    )}
                    <td className="py-3 px-3 min-w-[170px]">
                      <div className="font-semibold text-slate-900">{g.nama}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {g.tempatLahir || '-'}
                        {g.tanggalLahir ? `, ${g.tanggalLahir}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700">{g.jk}</td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                      <div className="text-slate-800">{g.nip || '-'}</div>
                      <div className="text-[11px] text-slate-500">NIK: {g.nik || '-'}</div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                      <div className="text-slate-800">{g.nuptk || '-'}</div>
                      <div className="text-[11px] text-slate-500">Karpeg: {g.karpeg || '-'}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="text-slate-800">{g.pangkat || '-'}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{g.golongan || '-'}</div>
                    </td>
                    <td className="py-3 px-3 min-w-[165px]">
                      <div className="text-[11px] text-slate-700">
                        CPNS: {g.skCpns || '-'} {g.tmtCpns ? `(${g.tmtCpns})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        PNS: {g.skPns || '-'} · PPPK: {g.skPppk || '-'}
                      </div>
                      {g.tmtPnsPppk && (
                        <div className="text-[11px] text-slate-500 font-mono">TMT: {g.tmtPnsPppk}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 min-w-[130px]">
                      <div
                        className={`font-semibold ${
                          g.sertifikasi === 'Sudah' ? 'text-emerald-700' : 'text-slate-600'
                        }`}
                      >
                        {g.sertifikasi}
                      </div>
                      {g.sertifikasi === 'Sudah' && (
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {g.bidangSertifikasi || '-'}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 min-w-[120px]">
                      <div className="font-medium text-slate-800">{g.ijazahTerakhir || '-'}</div>
                      <div className="text-[11px] text-slate-500">{g.prodi || '-'}</div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {g.tmtTugasSekolah || '-'}
                    </td>
                    {effectiveCanEdit && (
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Ubah ${g.nama}`}
                            onClick={() => {
                              setIsNew(false);
                              setEditing({ ...g });
                            }}
                            className="p-1.5 text-slate-500 hover:text-blue-700 rounded cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${g.nama}`}
                            onClick={() => onChange(rows.filter((r) => r.id !== g.id))}
                            className="p-1.5 text-slate-500 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > 0 && (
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
            itemLabel="guru"
          />
        )}
      </div>

      {/* Add/Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {isNew ? 'Tambah Data Guru' : 'Ubah Data Guru'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap *</label>
                <input required type="text" value={editing.nama} onChange={(e) => setEditing({ ...editing, nama: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Kelamin (JK)</label>
                <select value={editing.jk} onChange={(e) => setEditing({ ...editing, jk: e.target.value as 'L' | 'P' })} className={inputClass}>
                  <option value="L">Laki-laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tempat Lahir</label>
                <input type="text" value={editing.tempatLahir} onChange={(e) => setEditing({ ...editing, tempatLahir: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Lahir</label>
                <input type="date" value={editing.tanggalLahir} onChange={(e) => setEditing({ ...editing, tanggalLahir: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">NIP</label>
                <input type="text" value={editing.nip} onChange={(e) => setEditing({ ...editing, nip: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">NIK</label>
                <input type="text" value={editing.nik} onChange={(e) => setEditing({ ...editing, nik: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">NUPTK</label>
                <input type="text" value={editing.nuptk} onChange={(e) => setEditing({ ...editing, nuptk: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Karpeg</label>
                <input type="text" value={editing.karpeg} onChange={(e) => setEditing({ ...editing, karpeg: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pangkat</label>
                <input type="text" value={editing.pangkat} onChange={(e) => setEditing({ ...editing, pangkat: e.target.value })} placeholder="Contoh: Penata Muda" className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Golongan</label>
                <input type="text" value={editing.golongan} onChange={(e) => setEditing({ ...editing, golongan: e.target.value })} placeholder="Contoh: III/a atau IX" className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">SK CPNS</label>
                <input type="text" value={editing.skCpns} onChange={(e) => setEditing({ ...editing, skCpns: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">TMT CPNS</label>
                <input type="date" value={editing.tmtCpns} onChange={(e) => setEditing({ ...editing, tmtCpns: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">SK PNS</label>
                <input type="text" value={editing.skPns} onChange={(e) => setEditing({ ...editing, skPns: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">SK PPPK</label>
                <input type="text" value={editing.skPppk} onChange={(e) => setEditing({ ...editing, skPppk: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">TMT PNS / PPPK</label>
                <input type="date" value={editing.tmtPnsPppk} onChange={(e) => setEditing({ ...editing, tmtPnsPppk: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status Sertifikasi</label>
                <select
                  value={editing.sertifikasi}
                  onChange={(e) => setEditing({ ...editing, sertifikasi: e.target.value as 'Sudah' | 'Belum' })}
                  className={inputClass}
                >
                  <option value="Belum">Belum</option>
                  <option value="Sudah">Sudah</option>
                </select>
              </div>
              {editing.sertifikasi === 'Sudah' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Bidang Sertifikasi *
                  </label>
                  <input
                    required
                    type="text"
                    value={editing.bidangSertifikasi}
                    onChange={(e) => setEditing({ ...editing, bidangSertifikasi: e.target.value })}
                    placeholder="Contoh: Guru Kelas SD / Pendidikan Matematika"
                    className={inputClass}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ijazah Terakhir</label>
                <input type="text" value={editing.ijazahTerakhir} onChange={(e) => setEditing({ ...editing, ijazahTerakhir: e.target.value })} placeholder="S1 / S2 / D4" className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Program Studi (Prodi)</label>
                <input type="text" value={editing.prodi} onChange={(e) => setEditing({ ...editing, prodi: e.target.value })} placeholder="Contoh: PGSD" className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">TMT Bertugas Pertama di Sekolah</label>
                <input type="date" value={editing.tmtTugasSekolah} onChange={(e) => setEditing({ ...editing, tmtTugasSekolah: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Simpan Data Guru
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Multi-Row Initial Entry Modal */}
      {quickRows && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveQuickRows}
            className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pengisian Data Awal Guru (Input Cepat)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Isi beberapa data guru sekaligus. Baris yang nama lengkapnya dikosongkan tidak akan disimpan. Rincian SK/TMT dapat dilengkapi kemudian melalui tombol ubah.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickRows(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-auto flex-1">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-2 w-8">No</th>
                    <th className="py-2 px-2 min-w-[180px]">Nama Lengkap *</th>
                    <th className="py-2 px-2 w-20">JK</th>
                    <th className="py-2 px-2 min-w-[140px]">NIP</th>
                    <th className="py-2 px-2 min-w-[130px]">NUPTK</th>
                    <th className="py-2 px-2 w-24">Golongan</th>
                    <th className="py-2 px-2 w-28">Sertifikasi</th>
                    <th className="py-2 px-2 w-24">Ijazah</th>
                    <th className="py-2 px-2 min-w-[120px]">Prodi</th>
                    <th className="py-2 px-2 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quickRows.map((row, idx) => {
                    const patch = (next: Partial<GuruRow>) =>
                      setQuickRows((prev) =>
                        prev ? prev.map((r) => (r.id === row.id ? { ...r, ...next } : r)) : prev
                      );
                    return (
                      <tr key={row.id}>
                        <td className="py-2 px-2 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-1.5">
                          <input
                            type="text"
                            value={row.nama}
                            onChange={(e) => patch({ nama: e.target.value })}
                            placeholder={`Nama guru ${idx + 1}`}
                            className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </td>
                        <td className="py-2 px-1.5">
                          <select
                            value={row.jk}
                            onChange={(e) => patch({ jk: e.target.value as 'L' | 'P' })}
                            className="w-full px-1.5 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                          >
                            <option value="L">L</option>
                            <option value="P">P</option>
                          </select>
                        </td>
                        <td className="py-2 px-1.5">
                          <input
                            type="text"
                            value={row.nip}
                            onChange={(e) => patch({ nip: e.target.value })}
                            placeholder="NIP (opsional)"
                            className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </td>
                        <td className="py-2 px-1.5">
                          <input
                            type="text"
                            value={row.nuptk}
                            onChange={(e) => patch({ nuptk: e.target.value })}
                            placeholder="NUPTK"
                            className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </td>
                        <td className="py-2 px-1.5">
                          <input
                            type="text"
                            value={row.golongan}
                            onChange={(e) => patch({ golongan: e.target.value })}
                            placeholder="III/a"
                            className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </td>
                        <td className="py-2 px-1.5">
                          <select
                            value={row.sertifikasi}
                            onChange={(e) =>
                              patch({ sertifikasi: e.target.value as 'Sudah' | 'Belum' })
                            }
                            className="w-full px-1.5 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                          >
                            <option value="Belum">Belum</option>
                            <option value="Sudah">Sudah</option>
                          </select>
                        </td>
                        <td className="py-2 px-1.5">
                          <input
                            type="text"
                            value={row.ijazahTerakhir}
                            onChange={(e) => patch({ ijazahTerakhir: e.target.value })}
                            placeholder="S1"
                            className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </td>
                        <td className="py-2 px-1.5">
                          <input
                            type="text"
                            value={row.prodi}
                            onChange={(e) => patch({ prodi: e.target.value })}
                            placeholder="PGSD / Mapel"
                            className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </td>
                        <td className="py-2 px-1 text-center">
                          {quickRows.length > 1 && (
                            <button
                              type="button"
                              aria-label="Hapus baris"
                              onClick={() =>
                                setQuickRows((prev) =>
                                  prev ? prev.filter((r) => r.id !== row.id) : prev
                                )
                              }
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="mt-3">
                <button
                  type="button"
                  onClick={() =>
                    setQuickRows((prev) =>
                      prev ? [...prev, createBlankGuruRow(prev.length)] : prev
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Baris Kosong
                </button>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-600">
                Siap ditambahkan:{' '}
                <strong className="font-mono text-slate-900">
                  {quickRows.filter((r) => r.nama.trim().length > 0).length} guru
                </strong>
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setQuickRows(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={quickRows.every((r) => !r.nama.trim())}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  Tambahkan ke Daftar Guru
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
