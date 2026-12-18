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
  KeyRound,
  Plus,
  Copy,
  PanelLeftClose,
} from 'lucide-react';
import {
  BULAN_ID,
  JENJANG_OPTIONS,
  ROLE_LABELS,
  type JenjangFilter,
  type JenjangSekolah,
  type MonthlyReportData,
  type MonthlyTrendPoint,
  type NavSection,
  type OperatorAccount,
  type SchoolSummaryItem,
  type SheetSyncConfig,
  type SyncLogEntry,
  canEditSection,
  canViewSheetConnectionGuide,
  canViewUserManagement,
  createEmptyReport,
  formatPeriodeLabel,
} from './types/report';
import {
  SessionExpiredError,
  changeOwnPassword,
  copyReportFromMonth,
  createSchool,
  getAuthStatus,
  getMonthlyReport,
  listOperators,
  logoutOperator,
  pullFromGoogleSheet,
  pushToGoogleSheet,
  saveMonthlyReport,
} from './services/apiClient';
import { exportReportPdf } from './services/pdfExport';
import { syncIdentitasToSuratPengantar } from './utils/reportDefaults';
import {
  resolveDefaultAdminSchoolId,
  resolveOpenEntryAction,
} from './utils/schoolScope';
import { OperatorAuthScreen } from './components/OperatorAuthScreen';
import { ConfirmDialog } from './components/ConfirmDialog';
import { SheetSyncModal } from './components/SheetSyncModal';
import { SheetProgressModal, useSheetSyncProgress } from './components/SheetProgressModal';
import { buildSyncBreakdownFromReport } from './utils/sheetSyncProgress';
import { AdminFilterBar } from './components/AdminFilterBar';
import { DashboardView } from './components/DashboardView';
import { IdentitasSekolahView } from './components/IdentitasSekolahView';
import { KeadaanSiswaView } from './components/KeadaanSiswaView';
import { KeadaanGuruView } from './components/KeadaanGuruView';
import { KeadaanTendikView } from './components/KeadaanTendikView';
import { KeadaanSaprasView } from './components/KeadaanSaprasView';
import { SuratPengantarView } from './components/SuratPengantarView';
import { PusatUnduhanView } from './components/PusatUnduhanView';
import { ManajemenOperatorView } from './components/ManajemenOperatorView';
import { SalinDataView } from './components/SalinDataView';
import { LoginSuccessPopup } from './components/LoginSuccessPopup';
import { type PeriodDataSummary } from './utils/periodCopy';
import {
  type LoginPopupSource,
  type LoginSuccessPopupData,
  buildLoginSuccessPopupData,
  toggleSidebarForViewport,
} from './utils/loginPopup';
import { resolvePostLoginSection } from './utils/totpClient';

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
  { id: 'salin', label: 'Salin Data', code: 'K', icon: Copy },
  { id: 'surat', label: 'Surat Pengantar', code: 'S', icon: FileText },
  { id: 'unduhan', label: 'Pusat Unduhan', code: 'U', icon: Download },
  { id: 'operator', label: 'Manajemen Pengguna', code: 'P', icon: ShieldCheck },
];

