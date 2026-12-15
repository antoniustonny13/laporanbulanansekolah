import { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Building2,
  Users,
  GraduationCap,
  Briefcase,
  Warehouse,
  FileText,
  Download,
  ShieldCheck,
  RefreshCw,
  UploadCloud,
  Save,
  LogOut,
  Menu,
  X,
  Settings,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  BULAN_ID,
  ROLE_LABELS,
  type MonthlyReportData,
  type MonthlyTrendPoint,
  type NavSection,
  type OperatorAccount,
  type SheetSyncConfig,
  type SyncLogEntry,
  canEditSection,
  canViewSheetConnectionGuide,
  createEmptyReport,
  formatPeriodeLabel,
} from './types/report';
import {
  SessionExpiredError,
  copyReportFromMonth,
  getAuthStatus,
  getMonthlyReport,
  listOperators,
  logoutOperator,
  pullFromGoogleSheet,
  pushToGoogleSheet,
  saveMonthlyReport,
} from './services/apiClient';
import { exportReportPdf } from './services/pdfExport';
import { OperatorAuthScreen } from './components/OperatorAuthScreen';
import { ConfirmDialog } from './components/ConfirmDialog';
import { SheetSyncModal } from './components/SheetSyncModal';
import { DashboardView } from './components/DashboardView';
import { IdentitasSekolahView } from './components/IdentitasSekolahView';
import { KeadaanSiswaView } from './components/KeadaanSiswaView';
import { KeadaanGuruView } from './components/KeadaanGuruView';
import { KeadaanTendikView } from './components/KeadaanTendikView';
import { KeadaanSaprasView } from './components/KeadaanSaprasView';
import { SuratPengantarView } from './components/SuratPengantarView';
import { PusatUnduhanView } from './components/PusatUnduhanView';
import { ManajemenOperatorView } from './components/ManajemenOperatorView';

function getCurrentPeriode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

const NAV_ITEMS: { id: NavSection; label: string; code: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', code: 'A', icon: LayoutDashboard },
  { id: 'identitas', label: 'Identitas Sekolah', code: 'B', icon: Building2 },
  { id: 'siswa', label: 'Keadaan Siswa', code: 'C', icon: Users },
  { id: 'guru', label: 'Keadaan Guru', code: 'D', icon: GraduationCap },
  { id: 'tendik', label: 'Keadaan Tendik', code: 'E', icon: Briefcase },
  { id: 'sapras', label: 'Keadaan Sarpras', code: 'F', icon: Warehouse },
  { id: 'surat', label: 'Surat Pengantar', code: 'S', icon: FileText },
  { id: 'unduhan', label: 'Pusat Unduhan', code: 'U', icon: Download },
  { id: 'operator', label: 'Manajemen Pengguna', code: 'P', icon: ShieldCheck },
];

