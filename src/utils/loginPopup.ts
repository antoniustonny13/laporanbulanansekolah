import {
  ROLE_LABELS,
  type OperatorAccount,
  formatPeriodeLabel,
} from '../types/report';

export type LoginPopupSource = 'login' | 'register' | 'setup';

export interface LoginSuccessPopupData {
  source: LoginPopupSource;
  title: string;
  greeting: string;
  subtitle: string;
  roleLabel: string;
  username: string;
  schoolLabel: string;
  periodeLabel: string;
  extraNote?: string;
}

export function buildLoginSuccessPopupData(
  user: OperatorAccount,
  periode: string,
  opts?: {
    source?: LoginPopupSource;
    extraNote?: string;
  }
): LoginSuccessPopupData {
  const source: LoginPopupSource = opts?.source ?? 'login';
  const roleLabel = ROLE_LABELS[user.peran] || 'Operator Sekolah';
  const isAdmin = user.peran === 'admin_dinas';

  const schoolLabel = isAdmin
    ? user.namaSekolah || 'Dinas Pendidikan · Administrator Utama'
    : [user.jenjang ? `[${user.jenjang}]` : '', user.namaSekolah || user.schoolId || 'Satuan Pendidikan']
        .filter(Boolean)
        .join(' ');

  const title =
    source === 'register'
      ? 'Registrasi & Login Berhasil'
      : source === 'setup'
        ? 'Aktivasi Admin & Login Berhasil'
        : 'Login Berhasil';

  const subtitle =
    source === 'register'
      ? 'Akun Anda telah aktif dan sesi kerja langsung dibuka untuk pengisian data sekolah.'
      : source === 'setup'
        ? 'Akun Administrator utama berhasil diaktifkan. Anda siap memantau seluruh laporan sekolah.'
        : 'Sesi kerja Anda telah aktif. Selamat mengelola laporan bulanan satuan pendidikan.';

  return {
    source,
    title,
    greeting: `Selamat datang, ${user.nama}`,
    subtitle,
    roleLabel,
    username: user.username,
    schoolLabel,
    periodeLabel: formatPeriodeLabel(periode),
    extraNote: opts?.extraNote,
  };
}

export interface SidebarVisibilityState {
  desktopOpen: boolean;
  mobileOpen: boolean;
}

/**
 * Toggles either the desktop collapsible sidebar or the mobile slide-over drawer
 * based on whether the current viewport matches the desktop breakpoint (>= 1024px).
 */
export function toggleSidebarForViewport(
  current: SidebarVisibilityState,
  isDesktopViewport: boolean
): SidebarVisibilityState {
  if (isDesktopViewport) {
    return {
      desktopOpen: !current.desktopOpen,
      mobileOpen: false,
    };
  }
  return {
    desktopOpen: current.desktopOpen,
    mobileOpen: !current.mobileOpen,
  };
}
