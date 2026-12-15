import {
  type MonthlyReportData,
  type MonthlyTrendPoint,
  type OperatorAccount,
  type SheetSyncConfig,
  type SyncLogEntry,
  type UserRole,
} from '../types/report';

// Strictly in-memory session token (never stored in localStorage or sessionStorage)
let sessionToken: string | null = null;

export class SessionExpiredError extends Error {
  constructor(message = 'Sesi login telah berakhir. Silakan masuk kembali.') {
    super(message);
    this.name = 'SessionExpiredError';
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

  if (res.status === 401 && url !== '/api/auth/login') {
    sessionToken = null;
    throw new SessionExpiredError(json?.error);
  }
  if (!res.ok) {
    throw new Error(json?.error || `Permintaan gagal (HTTP ${res.status})`);
  }
  return json as T;
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  totalUsers: number;
  schoolName: string;
}

export async function getAuthStatus(): Promise<AuthStatusResponse> {
  return apiFetch<AuthStatusResponse>('/api/auth/status');
}

export async function setupFirstAdmin(payload: {
  username: string;
  nama: string;
  email: string;
  password: string;
  npsn: string;
  namaSekolah: string;
}): Promise<{ token: string; user: OperatorAccount }> {
  const res = await apiFetch<{ token: string; user: OperatorAccount }>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setSessionToken(res.token);
  return res;
}

export async function loginOperator(
  identifier: string,
  password: string
): Promise<{ token: string; user: OperatorAccount }> {
  const res = await apiFetch<{ token: string; user: OperatorAccount }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
  setSessionToken(res.token);
  return res;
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

// --- Operator User Management ---
export async function listOperators(): Promise<OperatorAccount[]> {
  const res = await apiFetch<{ operators: OperatorAccount[] }>('/api/users');
  return res.operators;
}

export async function createOperator(payload: {
  username: string;
  email: string;
  nama: string;
  peran: UserRole;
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
  const res = await apiFetch<{ operator: OperatorAccount }>(`/api/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return res.operator;
}

export async function resetOperatorPassword(id: string, newPassword: string): Promise<void> {
  await apiFetch(`/api/users/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  });
}

export async function deleteOperator(id: string): Promise<void> {
  await apiFetch(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// --- Monthly Reports ---
export interface ReportBundleResponse {
  report: MonthlyReportData;
  monthlyTrends: MonthlyTrendPoint[];
  availablePeriods: string[];
  syncLogs: SyncLogEntry[];
  sheetConfig: SheetSyncConfig;
}

export async function getMonthlyReport(periode: string): Promise<ReportBundleResponse> {
  return apiFetch<ReportBundleResponse>(`/api/reports/${encodeURIComponent(periode)}`);
}

export async function saveMonthlyReport(
  periode: string,
  report: MonthlyReportData
): Promise<{
  report: MonthlyReportData;
  monthlyTrends: MonthlyTrendPoint[];
  availablePeriods: string[];
}> {
  return apiFetch(`/api/reports/${encodeURIComponent(periode)}`, {
    method: 'PUT',
    body: JSON.stringify({ report }),
  });
}

export async function copyReportFromMonth(
  targetPeriode: string,
  sourcePeriode: string
): Promise<{
  report: MonthlyReportData;
  monthlyTrends: MonthlyTrendPoint[];
  availablePeriods: string[];
}> {
  return apiFetch(`/api/reports/${encodeURIComponent(targetPeriode)}/copy-from`, {
    method: 'POST',
    body: JSON.stringify({ sourcePeriode }),
  });
}

// --- Google Sheets Apps Script Sync ---
export async function saveSheetConfig(config: {
  webAppUrl: string;
  spreadsheetUrl: string;
  spreadsheetTitle: string;
}): Promise<SheetSyncConfig> {
  const res = await apiFetch<{ sheetConfig: SheetSyncConfig }>('/api/sheets/config', {
    method: 'PUT',
    body: JSON.stringify(config),
  });
  return res.sheetConfig;
}

export async function pullFromGoogleSheet(periode: string): Promise<ReportBundleResponse> {
  return apiFetch<ReportBundleResponse>('/api/sheets/pull', {
    method: 'POST',
    body: JSON.stringify({ periode }),
  });
}

export async function pushToGoogleSheet(
  periode: string
): Promise<{ ok: boolean; logEntry: SyncLogEntry; syncLogs: SyncLogEntry[] }> {
  return apiFetch('/api/sheets/push', {
    method: 'POST',
    body: JSON.stringify({ periode }),
  });
}

export const APPS_SCRIPT_TEMPLATE = `// SIMLAPOR Satdik — Google Apps Script Bridge (12 Tab Otomatis)
// Cara pasang: Buka Google Sheet -> Ekstensi -> Apps Script -> Tempel kode ini -> Deploy sebagai Web App (Execute as: Me, Who has access: Anyone).

const TABS = {
  IDENTITAS: 'Identitas_Sekolah',
  SISWA_TINGKAT: 'Siswa_Tingkat',
  SISWA_AGAMA: 'Siswa_Agama',
  SISWA_OAP: 'Siswa_OAP',
  SISWA_DO: 'Siswa_DO_Mengulang',
  GURU: 'Data_Guru',
  TENDIK: 'Data_Tendik',
  SAPRAS_RUANGAN: 'Sapras_Ruangan',
  SAPRAS_SARANA: 'Sapras_Sarana',
  SURAT: 'Surat_Pengantar',
  OPERATOR: 'Pengguna_Operator',
  LOG: 'Log_Sinkronisasi',
  STORE: '_SIMLAPOR_JSON'
};

function getOrCreateSheet(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (headers && headers.length) sh.appendRow(headers);
  }
  return sh;
}

function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const periode = (e.parameter && e.parameter.periode) || '';
  const store = getOrCreateSheet(ss, TABS.STORE, ['Key', 'Payload', 'UpdatedAt']);
  const rows = store.getDataRange().getValues();
  let identitas = null;
  let report = null;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === 'IDENTITAS' && rows[i][1]) identitas = JSON.parse(rows[i][1]);
    if (rows[i][0] === 'REPORT_' + periode && rows[i][1]) report = JSON.parse(rows[i][1]);
  }
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    spreadsheetTitle: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    identitas: identitas,
    report: report
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const body = JSON.parse(e.postData.contents);
  const periode = body.periode;
  const r = body.report;

  // 1. Simpan snapshot JSON terstruktur per periode untuk Tarik Data akurat
  const store = getOrCreateSheet(ss, TABS.STORE, ['Key', 'Payload', 'UpdatedAt']);
  upsertJsonKey(store, 'IDENTITAS', JSON.stringify(r.identitas));
  upsertJsonKey(store, 'REPORT_' + periode, JSON.stringify(r));

  // 2. Tulis ulang tab human-readable untuk rekapitulasi di Google Sheets
  writeTab(ss, TABS.IDENTITAS,
    ['NPSN','Nama_Sekolah','Jalan','Desa_Kelurahan','Kecamatan','Kabupaten_Kota','Provinsi','Kode_Pos','Status','Nama_Yayasan','Akreditasi','Ijin_Operasional','Ijin_Pendirian','Luas_Tanah','No_Sertifikat','Kepemilikan'],
    [[r.identitas.npsn,r.identitas.namaSekolah,r.identitas.alamatJalan,r.identitas.desaKelurahan,r.identitas.kecamatan,r.identitas.kabupatenKota,r.identitas.provinsi,r.identitas.kodePos,r.identitas.statusSekolah,r.identitas.namaYayasan,r.identitas.akreditasi,r.identitas.nmrIjinOperasional,r.identitas.nmrIjinPendirian,r.identitas.luasTanahSekolah,r.identitas.nomorSertifikat,r.identitas.kepemilikanSertifikat]]
  );
  writePeriodTab(ss, TABS.SISWA_TINGKAT, periode,
    ['Periode','Kelas','Rombel','Awal_L','Awal_P','Masuk_L','Masuk_P','Keluar_L','Keluar_P'],
    (r.siswaTingkat || []).map(x => [periode,x.kelas,x.jumlahRombel,x.awalL,x.awalP,x.masukL,x.masukP,x.keluarL,x.keluarP])
  );
  writePeriodTab(ss, TABS.SISWA_AGAMA, periode,
    ['Periode','Kelas','Islam_L','Islam_P','Protestan_L','Protestan_P','Katolik_L','Katolik_P','Hindu_L','Hindu_P','Budha_L','Budha_P'],
    (r.siswaAgama || []).map(x => [periode,x.kelas,x.islamL,x.islamP,x.protestanL,x.protestanP,x.katolikL,x.katolikP,x.hinduL,x.hinduP,x.budhaL,x.budhaP])
  );
  writePeriodTab(ss, TABS.SISWA_OAP, periode,
    ['Periode','Kelas','L','P','Jumlah'],
    (r.siswaOap || []).map(x => [periode,x.kelas,x.lakiLaki,x.perempuan,x.lakiLaki + x.perempuan])
  );
  writePeriodTab(ss, TABS.SISWA_DO, periode,
    ['Periode','Kelas','DO_L','DO_P','Mengulang_L','Mengulang_P'],
    (r.siswaDoMengulang || []).map(x => [periode,x.kelas,x.doL,x.doP,x.mengulangL,x.mengulangP])
  );
  writePeriodTab(ss, TABS.GURU, periode,
    ['Periode','Nama','Tempat_Lahir','Tgl_Lahir','NIP','JK','NIK','NUPTK','Karpeg','Pangkat','Golongan','SK_CPNS','TMT_CPNS','SK_PNS','SK_PPPK','TMT','Sertifikasi','Bidang','Ijazah','Prodi','TMT_Sekolah'],
    (r.guru || []).map(x => [periode,x.nama,x.tempatLahir,x.tanggalLahir,x.nip,x.jk,x.nik,x.nuptk,x.karpeg,x.pangkat,x.golongan,x.skCpns,x.tmtCpns,x.skPns,x.skPppk,x.tmtPnsPppk,x.sertifikasi,x.bidangSertifikasi,x.ijazahTerakhir,x.prodi,x.tmtTugasSekolah])
  );
  writePeriodTab(ss, TABS.TENDIK, periode,
    ['Periode','Nama','Tempat_Lahir','Tgl_Lahir','NIP','JK','NIK','NUPTK','Karpeg','Pangkat','Golongan','SK_CPNS','TMT_CPNS','SK_PNS','TMT_PNS','Ijazah','Prodi','TMT_Sekolah'],
    (r.tendik || []).map(x => [periode,x.nama,x.tempatLahir,x.tanggalLahir,x.nip,x.jk,x.nik,x.nuptk,x.karpeg,x.pangkat,x.golongan,x.skCpns,x.tmtCpns,x.skPns,x.tmtPns,x.ijazahTerakhir,x.prodi,x.tmtTugasSekolah])
  );
  writePeriodTab(ss, TABS.SAPRAS_RUANGAN, periode,
    ['Periode','Nama_Ruangan','Panjang','Lebar','Luas','Kondisi','Persentase_Kerusakan'],
    (r.saprasRuangan || []).map(x => [periode,x.namaRuangan,x.panjang,x.lebar,x.luas,x.kondisi,x.persentaseKerusakan])
  );
  writePeriodTab(ss, TABS.SAPRAS_SARANA, periode,
    ['Periode','Jenis_Sarana','Nama_Ruangan','Jumlah','Kondisi'],
    (r.saprasSarana || []).map(x => [periode,x.jenisSarana,x.namaRuangan,x.jumlah,x.kondisi])
  );
  writeTab(ss, TABS.OPERATOR,
    ['Username','Nama','Email','Peran','NPSN','Jabatan','Aktif'],
    (body.operators || []).map(o => [o.username,o.nama,o.email,o.peran,o.npsn,o.jabatan,o.aktif ? 'YA' : 'TIDAK'])
  );

  const logSh = getOrCreateSheet(ss, TABS.LOG, ['Timestamp','Periode','Aksi','Operator','Peran','Ringkasan']);
  if (body.logEntry) {
    logSh.appendRow([body.logEntry.timestamp,body.logEntry.periode,body.logEntry.aksi,body.logEntry.operatorEmail,body.logEntry.operatorPeran,body.logEntry.ringkasan]);
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}

function upsertJsonKey(sheet, key, payload) {
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === key) {
      sheet.getRange(i + 1, 2, 1, 2).setValues([[payload, new Date().toISOString()]]);
      return;
    }
  }
  sheet.appendRow([key, payload, new Date().toISOString()]);
}

function writeTab(ss, name, headers, rows) {
  const sh = getOrCreateSheet(ss, name, headers);
  sh.clearContents();
  sh.appendRow(headers);
  if (rows.length) sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function writePeriodTab(ss, name, periode, headers, newRows) {
  const sh = getOrCreateSheet(ss, name, headers);
  const existing = sh.getDataRange().getValues().slice(1).filter(row => String(row[0]) !== String(periode));
  const combined = existing.concat(newRows);
  sh.clearContents();
  sh.appendRow(headers);
  if (combined.length) sh.getRange(2, 1, combined.length, headers.length).setValues(combined);
}`;
