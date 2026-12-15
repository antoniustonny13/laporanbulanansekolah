import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyReport } from '../types/report';
import {
  createBlankGuruBatch,
  createBlankTendikBatch,
  createInitialSaprasRuangan,
  createInitialSaprasSarana,
  createInitialSiswaRows,
  enrichSingleSchoolSignatories,
  resolveReportSignatories,
  syncIdentitasToSuratPengantar,
} from './reportDefaults';

test('resolveReportSignatories falls back from Surat Pengantar to Identitas Sekolah to registered accounts', () => {
  const report = createEmptyReport('2026-12', {
    namaSekolah: 'SDN 01 Abepura',
    namaKepalaSekolah: 'Drs. Ahmad Yani, M.Pd',
    nipKepalaSekolah: '196805121994031005',
  });
  // Simulate Surat Pengantar blank (e.g. brand new month)
  report.suratPengantar.namaKepalaSekolah = '';
  report.suratPengantar.nipKepalaSekolah = '';
  report.suratPengantar.namaOperator = '';

  const resolved = resolveReportSignatories(report, {
    namaOperator: 'Budi Santoso (OPS)',
  });

  assert.equal(resolved.namaKepalaSekolah, 'Drs. Ahmad Yani, M.Pd');
  assert.equal(resolved.nipKepalaSekolah, '196805121994031005');
  assert.equal(resolved.namaOperator, 'Budi Santoso (OPS)');
  assert.equal(resolved.nipOperator, '');
});

test('syncIdentitasToSuratPengantar updates Surat Pengantar when blank or matching previous Identitas, but preserves explicit custom overrides', () => {
  const report = createEmptyReport('2026-12', {
    namaKepalaSekolah: 'Kepala Lama',
    nipKepalaSekolah: '111',
    namaOperator: 'Operator Lama',
    nipOperator: '222',
  });

  // Override operator manually on Surat Pengantar, leave Kepala Sekolah mirrored
  report.suratPengantar.namaOperator = 'Operator Khusus Bulan Ini';

  const nextIdentitas = {
    ...report.identitas,
    namaKepalaSekolah: 'Kepala Baru, S.Pd',
    nipKepalaSekolah: '197001012000031001',
    namaOperator: 'Operator Baru',
    nipOperator: '199202022022031002',
  };

  const synced = syncIdentitasToSuratPengantar(
    report.identitas,
    nextIdentitas,
    report.suratPengantar
  );

  assert.equal(synced.namaKepalaSekolah, 'Kepala Baru, S.Pd');
  assert.equal(synced.nipKepalaSekolah, '197001012000031001');
  assert.equal(synced.namaOperator, 'Operator Khusus Bulan Ini');
  assert.equal(synced.nipOperator, '199202022022031002');
});

test('enrichSingleSchoolSignatories auto-fills registered operator and propagates Identitas Kepsek/NIP to Surat Pengantar', () => {
  const report = createEmptyReport('2026-12', {
    namaSekolah: 'SMPN 02 Jayapura',
    namaKepalaSekolah: 'Dra. Maria Goreti',
    nipKepalaSekolah: '197103151998022001',
  });
  report.suratPengantar.namaKepalaSekolah = '';
  report.suratPengantar.nipKepalaSekolah = '';
  report.suratPengantar.namaOperator = '';

  const enriched = enrichSingleSchoolSignatories(report, {
    namaOperator: 'Rini Operator',
  });

  assert.equal(enriched.identitas.namaOperator, 'Rini Operator');
  assert.equal(enriched.suratPengantar.namaOperator, 'Rini Operator');
  assert.equal(enriched.suratPengantar.namaKepalaSekolah, 'Dra. Maria Goreti');
  assert.equal(enriched.suratPengantar.nipKepalaSekolah, '197103151998022001');
});

test('createInitialSiswaRows generates correct Jenjang classes with null (blank) numeric values', () => {
  const sd = createInitialSiswaRows('SD');
  assert.equal(sd.siswaTingkat.length, 6);
  assert.equal(sd.siswaTingkat[0].kelas, 'Kelas I');
  assert.equal(sd.siswaTingkat[0].jumlahRombel, null);
  assert.equal(sd.siswaTingkat[0].awalL, null);
  assert.equal(sd.siswaAgama[0].islamL, null);
  assert.equal(sd.siswaOap[0].lakiLaki, null);
  assert.equal(sd.siswaDoMengulang[0].doL, null);

  const smp = createInitialSiswaRows('SMP');
  assert.deepEqual(
    smp.siswaTingkat.map((r) => r.kelas),
    ['Kelas VII', 'Kelas VIII', 'Kelas IX']
  );

  const smk = createInitialSiswaRows('SMK');
  assert.deepEqual(
    smk.siswaTingkat.map((r) => r.kelas),
    ['Kelas X', 'Kelas XI', 'Kelas XII']
  );
});

test('createInitialSaprasRuangan and createInitialSaprasSarana leave all numeric fields null (blank)', () => {
  const sdRooms = createInitialSaprasRuangan('SD');
  assert.ok(sdRooms.length >= 10);
  assert.equal(sdRooms[0].panjang, null);
  assert.equal(sdRooms[0].lebar, null);
  assert.equal(sdRooms[0].luas, null);
  assert.equal(sdRooms[0].persentaseKerusakan, null);

  const smkRooms = createInitialSaprasRuangan('SMK');
  assert.ok(smkRooms.some((r) => r.namaRuangan.includes('Bengkel')));

  const sarana = createInitialSaprasSarana();
  assert.ok(sarana.length >= 6);
  assert.equal(sarana[0].jumlah, null);
});

test('createBlankGuruBatch and createBlankTendikBatch build expected quick-entry rows', () => {
  const gurus = createBlankGuruBatch(4);
  assert.equal(gurus.length, 4);
  assert.equal(gurus[0].nama, '');
  assert.equal(gurus[0].sertifikasi, 'Belum');

  const tendiks = createBlankTendikBatch(3, 'Rini Operator');
  assert.equal(tendiks.length, 3);
  assert.equal(tendiks[0].nama, 'Rini Operator');
  assert.equal(tendiks[1].nama, '');
});
