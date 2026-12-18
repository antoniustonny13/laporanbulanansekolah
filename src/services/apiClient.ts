import {
  type JenjangFilter,
  type JenjangSekolah,
  type MonthlyReportData,
  type MonthlyTrendPoint,
  type OperatorAccount,
  type SchoolSummaryItem,
  type SheetSyncConfig,
  type SyncLogEntry,
  type UserRole,
} from '../types/report';
import { type SheetSyncBreakdown } from '../utils/sheetSyncProgress';
import { type PeriodDataSummary } from '../utils/periodCopy';

// Strictly in-memory session token (never stored in localStorage or sessionStorage)
let sessionToken: string | null = null;

export class SessionExpiredError extends Error {
  constructor(message = 'Sesi login telah berakhir. Silakan masuk kembali.') {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

export class RegistrationRequiredError extends Error {
  constructor(
    message = 'Sekolah belum melakukan registrasi & tarik data awal dari Google Sheet.'
  ) {
    super(message);
    this.name = 'RegistrationRequiredError';
  }
}

export function setSessionToken(token: string | null) {
  sessionToken = token;
}

export function getSessionToken(): string | null {
  return sessionToken;
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }

  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || `HTTP ${res.status}` };
  }

  if (
    res.status === 401 &&
    url !== '/api/auth/login' &&
    url !== '/api/auth/verify-totp' &&
    url !== '/api/auth/register' &&
    url !== '/api/auth/register-pull'
  ) {
    sessionToken = null;
    throw new SessionExpiredError(json?.error);
  }
  if (!res.ok) {
    if (res.status === 403 && json?.requiresRegistration) {
      throw new RegistrationRequiredError(json?.error);
    }
    throw new Error(json?.error || `Permintaan gagal (HTTP ${res.status})`);
  }
  return json as T;
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  hasAdmin?: boolean;
  totalUsers: number;
  schoolName: string;
  hasSheetConnection?: boolean;
  allowCustomSheetUrlOnRegister?: boolean;
}

export interface RegisterPullResponse {
  ok: boolean;
  username: string;
  schoolId: string;
  schoolName: string;
  npsn: string;
  periode: string;
  syncSummary: SheetSyncBreakdown;
}

export async function getAuthStatus(): Promise<AuthStatusResponse> {
  return apiFetch<AuthStatusResponse>('/api/auth/status');
}

export interface TotpSetupPayload {
  secret: string;
  formattedSecret: string;
  otpauthUrl: string;
  qrDataUrl: string;
  accountName: string;
  issuer: string;
}

export interface MfaUserPreview {
  nama: string;
  username: string;
  peran: UserRole;
  namaSekolah?: string;
  jenjang?: JenjangSekolah;
}

export interface SetupAdminResponse {
  ok: boolean;
  requiresTotpScan: boolean;
  user: OperatorAccount;
  totpSetup: TotpSetupPayload;
  token?: string;
}

export async function setupFirstAdmin(payload: {
  username: string;
  nama: string;
  email: string;
  password: string;
  npsn: string;
  namaSekolah: string;
}): Promise<SetupAdminResponse> {
  const res = await apiFetch<SetupAdminResponse>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.token) {
    setSessionToken(res.token);
  }
  return res;
}

export interface LoginChallengeResponse {
  requiresTotp?: boolean;
  requiresTotpSetup?: boolean;
  challengeToken?: string;
  totpSetup?: TotpSetupPayload;
  userPreview?: MfaUserPreview;
  token?: string;
  user?: OperatorAccount;
}

export async function loginOperator(
  identifier: string,
  password: string
): Promise<LoginChallengeResponse> {
  const res = await apiFetch<LoginChallengeResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
  if (res.token) {
    setSessionToken(res.token);
  }
  return res;
}

export async function verifyTotpLogin(
  challengeToken: string,
  code: string
): Promise<{ token: string; user: OperatorAccount }> {
  const res = await apiFetch<{ token: string; user: OperatorAccount }>('/api/auth/verify-totp', {
    method: 'POST',
    body: JSON.stringify({ challengeToken, code }),
  });
  setSessionToken(res.token);
  return res;
}

