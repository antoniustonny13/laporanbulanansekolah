import { useState, useMemo } from 'react';
import {
  Plus,
  Trash2,
  ShieldCheck,
  Lock,
  X,
  KeyRound,
  Pencil,
  Search,
  AlertCircle,
  CheckCircle2,
  UploadCloud,
  RefreshCw,
} from 'lucide-react';
import {
  JENJANG_OPTIONS,
  type JenjangFilter,
  type JenjangSekolah,
  type OperatorAccount,
  type SchoolSummaryItem,
  type UserRole,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
} from '../types/report';
import {
  changeOwnPassword,
  createOperator,
  deleteOperator,
  resetOperatorPassword,
  syncOperatorsToSheet,
  updateOperator,
} from '../services/apiClient';
import { ConfirmDialog } from './ConfirmDialog';
import { TablePagination, useTablePagination } from './TablePagination';

interface ManajemenOperatorViewProps {
  operators: OperatorAccount[];
  schools?: SchoolSummaryItem[];
  currentUser: OperatorAccount;
  defaultNpsn: string;
  defaultSekolah: string;
  canManage: boolean;
  onRefreshOperators: () => Promise<void>;
}

const ROLES: UserRole[] = [
  'admin_dinas',
  'kepala_sekolah',
  'operator_sekolah',
  'operator_sarpras',
];

