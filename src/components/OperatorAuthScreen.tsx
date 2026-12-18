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
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Building2,
  Link2,
  QrCode,
  KeyRound,
  Copy,
  Check,
  Smartphone,
} from 'lucide-react';
import {
  JENJANG_OPTIONS,
  ROLE_LABELS,
  type JenjangSekolah,
  type NavSection,
  type OperatorAccount,
  type UserRole,
} from '../types/report';
import {
  type MfaUserPreview,
  type TotpSetupPayload,
  loginOperator,
  registerOperator,
  setupFirstAdmin,
  verifyTotpLogin,
} from '../services/apiClient';
import { suggestSchoolIdFromNpsn } from '../utils/sheetSyncProgress';
import { SELF_REGISTER_ROLES } from '../utils/operatorRegistration';
import { resolvePostLoginSection } from '../utils/totpClient';
import type { LoginPopupSource } from '../utils/loginPopup';

interface OperatorAuthScreenProps {
  needsSetup: boolean;
  hasSheetConnection: boolean;
  allowCustomSheetUrlOnRegister: boolean;
  schoolName?: string;
  notice: string | null;
  onAuthenticated: (
    user: OperatorAccount,
    opts?: { initialSection?: NavSection; welcomeToast?: string; source?: LoginPopupSource }
  ) => void;
  onRegistrationComplete: (schoolName?: string) => void;
}

type AuthCardMode = 'login' | 'register' | 'totp_scan' | 'totp_verify';

interface EnrolledTotpState {
  totpSetup: TotpSetupPayload;
  user: OperatorAccount;
  sheetSynced?: boolean;
  sheetSyncWarning?: string;
  fromSetup?: boolean;
}

