import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyReport } from '../types/report';
import {
  buildPendingSyncSteps,
  buildSyncBreakdownFromReport,
  computeStepPercent,
  normalizeNpsnInput,
  normalizeSchoolIdInput,
  suggestSchoolIdFromNpsn,
} from './sheetSyncProgress';

test('computeStepPercent scales smoothly from 0% to 100% without overshooting', () => {
  assert.equal(computeStepPercent(0, 11), 0);
  assert.equal(computeStepPercent(1, 11), 9);
  assert.equal(computeStepPercent(5, 11), 45);
  assert.equal(computeStepPercent(10, 11), 91);
  assert.equal(computeStepPercent(11, 11), 100);
  assert.equal(computeStepPercent(15, 11), 100);
  assert.equal(computeStepPercent(0, 0), 0);
});

test('normalizeSchoolIdInput, normalizeNpsnInput, and suggestSchoolIdFromNpsn sanitize user inputs', () => {
  assert.equal(normalizeSchoolIdInput('  SCH-60301780 '), 'sch-60301780');
  assert.equal(normalizeNpsnInput(' 6030-1780 '), '60301780');
  assert.equal(suggestSchoolIdFromNpsn('60301780'), 'sch-60301780');
  assert.equal(suggestSchoolIdFromNpsn(''), '');
});

test('buildPendingSyncSteps builds expected ordered steps for register_pull, pull, and push', () => {
  const regSteps = buildPendingSyncSteps('register_pull');
  assert.equal(regSteps.length, 11);
  assert.equal(regSteps[0].key, 'verify');
  assert.equal(regSteps[0].status, 'active');
  assert.equal(regSteps[1].status, 'pending');

  const pushSteps = buildPendingSyncSteps('push');
  assert.equal(pushSteps.length, 12);
  assert.equal(pushSteps[pushSteps.length - 1].key, 'operator_log');
});

test('buildSyncBreakdownFromReport computes accurate counts and Indonesian labels for pull and push', () => {
  const report = createEmptyReport('2026-12', {
    schoolId: 'sch-60301780',
    jenjang: 'SD',
    npsn: '60301780',
    namaSekolah: 'SD Negeri 03 Nabire',
    namaKepalaSekolah: 'Budi Santoso',
  });
  report.siswaTingkat = [
    {
      id: 'st-1',
      kelas: 'Kelas I',
      jumlahRombel: 2,
      awalL: 15,
      awalP: 14,
      masukL: 1,
      masukP: 0,
      keluarL: 0,
      keluarP: 1,
    },
  ];
  report.guru = [
    {
      id: 'gr-1',
      nama: 'Siti Aminah',
      tempatLahir: 'Nabire',
      tanggalLahir: '1990-01-01',
      nip: '199001012015032001',
      jk: 'P',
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
      sertifikasi: 'Sudah',
      bidangSertifikasi: 'PGSD',
      ijazahTerakhir: 'S1',
      prodi: 'PGSD',
      tmtTugasSekolah: '',
    },
  ];
  report.saprasRuangan = [
    {
      id: 'rg-1',
      namaRuangan: 'Ruang Kelas I',
      panjang: 8,
      lebar: 7,
      luas: 56,
      kondisi: 'Baik',
      persentaseKerusakan: null,
    },
  ];
  report.saprasSarana = [
    {
      id: 'sr-1',
      jenisSarana: 'Meja Siswa',
      namaRuangan: 'Ruang Kelas I',
      jumlah: 30,
      kondisi: 'Baik',
    },
  ];
  report.suratPengantar.nomorSurat = '421/01/2026';

  const pullBreakdown = buildSyncBreakdownFromReport('register_pull', report, {
    spreadsheetTitle: 'LaporanBulanSekolah',
  });
  assert.equal(pullBreakdown.items.length, 10);
  assert.equal(pullBreakdown.items[0].detail, 'SD Negeri 03 Nabire · NPSN 60301780');
  assert.equal(pullBreakdown.items[1].detail, '1 kelas · 29 siswa akhir');
  assert.equal(pullBreakdown.items[5].detail, '1 guru');
  assert.equal(pullBreakdown.items[7].detail, '1 ruangan');
  assert.equal(pullBreakdown.items[8].detail, '1 jenis · 30 unit');
  assert.equal(pullBreakdown.items[9].detail, 'No. 421/01/2026');

  const pushBreakdown = buildSyncBreakdownFromReport('push', report, {
    operatorsCount: 2,
  });
  assert.equal(pushBreakdown.items.length, 11);
  assert.equal(pushBreakdown.items[10].detail, '2 operator · 1 log tercatat');
});