export default function App() {
  // Server-backed operator auth state (no Google Sign-In)
  const [isCheckingStatus, setIsCheckingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [loginSchoolName, setLoginSchoolName] = useState('');
  const [currentUser, setCurrentUser] = useState<OperatorAccount | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Workspace navigation & period state
  const [periode, setPeriode] = useState<string>(getCurrentPeriode());
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Report & operator state
  const [report, setReport] = useState<MonthlyReportData>(() =>
    createEmptyReport(getCurrentPeriode())
  );
  const [operators, setOperators] = useState<OperatorAccount[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [monthlyTrends, setMonthlyTrends] = useState<MonthlyTrendPoint[]>([]);
  const [availablePeriods, setAvailablePeriods] = useState<string[]>([]);
  const [sheetConfig, setSheetConfig] = useState<SheetSyncConfig>({
    webAppUrl: '',
    spreadsheetUrl: '',
    spreadsheetTitle: 'Database Laporan Bulanan Satuan Pendidikan',
  });
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Busy / feedback states
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [sheetSettingsOpen, setSheetSettingsOpen] = useState(false);
  const [pushConfirmOpen, setPushConfirmOpen] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const handleSessionExpired = useCallback((msg?: string) => {
    setCurrentUser(null);
    setAuthNotice(msg || 'Sesi login telah berakhir. Silakan masuk kembali.');
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    setIsCheckingStatus(true);
    try {
      const status = await getAuthStatus();
      setNeedsSetup(status.needsSetup);
      setLoginSchoolName(status.schoolName || '');
    } catch {
      setNeedsSetup(false);
    } finally {
      setIsCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const loadWorkspaceData = useCallback(
    async (targetPeriode: string) => {
      setIsLoadingData(true);
      setWorkspaceError(null);
      try {
        const [bundle, ops] = await Promise.all([
          getMonthlyReport(targetPeriode),
          listOperators(),
        ]);
        setReport(bundle.report);
        setMonthlyTrends(bundle.monthlyTrends);
        setAvailablePeriods(bundle.availablePeriods);
        setSyncLogs(bundle.syncLogs);
        setSheetConfig(bundle.sheetConfig);
        setOperators(ops);
        setHasUnsavedChanges(false);
      } catch (err: any) {
        if (err instanceof SessionExpiredError) {
          handleSessionExpired(err.message);
        } else {
          setWorkspaceError(err?.message || 'Gagal memuat data laporan bulanan.');
        }
      } finally {
        setIsLoadingData(false);
      }
    },
    [handleSessionExpired]
  );

  const refreshOperators = useCallback(async () => {
    try {
      const ops = await listOperators();
      setOperators(ops);
      if (currentUser) {
        const updatedSelf = ops.find((o) => o.id === currentUser.id);
        if (updatedSelf) setCurrentUser(updatedSelf);
      }
    } catch (err: any) {
      if (err instanceof SessionExpiredError) {
        handleSessionExpired(err.message);
      }
    }
  }, [currentUser, handleSessionExpired]);

  const handleAuthenticated = async (user: OperatorAccount) => {
    setCurrentUser(user);
    setAuthNotice(null);
    setNeedsSetup(false);
    await loadWorkspaceData(periode);
  };

  const handleLogout = async () => {
    await logoutOperator();
    setCurrentUser(null);
    setHasUnsavedChanges(false);
    setActiveSection('dashboard');
    await refreshAuthStatus();
  };

  const handleChangePeriode = async (nextPeriode: string) => {
    setPeriode(nextPeriode);
    if (currentUser) {
      await loadWorkspaceData(nextPeriode);
    }
  };

  const handleSaveReport = async (): Promise<boolean> => {
    setIsSaving(true);
    setWorkspaceError(null);
    try {
      const res = await saveMonthlyReport(periode, report);
      setReport(res.report);
      setMonthlyTrends(res.monthlyTrends);
      setAvailablePeriods(res.availablePeriods);
      setHasUnsavedChanges(false);
      showToast(`Data laporan ${formatPeriodeLabel(periode)} berhasil disimpan.`);
      return true;
    } catch (err: any) {
      if (err instanceof SessionExpiredError) {
        handleSessionExpired(err.message);
      } else {
        setWorkspaceError(err?.message || 'Gagal menyimpan data laporan.');
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handlePullFromSheet = async () => {
    if (!sheetConfig.webAppUrl) {
      setSheetSettingsOpen(true);
      return;
    }
    setIsSyncingSheet(true);
    setWorkspaceError(null);
    try {
      const bundle = await pullFromGoogleSheet(periode);
      setReport(bundle.report);
      setMonthlyTrends(bundle.monthlyTrends);
      setAvailablePeriods(bundle.availablePeriods);
      setSyncLogs(bundle.syncLogs);
      setSheetConfig(bundle.sheetConfig);
      setHasUnsavedChanges(false);
      showToast(`Berhasil menarik data ${formatPeriodeLabel(periode)} dari Google Sheets.`);
    } catch (err: any) {
      if (err instanceof SessionExpiredError) {
        handleSessionExpired(err.message);
      } else {
        setWorkspaceError(err?.message || 'Gagal menarik data dari Google Sheets.');
      }
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const handleRequestPush = () => {
    if (!sheetConfig.webAppUrl) {
      setSheetSettingsOpen(true);
      return;
    }
    setPushConfirmOpen(true);
  };

  const handleConfirmPushToSheet = async () => {
    setIsSyncingSheet(true);
    setWorkspaceError(null);
    try {
      // Save latest local changes to server before pushing to Google Sheets
      if (hasUnsavedChanges) {
        const ok = await handleSaveReport();
        if (!ok) {
          setPushConfirmOpen(false);
          return;
        }
      }
      const res = await pushToGoogleSheet(periode);
      setSyncLogs(res.syncLogs);
      setPushConfirmOpen(false);
      showToast(`Data ${formatPeriodeLabel(periode)} berhasil dikirim ke Google Sheets.`);
    } catch (err: any) {
      setPushConfirmOpen(false);
      if (err instanceof SessionExpiredError) {
        handleSessionExpired(err.message);
      } else {
        setWorkspaceError(err?.message || 'Gagal mengirim data ke Google Sheets.');
      }
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const handleCopyFromPreviousMonth = async (sourcePeriode: string) => {
    setIsSaving(true);
    setWorkspaceError(null);
    try {
      const res = await copyReportFromMonth(periode, sourcePeriode);
      setReport(res.report);
      setMonthlyTrends(res.monthlyTrends);
      setAvailablePeriods(res.availablePeriods);
      setHasUnsavedChanges(false);
      showToast(
        `Data ${formatPeriodeLabel(sourcePeriode)} berhasil disalin ke ${formatPeriodeLabel(periode)}.`
      );
    } catch (err: any) {
      if (err instanceof SessionExpiredError) {
        handleSessionExpired(err.message);
      } else {
        setWorkspaceError(err?.message || 'Gagal menyalin data bulan sebelumnya.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const updateReport = (updater: (prev: MonthlyReportData) => MonthlyReportData) => {
    setReport((prev) => updater(prev));
    setHasUnsavedChanges(true);
  };

  if (isCheckingStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Memuat sistem SIMLAPOR Satdik...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <OperatorAuthScreen
        needsSetup={needsSetup}
        schoolName={loginSchoolName}
        notice={authNotice}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const currentRole = currentUser.peran;
  const [selectedYear, selectedMonth] = periode.split('-');
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];
  const canConfigureSheet =
    currentRole === 'admin_dinas' || currentRole === 'operator_sekolah';
  const canPushAny =
    currentRole === 'admin_dinas' ||
    currentRole === 'operator_sekolah' ||
    currentRole === 'kepala_sekolah' ||
    currentRole === 'operator_sarpras';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (260px) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[260px] bg-white border-r border-slate-200 flex flex-col shrink-0 transition-transform lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-2">
          <span className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            SIMLAPOR Satdik
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu"
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Period Selector */}
        <div className="p-4 border-b border-slate-200 space-y-2">
          <label className="block text-[11px] font-semibold text-slate-500">
            Periode Laporan Bulanan
          </label>
          <div className="grid grid-cols-5 gap-1.5">
            <select
              aria-label="Pilih Bulan"
              value={selectedMonth}
              onChange={(e) => handleChangePeriode(`${selectedYear}-${e.target.value}`)}
              className="col-span-3 px-2 py-1.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {BULAN_ID.map((name, idx) => {
                const val = String(idx + 1).padStart(2, '0');
                return (
                  <option key={val} value={val}>
                    {name}
                  </option>
                );
              })}
            </select>
            <select
              aria-label="Pilih Tahun"
              value={selectedYear}
              onChange={(e) => handleChangePeriode(`${e.target.value}-${selectedMonth}`)}
              className="col-span-2 px-2 py-1.5 text-xs font-mono font-medium bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {yearOptions.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-blue-700' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`font-mono text-[11px] ${
                    isActive ? 'text-blue-700' : 'text-slate-400'
                  }`}
                >
                  {item.code}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Operator Profile Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3 bg-slate-50/70">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">{currentUser.nama}</p>
            <p className="text-[11px] text-blue-700 font-medium truncate">
              {ROLE_LABELS[currentRole]}
            </p>
            <p className="text-[11px] text-slate-500 font-mono truncate">@{currentUser.username}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSheetSettingsOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3 h-3" />
              Atur Sheet
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline truncate max-w-[180px]">
                {report.identitas.namaSekolah || sheetConfig.spreadsheetTitle}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {activeNavMeta.label}
              </span>
              <span className="text-slate-300 hidden md:inline">·</span>
              <span className="text-xs font-mono text-slate-500 hidden md:inline whitespace-nowrap">
                {formatPeriodeLabel(periode)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasUnsavedChanges && canPushAny && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveReport}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isSyncingSheet}
              onClick={handlePullFromSheet}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Tarik Sheet</span>
            </button>
            <button
              type="button"
              disabled={isSyncingSheet || !canPushAny}
              onClick={handleRequestPush}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Kirim ke Sheet</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto space-y-5">
          {toast && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{toast}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {workspaceError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Perhatian</p>
                  <p className="mt-0.5">{workspaceError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="text-red-700 hover:text-red-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isLoadingData ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-8 w-64 bg-slate-200 rounded-lg" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-32 bg-white border border-slate-200 rounded-xl p-5" />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-xl" />
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  report={report}
                  sheetConfig={sheetConfig}
                  monthlyTrends={monthlyTrends}
                  syncLogs={syncLogs}
                  availablePeriods={availablePeriods}
                  hasUnsavedChanges={hasUnsavedChanges}
                  isSyncing={isSyncingSheet}
                  canPush={canPushAny}
                  onPull={handlePullFromSheet}
                  onRequestPush={handleRequestPush}
                  onOpenSheetSettings={() => setSheetSettingsOpen(true)}
                  onNavigate={setActiveSection}
                  onExportFullPdf={() => exportReportPdf(report, 'lengkap')}
                  onCopyFromPreviousMonth={handleCopyFromPreviousMonth}
                />
              )}

              {activeSection === 'identitas' && (
                <IdentitasSekolahView
                  data={report.identitas}
                  canEdit={canEditSection(currentRole, 'identitas')}
                  onChange={(identitas) => updateReport((prev) => ({ ...prev, identitas }))}
                  onExportPdf={() => exportReportPdf(report, 'B')}
                />
              )}

              {activeSection === 'siswa' && (
                <KeadaanSiswaView
                  siswaTingkat={report.siswaTingkat}
                  siswaAgama={report.siswaAgama}
                  siswaOap={report.siswaOap}
                  siswaDoMengulang={report.siswaDoMengulang}
                  canEdit={canEditSection(currentRole, 'siswa')}
                  onChangeTingkat={(siswaTingkat) =>
                    updateReport((prev) => ({ ...prev, siswaTingkat }))
                  }
                  onChangeAgama={(siswaAgama) =>
                    updateReport((prev) => ({ ...prev, siswaAgama }))
                  }
                  onChangeOap={(siswaOap) => updateReport((prev) => ({ ...prev, siswaOap }))}
                  onChangeDoMengulang={(siswaDoMengulang) =>
                    updateReport((prev) => ({ ...prev, siswaDoMengulang }))
                  }
                  onExportPdf={() => exportReportPdf(report, 'C')}
                />
              )}

              {activeSection === 'guru' && (
                <KeadaanGuruView
                  rows={report.guru}
                  canEdit={canEditSection(currentRole, 'guru')}
                  onChange={(guru) => updateReport((prev) => ({ ...prev, guru }))}
                  onExportPdf={() => exportReportPdf(report, 'D')}
                />
              )}

              {activeSection === 'tendik' && (
                <KeadaanTendikView
                  rows={report.tendik}
                  canEdit={canEditSection(currentRole, 'tendik')}
                  onChange={(tendik) => updateReport((prev) => ({ ...prev, tendik }))}
                  onExportPdf={() => exportReportPdf(report, 'E')}
                />
              )}

              {activeSection === 'sapras' && (
                <KeadaanSaprasView
                  ruangan={report.saprasRuangan}
                  sarana={report.saprasSarana}
                  canEdit={canEditSection(currentRole, 'sapras')}
                  onChangeRuangan={(saprasRuangan) =>
                    updateReport((prev) => ({ ...prev, saprasRuangan }))
                  }
                  onChangeSarana={(saprasSarana) =>
                    updateReport((prev) => ({ ...prev, saprasSarana }))
                  }
                  onExportPdf={() => exportReportPdf(report, 'sapras')}
                />
              )}

              {activeSection === 'surat' && (
                <SuratPengantarView
                  report={report}
                  canEdit={canEditSection(currentRole, 'surat')}
                  onChange={(suratPengantar) =>
                    updateReport((prev) => ({ ...prev, suratPengantar }))
                  }
                  onExportPdf={() => exportReportPdf(report, 'surat')}
                />
              )}

              {activeSection === 'unduhan' && <PusatUnduhanView report={report} />}

              {activeSection === 'operator' && (
                <ManajemenOperatorView
                  operators={operators}
                  currentUser={currentUser}
                  defaultNpsn={report.identitas.npsn}
                  defaultSekolah={report.identitas.namaSekolah}
                  canManage={canEditSection(currentRole, 'operator')}
                  onRefreshOperators={refreshOperators}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Google Sheets Apps Script Config Modal */}
      <SheetSyncModal
        open={sheetSettingsOpen}
        config={sheetConfig}
        canConfigure={canConfigureSheet}
        showConnectionGuide={canViewSheetConnectionGuide(currentRole)}
        onSaved={(next) => {
          setSheetConfig(next);
          showToast('Konfigurasi koneksi Google Sheets berhasil disimpan.');
        }}
        onClose={() => setSheetSettingsOpen(false)}
      />

      {/* Confirmation Dialog for Pushing Data to Google Sheets */}
      <ConfirmDialog
        open={pushConfirmOpen}
        title="Konfirmasi Kirim Data ke Google Sheets"
        description={`Data laporan periode ${formatPeriodeLabel(periode)} akan dikirim dan diperbarui pada spreadsheet "${sheetConfig.spreadsheetTitle}".`}
        details={[
          `Identitas Sekolah: ${report.identitas.namaSekolah || '(Belum diisi)'} · NPSN ${report.identitas.npsn || '-'}`,
          `Keadaan Siswa: ${report.siswaTingkat.length} kelas · Agama ${report.siswaAgama.length} baris · OAP ${report.siswaOap.length} baris · DO/Mengulang ${report.siswaDoMengulang.length} baris`,
          `SDM: ${report.guru.length} Guru · ${report.tendik.length} Tendik`,
          `Sarpras: ${report.saprasRuangan.length} Ruangan · ${report.saprasSarana.length} Jenis Sarana`,
          `Operator Pengirim: ${currentUser.nama} (@${currentUser.username} · ${ROLE_LABELS[currentRole]})`,
        ]}
        confirmLabel="Konfirmasi Kirim ke Sheet"
        isBusy={isSyncingSheet || isSaving}
        onConfirm={handleConfirmPushToSheet}
        onCancel={() => setPushConfirmOpen(false)}
      />
    </div>
  );
}
