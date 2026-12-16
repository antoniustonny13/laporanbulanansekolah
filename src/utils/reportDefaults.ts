import type {
  GuruRow,
  IdentitasSekolah,
  JenjangSekolah,
  MonthlyReportData,
  SaprasRuanganRow,
  SaprasSaranaRow,
  SiswaAgamaRow,
  SiswaDoMengulangRow,
  SiswaOapRow,
  SiswaTingkatRow,
  SuratPengantar,
  TendikRow,
} from '../types/report.ts';

export interface RegisteredSchoolSignatories {
  namaKepalaSekolah?: string;
  nipKepalaSekolah?: string;
  namaOperator?: string;
  nipOperator?: string;
}

export interface ResolvedSignatories {
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  namaOperator: string;
  nipOperator: string;
  tempatTanggal: string;
}

function cleanStr(val?: string | null): string {
  return String(val || '').trim();
}

/**
 * Resolves authoritative signatories for PDF exports, Surat Pengantar, and school profile display.
 * Priority: Surat Pengantar explicit value -> Identitas Sekolah -> Registered school account.
 */
export function resolveReportSignatories(
  report: Pick<MonthlyReportData, 'identitas' | 'suratPengantar'>,
  registered?: RegisteredSchoolSignatories
): ResolvedSignatories {
  const id = report.identitas;
  const sp = report.suratPengantar;

  return {
    namaKepalaSekolah:
      cleanStr(sp?.namaKepalaSekolah) ||
      cleanStr(id?.namaKepalaSekolah) ||
      cleanStr(registered?.namaKepalaSekolah),
    nipKepalaSekolah:
      cleanStr(sp?.nipKepalaSekolah) ||
      cleanStr(id?.nipKepalaSekolah) ||
      cleanStr(registered?.nipKepalaSekolah),
    namaOperator:
      cleanStr(sp?.namaOperator) ||
      cleanStr(id?.namaOperator) ||
      cleanStr(registered?.namaOperator),
    nipOperator:
      cleanStr(sp?.nipOperator) ||
      cleanStr(id?.nipOperator) ||
      cleanStr(registered?.nipOperator),
    tempatTanggal: cleanStr(sp?.tempatTanggal),
  };
}

/**
 * Synchronizes Kepala Sekolah & Operator changes from Identitas Sekolah into Surat Pengantar
 * whenever the corresponding Surat Pengantar field is blank or still mirrors the previous Identitas value.
 */
export function syncIdentitasToSuratPengantar(
  prevIdentitas: Partial<IdentitasSekolah>,
  nextIdentitas: IdentitasSekolah,
  surat: SuratPengantar
): SuratPengantar {
  const next = { ...surat };

  const syncField = (
    key: 'namaKepalaSekolah' | 'nipKepalaSekolah' | 'namaOperator' | 'nipOperator'
  ) => {
    const prevIdVal = cleanStr(prevIdentitas[key]);
    const nextIdVal = cleanStr(nextIdentitas[key]);
    const curSuratVal = cleanStr(surat[key]);

    if (!curSuratVal || curSuratVal === prevIdVal) {
      next[key] = nextIdVal;
    }
  };

  syncField('namaKepalaSekolah');
  syncField('nipKepalaSekolah');
  syncField('namaOperator');
  syncField('nipOperator');

  return next;
}

/**
 * Enriches a single-school report with default registered school operator / principal names
 * and propagates Identitas Sekolah signatories into Surat Pengantar when blank.
 */