export interface SelfRegisterResponse {
  ok: boolean;
  requiresTotpScan: boolean;
  user: OperatorAccount;
  totpSetup: TotpSetupPayload;
  sheetSynced: boolean;
  sheetSyncWarning?: string;
}

export async function registerOperator(payload: {
  username: string;
  password: string;
  confirmPassword: string;
  nama: string;
  email: string;
  peran: UserRole;
  jenjang: JenjangSekolah;
  npsn: string;
  namaSekolah: string;
  schoolId: string;
  jabatan: string;
  webAppUrl?: string;
}): Promise<SelfRegisterResponse> {
  return apiFetch<SelfRegisterResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function registerAndPullSchool(payload: {
  npsn: string;
  schoolId: string;
  username: string;
  password: string;
  periode: string;
  webAppUrl?: string;
}): Promise<RegisterPullResponse> {
  return apiFetch<RegisterPullResponse>('/api/auth/register-pull', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function logoutOperator(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // Ignore errors during logout
  } finally {
    setSessionToken(null);
  }
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await apiFetch('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

// --- Operator User Management (Admin Dinas only) ---
export async function listOperators(): Promise<OperatorAccount[]> {
  const res = await apiFetch<{ operators: OperatorAccount[] }>('/api/users');
  return res.operators;
}

export async function createOperator(payload: {
  username: string;
  email: string;
  nama: string;
  peran: UserRole;
  schoolId?: string;
  jenjang?: JenjangSekolah;
  npsn: string;
  namaSekolah: string;
  jabatan: string;
  password: string;
  aktif: boolean;
}): Promise<OperatorAccount> {
  const res = await apiFetch<{ operator: OperatorAccount }>('/api/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.operator;
}

export async function updateOperator(
  id: string,
  payload: Partial<Omit<OperatorAccount, 'id' | 'username'>>
): Promise<OperatorAccount> {
  const res = await apiFetch<{ operator: OperatorAccount }>(
    `/api/users/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  return res.operator;
}

export async function resetOperatorPassword(id: string, newPassword: string): Promise<void> {
  await apiFetch(`/api/users/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  });
}

export async function resetOperatorTotp(id: string): Promise<{ ok: boolean; message: string }> {
  return apiFetch<{ ok: boolean; message: string }>(
    `/api/users/${encodeURIComponent(id)}/reset-totp`,
    { method: 'POST' }
  );
}

export async function deleteOperator(id: string): Promise<void> {
  await apiFetch(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export interface SyncOperatorsSheetResponse {
  ok: boolean;
  syncedSchools: number;
  syncedOperators: number;
  message: string;
}

export interface PullOperatorsSheetResponse {
  ok: boolean;
  pulledCount: number;
  totalOperators: number;
  operators: OperatorAccount[];
  message: string;
}

export async function syncOperatorsToSheet(): Promise<SyncOperatorsSheetResponse> {
  return apiFetch<SyncOperatorsSheetResponse>('/api/users/sync-sheet', {
    method: 'POST',
  });
}

export async function pullOperatorsFromSheet(): Promise<PullOperatorsSheetResponse> {
  return apiFetch<PullOperatorsSheetResponse>('/api/users/pull-sheet', {
    method: 'POST',
  });
}

export async function createSchool(payload: {
  namaSekolah: string;
  npsn: string;
  jenjang: JenjangSekolah;
  namaKepalaSekolah?: string;
  nipKepalaSekolah?: string;
  periode?: string;
}): Promise<{ schoolId: string; school: SchoolSummaryItem }> {
  return apiFetch<{ schoolId: string; school: SchoolSummaryItem }>('/api/schools', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- Monthly Reports (Scoped by schoolId + Admin Jenjang filter) ---
export interface ReportBundleResponse {
  report: MonthlyReportData;
  monthlyTrends: MonthlyTrendPoint[];
  availablePeriods: string[];
  periodSummaries?: PeriodDataSummary[];
  syncLogs: SyncLogEntry[];
  sheetConfig: SheetSyncConfig;
  scopeMode: 'single' | 'aggregate';
  activeSchoolId: string;
  activeJenjang: JenjangFilter;
  schools: SchoolSummaryItem[];
  filteredSchools: SchoolSummaryItem[];
  pulledCount?: number;
  syncSummary?: SheetSyncBreakdown;
}

export async function getMonthlyReport(
  periode: string,
  options?: { schoolId?: string; jenjang?: JenjangFilter }
): Promise<ReportBundleResponse> {
  const params = new URLSearchParams();
  if (options?.schoolId) params.set('schoolId', options.schoolId);
  if (options?.jenjang) params.set('jenjang', options.jenjang);
  const qs = params.toString();
  return apiFetch<ReportBundleResponse>(
    `/api/reports/${encodeURIComponent(periode)}${qs ? `?${qs}` : ''}`
  );
}

export async function saveMonthlyReport(
  periode: string,
  report: MonthlyReportData,
  schoolId?: string
): Promise<{
  report: MonthlyReportData;
  monthlyTrends: MonthlyTrendPoint[];
  availablePeriods: string[];
  periodSummaries?: PeriodDataSummary[];
}> {
  return apiFetch(`/api/reports/${encodeURIComponent(periode)}`, {
    method: 'PUT',
    body: JSON.stringify({ report, schoolId }),
  });
}

export async function getPeriodsSummary(
  schoolId?: string
): Promise<{ schoolId: string; periods: PeriodDataSummary[] }> {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  return apiFetch(`/api/reports/periods-summary${qs}`);
}

export async function copyReportFromMonth(
  targetPeriode: string,
  sourcePeriode: string,
  schoolId?: string
): Promise<{
  report: MonthlyReportData;
  monthlyTrends: MonthlyTrendPoint[];
  availablePeriods: string[];
  periodSummaries?: PeriodDataSummary[];
  copiedSummary?: PeriodDataSummary;
}> {
  return apiFetch(`/api/reports/${encodeURIComponent(targetPeriode)}/copy-from`, {
    method: 'POST',
    body: JSON.stringify({ sourcePeriode, schoolId }),
  });
}

// --- Google Sheets Apps Script Sync ---
export async function saveSheetConfig(config: {
  webAppUrl: string;
  spreadsheetUrl: string;
  spreadsheetTitle: string;
  schoolId?: string;
}): Promise<SheetSyncConfig> {
  const res = await apiFetch<{ sheetConfig: SheetSyncConfig }>('/api/sheets/config', {
    method: 'PUT',
    body: JSON.stringify(config),
  });
  return res.sheetConfig;
}

export async function pullFromGoogleSheet(
  periode: string,
  schoolId?: string,
  jenjang?: JenjangFilter
): Promise<ReportBundleResponse> {
  return apiFetch<ReportBundleResponse>('/api/sheets/pull', {
    method: 'POST',
    body: JSON.stringify({ periode, schoolId, jenjang }),
  });
}

export async function pushToGoogleSheet(
  periode: string,
  schoolId?: string
): Promise<{
  ok: boolean;
  logEntry: SyncLogEntry;
  syncLogs: SyncLogEntry[];
  syncSummary?: SheetSyncBreakdown;
}> {
  return apiFetch('/api/sheets/push', {
    method: 'POST',
    body: JSON.stringify({ periode, schoolId }),
  });
}

// --- Safe School Logo Proxy (for live preview & PDF embedding) ---
export async function fetchLogoDataUrl(rawUrl: string): Promise<string | null> {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const res = await apiFetch<{ dataUrl: string; mimeType: string }>(
      `/api/logo-proxy?url=${encodeURIComponent(trimmed)}`
    );
    return res.dataUrl || null;
  } catch {
    return null;
  }
}

export { APPS_SCRIPT_TEMPLATE, buildAppsScriptTemplate } from '../utils/appsScriptTemplate';