interface MfaChallengeState {
  challengeToken: string;
  mode: 'verify' | 'enroll';
  totpSetup?: TotpSetupPayload;
  userPreview?: MfaUserPreview;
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
  const [authMode, setAuthMode] = useState<AuthCardMode>('login');

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);

  // Authenticator QR enrollment (post-register / post-setup) & login challenge state
  const [enrolledTotp, setEnrolledTotp] = useState<EnrolledTotpState | null>(null);
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallengeState | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Self-service Operator Registration state (matches OperatorAccount / Pengguna_Operator DB schema)
  const [regNama, setRegNama] = useState('');
  const [regPeran, setRegPeran] = useState<UserRole>('operator_sekolah');
  const [regJabatan, setRegJabatan] = useState(ROLE_LABELS.operator_sekolah);
  const [regJabatanTouched, setRegJabatanTouched] = useState(false);
  const [regJenjang, setRegJenjang] = useState<JenjangSekolah>('SD');
  const [regNpsn, setRegNpsn] = useState('');
  const [regSchoolId, setRegSchoolId] = useState('');
  const [regSchoolIdTouched, setRegSchoolIdTouched] = useState(false);
  const [regNamaSekolah, setRegNamaSekolah] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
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

  const openRegistrationView = () => {
    setError(null);
    setInfoBanner(null);
    if (identifier && !regUsername) {
      setRegUsername(identifier);
    }
    setAuthMode('register');
  };

  const backToLoginView = () => {
    setError(null);
    setMfaChallenge(null);
    setTotpCode('');
    setCopiedSecret(false);
    setAuthMode('login');
  };

  const handleCopyManualSecret = async (secretValue: string) => {
    try {
      await navigator.clipboard.writeText(secretValue.replace(/\s+/g, ''));
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2500);
    } catch {
      // Fallback: ignore if clipboard is unavailable
    }
  };

  const handleProceedToLoginAfterScan = () => {
    const registeredUsername = enrolledTotp?.user.username || '';
    setIdentifier(registeredUsername);
    setPassword('');
    setEnrolledTotp(null);
    setCopiedSecret(false);
    setError(null);
    setInfoBanner(
      'Barcode Authenticator berhasil disiapkan. Silakan masuk dengan username dan kata sandi Anda, lalu masukkan 6 digit kode Authenticator.'
    );
    setAuthMode('login');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoBanner(null);
    setIsSubmitting(true);
    try {
      const res = await loginOperator(identifier, password);
      if (res.requiresTotp && res.challengeToken) {
        setMfaChallenge({
          challengeToken: res.challengeToken,
          mode: 'verify',
          userPreview: res.userPreview,
        });
        setTotpCode('');
        setPassword('');
        setAuthMode('totp_verify');
      } else if (res.requiresTotpSetup && res.challengeToken && res.totpSetup) {
        setMfaChallenge({
          challengeToken: res.challengeToken,
          mode: 'enroll',
          totpSetup: res.totpSetup,
          userPreview: res.userPreview,
        });
        setTotpCode('');
        setPassword('');
        setAuthMode('totp_verify');
      } else if (res.user && res.token) {
        onAuthenticated(res.user, {
          source: 'login',
          initialSection: resolvePostLoginSection(res.user.peran),
        });
      } else {
        setError('Respons server login tidak valid. Silakan coba lagi.');
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal masuk. Periksa kembali username dan kata sandi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge) return;
    const cleanCode = totpCode.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setError('Masukkan 6 digit kode dari aplikasi Authenticator Anda.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const res = await verifyTotpLogin(mfaChallenge.challengeToken, cleanCode);
      const targetSection = resolvePostLoginSection(res.user.peran);
      setMfaChallenge(null);
      setTotpCode('');
      onAuthenticated(res.user, {
        source: 'login',
        initialSection: targetSection,
        welcomeToast:
          res.user.peran === 'admin_dinas'
            ? 'Verifikasi Kode Authenticator berhasil. Selamat bekerja di SIMLAPOR Satdik.'
            : 'Verifikasi Kode Authenticator berhasil. Anda langsung diarahkan ke halaman pengisian data.',
      });
    } catch (err: any) {
      setError(
        err?.message ||
          'Kode Authenticator tidak valid atau sudah kedaluwarsa. Periksa kode 6 digit terbaru di aplikasi Authenticator Anda.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (regPassword.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await registerOperator({
        nama: regNama.trim(),
        peran: regPeran,
        jabatan: regJabatan.trim() || ROLE_LABELS[regPeran],
        jenjang: regJenjang,
        npsn: regNpsn.trim(),
        schoolId: regSchoolId.trim(),
        namaSekolah: regNamaSekolah.trim(),
        username: regUsername.trim(),
        email: regEmail.trim(),
        password: regPassword,
        confirmPassword: regConfirmPassword,
        ...(regWebAppUrl.trim() ? { webAppUrl: regWebAppUrl.trim() } : {}),
      });
      onRegistrationComplete(res.user.namaSekolah);
      setEnrolledTotp({
        totpSetup: res.totpSetup,
        user: res.user,
        sheetSynced: res.sheetSynced,
        sheetSyncWarning: res.sheetSyncWarning,
        fromSetup: false,
      });
      setRegPassword('');
      setRegConfirmPassword('');
      setCopiedSecret(false);
      setAuthMode('totp_scan');
    } catch (err: any) {
      setError(err?.message || 'Pendaftaran gagal. Periksa kembali data yang Anda masukkan.');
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
      onRegistrationComplete(res.user.namaSekolah);
      setEnrolledTotp({
        totpSetup: res.totpSetup,
        user: res.user,
        fromSetup: true,
      });
      setSetupPassword('');
      setSetupConfirmPassword('');
      setCopiedSecret(false);
      setAuthMode('totp_scan');
    } catch (err: any) {
      setError(err?.message || 'Gagal membuat akun Admin pertama.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#154c8a] focus:border-[#154c8a] transition-colors';

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#eef3f9] via-[#f4f7fb] to-[#f8fafc] text-slate-900 flex flex-col">
      <header className="bg-[#0F2544] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-7 h-7 rounded-lg bg-teal-400/15 border border-teal-300/25 text-teal-300 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white font-display">
              SIMLAPOR Satdik
            </span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300">
            <span className="whitespace-nowrap shrink-0">Verifikasi Authenticator 2FA</span>
            <span className="whitespace-nowrap shrink-0">Sinkronisasi Google Sheet</span>
            <span className="whitespace-nowrap shrink-0">Ekspor PDF A–E</span>
          </div>
          <span className="text-xs font-medium text-teal-200 whitespace-nowrap shrink-0">
            {schoolName || 'Portal Operator Satuan Pendidikan'}
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Context Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="text-xs font-semibold text-[#0d7a6c] tracking-wide">
              Sistem Laporan Bulanan Satuan Pendidikan
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F2544] leading-[1.15]">
              Rekapitulasi Laporan Bulanan Sekolah dengan Verifikasi Authenticator
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Kelola Identitas Sekolah, Keadaan Siswa, Guru, Tendik, Sarana Prasarana, dan Surat
              Pengantar secara terpusat. Setiap akun dilindungi kode Authenticator 6 digit sebelum
              langsung masuk ke halaman pengisian data.
            </p>

            <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-200/90">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#0F2544]/8 text-[#154c8a] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#0F2544]">Keamanan Authenticator</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Scan barcode sekali saat mendaftar, lalu verifikasi kode 6 digit setiap kali masuk.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-teal-600/10 text-[#0d7a6c] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#0F2544]">Sinkronisasi Google Sheet</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Kirim dan tarik 12 tab data serta daftar akun terdaftar langsung dengan Google Sheet Dinas.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#0F2544]/8 text-[#154c8a] flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#0F2544]">Grafik Statistik Bulanan</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Pantau perkembangan jumlah siswa, komposisi agama, sertifikasi guru, dan kondisi sarpras.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-teal-600/10 text-[#0d7a6c] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#0F2544]">Pusat Unduhan PDF (A–E)</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Cetak Surat Pengantar berkop sekolah dan laporan lengkap Bagian A sampai E.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Form Card */}
          <div className="lg:col-span-7">
            {authMode === 'totp_scan' && enrolledTotp ? (
              <div
                data-testid="totp-scan-card"
                className="bg-white border border-slate-200/90 rounded-2xl p-7 shadow-sm space-y-5"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-600/10 text-[#0d7a6c] flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#0d7a6c]">
                      Langkah 1 dari 2 · Pendaftaran Berhasil
                    </div>
                    <h2 className="text-lg font-bold text-[#0F2544] mt-0.5">
                      Scan Barcode Authenticator
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Akun <strong className="text-slate-900">@{enrolledTotp.user.username}</strong>{' '}
                      ({enrolledTotp.user.namaSekolah || enrolledTotp.user.nama}) sudah terdaftar.
                      Scan barcode di bawah menggunakan aplikasi Authenticator di HP Anda sebelum
                      melanjutkan ke halaman login.
                    </p>
                  </div>
                </div>

                {enrolledTotp.sheetSynced && (
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>
                      Data akun otomatis tercatat di database Google Sheet. Kunci Authenticator
                      disimpan aman secara lokal.
                    </span>
                  </div>
                )}

                {enrolledTotp.sheetSyncWarning && (
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{enrolledTotp.sheetSyncWarning}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center rounded-xl bg-[#f4f7fb] border border-slate-200/90 p-5">
                  <div className="sm:col-span-5 flex flex-col items-center">
                    <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                      <img
                        src={enrolledTotp.totpSetup.qrDataUrl}
                        alt="Barcode QR Authenticator SIMLAPOR Satdik"
                        data-testid="totp-qr-image"
                        className="w-44 h-44 object-contain"
                      />
                    </div>
                    <span className="mt-2 text-[11px] font-mono text-slate-500">
                      {enrolledTotp.totpSetup.issuer} · {enrolledTotp.totpSetup.accountName}
                    </span>
                  </div>

                  <div className="sm:col-span-7 space-y-3.5">
                    <ol className="space-y-2 text-xs text-slate-700 leading-relaxed">
                      <li className="flex items-start gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#0F2544] text-white text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                          1
                        </span>
                        <span>
                          Buka aplikasi <strong>Google Authenticator</strong> atau{' '}
                          <strong>Microsoft Authenticator</strong> di ponsel Anda.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#0F2544] text-white text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                          2
                        </span>
                        <span>
                          Pilih ikon tambah (<strong>+</strong>) lalu pilih{' '}
                          <strong>Pindai kode QR / Scan QR Code</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#0F2544] text-white text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                          3
                        </span>
                        <span>
                          Pastikan kode 6 digit untuk <strong>SIMLAPOR Satdik</strong> sudah muncul,
                          lalu klik tombol di bawah untuk login.
                        </span>
                      </li>
                    </ol>

                    <div className="pt-2 border-t border-slate-200/90 space-y-1.5">
                      <div className="text-[11px] font-medium text-slate-600">
                        Tidak bisa scan kamera? Masukkan kunci manual ini:
                      </div>
                      <div className="flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-3 py-2">
                        <code
                          data-testid="totp-manual-secret"
                          className="flex-1 text-xs font-mono font-semibold text-[#0F2544] tracking-wider break-all select-all"
                        >
                          {enrolledTotp.totpSetup.formattedSecret}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopyManualSecret(enrolledTotp.totpSetup.secret)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#154c8a] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                        >
                          {copiedSecret ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#0d7a6c]" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={handleProceedToLoginAfterScan}
                    data-testid="proceed-to-login-after-scan-btn"
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#154c8a] hover:bg-[#103b6d] rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Saya Sudah Scan — Lanjut ke Halaman Login</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <p className="text-[11px] text-center text-slate-500">
                    Barcode ini hanya ditampilkan sekali saat pendaftaran. Simpan dengan baik di
                    aplikasi Authenticator Anda.
                  </p>
                </div>
              </div>
            ) : authMode === 'totp_verify' && mfaChallenge ? (
              <form
                onSubmit={handleVerifyTotpSubmit}
                data-testid="totp-verify-card"
                className="bg-white border border-slate-200/90 rounded-2xl p-8 shadow-sm space-y-5"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#0F2544]/8 text-[#154c8a] flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#0d7a6c]">
                      Verifikasi 2 Langkah · Kode Authenticator
                    </div>
                    <h2 className="text-lg font-bold text-[#0F2544] mt-0.5">
                      {mfaChallenge.mode === 'enroll'
                        ? 'Aktivasi & Masukkan Kode Authenticator'
                        : 'Masukkan Kode Authenticator'}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      {mfaChallenge.mode === 'enroll'
                        ? 'Akun Anda belum terhubung ke Authenticator. Scan barcode sekali di bawah, lalu masukkan 6 digit kode untuk langsung masuk ke pengisian data.'
                        : 'Kata sandi benar. Buka aplikasi Authenticator di ponsel Anda dan masukkan 6 digit kode yang sedang aktif.'}
                    </p>
                  </div>
                </div>

                {mfaChallenge.userPreview && (
                  <div className="rounded-xl bg-[#f4f7fb] border border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#0F2544]">
                        {mfaChallenge.userPreview.nama}
                      </div>
                      <div className="text-xs text-slate-600">
                        {ROLE_LABELS[mfaChallenge.userPreview.peran]}
                        {mfaChallenge.userPreview.namaSekolah
                          ? ` · ${mfaChallenge.userPreview.namaSekolah}`
                          : ''}
                      </div>
                    </div>
                    <span className="text-xs font-mono text-slate-500">
                      @{mfaChallenge.userPreview.username}
                    </span>
                  </div>
                )}

                {mfaChallenge.mode === 'enroll' && mfaChallenge.totpSetup && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row items-center gap-4">
                    <div className="bg-white p-2 rounded-lg border border-slate-200 shrink-0">
                      <img
                        src={mfaChallenge.totpSetup.qrDataUrl}
                        alt="Barcode QR Aktivasi Authenticator"
                        data-testid="totp-enroll-qr-image"
                        className="w-36 h-36 object-contain"
                      />
                    </div>
                    <div className="flex-1 space-y-2 text-xs text-slate-700">
                      <div className="font-semibold text-[#0F2544]">
                        Scan dengan Google / Microsoft Authenticator
                      </div>
                      <p className="leading-relaxed text-slate-600">
                        Pindai barcode ini atau masukkan kunci manual berikut, lalu ketik 6 digit
                        kode yang muncul di kolom di bawah.
                      </p>
                      <div className="flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5">
                        <code className="flex-1 text-[11px] font-mono font-semibold text-[#0F2544] tracking-wider break-all select-all">
                          {mfaChallenge.totpSetup.formattedSecret}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopyManualSecret(mfaChallenge.totpSetup!.secret)}
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#154c8a] bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                        >
                          {copiedSecret ? (
                            <Check className="w-3.5 h-3.5 text-[#0d7a6c]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedSecret ? 'Tersalin' : 'Salin'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="totp-code-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Kode Authenticator (6 Digit) *
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="totp-code-input"
                      data-testid="totp-code-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      required
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setTotpCode(digits);
                      }}
                      placeholder="000000"
                      className="w-full pl-10 pr-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.45em] text-[#0F2544] bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#154c8a] focus:border-[#154c8a]"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Kode berubah setiap 30 detik. Pastikan jam perangkat Anda sudah sinkron.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="submit"
                    disabled={isSubmitting || totpCode.length !== 6}
                    data-testid="submit-totp-verify-btn"
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0d7a6c] hover:bg-[#096055] rounded-lg transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {isSubmitting
                        ? 'Memverifikasi Kode...'
                        : mfaChallenge.userPreview?.peran === 'admin_dinas'
                          ? 'Verifikasi & Masuk ke Ruang Kerja'
                          : 'Verifikasi & Masuk ke Pengisian Data'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={backToLoginView}
                    className="w-full py-2 px-4 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke Halaman Login</span>
                  </button>
                </div>
              </form>
            ) : needsSetup && authMode !== 'register' ? (
              <form
                onSubmit={handleSetupSubmit}
                className="bg-white border border-slate-200/90 rounded-2xl p-7 shadow-sm space-y-5"
              >
                <div className="rounded-xl bg-teal-50/80 border border-teal-200/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-teal-950 leading-relaxed">
                    <span className="font-semibold block">Menginstal di Laptop Sekolah?</span>
                    Tidak perlu membuat akun Admin—langsung daftar sebagai Operator Sekolah dan
                    masuk mengisi laporan.
                  </div>
                  <button
                    type="button"
                    onClick={openRegistrationView}
                    data-testid="first-run-school-registration-btn"
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0d7a6c] hover:bg-[#096055] rounded-lg transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Daftar Operator</span>
                  </button>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#0F2544]/8 text-[#154c8a] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Aktivasi Akun Admin Pertama
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Khusus komputer Admin Dinas: buat akun Administrator utama untuk memantau
                      laporan sekolah dan menarik daftar akun operator dari database Google Sheet.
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
                      placeholder="admin@dinas.go.id"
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
                      Nama Instansi / Dinas (Opsional)
                    </label>
                    <input
                      type="text"
                      value={setupSekolah}
                      onChange={(e) => setSetupSekolah(e.target.value)}
                      placeholder="Contoh: Dinas Pendidikan Kabupaten Nabire"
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
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#154c8a] hover:bg-[#103b6d] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting
                    ? 'Menyiapkan Akun & Barcode...'
                    : 'Aktifkan Admin & Scan Barcode Authenticator'}
                </button>
              </form>
            ) : authMode === 'register' ? (
              <form
                onSubmit={handleRegisterSubmit}
                className="bg-white border border-slate-200/90 rounded-2xl p-7 shadow-sm space-y-4"
                data-testid="operator-self-registration-form"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-600/10 text-[#0d7a6c] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#0F2544]">
                      Daftar / Registrasi Operator Sekolah
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Lengkapi data akun dan satuan pendidikan sesuai database. Setelah mendaftar,
                      Anda akan diarahkan ke halaman Scan Barcode Authenticator lalu masuk untuk
                      mengisi data.
                    </p>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-nama"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Nama Lengkap Operator *
                    </label>
                    <input
                      id="reg-nama"
                      required
                      type="text"
                      value={regNama}
                      onChange={(e) => setRegNama(e.target.value)}
                      placeholder="Contoh: Budi Santoso, S.Pd"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-peran"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Peran Akses *
                    </label>
                    <select
                      id="reg-peran"
                      value={regPeran}
                      onChange={(e) => {
                        const nextRole = e.target.value as UserRole;
                        setRegPeran(nextRole);
                        if (!regJabatanTouched) {
                          setRegJabatan(ROLE_LABELS[nextRole] || 'Operator Sekolah');
                        }
                      }}
                      className={inputClass}
                    >
                      {SELF_REGISTER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>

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
                      placeholder="Contoh: 60302772"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-school-id"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      ID Sekolah (Otomatis dari NPSN) *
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
                      placeholder="Contoh: sch-60302772"
                      className={`${inputClass} font-mono`}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="reg-nama-sekolah"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Nama Satuan Pendidikan *
                    </label>
                    <input
                      id="reg-nama-sekolah"
                      required
                      type="text"
                      value={regNamaSekolah}
                      onChange={(e) => setRegNamaSekolah(e.target.value)}
                      placeholder="Contoh: SD Negeri 03 Nabire"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-jenjang"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Jenjang Sekolah *
                    </label>
                    <select
                      id="reg-jenjang"
                      value={regJenjang}
                      onChange={(e) => setRegJenjang(e.target.value as JenjangSekolah)}
                      className={inputClass}
                    >
                      {JENJANG_OPTIONS.map((j) => (
                        <option key={j} value={j}>
                          {j}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="reg-jabatan"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Jabatan
                    </label>
                    <input
                      id="reg-jabatan"
                      type="text"
                      value={regJabatan}
                      onChange={(e) => {
                        setRegJabatan(e.target.value);
                        setRegJabatanTouched(true);
                      }}
                      placeholder="Operator Sekolah"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-username"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Username Login *
                    </label>
                    <input
                      id="reg-username"
                      required
                      autoComplete="username"
                      type="text"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="Contoh: op.60302772"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Email (Opsional)
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="operator@sekolah.sch.id"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Kata Sandi *
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        type={showRegPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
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
                  <div>
                    <label
                      htmlFor="reg-confirm-password"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Konfirmasi Kata Sandi *
                    </label>
                    <input
                      id="reg-confirm-password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      type={showRegPassword ? 'text' : 'password'}
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      className={inputClass}
                    />
                  </div>

                  {!hasSheetConnection ? (
                    <div className="sm:col-span-2 rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
                      <label
                        htmlFor="reg-webapp-url"
                        className="flex items-center gap-1.5 text-xs font-medium text-slate-800"
                      >
                        <Link2 className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                        <span>URL Web App Google Apps Script Dinas (Opsional)</span>
                      </label>
                      <input
                        id="reg-webapp-url"
                        type="url"
                        value={regWebAppUrl}
                        onChange={(e) => setRegWebAppUrl(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className={`${inputClass} font-mono text-xs`}
                      />
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Isi jika Anda sudah memiliki tautan Google Sheet Dinas agar akun otomatis
                        tercatat di database Google Sheet. Boleh dikosongkan dan diatur nanti.
                      </p>
                    </div>
                  ) : (
                    <div className="sm:col-span-2 rounded-lg bg-emerald-50/70 border border-emerald-200 px-3 py-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-emerald-900 font-medium inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          Terhubung ke Database Google Sheet — akun akan otomatis tersimpan
                        </span>
                        {allowCustomSheetUrlOnRegister && (
                          <button
                            type="button"
                            onClick={() => setShowCustomUrlInput((v) => !v)}
                            className="text-xs font-medium text-blue-700 hover:underline cursor-pointer shrink-0"
                          >
                            {showCustomUrlInput ? 'Tutup' : 'Ubah URL'}
                          </button>
                        )}
                      </div>
                      {allowCustomSheetUrlOnRegister && showCustomUrlInput && (
                        <input
                          id="reg-webapp-url"
                          type="url"
                          value={regWebAppUrl}
                          onChange={(e) => setRegWebAppUrl(e.target.value)}
                          placeholder="https://script.google.com/macros/s/.../exec"
                          className={`${inputClass} font-mono text-xs`}
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    data-testid="submit-operator-registration-btn"
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0d7a6c] hover:bg-[#096055] rounded-lg transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>
                      {isSubmitting
                        ? 'Mendaftarkan & Menyiapkan Barcode...'
                        : 'Daftar & Scan Barcode Authenticator'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={backToLoginView}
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
                className="bg-white border border-slate-200/90 rounded-2xl p-8 shadow-sm space-y-5"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#0F2544]/8 text-[#154c8a] flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#0F2544]">Masuk Operator Sekolah</h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Masuk menggunakan username atau email serta kata sandi, lalu verifikasi 6
                      digit kode Authenticator untuk langsung ke halaman pengisian data.
                    </p>
                  </div>
                </div>

                {infoBanner && (
                  <div
                    role="status"
                    data-testid="post-scan-login-banner"
                    className="flex items-start gap-2.5 p-3.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#0d7a6c] shrink-0 mt-0.5" />
                    <span>{infoBanner}</span>
                  </div>
                )}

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
                      placeholder="Contoh: op.60302772"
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
                    data-testid="submit-login-btn"
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#154c8a] hover:bg-[#103b6d] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting
                      ? 'Memverifikasi Akun...'
                      : 'Masuk & Verifikasi Kode Authenticator'}
                  </button>

                  <button
                    type="button"
                    onClick={openRegistrationView}
                    data-testid="open-school-registration-btn"
                    className="w-full py-2.5 px-4 text-sm font-semibold text-[#0d7a6c] bg-teal-50/90 hover:bg-teal-100/90 border border-teal-200 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Daftar / Registrasi Operator Sekolah</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                  Belum memiliki akun? Klik{' '}
                  <strong className="font-semibold text-slate-700">
                    Daftar / Registrasi Operator Sekolah
                  </strong>{' '}
                  untuk mendaftar, scan barcode Authenticator, lalu masuk ke halaman pengisian data.
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/80 py-4 px-6 text-center text-xs text-slate-500">
        SIMLAPOR Satdik · Administrasi Laporan Bulanan Satuan Pendidikan
      </footer>
    </div>
  );
}