export function enrichSingleSchoolSignatories(
  report: MonthlyReportData,
  registered?: RegisteredSchoolSignatories
): MonthlyReportData {
  const nextIdentitas: IdentitasSekolah = {
    ...report.identitas,
    namaKepalaSekolah:
      cleanStr(report.identitas.namaKepalaSekolah) ||
      cleanStr(report.suratPengantar?.namaKepalaSekolah) ||
      cleanStr(registered?.namaKepalaSekolah),
    nipKepalaSekolah:
      cleanStr(report.identitas.nipKepalaSekolah) ||
      cleanStr(report.suratPengantar?.nipKepalaSekolah) ||
      cleanStr(registered?.nipKepalaSekolah),
    namaOperator:
      cleanStr(report.identitas.namaOperator) ||
      cleanStr(report.suratPengantar?.namaOperator) ||
      cleanStr(registered?.namaOperator),
    nipOperator:
      cleanStr(report.identitas.nipOperator) ||
      cleanStr(report.suratPengantar?.nipOperator) ||
      cleanStr(registered?.nipOperator),
  };

  const nextSurat: SuratPengantar = {
    ...report.suratPengantar,
    namaKepalaSekolah:
      cleanStr(report.suratPengantar?.namaKepalaSekolah) || nextIdentitas.namaKepalaSekolah,
    nipKepalaSekolah:
      cleanStr(report.suratPengantar?.nipKepalaSekolah) || nextIdentitas.nipKepalaSekolah,
    namaOperator: cleanStr(report.suratPengantar?.namaOperator) || nextIdentitas.namaOperator,
    nipOperator: cleanStr(report.suratPengantar?.nipOperator) || nextIdentitas.nipOperator,
  };

  return {
    ...report,
    identitas: nextIdentitas,
    suratPengantar: nextSurat,
  };
}

