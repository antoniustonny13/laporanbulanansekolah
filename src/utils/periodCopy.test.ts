import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCopiedPeriodPayload,
  getPreviousPeriode,
  resolveDefaultSourcePeriode,
  rollSiswaTingkatRowForNextMonth,
  summarizePeriodPayload,
  type PeriodPayloadShape,
} from './periodCopy';
import { createEmptySuratPengantar } from '../types/report';

function makeSampleSource(): PeriodPayloadShape {
  return {
    periode: '2026-11',
    schoolId: 'sch-60301780',
    jenjang: 'SD',
    siswaTingkat: [
      {
        id: 'k1',
        kelas: 'Kelas I',
        jumlahRombel: 2,
        awalL: 20,
        awalP: 18,
        masukL: 2,
        masukP: 1,
        keluarL: 1,
        keluarP: 0,
      },
      {
        id: 'k2',
        kelas: 'Kelas II',
        jumlahRombel: null,
        awalL: null,
        awalP: null,
        masukL: null,
        masukP: null,
        keluarL: null,
        keluarP: null,
      },
    ],
    siswaAgama: [
      {
        id: 'a1',
        kelas: 'Kelas I',
        islamL: 10,
        islamP: 9,
        protestanL: 11,
        protestanP: 10,
        katolikL: null,
        katolikP: null,
        hinduL: null,
        hinduP: null,
        budhaL: null,
        budhaP: null,
      },
    ],
    siswaOap: [{ id: 'o1', kelas: 'Kelas I', lakiLaki: 12, perempuan: 11 }],
    siswaDoMengulang: [
      { id: 'd1', kelas: 'Kelas I', doL: 1, doP: 0, mengulangL: 2, mengulangP: 1 },
    ],
    guru: [
      {
        id: 'g1',
        nama: 'Budi Santoso',
        tempatLahir: 'Nabire',
        tanggalLahir: '1988-05-10',
        nip: '198805102015031001',
        jk: 'L',
        nik: '',
        nuptk: '',
        karpeg: '',
        pangkat: 'Penata',
        golongan: 'III/c',
        skCpns: '',
        tmtCpns: '',
        skPns: '',
        skPppk: '',
        tmtPnsPppk: '',
        sertifikasi: 'Sudah',
        bidangSertifikasi: 'PGSD',
        ijazahTerakhir: 'S1',
        prodi: 'PGSD',
        tmtTugasSekolah: '2016-01-01',
      },
    ],
    tendik: [
      {
        id: 't1',
        nama: 'Siti Aminah',
        tempatLahir: 'Nabire',
        tanggalLahir: '1992-03-11',
        nip: '',
        jk: 'P',
        nik: '',
        nuptk: '',
        karpeg: '',
        pangkat: '',
        golongan: '',
        skCpns: '',
        tmtCpns: '',
        skPns: '',
        tmtPns: '',
        ijazahTerakhir: 'S1',
        prodi: 'Administrasi',
        tmtTugasSekolah: '2020-07-01',
      },
    ],
    saprasRuangan: [
      {
        id: 'r1',
        namaRuangan: 'Ruang Kelas I',
        panjang: 8,
        lebar: 7,
        luas: 56,
        kondisi: 'Baik',
        persentaseKerusakan: 0,
      },
    ],
    saprasSarana: [
      {
        id: 's1',
        jenisSarana: 'Meja Siswa',
        namaRuangan: 'Ruang Kelas I',
        jumlah: 24,
        kondisi: 'Baik',
      },
    ],
    suratPengantar: createEmptySuratPengantar('2026-11'),
  };
}

test('getPreviousPeriode rolls back month and year boundary cleanly', () => {
  assert.equal(getPreviousPeriode('2026-12'), '2026-11');
  assert.equal(getPreviousPeriode('2026-01'), '2025-12');
  assert.equal(getPreviousPeriode('2026-10'), '2026-09');
});

test('rollSiswaTingkatRowForNextMonth carries ending totals to starting and preserves blanks', () => {
  const source = makeSampleSource();
  const rolled1 = rollSiswaTingkatRowForNextMonth(source.siswaTingkat[0]);
  // akhirL = 20 + 2 - 1 = 21; akhirP = 18 + 1 - 0 = 19
  assert.equal(rolled1.awalL, 21);
  assert.equal(rolled1.awalP, 19);
  assert.equal(rolled1.masukL, null);
  assert.equal(rolled1.masukP, null);
  assert.equal(rolled1.keluarL, null);
  assert.equal(rolled1.keluarP, null);

  const rolledBlank = rollSiswaTingkatRowForNextMonth(source.siswaTingkat[1]);
  assert.equal(rolledBlank.awalL, null);
  assert.equal(rolledBlank.awalP, null);
});

test('buildCopiedPeriodPayload copies siswa, guru, tendik, sapras with deep isolation', () => {
  const source = makeSampleSource();
  const copied = buildCopiedPeriodPayload(source, '2026-12', {
    schoolId: 'sch-60301780',
    jenjang: 'SD',
  });

  assert.equal(copied.periode, '2026-12');
  assert.equal(copied.siswaTingkat[0].awalL, 21);
  assert.equal(copied.siswaTingkat[0].awalP, 19);
  assert.equal(copied.siswaAgama[0].islamL, 10);
  assert.equal(copied.siswaOap[0].lakiLaki, 12);
  assert.equal(copied.siswaDoMengulang[0].doL, null);
  assert.equal(copied.guru.length, 1);
  assert.equal(copied.tendik.length, 1);
  assert.equal(copied.saprasRuangan.length, 1);
  assert.equal(copied.saprasSarana.length, 1);
  assert.match(copied.suratPengantar.perihal, /Desember 2026/);

  // Deep clone verification: mutating copied arrays must not mutate source
  copied.guru[0].nama = 'Diubah';
  copied.saprasSarana[0].jumlah = 99;
  assert.equal(source.guru[0].nama, 'Budi Santoso');
  assert.equal(source.saprasSarana[0].jumlah, 24);
});

test('summarizePeriodPayload and resolveDefaultSourcePeriode select best prior month', () => {
  const source = makeSampleSource();
  const novSummary = summarizePeriodPayload('2026-11', source);
  assert.equal(novSummary.hasAnyData, true);
  assert.equal(novSummary.siswaTotal, 40);
  assert.equal(novSummary.siswaRombel, 2);
  assert.equal(novSummary.guruCount, 1);
  assert.equal(novSummary.tendikCount, 1);
  assert.equal(novSummary.ruanganCount, 1);
  assert.equal(novSummary.saranaCount, 1);
  assert.equal(novSummary.saranaUnitTotal, 24);

  const emptySummary = summarizePeriodPayload('2026-12', null);
  assert.equal(emptySummary.hasAnyData, false);

  // When immediate previous month (2026-11) has data, prefer it
  assert.equal(resolveDefaultSourcePeriode('2026-12', [novSummary, emptySummary]), '2026-11');

  // When immediate previous month (2026-12) is empty, pick latest earlier month with data (2026-11)
  assert.equal(resolveDefaultSourcePeriode('2027-01', [novSummary, emptySummary]), '2026-11');

  // When no months have data at all, fall back to immediate previous month
  assert.equal(resolveDefaultSourcePeriode('2026-12', [emptySummary]), '2026-11');
});