function formatDateTime(iso?: string): string {
  if (!iso) return 'Belum pernah';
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

export function ManajemenOperatorView({
  operators,
  schools = [],
  currentUser,
  defaultNpsn,
  defaultSekolah,
  canManage,
  onRefreshOperators,
}: ManajemenOperatorViewProps) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [jenjangFilter, setJenjangFilter] = useState<JenjangFilter>('ALL');
  const [busy, setBusy] = useState(false);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add modal
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    username: '',
    nama: '',
    email: '',
    peran: 'operator_sekolah' as UserRole,
    schoolId: '',
    jenjang: 'SD' as JenjangSekolah,
    npsn: defaultNpsn,
    namaSekolah: defaultSekolah,
    jabatan: 'Operator Sekolah',
    password: '',
    aktif: true,
  });

  // Edit modal
  const [editing, setEditing] = useState<OperatorAccount | null>(null);

  // Reset password modal (Admin -> other user)
  const [resetTarget, setResetTarget] = useState<OperatorAccount | null>(null);
  const [resetNewPass, setResetNewPass] = useState('');

  // Own password modal (Self)
  const [ownPassOpen, setOwnPassOpen] = useState(false);
  const [ownCurrentPass, setOwnCurrentPass] = useState('');
  const [ownNewPass, setOwnNewPass] = useState('');
  const [ownConfirmPass, setOwnConfirmPass] = useState('');

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<OperatorAccount | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return operators.filter((op) => {
      if (roleFilter !== 'all' && op.peran !== roleFilter) return false;
      if (jenjangFilter !== 'ALL' && op.jenjang !== jenjangFilter) return false;
      if (!q) return true;
      return (
        op.nama.toLowerCase().includes(q) ||
        op.username.toLowerCase().includes(q) ||
        op.email.toLowerCase().includes(q) ||
        op.npsn.toLowerCase().includes(q) ||
        (op.schoolId || '').toLowerCase().includes(q) ||
        (op.namaSekolah || '').toLowerCase().includes(q)
      );
    });
  }, [operators, query, roleFilter, jenjangFilter]);

  const pagination = useTablePagination(filtered);

  const notifySuccess = (msg: string) => {
    setError(null);
    setSuccess(msg);
    setTimeout(() => setSuccess((prev) => (prev === msg ? null : prev)), 4000);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createOperator({
        ...addForm,
        schoolId: addForm.peran === 'admin_dinas' ? undefined : addForm.schoolId || undefined,
        jenjang: addForm.peran === 'admin_dinas' ? undefined : addForm.jenjang,
      });
      await onRefreshOperators();
      setAddOpen(false);
      setAddForm({
        username: '',
        nama: '',
        email: '',
        peran: 'operator_sekolah',
        schoolId: '',
        jenjang: 'SD',
        npsn: defaultNpsn,
        namaSekolah: defaultSekolah,
        jabatan: 'Operator Sekolah',
        password: '',
        aktif: true,
      });
      notifySuccess(`Akun operator @${addForm.username.trim().toLowerCase()} berhasil ditambahkan.`);
    } catch (err: any) {
      setError(err?.message || 'Gagal menambah operator.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      await updateOperator(editing.id, {
        nama: editing.nama,
        email: editing.email,
        peran: editing.peran,
        schoolId: editing.peran === 'admin_dinas' ? undefined : editing.schoolId,
        jenjang: editing.peran === 'admin_dinas' ? undefined : editing.jenjang,
        npsn: editing.npsn,
        namaSekolah: editing.namaSekolah,
        jabatan: editing.jabatan,
        aktif: editing.aktif,
      });
      await onRefreshOperators();
      setEditing(null);
      notifySuccess(`Data operator @${editing.username} berhasil diperbarui.`);
    } catch (err: any) {
      setError(err?.message || 'Gagal memperbarui operator.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (op: OperatorAccount) => {
    setBusy(true);
    setError(null);
    try {
      await updateOperator(op.id, { aktif: !op.aktif });
      await onRefreshOperators();
      notifySuccess(`Status @${op.username} diubah menjadi ${!op.aktif ? 'Aktif' : 'Nonaktif'}.`);
    } catch (err: any) {
      setError(err?.message || 'Gagal mengubah status operator.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setBusy(true);
    setError(null);
    try {
      await resetOperatorPassword(resetTarget.id, resetNewPass);
      setResetTarget(null);
      setResetNewPass('');
      notifySuccess(`Kata sandi akun @${resetTarget.username} berhasil direset.`);
    } catch (err: any) {
      setError(err?.message || 'Gagal mereset kata sandi.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ownNewPass !== ownConfirmPass) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await changeOwnPassword(ownCurrentPass, ownNewPass);
      setOwnPassOpen(false);
      setOwnCurrentPass('');
      setOwnNewPass('');
      setOwnConfirmPass('');
      notifySuccess('Kata sandi akun Anda berhasil diperbarui.');
    } catch (err: any) {
      setError(err?.message || 'Gagal mengubah kata sandi.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await deleteOperator(deleteTarget.id);
      await onRefreshOperators();
      notifySuccess(`Akun operator @${deleteTarget.username} berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err: any) {
      setError(err?.message || 'Gagal menghapus akun operator.');
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncSheet = async () => {
    setSyncingSheet(true);
    setError(null);
    try {
      const res = await syncOperatorsToSheet();
      notifySuccess(
        res.message ||
          `Berhasil menyinkronkan ${res.syncedOperators} akun operator ke Google Sheet.`
      );
    } catch (err: any) {
      setError(err?.message || 'Gagal menyinkronkan akun operator ke Google Sheet.');
    } finally {
      setSyncingSheet(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Autentikasi Multi-User Operator Sekolah · {operators.length} Akun Terdaftar
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Manajemen Pengguna Operator
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setOwnPassOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Ubah Sandi Saya
          </button>
          {canManage && (
            <>
              <button
                type="button"
                disabled={syncingSheet || busy}
                onClick={handleSyncSheet}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                {syncingSheet ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5" />
                )}
                {syncingSheet ? 'Menyinkronkan...' : 'Sinkronkan Akun ke Sheet'}
              </button>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Operator Baru
              </button>
            </>
          )}
        </div>
      </div>

      {success && (
        <div
          role="status"
          className="flex items-center gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Active Session Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Sesi Login Aktif</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">
              {currentUser.nama}{' '}
              <span className="font-mono font-normal text-slate-500">(@{currentUser.username})</span>
              <span className="mx-1.5 text-slate-300">·</span>
              <span className="text-blue-700">{ROLE_LABELS[currentUser.peran]}</span>
            </p>
            <p className="text-xs text-slate-600 mt-1">{ROLE_DESCRIPTIONS[currentUser.peran]}</p>
          </div>
        </div>
      </div>

      {!canManage && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            Hanya Admin Dinas / Koordinator yang dapat menambah, mengubah peran, mereset sandi,
            atau menghapus akun pengguna lain. Anda tetap dapat mengubah kata sandi Anda sendiri.
          </span>
        </div>
      )}

      {/* Role Permissions Matrix */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ROLES.map((r) => (
          <div key={r} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <h2 className="text-xs font-bold text-slate-900">{ROLE_LABELS[r]}</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{ROLE_DESCRIPTIONS[r]}</p>
          </div>
        ))}
      </div>

      {/* Filter & Search Bar */}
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
            placeholder="Cari nama, username, NPSN, atau ID sekolah..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Jenjang"
            value={jenjangFilter}
            onChange={(e) => {
              setJenjangFilter(e.target.value as JenjangFilter);
              pagination.setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">Semua Jenjang</option>
            {JENJANG_OPTIONS.map((j) => (
              <option key={j} value={j}>
                Jenjang {j}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter Peran"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as 'all' | UserRole);
              pagination.setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Semua Peran ({operators.length})</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Operator Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Operator &amp; Jabatan</th>
                <th className="py-2.5 px-4 font-semibold">Username / Email</th>
                <th className="py-2.5 px-4 font-semibold">Peran</th>
                <th className="py-2.5 px-4 font-semibold">Sekolah / Jenjang / ID</th>
                <th className="py-2.5 px-4 font-semibold">Login Terakhir</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                {canManage && <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 7 : 6}
                    className="py-10 px-4 text-center text-xs text-slate-500"
                  >
                    Tidak ada akun operator yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                pagination.items.map((op) => {
                  const isSelf = op.id === currentUser.id;
                  return (
                  <tr key={op.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">
                        {op.nama}{' '}
                        {isSelf && <span className="text-blue-700 font-normal">(Anda)</span>}
                      </div>
                      <div className="text-[11px] text-slate-500">{op.jabatan || '-'}</div>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <div className="text-slate-900 font-medium">@{op.username}</div>
                      <div className="text-[11px] text-slate-500">{op.email}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                      {ROLE_LABELS[op.peran]}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        {op.jenjang && (
                          <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-blue-50 text-blue-800 rounded">
                            {op.jenjang}
                          </span>
                        )}
                        <span className="text-slate-800 font-medium">{op.namaSekolah || '-'}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                        NPSN: {op.npsn || '-'}
                        {op.schoolId ? ` · ID: ${op.schoolId}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {formatDateTime(op.lastLoginAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {canManage && !isSelf ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleActive(op)}
                          className={`text-xs font-semibold hover:underline cursor-pointer ${
                            op.aktif ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {op.aktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                      ) : (
                        <span
                          className={`font-semibold ${
                            op.aktif ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {op.aktif ? 'Aktif' : 'Nonaktif'}
                        </span>
                      )}
                      {op.peran !== 'admin_dinas' && (
                        <div
                          className={`text-[10px] font-medium mt-0.5 ${
                            op.registered === false ? 'text-amber-700' : 'text-slate-500'
                          }`}
                        >
                          {op.registered === false ? 'Belum Registrasi' : 'Sudah Registrasi'}
                        </div>
                      )}
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Ubah data operator"
                            onClick={() => setEditing({ ...op })}
                            className="p-1.5 text-slate-500 hover:text-blue-700 rounded cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Reset kata sandi"
                            onClick={() => {
                              setResetTarget(op);
                              setResetNewPass('');
                            }}
                            className="p-1.5 text-slate-500 hover:text-amber-700 rounded cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              title="Hapus akun operator"
                              onClick={() => setDeleteTarget(op)}
                              className="p-1.5 text-slate-500 hover:text-red-600 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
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
            itemLabel="operator"
          />
        )}
      </div>

      {/* Add Operator Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50" role="dialog" aria-modal="true">
          <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Tambah Akun Operator Sekolah</h2>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username *</label>
                <input required type="text" value={addForm.username} onChange={(e) => setAddForm({ ...addForm, username: e.target.value })} placeholder="operator.sdn01" className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kata Sandi Awal *</label>
                <input required minLength={6} type="password" value={addForm.password} onChange={(e) => setAddForm({ ...addForm, password: e.target.value })} placeholder="Minimal 6 karakter" className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap *</label>
                <input required type="text" value={addForm.nama} onChange={(e) => setAddForm({ ...addForm, nama: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input type="email" value={addForm.email} onChange={(e) => setAddForm({ ...addForm, email: e.target.value })} placeholder="opsional@sekolah.sch.id" className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Peran Akses *</label>
                <select value={addForm.peran} onChange={(e) => setAddForm({ ...addForm, peran: e.target.value as UserRole })} className={inputClass}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                  ))}
                </select>
              </div>
              {addForm.peran !== 'admin_dinas' && schools.length > 0 && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hubungkan ke Sekolah Terdaftar (Opsional)
                  </label>
                  <select
                    value={addForm.schoolId}
                    onChange={(e) => {
                      const chosen = schools.find((s) => s.schoolId === e.target.value);
                      if (chosen) {
                        setAddForm({
                          ...addForm,
                          schoolId: chosen.schoolId,
                          jenjang: chosen.jenjang,
                          npsn: chosen.npsn,
                          namaSekolah: chosen.namaSekolah,
                        });
                      } else {
                        setAddForm({ ...addForm, schoolId: '' });
                      }
                    }}
                    className={inputClass}
                  >
                    <option value="">-- Buat Sekolah Baru (Otomatis dari NPSN / Nama) --</option>
                    {schools.map((s) => (
                      <option key={s.schoolId} value={s.schoolId}>
                        [{s.jenjang}] {s.namaSekolah} · NPSN {s.npsn || '-'} ({s.schoolId})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Pilih sekolah yang sama agar akun Kepala Sekolah / Sarpras berbagi data milik sekolah tersebut.
                  </p>
                </div>
              )}
              {addForm.peran !== 'admin_dinas' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jenjang *</label>
                  <select
                    value={addForm.jenjang}
                    onChange={(e) =>
                      setAddForm({ ...addForm, jenjang: e.target.value as JenjangSekolah })
                    }
                    className={inputClass}
                  >
                    {JENJANG_OPTIONS.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  NPSN {addForm.peran !== 'admin_dinas' ? '*' : ''}
                </label>
                <input
                  required={addForm.peran !== 'admin_dinas'}
                  type="text"
                  value={addForm.npsn}
                  onChange={(e) => setAddForm({ ...addForm, npsn: e.target.value })}
                  placeholder="8 digit NPSN"
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Satuan Pendidikan {addForm.peran !== 'admin_dinas' ? '*' : ''}
                </label>
                <input
                  required={addForm.peran !== 'admin_dinas'}
                  type="text"
                  value={addForm.namaSekolah}
                  onChange={(e) => setAddForm({ ...addForm, namaSekolah: e.target.value })}
                  placeholder="Contoh: SDN 01 Harapan"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Jabatan</label>
                <input type="text" value={addForm.jabatan} onChange={(e) => setAddForm({ ...addForm, jabatan: e.target.value })} className={inputClass} />
              </div>
              {addForm.peran !== 'admin_dinas' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ID Sekolah (Relasi Data)
                  </label>
                  <input
                    type="text"
                    value={addForm.schoolId}
                    onChange={(e) => setAddForm({ ...addForm, schoolId: e.target.value })}
                    placeholder="Otomatis dari NPSN"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer">
                {busy ? 'Menyimpan...' : 'Simpan Pengguna'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Operator Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50" role="dialog" aria-modal="true">
          <form onSubmit={handleUpdate} className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Ubah Pengguna <span className="font-mono text-blue-700">@{editing.username}</span>
              </h2>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap *</label>
                <input required type="text" value={editing.nama} onChange={(e) => setEditing({ ...editing, nama: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input type="email" value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Peran Akses</label>
                <select value={editing.peran} onChange={(e) => setEditing({ ...editing, peran: e.target.value as UserRole })} className={inputClass}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                  ))}
                </select>
              </div>
              {editing.peran !== 'admin_dinas' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jenjang</label>
                  <select
                    value={editing.jenjang || 'SD'}
                    onChange={(e) =>
                      setEditing({ ...editing, jenjang: e.target.value as JenjangSekolah })
                    }
                    className={inputClass}
                  >
                    {JENJANG_OPTIONS.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">NPSN</label>
                <input type="text" value={editing.npsn} onChange={(e) => setEditing({ ...editing, npsn: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Satuan Pendidikan</label>
                <input type="text" value={editing.namaSekolah || ''} onChange={(e) => setEditing({ ...editing, namaSekolah: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Jabatan</label>
                <input type="text" value={editing.jabatan} onChange={(e) => setEditing({ ...editing, jabatan: e.target.value })} className={inputClass} />
              </div>
              {editing.peran !== 'admin_dinas' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ID Sekolah (Relasi Data)
                  </label>
                  <input
                    type="text"
                    value={editing.schoolId || ''}
                    onChange={(e) => setEditing({ ...editing, schoolId: e.target.value })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer">
                {busy ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50" role="dialog" aria-modal="true">
          <form onSubmit={handleResetPassword} className="bg-white border border-slate-200 rounded-xl max-w-md w-full shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Reset Sandi <span className="font-mono text-blue-700">@{resetTarget.username}</span>
              </h2>
              <button type="button" onClick={() => setResetTarget(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-xs text-slate-600">
                Masukkan kata sandi baru untuk <strong>{resetTarget.nama}</strong>. Sesi login
                lama pengguna tersebut akan otomatis dikeluarkan.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kata Sandi Baru *</label>
                <input required minLength={6} type="password" value={resetNewPass} onChange={(e) => setResetNewPass(e.target.value)} placeholder="Minimal 6 karakter" className={inputClass} />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button type="button" onClick={() => setResetTarget(null)} className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer">
                {busy ? 'Memproses...' : 'Reset Kata Sandi'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Change Own Password Modal */}
      {ownPassOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50" role="dialog" aria-modal="true">
          <form onSubmit={handleChangeOwnPassword} className="bg-white border border-slate-200 rounded-xl max-w-md w-full shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Ubah Kata Sandi Akun Saya</h2>
              <button type="button" onClick={() => setOwnPassOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kata Sandi Saat Ini *</label>
                <input required type="password" value={ownCurrentPass} onChange={(e) => setOwnCurrentPass(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kata Sandi Baru *</label>
                <input required minLength={6} type="password" value={ownNewPass} onChange={(e) => setOwnNewPass(e.target.value)} placeholder="Minimal 6 karakter" className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Konfirmasi Kata Sandi Baru *</label>
                <input required minLength={6} type="password" value={ownConfirmPass} onChange={(e) => setOwnConfirmPass(e.target.value)} className={inputClass} />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button type="button" onClick={() => setOwnPassOpen(false)} className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer">
                {busy ? 'Menyimpan...' : 'Simpan Sandi Baru'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Akun Pengguna Operator?"
        description={
          deleteTarget
            ? `Akun "${deleteTarget.nama}" (@${deleteTarget.username}) akan dihapus permanen dan tidak lagi dapat masuk ke aplikasi.`
            : ''
        }
        confirmLabel="Hapus Akun"
        variant="danger"
        isBusy={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
