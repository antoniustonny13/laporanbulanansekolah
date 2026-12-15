import { useState } from 'react';
import {
  Eye,
  EyeOff,
  FileSpreadsheet,
  ShieldCheck,
  BarChart3,
  FileText,
  Lock,
  UserPlus,
  AlertCircle,
} from 'lucide-react';
import { type OperatorAccount } from '../types/report';
import { loginOperator, setupFirstAdmin } from '../services/apiClient';

interface OperatorAuthScreenProps {
  needsSetup: boolean;
  schoolName?: string;
  notice: string | null;
  onAuthenticated: (user: OperatorAccount) => void;
}

export function OperatorAuthScreen({
  needsSetup,
  schoolName,
  notice,
  onAuthenticated,
}: OperatorAuthScreenProps) {
  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run Admin Setup state
  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupNama, setSetupNama] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupNpsn, setSetupNpsn] = useState('');
  const [setupSekolah, setSetupSekolah] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await loginOperator(identifier, password);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err?.message || 'Gagal masuk. Periksa kembali username dan kata sandi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (setupPassword.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await setupFirstAdmin({
        username: setupUsername,
        nama: setupNama,
        email: setupEmail,
        password: setupPassword,
        npsn: setupNpsn,
        namaSekolah: setupSekolah,
      });
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err?.message || 'Gagal membuat akun Admin pertama.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display">
            SIMLAPOR Satdik
          </span>
          <div className="hidden md:flex items-center gap-6 text-sm text-slate-600">
            <span className="whitespace-nowrap shrink-0">Multi-User Operator</span>
            <span className="whitespace-nowrap shrink-0">Sinkronisasi Google Sheet</span>
            <span className="whitespace-nowrap shrink-0">Ekspor PDF A–E</span>
          </div>
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
            {schoolName || 'Portal Operator Satuan Pendidikan'}
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Context Column */}
          <div className="lg:col-span-6 space-y-6">
            <div className="text-xs font-medium text-blue-700 tracking-wide">
              Sistem Laporan Bulanan Satuan Pendidikan
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.15]">
              Rekapitulasi Laporan Bulanan Sekolah dengan Akses Peran Operator
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Kelola Identitas Sekolah, Keadaan Siswa, Guru, Tendik, Sarana Prasarana, dan Surat
              Pengantar secara terpusat. Masuk menggunakan akun operator yang dikelola Admin, lalu
              tarik atau kirim data ke Google Sheets kapan saja.
            </p>

            <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-200">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Manajemen Pengguna</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Login username &amp; sandi untuk Admin Dinas, Kepala Sekolah, Operator Sekolah, dan Sarpras.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Sinkronisasi Google Sheet</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Tarik dan kirim 12 tab data langsung ke Google Sheet sekolah tanpa login Google.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <BarChart3 className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Grafik Statistik Bulanan</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Pantau perkembangan jumlah siswa, komposisi agama, sertifikasi guru, dan kondisi sarpras.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <FileText className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Pusat Unduhan PDF (A–E)</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Cetak Surat Pengantar berkop sekolah dan laporan lengkap Bagian A sampai E.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Form Card */}
          <div className="lg:col-span-6">
            {needsSetup ? (
              <form
                onSubmit={handleSetupSubmit}
                className="bg-white border border-slate-200 rounded-xl p-7 space-y-5"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Aktivasi Akun Admin Pertama
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Buat akun Administrator utama untuk mengelola daftar pengguna operator sekolah
                      dan mengatur koneksi Google Sheet.
                    </p>
                  </div>
                </div>

                {(error || notice) && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{error || notice}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Username Admin *
                    </label>
                    <input
                      required
                      type="text"
                      value={setupUsername}
                      onChange={(e) => setSetupUsername(e.target.value)}
                      placeholder="admin"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Lengkap *
                    </label>
                    <input
                      required
                      type="text"
                      value={setupNama}
                      onChange={(e) => setSetupNama(e.target.value)}
                      placeholder="Nama Koordinator / Admin"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Email Instansi
                    </label>
                    <input
                      type="email"
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      placeholder="admin@sekolah.sch.id"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      NPSN (Opsional)
                    </label>
                    <input
                      type="text"
                      value={setupNpsn}
                      onChange={(e) => setSetupNpsn(e.target.value)}
                      placeholder="8 digit NPSN"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Satuan Pendidikan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={setupSekolah}
                      onChange={(e) => setSetupSekolah(e.target.value)}
                      placeholder="Contoh: SD Negeri Inpres 01"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kata Sandi *
                    </label>
                    <input
                      required
                      minLength={6}
                      type="password"
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Ulangi Kata Sandi *
                    </label>
                    <input
                      required
                      minLength={6}
                      type="password"
                      value={setupConfirmPassword}
                      onChange={(e) => setSetupConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang kata sandi"
                      className={inputClass}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? 'Menyiapkan Akun Admin...' : 'Aktifkan Akun Admin & Masuk'}
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleLoginSubmit}
                className="bg-white border border-slate-200 rounded-xl p-8 space-y-5"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Masuk Operator Sekolah</h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Gunakan username atau email beserta kata sandi yang terdaftar pada Manajemen
                      Pengguna.
                    </p>
                  </div>
                </div>

                {(error || notice) && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{error || notice}</span>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Username atau Email
                    </label>
                    <input
                      required
                      autoComplete="username"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Contoh: operator.sdn01"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <input
                        required
                        autoComplete="current-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? 'Memverifikasi Akun...' : 'Masuk ke Ruang Kerja'}
                </button>

                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                  Belum punya akun atau lupa kata sandi? Hubungi{' '}
                  <strong className="font-semibold text-slate-700">
                    Admin Dinas / Koordinator
                  </strong>{' '}
                  untuk pembuatan akun atau reset sandi melalui menu Manajemen Pengguna.
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-6 text-center text-xs text-slate-500">
        SIMLAPOR Satdik · Administrasi Laporan Bulanan Satuan Pendidikan
      </footer>
    </div>
  );
}