function makeUid(prefix: string, idx: number): string {
  return `${prefix}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Generates blank initial student rows (C.1 - C.4) according to school Jenjang.
 * Every numeric field is initialized to null (blank, never 0).
 */
export function createInitialSiswaRows(jenjang: JenjangSekolah): {
  siswaTingkat: SiswaTingkatRow[];
  siswaAgama: SiswaAgamaRow[];
  siswaOap: SiswaOapRow[];
  siswaDoMengulang: SiswaDoMengulangRow[];
} {
  const kelasList =
    jenjang === 'SD'
      ? ['Kelas I', 'Kelas II', 'Kelas III', 'Kelas IV', 'Kelas V', 'Kelas VI']
      : jenjang === 'SMP'
        ? ['Kelas VII', 'Kelas VIII', 'Kelas IX']
        : ['Kelas X', 'Kelas XI', 'Kelas XII'];

  return {
    siswaTingkat: kelasList.map((kelas, i) => ({
      id: makeUid('tkt', i),
      kelas,
      jumlahRombel: null,
      awalL: null,
      awalP: null,
      masukL: null,
      masukP: null,
      keluarL: null,
      keluarP: null,
    })),
    siswaAgama: kelasList.map((kelas, i) => ({
      id: makeUid('agm', i),
      kelas,
      islamL: null,
      islamP: null,
      protestanL: null,
      protestanP: null,
      katolikL: null,
      katolikP: null,
      hinduL: null,
      hinduP: null,
      budhaL: null,
      budhaP: null,
    })),
    siswaOap: kelasList.map((kelas, i) => ({
      id: makeUid('oap', i),
      kelas,
      lakiLaki: null,
      perempuan: null,
    })),
    siswaDoMengulang: kelasList.map((kelas, i) => ({
      id: makeUid('do', i),
      kelas,
      doL: null,
      doP: null,
      mengulangL: null,
      mengulangP: null,
    })),
  };
}

export function createBlankGuruRow(index = 0): GuruRow {
  return {
    id: makeUid('guru', index),
    nama: '',
    tempatLahir: '',
    tanggalLahir: '',
    nip: '',
    jk: 'L',
    nik: '',
    nuptk: '',
    karpeg: '',
    pangkat: '',
    golongan: '',
    skCpns: '',
    tmtCpns: '',
    skPns: '',
    skPppk: '',
    tmtPnsPppk: '',
    sertifikasi: 'Belum',
    bidangSertifikasi: '',
    ijazahTerakhir: 'S1',
    prodi: '',
    tmtTugasSekolah: '',
  };
}

export function createBlankGuruBatch(count = 5): GuruRow[] {
  const safeCount = Math.max(1, Math.min(25, Math.floor(count)));
  return Array.from({ length: safeCount }, (_, i) => createBlankGuruRow(i));
}

export function createBlankTendikRow(index = 0, defaultNama = ''): TendikRow {
  return {
    id: makeUid('tendik', index),
    nama: defaultNama,
    tempatLahir: '',
    tanggalLahir: '',
    nip: '',
    jk: 'L',
    nik: '',
    nuptk: '',
    karpeg: '',
    pangkat: '',
    golongan: '',
    skCpns: '',
    tmtCpns: '',
    skPns: '',
    tmtPns: '',
    ijazahTerakhir: 'SMA/SMK',
    prodi: '',
    tmtTugasSekolah: '',
  };
}

export const TENDIK_ROLE_HINTS = [
  'Operator Sekolah',
  'Staf Tata Usaha',
  'Pustakawan',
  'Penjaga Sekolah',
  'Petugas Kebersihan',
];

export function createBlankTendikBatch(count = 5, registeredOperatorName?: string): TendikRow[] {
  const safeCount = Math.max(1, Math.min(25, Math.floor(count)));
  return Array.from({ length: safeCount }, (_, i) =>
    createBlankTendikRow(i, i === 0 ? cleanStr(registeredOperatorName) : '')
  );
}

/**
 * Generates standard school rooms according to Jenjang.
 * All numeric dimensions and damage percentages start null (blank, never 0).
 */
export function createInitialSaprasRuangan(jenjang: JenjangSekolah): SaprasRuanganRow[] {
  const names =
    jenjang === 'SD'
      ? [
          'Ruang Kelas I',
          'Ruang Kelas II',
          'Ruang Kelas III',
          'Ruang Kelas IV',
          'Ruang Kelas V',
          'Ruang Kelas VI',
          'Ruang Kepala Sekolah',
          'Ruang Guru',
          'Ruang Perpustakaan',
          'Ruang UKS',
          'Toilet / WC Guru',
          'Toilet / WC Siswa',
        ]
      : jenjang === 'SMP'
        ? [
            'Ruang Kelas VII',
            'Ruang Kelas VIII',
            'Ruang Kelas IX',
            'Ruang Kepala Sekolah',
            'Ruang Guru',
            'Ruang Tata Usaha',
            'Ruang Perpustakaan',
            'Laboratorium IPA',
            'Laboratorium Komputer',
            'Toilet / WC Guru',
            'Toilet / WC Siswa',
          ]
        : [
            'Ruang Kelas X',
            'Ruang Kelas XI',
            'Ruang Kelas XII',
            'Ruang Kepala Sekolah',
            'Ruang Guru',
            'Ruang Tata Usaha',
            'Ruang Perpustakaan',
            jenjang === 'SMK' ? 'Ruang Praktik / Bengkel' : 'Laboratorium IPA',
            'Laboratorium Komputer',
            'Toilet / WC Guru',
            'Toilet / WC Siswa',
          ];

  return names.map((namaRuangan, i) => ({
    id: makeUid('rg', i),
    namaRuangan,
    panjang: null,
    lebar: null,
    luas: null,
    kondisi: 'Baik',
    persentaseKerusakan: null,
  }));
}

/**
 * Generates standard school sarana (furniture & IT equipment) with blank (null) quantities.
 */
export function createInitialSaprasSarana(): SaprasSaranaRow[] {
  const presets: { jenisSarana: string; namaRuangan: string }[] = [
    { jenisSarana: 'Meja Siswa', namaRuangan: 'Ruang Kelas' },
    { jenisSarana: 'Kursi Siswa', namaRuangan: 'Ruang Kelas' },
    { jenisSarana: 'Papan Tulis / Whiteboard', namaRuangan: 'Ruang Kelas' },
    { jenisSarana: 'Meja Guru', namaRuangan: 'Ruang Kelas / Guru' },
    { jenisSarana: 'Kursi Guru', namaRuangan: 'Ruang Kelas / Guru' },
    { jenisSarana: 'Lemari Arsip / Buku', namaRuangan: 'Ruang Guru / TU' },
    { jenisSarana: 'Komputer / Laptop', namaRuangan: 'Ruang TU / Lab' },
    { jenisSarana: 'Printer', namaRuangan: 'Ruang TU' },
  ];

  return presets.map((item, i) => ({
    id: makeUid('sr', i),
    jenisSarana: item.jenisSarana,
    namaRuangan: item.namaRuangan,
    jumlah: null,
    kondisi: 'Baik',
  }));
}
