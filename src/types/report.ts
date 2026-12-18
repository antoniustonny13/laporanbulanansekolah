import { toNum } from '../utils/numericInput.ts';

export type UserRole =
  | 'admin_dinas'
  | 'kepala_sekolah'
  | 'operator_sekolah'
  | 'operator_sarpras';

export type JenjangSekolah = 'SD' | 'SMP' | 'SMA' | 'SMK';
export type JenjangFilter = 'ALL' | JenjangSekolah;

export const JENJANG_OPTIONS: JenjangSekolah[] = ['SD', 'SMP', 'SMA', 'SMK'];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin_dinas: 'Admin Dinas / Koordinator',
  kepala_sekolah: 'Kepala Sekolah',
  operator_sekolah: 'Operator Sekolah',
  operator_sarpras: 'Operator Sarpras',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin_dinas: 'Akses penuh seluruh modul, filter lintas jenjang (SD/SMP/SMA/SMK), manajemen pengguna, sinkronisasi Google Sheet, dan ekspor PDF.',
  kepala_sekolah: 'Tinjau seluruh laporan sekolah sendiri, kelola Surat Pengantar & pengesahan, sinkronisasi Sheet, dan ekspor PDF.',
  operator_sekolah: 'Input dan perbarui Identitas Sekolah, Siswa, Guru, Tendik, Sarpras, Surat Pengantar milik sekolah sendiri.',
  operator_sarpras: 'Input dan perbarui data Ruangan & Sarana Prasarana milik sekolah sendiri, lihat ringkasan, dan ekspor laporan Sarpras.',
};