export default function App() {
  // Server-backed operator auth state (no Google Sign-In)
  const [isCheckingStatus, setIsCheckingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [hasSheetConnection, setHasSheetConnection] = useState(false);
  const [allowCustomSheetUrlOnRegister, setAllowCustomSheetUrlOnRegister] = useState(true);
  const [loginSchoolName, setLoginSchoolName] = useState('');
  const [currentUser, setCurrentUser] = useState<OperatorAccount | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Workspace navigation & period state
  const [periode, setPeriode] = useState<string>(getCurrentPeriode());
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('simlapor_sidebar_open');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loginPopup, setLoginPopup] = useState<LoginSuccessPopupData | null>(null);

  // Admin Jenjang & School filter state
  const [adminJenjang, setAdminJenjang] = useState<JenjangFilter>('ALL');
  const [adminSchoolId, setAdminSchoolId] = useState<string>('ALL');
  const [scopeMode, setScopeMode] = useState<'single' | 'aggregate'>('single');
  const [activeSchoolId, setActiveSchoolId] = useState<string | null>(null);
  const [allSchools, setAllSchools] = useState<SchoolSummaryItem[]>([]);
  const [filteredSchools, setFilteredSchools] = useState<SchoolSummaryItem[]>([]);

  // Report & operator state
  const [report, setReport] = useState<MonthlyReportData>(() =>
    createEmptyReport(getCurrentPeriode())
  );
  const [operators, setOperators] = useState<OperatorAccount[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [monthlyTrends, setMonthlyTrends] = useState<MonthlyTrendPoint[]>([]);
  const [availablePeriods, setAvailablePeriods] = useState<string[]>([]);
  const [periodSummaries, setPeriodSummaries] = useState<PeriodDataSummary[]>([]);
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
  const sheetProgress = useSheetSyncProgress();

  // Admin: Add New School / Pick School for Data Entry modals
  const [newSchoolModalOpen, setNewSchoolModalOpen] = useState(false);
  const [newSchoolJenjang, setNewSchoolJenjang] = useState<JenjangSekolah>('SD');
  const [newSchoolNama, setNewSchoolNama] = useState('');
  const [newSchoolNpsn, setNewSchoolNpsn] = useState('');
  const [newSchoolKepsek, setNewSchoolKepsek] = useState('');
  const [newSchoolNipKepsek, setNewSchoolNipKepsek] = useState('');
  const [newSchoolError, setNewSchoolError] = useState<string | null>(null);
  const [isCreatingSchool, setIsCreatingSchool] = useState(false);
  const [pickSchoolModalOpen, setPickSchoolModalOpen] = useState(false);

  // Self password modal for school-level users (who don't see Manajemen Pengguna)
  const [ownPassOpen, setOwnPassOpen] = useState(false);
  const [ownCurrentPass, setOwnCurrentPass] = useState('');
  const [ownNewPass, setOwnNewPass] = useState('');
  const [ownConfirmPass, setOwnConfirmPass] = useState('');
  const [ownPassError, setOwnPassError] = useState<string | null>(null);
  const [isSavingPass, setIsSavingPass] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const handleToggleBurgerMenu = useCallback(() => {
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    const next = toggleSidebarForViewport(
      { desktopOpen: desktopSidebarOpen, mobileOpen: mobileMenuOpen },
      isDesktop
    );
    setDesktopSidebarOpen(next.desktopOpen);
    setMobileMenuOpen(next.mobileOpen);
    try {
      window.localStorage.setItem('simlapor_sidebar_open', String(next.desktopOpen));
    } catch {
      // Ignore storage restrictions
    }
  }, [desktopSidebarOpen, mobileMenuOpen]);

  const handleHideDesktopSidebar = useCallback(() => {
    setDesktopSidebarOpen(false);
    setMobileMenuOpen(false);
    try {
      window.localStorage.setItem('simlapor_sidebar_open', 'false');
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const handleSessionExpired = useCallback((msg?: string) => {
    setCurrentUser(null);
    setLoginPopup(null);
    setAuthNotice(msg || 'Sesi login telah berakhir. Silakan masuk kembali.');
  }, []);

  const refreshAuthStatus = useCallback(async (silent = false) => {
    if (!silent) setIsCheckingStatus(true);
    try {
      const status = await getAuthStatus();
      setNeedsSetup(status.needsSetup);
      setHasSheetConnection(Boolean(status.hasSheetConnection));
      setAllowCustomSheetUrlOnRegister(
        status.allowCustomSheetUrlOnRegister !== undefined
          ? Boolean(status.allowCustomSheetUrlOnRegister)
          : !status.hasSheetConnection
      );
      setLoginSchoolName(status.schoolName || '');
    } catch {
      if (!silent) setNeedsSetup(false);
    } finally {
      if (!silent) setIsCheckingStatus(false);
    }
  }, []);

  const handleRegistrationComplete = useCallback(
    (pulledSchoolName?: string) => {
      setNeedsSetup(false);
      setHasSheetConnection(true);
      if (pulledSchoolName) {
        setLoginSchoolName(pulledSchoolName);
      }
      void refreshAuthStatus(true);
    },
    [refreshAuthStatus]
  );

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const loadWorkspaceData = useCallback(
    async (
      targetPeriode: string,
      opts?: {
        user?: OperatorAccount | null;
        jenjang?: JenjangFilter;
        schoolId?: string;
      }
    ) => {
      const effectiveUser = opts?.user !== undefined ? opts.user : currentUser;
      const isAdminUser = effectiveUser ? canViewUserManagement(effectiveUser.peran) : false;
      const targetJenjang = opts?.jenjang ?? adminJenjang;
      const targetSchoolId = opts?.schoolId ?? adminSchoolId;

      setIsLoadingData(true);
      setWorkspaceError(null);
      try {
        const bundlePromise = getMonthlyReport(
          targetPeriode,
          isAdminUser ? { jenjang: targetJenjang, schoolId: targetSchoolId } : undefined
        );
        const opsPromise = isAdminUser ? listOperators() : Promise.resolve<OperatorAccount[]>([]);

        const [bundle, ops] = await Promise.all([bundlePromise, opsPromise]);
        setReport(bundle.report);
        setMonthlyTrends(bundle.monthlyTrends);
        setAvailablePeriods(bundle.availablePeriods);
        setPeriodSummaries(bundle.periodSummaries || []);
        setSyncLogs(bundle.syncLogs);
        setSheetConfig(bundle.sheetConfig);
        setScopeMode(bundle.scopeMode || 'single');
        setActiveSchoolId(bundle.activeSchoolId ?? null);
        setAllSchools(bundle.schools || []);
        setFilteredSchools(bundle.filteredSchools || []);
        if (isAdminUser) {
          setOperators(ops);
        } else {
          setOperators([]);
        }
        setHasUnsavedChanges(false);
        return bundle;
      } catch (err: any) {
        if (err instanceof SessionExpiredError) {
          handleSessionExpired(err.message);
        } else {
          setWorkspaceError(err?.message || 'Gagal memuat data laporan bulanan.');
        }
        return null;
      } finally {
        setIsLoadingData(false);
      }
    },
    [currentUser, adminJenjang, adminSchoolId, handleSessionExpired]
  );

  const refreshOperators = useCallback(async () => {
    if (!currentUser || !canViewUserManagement(currentUser.peran)) return;
    try {
      const [ops, bundle] = await Promise.all([
        listOperators(),
        getMonthlyReport(periode, { jenjang: adminJenjang, schoolId: adminSchoolId }),
      ]);
      setOperators(ops);
      setAllSchools(bundle.schools || []);
      setFilteredSchools(bundle.filteredSchools || []);
      const updatedSelf = ops.find((o) => o.id === currentUser.id);
      if (updatedSelf) setCurrentUser(updatedSelf);
    } catch (err: any) {
      if (err instanceof SessionExpiredError) {
        handleSessionExpired(err.message);
      }
    }
  }, [currentUser, periode, adminJenjang, adminSchoolId, handleSessionExpired]);

  const handleAuthenticated = async (
    user: OperatorAccount,
    opts?: {
      initialSection?: NavSection;
      welcomeToast?: string;
      source?: LoginPopupSource;
    }
  ) => {
    const isAdminUser = canViewUserManagement(user.peran);
    const initialJenjang: JenjangFilter = 'ALL';
    const initialSchoolId = isAdminUser ? 'ALL' : user.schoolId || 'ALL';
    setCurrentUser(user);
    setAuthNotice(null);
    setNeedsSetup(false);
    setActiveSection(opts?.initialSection || resolvePostLoginSection(user.peran));
    setAdminJenjang(initialJenjang);
    setAdminSchoolId(initialSchoolId);
    setLoginPopup(
      buildLoginSuccessPopupData(user, periode, {
        source: opts?.source || 'login',
        extraNote: opts?.welcomeToast,
      })
    );
    const bundle = await loadWorkspaceData(periode, {
      user,
      jenjang: initialJenjang,
      schoolId: initialSchoolId,
    });
    if (isAdminUser && bundle) {
      const defaultSchoolId = resolveDefaultAdminSchoolId(bundle.schools || []);
      if (defaultSchoolId !== 'ALL') {
        setAdminSchoolId(defaultSchoolId);
        await loadWorkspaceData(periode, {
          user,
          jenjang: initialJenjang,
          schoolId: defaultSchoolId,
        });
      }
    }
  };

  const handleLogout = async () => {
    await logoutOperator();
    setCurrentUser(null);
    setLoginPopup(null);
    setOperators([]);
    setAllSchools([]);
    setFilteredSchools([]);
    setPeriodSummaries([]);
    setAdminJenjang('ALL');
    setAdminSchoolId('ALL');
    setActiveSchoolId(null);
    setScopeMode('single');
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

  const handleChangeAdminJenjang = async (nextJenjang: JenjangFilter) => {
    setAdminJenjang(nextJenjang);
    // Keep selected school only if it matches the newly chosen Jenjang; otherwise return to aggregate
    let nextSchool = adminSchoolId;
    if (nextSchool !== 'ALL' && nextJenjang !== 'ALL') {
      const match = allSchools.find((s) => s.schoolId === nextSchool);
      if (!match || match.jenjang !== nextJenjang) {
        nextSchool = 'ALL';
      }
    }
    setAdminSchoolId(nextSchool);
    await loadWorkspaceData(periode, { jenjang: nextJenjang, schoolId: nextSchool });
  };

  const handleChangeAdminSchool = async (nextSchoolId: string) => {
    setAdminSchoolId(nextSchoolId);
    await loadWorkspaceData(periode, { jenjang: adminJenjang, schoolId: nextSchoolId });
  };

  const openNewSchoolModal = () => {
    setNewSchoolError(null);
    setNewSchoolJenjang(adminJenjang === 'ALL' ? 'SD' : adminJenjang);
    setNewSchoolNama('');
    setNewSchoolNpsn('');
    setNewSchoolKepsek('');
    setNewSchoolNipKepsek('');
    setNewSchoolModalOpen(true);
  };

  const handleOpenDataEntry = () => {
    const candidates = filteredSchools.length > 0 ? filteredSchools : allSchools;
    const action = resolveOpenEntryAction(candidates);
    if (action.type === 'select') {
      void handleChangeAdminSchool(action.schoolId);
      showToast('Mode pengisian data dibuka. Anda kini dapat menambah dan mengubah data.');
    } else if (action.type === 'pick') {
      setPickSchoolModalOpen(true);
    } else {
      openNewSchoolModal();
    }
  };

  const handleCreateSchoolSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewSchoolError(null);
    if (newSchoolNama.trim().length < 2) {
      setNewSchoolError('Nama Satuan Pendidikan wajib diisi (minimal 2 karakter).');
      return;
    }
    setIsCreatingSchool(true);
    try {
      const res = await createSchool({
        namaSekolah: newSchoolNama.trim(),
        npsn: newSchoolNpsn.trim(),
        jenjang: newSchoolJenjang,
        namaKepalaSekolah: newSchoolKepsek.trim() || undefined,
        nipKepalaSekolah: newSchoolNipKepsek.trim() || undefined,
        periode,
      });
      const nextJenjang: JenjangFilter =
        adminJenjang !== 'ALL' && adminJenjang !== newSchoolJenjang ? 'ALL' : adminJenjang;
      setAdminJenjang(nextJenjang);
      setAdminSchoolId(res.schoolId);
      setNewSchoolModalOpen(false);
      await loadWorkspaceData(periode, { jenjang: nextJenjang, schoolId: res.schoolId });
      showToast(
        `Sekolah "${res.school.namaSekolah}" berhasil ditambahkan. Mode pengisian data kini aktif.`
      );
    } catch (err: any) {
      if (err instanceof SessionExpiredError) {
        setNewSchoolModalOpen(false);
        handleSessionExpired(err.message);
      } else {
        setNewSchoolError(err?.message || 'Gagal menambahkan satuan pendidikan.');
      }
    } finally {
      setIsCreatingSchool(false);
    }
  };

  const handleSaveReport = async (): Promise<boolean> => {
    if (scopeMode === 'aggregate') {
      setWorkspaceError('Pilih satu sekolah terlebih dahulu untuk menyimpan perubahan data.');
      return false;
    }
    setIsSaving(true);
    setWorkspaceError(null);
    try {
      const res = await saveMonthlyReport(periode, report, activeSchoolId || undefined);
      setReport(res.report);
      setMonthlyTrends(res.monthlyTrends);
      setAvailablePeriods(res.availablePeriods);
      if (res.periodSummaries) {
        setPeriodSummaries(res.periodSummaries);
      }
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
    const targetLabel =
      scopeMode === 'aggregate'
        ? `Semua Sekolah · Periode ${formatPeriodeLabel(periode)}`
        : `${report.identitas.namaSekolah || activeSchoolId || 'Sekolah'} · Periode ${formatPeriodeLabel(periode)}`;
    sheetProgress.start('pull', targetLabel);

    try {
      const bundle = await pullFromGoogleSheet(
        periode,
        scopeMode === 'aggregate' ? 'ALL' : activeSchoolId || undefined,
        currentUser?.peran === 'admin_dinas' ? adminJenjang : undefined
      );
      setReport(bundle.report);
      setMonthlyTrends(bundle.monthlyTrends);
      setAvailablePeriods(bundle.availablePeriods);
      if (bundle.periodSummaries) {
        setPeriodSummaries(bundle.periodSummaries);
      }
      setSyncLogs(bundle.syncLogs);
      setSheetConfig(bundle.sheetConfig);
      if (currentUser?.peran === 'admin_dinas') {
        setAllSchools(bundle.schools || []);
        setFilteredSchools(bundle.filteredSchools || []);
      }
      setHasUnsavedChanges(false);

      const summary =
        bundle.syncSummary ||
        buildSyncBreakdownFromReport('pull', bundle.report, {
          spreadsheetTitle: bundle.sheetConfig.spreadsheetTitle,
          pulledSchoolsCount: bundle.pulledCount,
          schoolId: bundle.activeSchoolId,
        });
      sheetProgress.complete(summary);
    } catch (err: any) {
      if (err instanceof SessionExpiredError) {
        sheetProgress.close();
        handleSessionExpired(err.message);
      } else {
        const msg = err?.message || 'Gagal menarik data dari Google Sheets.';
        sheetProgress.fail(msg);
        setWorkspaceError(msg);
      }
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const handleRequestPush = () => {
    if (scopeMode === 'aggregate') {
      setWorkspaceError('Pilih satu sekolah terlebih dahulu untuk mengirim data ke Google Sheets.');
      return;
    }
    if (!sheetConfig.webAppUrl) {
      setSheetSettingsOpen(true);
      return;
    }
    setPushConfirmOpen(true);
  };

  const handleConfirmPushToSheet = async () => {
    setPushConfirmOpen(false);
    setIsSyncingSheet(true);
    setWorkspaceError(null);
    sheetProgress.start(
      'push',
      `${report.identitas.namaSekolah || activeSchoolId || 'Sekolah'} · Periode ${formatPeriodeLabel(periode)}`
    );
    try {
      if (hasUnsavedChanges) {
        const ok = await handleSaveReport();
        if (!ok) {
          sheetProgress.fail('Gagal menyimpan perubahan lokal sebelum mengirim ke Google Sheets.');
          return;
        }
      }
      const res = await pushToGoogleSheet(periode, activeSchoolId || undefined);
      setSyncLogs(res.syncLogs);
      const summary =
        res.syncSummary ||
        buildSyncBreakdownFromReport('push', report, {
          spreadsheetTitle: sheetConfig.spreadsheetTitle,
          schoolId: activeSchoolId || report.schoolId,
        });
      sheetProgress.complete(summary);
    } catch (err: any) {
      if (err instanceof SessionExpiredError) {
        sheetProgress.close();
        handleSessionExpired(err.message);
      } else {
        const msg = err?.message || 'Gagal mengirim data ke Google Sheets.';
        sheetProgress.fail(msg);
        setWorkspaceError(msg);
      }
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const handleCopyFromPreviousMonth = async (
    sourcePeriode: string,
    targetPeriodeOverride?: string
  ): Promise<PeriodDataSummary | null> => {
    if (scopeMode === 'aggregate') return null;
    const targetPeriode = targetPeriodeOverride || periode;
    setIsSaving(true);
    setWorkspaceError(null);
    try {
      const res = await copyReportFromMonth(
        targetPeriode,
        sourcePeriode,
        activeSchoolId || undefined
      );
      if (targetPeriode !== periode) {
        setPeriode(targetPeriode);
      }
      setReport(res.report);
      setMonthlyTrends(res.monthlyTrends);
      setAvailablePeriods(res.availablePeriods);
      if (res.periodSummaries) {
        setPeriodSummaries(res.periodSummaries);
      }
      setHasUnsavedChanges(false);
      showToast(
        `Data ${formatPeriodeLabel(sourcePeriode)} berhasil disalin ke ${formatPeriodeLabel(targetPeriode)}.`
      );
      return res.copiedSummary ?? null;
    } catch (err: any) {
      if (err instanceof SessionExpiredError) {
        handleSessionExpired(err.message);
      } else {
        setWorkspaceError(err?.message || 'Gagal menyalin data bulan sebelumnya.');
      }
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnPassError(null);
    if (ownNewPass !== ownConfirmPass) {
      setOwnPassError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setIsSavingPass(true);
    try {
      await changeOwnPassword(ownCurrentPass, ownNewPass);
      setOwnPassOpen(false);
      setOwnCurrentPass('');
      setOwnNewPass('');
      setOwnConfirmPass('');
      showToast('Kata sandi akun Anda berhasil diperbarui.');
    } catch (err: any) {
      setOwnPassError(err?.message || 'Gagal mengubah kata sandi.');
    } finally {
      setIsSavingPass(false);
    }
  };

  const updateReport = (updater: (prev: MonthlyReportData) => MonthlyReportData) => {
    if (scopeMode === 'aggregate') return;
    setReport((prev) => updater(prev));
    setHasUnsavedChanges(true);
  };

  if (isCheckingStatus) {
    return (
      <div className="min-h-screen bg-[#f4f7fb] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#154c8a] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Memuat sistem SIMLAPOR Satdik...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <OperatorAuthScreen
        needsSetup={needsSetup}
        hasSheetConnection={hasSheetConnection}
        allowCustomSheetUrlOnRegister={allowCustomSheetUrlOnRegister}
        schoolName={loginSchoolName}
        notice={authNotice}
        onAuthenticated={handleAuthenticated}
        onRegistrationComplete={handleRegistrationComplete}
      />
    );
  }

  const currentRole = currentUser.peran;
  const isAdmin = canViewUserManagement(currentRole);
  const isAggregateView = isAdmin && scopeMode === 'aggregate';

  // Hide Manajemen Pengguna for Operator Sekolah, Kepala Sekolah, and Operator Sarpras
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => item.id !== 'operator' || isAdmin
  );
  const effectiveSection: NavSection =
    activeSection === 'operator' && !isAdmin ? 'dashboard' : activeSection;

  const [selectedYear, selectedMonth] = periode.split('-');
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];
  const activeNavMeta = visibleNavItems.find((n) => n.id === effectiveSection) ?? visibleNavItems[0];
  const canConfigureSheet =
    !isAggregateView && (currentRole === 'admin_dinas' || currentRole === 'operator_sekolah');
  const canPushAny =
    !isAggregateView &&
    (currentRole === 'admin_dinas' ||
      currentRole === 'operator_sekolah' ||
      currentRole === 'kepala_sekolah' ||
      currentRole === 'operator_sarpras');

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0a1b33]/55 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (Deep Civic Navy — collapsible on both Desktop and Mobile) */}
      <aside
        data-testid="workspace-sidebar"
        data-desktop-open={String(desktopSidebarOpen)}
        data-mobile-open={String(mobileMenuOpen)}
        className={`fixed top-0 left-0 z-50 h-screen w-[264px] bg-gradient-to-b from-[#0F2544] via-[#122D54] to-[#0D213D] text-slate-100 border-r border-white/10 flex flex-col shrink-0 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } ${
          desktopSidebarOpen
            ? 'lg:sticky lg:translate-x-0 lg:flex'
            : 'lg:hidden'
        }`}
      >
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-teal-400/15 border border-teal-300/25 text-teal-300 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="text-base font-bold tracking-tight text-white font-display whitespace-nowrap truncate">
              SIMLAPOR Satdik
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu"
            className="lg:hidden p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleHideDesktopSidebar}
            aria-label="Sembunyikan sidebar"
            title="Sembunyikan menu"
            className="hidden lg:inline-flex p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Period Selector */}
        <div className="p-4 border-b border-white/10 space-y-2">
          <label className="block text-[11px] font-medium text-slate-300 tracking-wide">
            Periode Laporan Bulanan
          </label>
          <div className="grid grid-cols-5 gap-1.5">
            <select
              aria-label="Pilih Bulan"
              value={selectedMonth}
              onChange={(e) => handleChangePeriode(`${selectedYear}-${e.target.value}`)}
              className="col-span-3 px-2 py-1.5 text-xs font-medium bg-[#0a1b33]/90 text-white border border-white/15 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-400"
            >
              {BULAN_ID.map((name, idx) => {
                const val = String(idx + 1).padStart(2, '0');
                return (
                  <option key={val} value={val} className="bg-[#0F2544] text-white">
                    {name}
                  </option>
                );
              })}
            </select>
            <select
              aria-label="Pilih Tahun"
              value={selectedYear}
              onChange={(e) => handleChangePeriode(`${e.target.value}-${selectedMonth}`)}
              className="col-span-2 px-2 py-1.5 text-xs font-mono font-medium bg-[#0a1b33]/90 text-white border border-white/15 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-400"
            >
              {yearOptions.map((y) => (
                <option key={y} value={String(y)} className="bg-[#0F2544] text-white">
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = effectiveSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-white/14 text-white shadow-xs ring-1 ring-white/15'
                    : 'text-slate-300 hover:bg-white/7 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-teal-300' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`font-mono text-[11px] ${
                    isActive ? 'text-teal-300' : 'text-slate-400'
                  }`}
                >
                  {item.code}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Operator Profile Footer */}
        <div className="p-4 border-t border-white/10 space-y-3 bg-[#0a1b33]/75">
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">{currentUser.nama}</p>
            <p className="text-[11px] text-teal-300 font-medium truncate">
              {ROLE_LABELS[currentRole]}
            </p>
            {!isAdmin && (currentUser.namaSekolah || currentUser.schoolId) && (
              <p className="text-[11px] text-slate-300 truncate mt-0.5" title={currentUser.namaSekolah}>
                {currentUser.jenjang ? `[${currentUser.jenjang}] ` : ''}
                {currentUser.namaSekolah || currentUser.schoolId}
              </p>
            )}
            <p className="text-[11px] text-slate-400 font-mono truncate">@{currentUser.username}</p>
          </div>
          <div className="space-y-1.5">
            {!isAggregateView && (
              <button
                type="button"
                onClick={() => setSheetSettingsOpen(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 bg-white/8 border border-white/15 hover:bg-white/14 rounded-md whitespace-nowrap transition-colors cursor-pointer"
              >
                <Settings className="w-3 h-3 text-teal-300" />
                Atur Koneksi Sheet
              </button>
            )}
            <div className={`grid gap-1.5 ${!isAdmin ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setOwnPassError(null);
                    setOwnPassOpen(true);
                  }}
                  title="Ubah Kata Sandi"
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 bg-white/8 border border-white/15 hover:bg-white/14 rounded-md whitespace-nowrap transition-colors cursor-pointer"
                >
                  <KeyRound className="w-3 h-3" />
                  Ubah Sandi
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 bg-white/8 border border-white/15 hover:bg-red-500/20 hover:border-red-400/35 hover:text-red-100 rounded-md whitespace-nowrap transition-colors cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                Keluar
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-testid="burger-menu-btn"
              onClick={handleToggleBurgerMenu}
              aria-label={desktopSidebarOpen ? 'Sembunyikan menu navigasi' : 'Tampilkan menu navigasi'}
              aria-expanded={desktopSidebarOpen || mobileMenuOpen}
              title={desktopSidebarOpen ? 'Sembunyikan / Tampilkan Menu' : 'Tampilkan Menu'}
              className="inline-flex items-center justify-center w-9 h-9 -ml-1 text-slate-600 hover:text-[#0F2544] hover:bg-slate-100 border border-slate-200/80 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>
            {!desktopSidebarOpen && (
              <span className="hidden lg:inline-flex items-center gap-1.5 text-sm font-bold tracking-tight text-[#0F2544] font-display whitespace-nowrap shrink-0 pr-2 border-r border-slate-200">
                SIMLAPOR Satdik
              </span>
            )}
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline truncate max-w-[210px]">
                {isAggregateView
                  ? adminJenjang === 'ALL'
                    ? 'Semua Jenjang'
                    : `Jenjang ${adminJenjang}`
                  : report.identitas.namaSekolah || sheetConfig.spreadsheetTitle}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-[#0F2544] truncate">
                {activeNavMeta.label}
              </span>
              <span className="text-slate-300 hidden md:inline">·</span>
              <span className="text-xs font-mono text-teal-800 hidden md:inline whitespace-nowrap">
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
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isSyncingSheet}
              onClick={handlePullFromSheet}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {isAggregateView ? 'Tarik Semua Sheet' : 'Tarik Sheet'}
              </span>
            </button>
            {!isAggregateView && (
              <button
                type="button"
                disabled={isSyncingSheet || !canPushAny}
                onClick={handleRequestPush}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#154c8a] hover:bg-[#103b6d] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Kirim ke Sheet</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-5">
          {/* Persistent Admin Jenjang & School Filter Bar across all data items A-U */}
          {isAdmin && effectiveSection !== 'operator' && (
            <AdminFilterBar
              activeJenjang={adminJenjang}
              activeSchoolId={adminSchoolId}
              allSchools={allSchools}
              filteredSchools={filteredSchools}
              onChangeJenjang={handleChangeAdminJenjang}
              onChangeSchool={handleChangeAdminSchool}
              onOpenNewSchool={openNewSchoolModal}
              onOpenDataEntry={handleOpenDataEntry}
            />
          )}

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
              {effectiveSection === 'dashboard' && (
                <DashboardView
                  report={report}
                  sheetConfig={sheetConfig}
                  monthlyTrends={monthlyTrends}
                  syncLogs={syncLogs}
                  availablePeriods={availablePeriods}
                  hasUnsavedChanges={hasUnsavedChanges}
                  isSyncing={isSyncingSheet}
                  canPush={canPushAny}
                  isAdmin={isAdmin}
                  isAggregateView={isAggregateView}
                  activeJenjang={adminJenjang}
                  filteredSchools={filteredSchools}
                  onSelectSchool={isAdmin ? handleChangeAdminSchool : undefined}
                  onPull={handlePullFromSheet}
                  onRequestPush={handleRequestPush}
                  onOpenSheetSettings={() => setSheetSettingsOpen(true)}
                  onNavigate={setActiveSection}
                  onExportFullPdf={() => {
                    void exportReportPdf(report, 'lengkap');
                  }}
                  onCopyFromPreviousMonth={handleCopyFromPreviousMonth}
                />
              )}

              {effectiveSection === 'identitas' && (
                <IdentitasSekolahView
                  data={report.identitas}
                  canEdit={canEditSection(currentRole, 'identitas') && !isAggregateView}
                  isAggregateView={isAggregateView}
                  activeJenjang={adminJenjang}
                  filteredSchools={filteredSchools}
                  onSelectSchool={isAdmin ? handleChangeAdminSchool : undefined}
                  onOpenNewSchool={isAdmin ? openNewSchoolModal : undefined}
                  onChange={(identitas) =>
                    updateReport((prev) => ({
                      ...prev,
                      identitas,
                      suratPengantar: syncIdentitasToSuratPengantar(
                        prev.identitas,
                        identitas,
                        prev.suratPengantar
                      ),
                    }))
                  }
                  onExportPdf={() => {
                    void exportReportPdf(report, 'B');
                  }}
                />
              )}

              {effectiveSection === 'siswa' && (
                <KeadaanSiswaView
                  siswaTingkat={report.siswaTingkat}
                  siswaAgama={report.siswaAgama}
                  siswaOap={report.siswaOap}
                  siswaDoMengulang={report.siswaDoMengulang}
                  jenjang={report.identitas.jenjang}
                  canEdit={canEditSection(currentRole, 'siswa') && !isAggregateView}
                  isAggregateView={isAggregateView}
                  onOpenDataEntry={isAdmin ? handleOpenDataEntry : undefined}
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
                  onExportPdf={() => {
                    void exportReportPdf(report, 'C');
                  }}
                />
              )}

              {effectiveSection === 'guru' && (
                <KeadaanGuruView
                  rows={report.guru}
                  canEdit={canEditSection(currentRole, 'guru') && !isAggregateView}
                  isAggregateView={isAggregateView}
                  onOpenDataEntry={isAdmin ? handleOpenDataEntry : undefined}
                  onChange={(guru) => updateReport((prev) => ({ ...prev, guru }))}
                  onExportPdf={() => {
                    void exportReportPdf(report, 'D');
                  }}
                />
              )}

              {effectiveSection === 'tendik' && (
                <KeadaanTendikView
                  rows={report.tendik}
                  registeredOperatorName={
                    report.identitas.namaOperator ||
                    (currentRole === 'operator_sekolah' ? currentUser.nama : '')
                  }
                  canEdit={canEditSection(currentRole, 'tendik') && !isAggregateView}
                  isAggregateView={isAggregateView}
                  onOpenDataEntry={isAdmin ? handleOpenDataEntry : undefined}
                  onChange={(tendik) => updateReport((prev) => ({ ...prev, tendik }))}
                  onExportPdf={() => {
                    void exportReportPdf(report, 'E');
                  }}
                />
              )}

              {effectiveSection === 'sapras' && (
                <KeadaanSaprasView
                  ruangan={report.saprasRuangan}
                  sarana={report.saprasSarana}
                  jenjang={report.identitas.jenjang}
                  canEdit={canEditSection(currentRole, 'sapras') && !isAggregateView}
                  isAggregateView={isAggregateView}
                  onOpenDataEntry={isAdmin ? handleOpenDataEntry : undefined}
                  onChangeRuangan={(saprasRuangan) =>
                    updateReport((prev) => ({ ...prev, saprasRuangan }))
                  }
                  onChangeSarana={(saprasSarana) =>
                    updateReport((prev) => ({ ...prev, saprasSarana }))
                  }
                  onExportPdf={() => {
                    void exportReportPdf(report, 'sapras');
                  }}
                />
              )}

              {effectiveSection === 'salin' && (
                <SalinDataView
                  activePeriode={periode}
                  schoolName={report.identitas.namaSekolah || currentUser.namaSekolah || ''}
                  npsn={report.identitas.npsn || currentUser.npsn || ''}
                  jenjang={report.identitas.jenjang || currentUser.jenjang}
                  periodSummaries={periodSummaries}
                  canCopy={canEditSection(currentRole, 'salin')}
                  isAggregateView={isAggregateView}
                  isCopying={isSaving}
                  onOpenDataEntry={isAdmin ? handleOpenDataEntry : undefined}
                  onNavigate={setActiveSection}
                  onExecuteCopy={handleCopyFromPreviousMonth}
                />
              )}

              {effectiveSection === 'surat' && (
                <SuratPengantarView
                  report={report}
                  canEdit={canEditSection(currentRole, 'surat') && !isAggregateView}
                  isAggregateView={isAggregateView}
                  activeJenjang={adminJenjang}
                  filteredSchools={filteredSchools}
                  onSelectSchool={isAdmin ? handleChangeAdminSchool : undefined}
                  onOpenDataEntry={isAdmin ? handleOpenDataEntry : undefined}
                  onChange={(suratPengantar) =>
                    updateReport((prev) => ({ ...prev, suratPengantar }))
                  }
                  onExportPdf={() => {
                    void exportReportPdf(report, 'surat');
                  }}
                />
              )}

              {effectiveSection === 'unduhan' && (
                <PusatUnduhanView
                  report={report}
                  isAggregateView={isAggregateView}
                  activeJenjang={adminJenjang}
                  filteredSchools={filteredSchools}
                  onSelectSchool={isAdmin ? handleChangeAdminSchool : undefined}
                />
              )}

              {effectiveSection === 'operator' && isAdmin && (
                <ManajemenOperatorView
                  operators={operators}
                  schools={allSchools}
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
        schoolId={activeSchoolId || undefined}
        onSaved={(next) => {
          setSheetConfig(next);
          showToast('Konfigurasi koneksi Google Sheets berhasil disimpan.');
        }}
        onClose={() => setSheetSettingsOpen(false)}
      />

      {/* Live Pull / Push Progress & Summary Popup */}
      <SheetProgressModal
        state={sheetProgress.state}
        onConfirmClose={() => {
          const wasSuccess = sheetProgress.state.phase === 'success';
          const wasPush = sheetProgress.state.mode === 'push';
          sheetProgress.close();
          if (wasSuccess) {
            showToast(
              wasPush
                ? `Data ${formatPeriodeLabel(periode)} berhasil dikirim ke Google Sheets.`
                : `Data ${formatPeriodeLabel(periode)} berhasil ditarik dari Google Sheets.`
            );
          }
        }}
      />

      {/* Change Own Password Modal for non-admin school roles */}
      {ownPassOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitOwnPassword}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Ubah Kata Sandi Akun Saya</h2>
              <button
                type="button"
                onClick={() => setOwnPassOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {ownPassError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{ownPassError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kata Sandi Saat Ini *
                </label>
                <input
                  required
                  type="password"
                  value={ownCurrentPass}
                  onChange={(e) => setOwnCurrentPass(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kata Sandi Baru *
                </label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={ownNewPass}
                  onChange={(e) => setOwnNewPass(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Konfirmasi Kata Sandi Baru *
                </label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={ownConfirmPass}
                  onChange={(e) => setOwnConfirmPass(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setOwnPassOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingPass}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {isSavingPass ? 'Menyimpan...' : 'Simpan Sandi Baru'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin: Pick School Modal to unlock Data Entry */}
      {pickSchoolModalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pilih Sekolah untuk Pengisian Data
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih salah satu satuan pendidikan untuk membuka mode input data laporan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickSchoolModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto divide-y divide-slate-100">
              {(filteredSchools.length > 0 ? filteredSchools : allSchools).map((s) => (
                <div
                  key={s.schoolId}
                  className="py-3 px-2 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-lg"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-blue-50 text-blue-800 rounded">
                        {s.jenjang}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {s.namaSekolah}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      NPSN: {s.npsn || '-'} · ID: {s.schoolId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPickSchoolModalOpen(false);
                      void handleChangeAdminSchool(s.schoolId);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Pilih &amp; Isi Data
                  </button>
                </div>
              ))}
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setPickSchoolModalOpen(false);
                  openNewSchoolModal();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Sekolah Baru
              </button>
              <button
                type="button"
                onClick={() => setPickSchoolModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin: Create New School Modal */}
      {newSchoolModalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateSchoolSubmit}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Tambah Satuan Pendidikan &amp; Buka Pengisian
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sekolah baru akan langsung dipilih agar Anda bisa segera mengisi data laporan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewSchoolModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {newSchoolError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{newSchoolError}</span>
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jenjang *
                  </label>
                  <select
                    value={newSchoolJenjang}
                    onChange={(e) => setNewSchoolJenjang(e.target.value as JenjangSekolah)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {JENJANG_OPTIONS.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    NPSN
                  </label>
                  <input
                    type="text"
                    value={newSchoolNpsn}
                    onChange={(e) => setNewSchoolNpsn(e.target.value)}
                    placeholder="Contoh: 60301111"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Satuan Pendidikan *
                </label>
                <input
                  required
                  type="text"
                  value={newSchoolNama}
                  onChange={(e) => setNewSchoolNama(e.target.value)}
                  placeholder="Contoh: SD Negeri 01 Jayapura"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Kepala Sekolah
                  </label>
                  <input
                    type="text"
                    value={newSchoolKepsek}
                    onChange={(e) => setNewSchoolKepsek(e.target.value)}
                    placeholder="Opsional"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    NIP Kepala Sekolah
                  </label>
                  <input
                    type="text"
                    value={newSchoolNipKepsek}
                    onChange={(e) => setNewSchoolNipKepsek(e.target.value)}
                    placeholder="Opsional"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setNewSchoolModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isCreatingSchool}
                data-testid="btn-submit-new-school"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {isCreatingSchool ? 'Menyimpan...' : 'Simpan & Buka Pengisian'}
              </button>
            </div>
          </form>
        </div>
      )}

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

      {/* Login Success Popup Message */}
      <LoginSuccessPopup
        data={loginPopup}
        onClose={() => setLoginPopup(null)}
      />
    </div>
  );
}
