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
  DownloadCloud,
  ArrowLeft,
  CheckCircle2,
  Building2,
  Link2,
} from 'lucide-react';
import { BULAN_ID, type OperatorAccount, formatPeriodeLabel } from '../types/report';
import {
  RegistrationRequiredError,
  loginOperator,
  registerAndPullSchool,
  setupFirstAdmin,
} from '../services/apiClient';
import { suggestSchoolIdFromNpsn } from '../utils/sheetSyncProgress';
import { SheetProgressModal, useSheetSyncProgress } from './SheetProgressModal';

interface OperatorAuthScreenProps {
  needsSetup: boolean;
  hasSheetConnection: boolean;
  allowCustomSheetUrlOnRegister: boolean;
  schoolName?: string;
  notice: string | null;
  onAuthenticated: (user: OperatorAccount) => void;
  onRegistrationComplete: (schoolName?: string) => void;
}

function getCurrentPeriode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function OperatorAuthScreen({
  needsSetup,
  hasSheetConnection,
  allowCustomSheetUrlOnRegister,
  schoolName,
  notice,
  onAuthenticated,
  onRegistrationComplete,
}: OperatorAuthScreenProps) {
  // Active card mode: 'login' | 'register' (can also open 'register' even when needsSetup is true on a fresh laptop)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [needsRegHint, setNeedsRegHint] = useState(false);
  const [loginSuccessNotice, setLoginSuccessNotice] = useState<string | null>(null);

  // School Registration + Pull state
  const [regNpsn, setRegNpsn] = useState('');
  const [regSchoolId, setRegSchoolId] = useState('');
  const [regSchoolIdTouched, setRegSchoolIdTouched] = useState(false);
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regPeriode, setRegPeriode] = useState<string>(getCurrentPeriode());
  const [regWebAppUrl, setRegWebAppUrl] = useState('');
  const [showCustomUrlInput, setShowCustomUrlInput] = useState(false);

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

  const regProgress = useSheetSyncProgress();

  const [regYear, regMonth] = regPeriode.split('-');
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1];

  const openRegistrationView = () => {
    setError(null);
    setNeedsRegHint(false);
    setLoginSuccessNotice(null);
    if (identifier && !regUsername) {
      setRegUsername(identifier);
    }
    setAuthMode('register');
  };

  const backToLoginView = (successMsg?: string, prefillUsername?: string) => {
    setError(null);
    setNeedsRegHint(false);
    setAuthMode('login');
    if (prefillUsername) {
      setIdentifier(prefillUsername);
      setPassword('');
    }
    if (successMsg) {
      setLoginSuccessNotice(successMsg);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNeedsRegHint(false);
    setLoginSuccessNotice(null);
    setIsSubmitting(true);
    try {
      const res = await loginOperator(identifier, password);
      onAuthenticated(res.user);
    } catch (err: any) {
      if (err instanceof RegistrationRequiredError) {
        setNeedsRegHint(true);
        setError(err.message);
      } else {
        setError(err?.message || 'Gagal masuk. Periksa kembali username dan kata sandi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterPullSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanNpsn = regNpsn.trim();
    const cleanSchoolId = regSchoolId.trim();
    const cleanUser = regUsername.trim();
    const cleanWebAppUrl = regWebAppUrl.trim();
    if (!cleanNpsn || !cleanSchoolId || !cleanUser || !regPassword) {
      setError('NPSN Sekolah, ID Sekolah, Username, dan Kata Sandi wajib diisi lengkap.');
      return;
    }
    if (!hasSheetConnection && !cleanWebAppUrl) {
      setError(
        'URL Google Apps Script dari Admin Dinas wajib diisi karena laptop ini belum terhubung ke Google Sheet.'
      );
      return;
    }

    setIsSubmitting(true);
    regProgress.start(
      'register_pull',
      `ID: ${cleanSchoolId} · NPSN: ${cleanNpsn} · Periode ${formatPeriodeLabel(regPeriode)}`
    );

    try {
      const res = await registerAndPullSchool({
        npsn: cleanNpsn,
        schoolId: cleanSchoolId,
        username: cleanUser,
        password: regPassword,
        periode: regPeriode,
        ...(cleanWebAppUrl ? { webAppUrl: cleanWebAppUrl } : {}),
      });
      onRegistrationComplete(res.schoolName);
      regProgress.complete(
        res.syncSummary,
        `Registrasi ${res.schoolName} (${res.schoolId}) selesai dan seluruh data periode ${formatPeriodeLabel(res.periode)} berhasil ditarik 100%. Klik tombol di bawah untuk kembali ke halaman login.`
      );
    } catch (err: any) {
      const msg = err?.message || 'Gagal menarik data sekolah dari Google Sheet.';
      regProgress.fail(msg);
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseProgressModal = () => {
    const wasSuccess = regProgress.state.phase === 'success';
    const pulledSchoolName = regProgress.state.breakdown?.schoolName;
    const pulledUser = regUsername.trim();
    regProgress.close();
    if (wasSuccess) {
      setRegPassword('');
      backToLoginView(
        `Registrasi ${pulledSchoolName || 'sekolah'} & penarikan data dari Google Sheet berhasil. Silakan masuk menggunakan username dan kata sandi Anda.`,
        pulledUser
      );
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
              Pengantar secara terpusat. Lakukan registrasi sekolah untuk menarik data awal dari
              Google Sheets menggunakan NPSN, ID Sekolah, Username, dan Kata Sandi dari Admin.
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
            {needsSetup && authMode !== 'register' ? (
              <form
                onSubmit={handleSetupSubmit}
                className="bg-white border border-slate-200 rounded-xl p-7 space-y-5"
              >
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-emerald-900 leading-relaxed">
                    <span className="font-semibold block">Menginstal di Laptop Sekolah?</span>
                    Tidak perlu membuat akun Admin baru—langsung tarik akun &amp; data sekolah dari
                    Google Sheet Dinas.
                  </div>
                  <button
                    type="button"
                    onClick={openRegistrationView}
                    data-testid="first-run-school-registration-btn"
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <DownloadCloud className="w-4 h-4" />
                    <span>Registrasi Sekolah</span>
                  </button>
                </div>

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
            ) : authMode === 'register' ? (
              <form
                onSubmit={handleRegisterPullSubmit}
                className="bg-white border border-slate-200 rounded-xl p-7 space-y-5"
                data-testid="school-registration-form"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Registrasi Sekolah &amp; Tarik Data
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        Masukkan NPSN, ID Sekolah, Username, dan Kata Sandi yang telah didaftarkan
                        oleh Admin, lalu tarik data awal dari Google Sheet.
                      </p>
                    </div>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-npsn"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      NPSN Sekolah *
                    </label>
                    <input
                      id="reg-npsn"
                      required
                      type="text"
                      value={regNpsn}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRegNpsn(val);
                        if (!regSchoolIdTouched) {
                          setRegSchoolId(suggestSchoolIdFromNpsn(val));
                        }
                      }}
                      placeholder="Contoh: 60301780"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-school-id"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      ID Sekolah (dari Admin) *
                    </label>
                    <input
                      id="reg-school-id"
                      required
                      type="text"
                      value={regSchoolId}
                      onChange={(e) => {
                        setRegSchoolId(e.target.value);
                        setRegSchoolIdTouched(true);
                      }}
                      placeholder="Contoh: sch-60301780"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-username"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Username (dari Admin) *
                    </label>
                    <input
                      id="reg-username"
                      required
                      autoComplete="username"
                      type="text"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="Contoh: 60301780"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Kata Sandi (dari Admin) *
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        required
                        autoComplete="current-password"
                        type={showRegPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((v) => !v)}
                        aria-label={showRegPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showRegPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Periode Laporan yang Akan Ditarik
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        aria-label="Bulan periode registrasi"
                        value={regMonth}
                        onChange={(e) => setRegPeriode(`${regYear}-${e.target.value}`)}
                        className={inputClass}
                      >
                        {BULAN_ID.map((b, idx) => (
                          <option key={b} value={String(idx + 1).padStart(2, '0')}>
                            {b}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Tahun periode registrasi"
                        value={regYear}
                        onChange={(e) => setRegPeriode(`${e.target.value}-${regMonth}`)}
                        className={`${inputClass} font-mono`}
                      >
                        {yearOptions.map((y) => (
                          <option key={y} value={String(y)}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {!hasSheetConnection ? (
                    <div className="sm:col-span-2 rounded-lg bg-amber-50 border border-amber-200 p-3.5 space-y-2">
                      <label
                        htmlFor="reg-webapp-url"
                        className="flex items-center gap-1.5 text-xs font-semibold text-amber-950"
                      >
                        <Link2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>URL Web App Google Apps Script (dari Admin Dinas) *</span>
                      </label>
                      <input
                        id="reg-webapp-url"
                        required
                        type="url"
                        value={regWebAppUrl}
                        onChange={(e) => setRegWebAppUrl(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className={`${inputClass} font-mono text-xs`}
                      />
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        Perangkat baru ini belum memiliki tautan Google Sheet. Tempel URL Web App
                        Google Apps Script dari Admin Dinas sekali saja—tautan akan otomatis
                        tersimpan setelah registrasi berhasil.
                      </p>
                    </div>
                  ) : allowCustomSheetUrlOnRegister ? (
                    <div className="sm:col-span-2 rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-emerald-800 font-medium inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          Koneksi Google Sheet sudah aktif di perangkat ini
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowCustomUrlInput((v) => !v)}
                          className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                        >
                          {showCustomUrlInput ? 'Tutup' : 'Ubah URL Sheet'}
                        </button>
                      </div>
                      {showCustomUrlInput && (
                        <div className="space-y-1.5 pt-1">
                          <label
                            htmlFor="reg-webapp-url"
                            className="block text-xs font-medium text-slate-700"
                          >
                            URL Web App Google Apps Script Baru (Opsional)
                          </label>
                          <input
                            id="reg-webapp-url"
                            type="url"
                            value={regWebAppUrl}
                            onChange={(e) => setRegWebAppUrl(e.target.value)}
                            placeholder="https://script.google.com/macros/s/.../exec"
                            className={`${inputClass} font-mono text-xs`}
                          />
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <DownloadCloud className="w-4 h-4" />
                    <span>
                      {isSubmitting
                        ? 'Menarik Data dari Google Sheet...'
                        : 'Tarik Data dari Google Sheet'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => backToLoginView()}
                    className="w-full py-2 px-4 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>
                      {needsSetup ? 'Kembali ke Aktivasi Admin' : 'Kembali ke Halaman Login'}
                    </span>
                  </button>
                </div>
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

                {loginSuccessNotice && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{loginSuccessNotice}</span>
                  </div>
                )}

                {(error || notice) && (
                  <div
                    role="alert"
                    className="flex flex-col gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{error || notice}</span>
                    </div>
                    {needsRegHint && (
                      <button
                        type="button"
                        onClick={openRegistrationView}
                        className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                      >
                        <DownloadCloud className="w-3.5 h-3.5" />
                        Registrasi Sekolah Sekarang
                      </button>
                    )}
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

                <div className="space-y-2.5">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? 'Memverifikasi Akun...' : 'Masuk ke Ruang Kerja'}
                  </button>

                  <button
                    type="button"
                    onClick={openRegistrationView}
                    data-testid="open-school-registration-btn"
                    className="w-full py-2.5 px-4 text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Registrasi Sekolah (Tarik Data Google Sheet)</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                  Sekolah baru wajib melakukan{' '}
                  <strong className="font-semibold text-slate-700">Registrasi Sekolah</strong>{' '}
                  terlebih dahulu menggunakan NPSN, ID Sekolah, Username, dan Kata Sandi yang
                  diberikan oleh Admin Dinas.
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-6 text-center text-xs text-slate-500">
        SIMLAPOR Satdik · Administrasi Laporan Bulanan Satuan Pendidikan
      </footer>

      <SheetProgressModal
        state={regProgress.state}
        confirmLabel={
          regProgress.state.phase === 'success' ? 'Kembali ke Halaman Login' : 'Tutup'
        }
        onConfirmClose={handleCloseProgressModal}
      />
    </div>
  );
}