export interface OperatorAccount {
  id: string;
  username: string;
  email: string;
  nama: string;
  peran: UserRole;
  schoolId: string;
  jenjang?: JenjangSekolah;
  npsn: string;
  namaSekolah?: string;
  jabatan: string;
  aktif: boolean;
  totpEnabled?: boolean;
  registered?: boolean;
  registeredAt?: string;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface SheetSyncConfig {
  webAppUrl: string;
  spreadsheetUrl: string;
  spreadsheetTitle: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface IdentitasSekolah {
  schoolId?: string;
  jenjang?: JenjangSekolah;
  npsn: string;
  namaSekolah: string;
  alamatJalan: string;
  desaKelurahan: string;
  kecamatan: string;
  kabupatenKota: string;
  provinsi: string;
  kodePos: string;
  statusSekolah: 'Negeri' | 'Swasta';
  namaYayasan: string;
  yayasanJalan: string;
  yayasanDesaKelurahan: string;
  yayasanKecamatan: string;
  yayasanKodePos: string;
  akreditasi: 'A' | 'B' | 'C' | 'Belum Terakreditasi';
  nmrIjinOperasional: string;
  nmrIjinPendirian: string;
  luasTanahSekolah: string;
  nomorSertifikat: string;
  kepemilikanSertifikat: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  namaOperator: string;
  nipOperator: string;
  logoPemdaUrl: string;
  logoUrl: string;
}

export interface RowSchoolMeta {
  _schoolId?: string;
  _schoolName?: string;
  _jenjang?: JenjangSekolah;
  _npsn?: string;
}

export interface SiswaTingkatRow extends RowSchoolMeta {
  id: string;
  kelas: string;
  jumlahRombel: number | null;
  awalL: number | null;
  awalP: number | null;
  masukL: number | null;
  masukP: number | null;
  keluarL: number | null;
  keluarP: number | null;
}

export interface SiswaAgamaRow extends RowSchoolMeta {
  id: string;
  kelas: string;
  islamL: number | null;
  islamP: number | null;
  protestanL: number | null;
  protestanP: number | null;
  katolikL: number | null;
  katolikP: number | null;
  hinduL: number | null;
  hinduP: number | null;
  budhaL: number | null;
  budhaP: number | null;
}

export interface SiswaOapRow extends RowSchoolMeta {
  id: string;
  kelas: string;
  lakiLaki: number | null;
  perempuan: number | null;
}

export interface SiswaDoMengulangRow extends RowSchoolMeta {
  id: string;
  kelas: string;
  doL: number | null;
  doP: number | null;
  mengulangL: number | null;
  mengulangP: number | null;
}

export interface GuruRow extends RowSchoolMeta {
  id: string;
  nama: string;
  tempatLahir: string;
  tanggalLahir: string;
  nip: string;
  jk: 'L' | 'P';
  nik: string;
  nuptk: string;
  karpeg: string;
  pangkat: string;
  golongan: string;
  skCpns: string;
  tmtCpns: string;
  skPns: string;
  skPppk: string;
  tmtPnsPppk: string;
  sertifikasi: 'Sudah' | 'Belum';
  bidangSertifikasi: string;
  ijazahTerakhir: string;
  prodi: string;
  tmtTugasSekolah: string;
}

export interface TendikRow extends RowSchoolMeta {
  id: string;
  nama: string;
  tempatLahir: string;
  tanggalLahir: string;
  nip: string;
  jk: 'L' | 'P';
  nik: string;
  nuptk: string;
  karpeg: string;
  pangkat: string;
  golongan: string;
  skCpns: string;
  tmtCpns: string;
  skPns: string;
  tmtPns: string;
  ijazahTerakhir: string;
  prodi: string;
  tmtTugasSekolah: string;
}

export type KondisiSapras = 'Baik' | 'Rusak Ringan' | 'Rusak Sedang' | 'Rusak Berat';

export interface SaprasRuanganRow extends RowSchoolMeta {
  id: string;
  namaRuangan: string;
  panjang: number | null;
  lebar: number | null;
  luas: number | null;
  kondisi: KondisiSapras;
  persentaseKerusakan: number | null;
}

export interface SaprasSaranaRow extends RowSchoolMeta {
  id: string;
  jenisSarana: string;
  namaRuangan: string;
  jumlah: number | null;
  kondisi: KondisiSapras;
}

export interface SuratPengantar {
  nomorSurat: string;
  lampiran: string;
  perihal: string;
  tujuanYth: string;
  tujuanAlamat: string;
  isiPembuka: string;
  isiPenutup: string;
  tempatTanggal: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  namaOperator: string;
  nipOperator: string;
}

export interface SyncLogEntry {
  timestamp: string;
  periode: string;
  aksi: 'TARIK' | 'KIRIM' | 'INISIALISASI';
  operatorEmail: string;
  operatorPeran: string;
  ringkasan: string;
  schoolId?: string;
  schoolName?: string;
}

export interface MonthlyTrendPoint {
  periode: string;
  label: string;
  awalTotal: number;
  masukTotal: number;
  keluarTotal: number;
  akhirL: number;
  akhirP: number;
  akhirTotal: number;
  totalRombel: number;
}

export interface MonthlyReportData {
  periode: string; // YYYY-MM
  schoolId?: string;
  jenjang?: JenjangSekolah;
  identitas: IdentitasSekolah;
  siswaTingkat: SiswaTingkatRow[];
  siswaAgama: SiswaAgamaRow[];
  siswaOap: SiswaOapRow[];
  siswaDoMengulang: SiswaDoMengulangRow[];
  guru: GuruRow[];
  tendik: TendikRow[];
  saprasRuangan: SaprasRuanganRow[];
  saprasSarana: SaprasSaranaRow[];
  suratPengantar: SuratPengantar;
}

export interface SchoolSummaryItem {
  schoolId: string;
  npsn: string;
  namaSekolah: string;
  jenjang: JenjangSekolah;
  statusSekolah: 'Negeri' | 'Swasta';
  akreditasi: IdentitasSekolah['akreditasi'];
  kecamatan: string;
  kabupatenKota: string;
  hasDataForPeriode: boolean;
  totalSiswa: number;
  totalRombel: number;
  totalGuru: number;
  totalTendik: number;
  totalRuangan: number;
  totalSarana: number;
  nomorSurat: string;
  updatedAt?: string;
}

export type NavSection =
  | 'dashboard'
  | 'identitas'
  | 'siswa'
  | 'guru'
  | 'tendik'
  | 'sapras'
  | 'salin'
  | 'surat'
  | 'unduhan'
  | 'operator';

export const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatPeriodeLabel(periode: string): string {
  const [year, monthStr] = periode.split('-');
  const monthIdx = Number(monthStr) - 1;
  if (!year || Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return periode;
  }
  return `${BULAN_ID[monthIdx]} ${year}`;
}

export function createEmptyIdentitas(
  overrides?: Partial<
    Pick<
      IdentitasSekolah,
      | 'schoolId'
      | 'jenjang'
      | 'npsn'
      | 'namaSekolah'
      | 'namaKepalaSekolah'
      | 'nipKepalaSekolah'
      | 'namaOperator'
      | 'nipOperator'
      | 'logoPemdaUrl'
      | 'logoUrl'
    >
  >
): IdentitasSekolah {
  return {
    schoolId: overrides?.schoolId,
    jenjang: overrides?.jenjang || 'SD',
    npsn: overrides?.npsn || '',
    namaSekolah: overrides?.namaSekolah || '',
    alamatJalan: '',
    desaKelurahan: '',
    kecamatan: '',
    kabupatenKota: '',
    provinsi: '',
    kodePos: '',
    statusSekolah: 'Negeri',
    namaYayasan: '',
    yayasanJalan: '',
    yayasanDesaKelurahan: '',
    yayasanKecamatan: '',
    yayasanKodePos: '',
    akreditasi: 'Belum Terakreditasi',
    nmrIjinOperasional: '',
    nmrIjinPendirian: '',
    luasTanahSekolah: '',
    nomorSertifikat: '',
    kepemilikanSertifikat: 'Milik Pemerintah / Negara',
    namaKepalaSekolah: overrides?.namaKepalaSekolah || '',
    nipKepalaSekolah: overrides?.nipKepalaSekolah || '',
    namaOperator: overrides?.namaOperator || '',
    nipOperator: overrides?.nipOperator || '',
    logoPemdaUrl: overrides?.logoPemdaUrl || '',
    logoUrl: overrides?.logoUrl || '',
  };
}

export function createEmptySuratPengantar(periode: string): SuratPengantar {
  const label = formatPeriodeLabel(periode);
  return {
    nomorSurat: '',
    lampiran: '1 (Satu) Berkas Laporan Bulanan',
    perihal: `Penyampaian Laporan Bulanan Satuan Pendidikan Bulan ${label}`,
    tujuanYth: 'Kepala Dinas Pendidikan dan Kebudayaan',
    tujuanAlamat: 'di Tempat',
    isiPembuka: `Dengan hormat, bersama ini kami sampaikan Laporan Bulanan Satuan Pendidikan untuk periode ${label} yang memuat data Identitas Sekolah, Keadaan Siswa, Keadaan Guru, Keadaan Tenaga Kependidikan, serta Keadaan Sarana dan Prasarana sesuai kondisi riil di satuan pendidikan kami.`,
    isiPenutup: 'Demikian laporan bulanan ini kami sampaikan sebagai bahan evaluasi dan rekapitulasi data pendidikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.',
    tempatTanggal: '',
    namaKepalaSekolah: '',
    nipKepalaSekolah: '',
    namaOperator: '',
    nipOperator: '',
  };
}

export function createEmptyReport(
  periode: string,
  overrides?: Partial<
    Pick<
      IdentitasSekolah,
      | 'schoolId'
      | 'jenjang'
      | 'npsn'
      | 'namaSekolah'
      | 'namaKepalaSekolah'
      | 'nipKepalaSekolah'
      | 'namaOperator'
      | 'nipOperator'
      | 'logoPemdaUrl'
      | 'logoUrl'
    >
  >
): MonthlyReportData {
  const identitas = createEmptyIdentitas(overrides);
  const suratPengantar = createEmptySuratPengantar(periode);
  suratPengantar.namaKepalaSekolah = identitas.namaKepalaSekolah;
  suratPengantar.nipKepalaSekolah = identitas.nipKepalaSekolah;
  suratPengantar.namaOperator = identitas.namaOperator;
  suratPengantar.nipOperator = identitas.nipOperator;
  return {
    periode,
    schoolId: overrides?.schoolId,
    jenjang: overrides?.jenjang,
    identitas,
    siswaTingkat: [],
    siswaAgama: [],
    siswaOap: [],
    siswaDoMengulang: [],
    guru: [],
    tendik: [],
    saprasRuangan: [],
    saprasSarana: [],
    suratPengantar,
  };
}

export function calcSiswaTingkatTotals(row: SiswaTingkatRow) {
  const awalL = toNum(row.awalL);
  const awalP = toNum(row.awalP);
  const masukL = toNum(row.masukL);
  const masukP = toNum(row.masukP);
  const keluarL = toNum(row.keluarL);
  const keluarP = toNum(row.keluarP);
  const awalTotal = awalL + awalP;
  const masukTotal = masukL + masukP;
  const keluarTotal = keluarL + keluarP;
  const akhirL = Math.max(0, awalL + masukL - keluarL);
  const akhirP = Math.max(0, awalP + masukP - keluarP);
  const akhirTotal = akhirL + akhirP;
  return { awalTotal, masukTotal, keluarTotal, akhirL, akhirP, akhirTotal };
}

export function canEditSection(role: UserRole, section: NavSection): boolean {
  if (role === 'admin_dinas') return true;
  if (role === 'operator_sekolah') {
    return section !== 'operator';
  }
  if (role === 'kepala_sekolah') {
    return section === 'surat';
  }
  if (role === 'operator_sarpras') {
    return section === 'sapras';
  }
  return false;
}

export function canViewUserManagement(role: UserRole): boolean {
  return role === 'admin_dinas';
}

export function canViewSheetConnectionGuide(role: UserRole): boolean {
  return role === 'admin_dinas';
}

export function inferJenjangFromName(namaSekolah?: string): JenjangSekolah {
  const upper = String(namaSekolah || '').toUpperCase();
  if (/\bSMK\b|SMKN|SMKS|KEJURUAN/.test(upper)) return 'SMK';
  if (/\bSMA\b|SMAN|SMAS|\bMA\b|MAN\b/.test(upper)) return 'SMA';
  if (/\bSMP\b|SMPN|SMPS|MTS/.test(upper)) return 'SMP';
  return 'SD';
}
