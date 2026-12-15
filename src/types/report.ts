export type UserRole =
  | 'admin_dinas'
  | 'kepala_sekolah'
  | 'operator_sekolah'
  | 'operator_sarpras';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin_dinas: 'Admin Dinas / Koordinator',
  kepala_sekolah: 'Kepala Sekolah',
  operator_sekolah: 'Operator Sekolah',
  operator_sarpras: 'Operator Sarpras',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin_dinas: 'Akses penuh seluruh modul, manajemen peran operator, sinkronisasi Google Sheet, dan ekspor PDF.',
  kepala_sekolah: 'Tinjau seluruh laporan, kelola Surat Pengantar & pengesahan, sinkronisasi Sheet, dan ekspor PDF.',
  operator_sekolah: 'Input dan perbarui Identitas Sekolah, Siswa, Guru, Tendik, Sarpras, Surat Pengantar, serta sinkronisasi.',
  operator_sarpras: 'Input dan perbarui data Ruangan & Sarana Prasarana, lihat ringkasan, dan ekspor laporan Sarpras.',
};

export interface OperatorAccount {
  id: string;
  username: string;
  email: string;
  nama: string;
  peran: UserRole;
  npsn: string;
  namaSekolah?: string;
  jabatan: string;
  aktif: boolean;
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
}

export interface SiswaTingkatRow {
  id: string;
  kelas: string;
  jumlahRombel: number;
  awalL: number;
  awalP: number;
  masukL: number;
  masukP: number;
  keluarL: number;
  keluarP: number;
}

export interface SiswaAgamaRow {
  id: string;
  kelas: string;
  islamL: number;
  islamP: number;
  protestanL: number;
  protestanP: number;
  katolikL: number;
  katolikP: number;
  hinduL: number;
  hinduP: number;
  budhaL: number;
  budhaP: number;
}

export interface SiswaOapRow {
  id: string;
  kelas: string;
  lakiLaki: number;
  perempuan: number;
}

export interface SiswaDoMengulangRow {
  id: string;
  kelas: string;
  doL: number;
  doP: number;
  mengulangL: number;
  mengulangP: number;
}

export interface GuruRow {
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

export interface TendikRow {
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

export interface SaprasRuanganRow {
  id: string;
  namaRuangan: string;
  panjang: number;
  lebar: number;
  luas: number;
  kondisi: KondisiSapras;
  persentaseKerusakan: number;
}

export interface SaprasSaranaRow {
  id: string;
  jenisSarana: string;
  namaRuangan: string;
  jumlah: number;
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

export type NavSection =
  | 'dashboard'
  | 'identitas'
  | 'siswa'
  | 'guru'
  | 'tendik'
  | 'sapras'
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

export function createEmptyIdentitas(): IdentitasSekolah {
  return {
    npsn: '',
    namaSekolah: '',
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

export function createEmptyReport(periode: string): MonthlyReportData {
  return {
    periode,
    identitas: createEmptyIdentitas(),
    siswaTingkat: [],
    siswaAgama: [],
    siswaOap: [],
    siswaDoMengulang: [],
    guru: [],
    tendik: [],
    saprasRuangan: [],
    saprasSarana: [],
    suratPengantar: createEmptySuratPengantar(periode),
  };
}

export function calcSiswaTingkatTotals(row: SiswaTingkatRow) {
  const awalTotal = row.awalL + row.awalP;
  const masukTotal = row.masukL + row.masukP;
  const keluarTotal = row.keluarL + row.keluarP;
  const akhirL = Math.max(0, row.awalL + row.masukL - row.keluarL);
  const akhirP = Math.max(0, row.awalP + row.masukP - row.keluarP);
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

export function canViewSheetConnectionGuide(role: UserRole): boolean {
  return role === 'admin_dinas';
}
