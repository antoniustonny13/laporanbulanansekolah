import test from 'node:test';
import assert from 'node:assert/strict';
import { KOP_DINAS, KOP_PEMERINTAH, buildKopLaporanLines } from './kopLaporan';

test('buildKopLaporanLines puts Pemerintah Kabupaten Nabire, Dinas Pendidikan, then uppercase database school name', () => {
  const lines = buildKopLaporanLines(
    {
      namaSekolah: 'SD Negeri 03 Nabire',
      alamatJalan: 'Jl. Merdeka No. 12',
      desaKelurahan: 'Karang Mulia',
      kecamatan: 'Nabire',
      kabupatenKota: 'Kab. Nabire',
      provinsi: 'Papua Tengah',
      kodePos: '98811',
      npsn: '60301780',
      statusSekolah: 'Negeri',
      akreditasi: 'A',
    },
    { includeProvinsi: true }
  );

  assert.equal(lines.pemerintah, KOP_PEMERINTAH);
  assert.equal(lines.pemerintah, 'PEMERINTAH KABUPATEN NABIRE');
  assert.equal(lines.dinas, KOP_DINAS);
  assert.equal(lines.dinas, 'DINAS PENDIDIKAN');
  assert.equal(lines.namaSekolah, 'SD NEGERI 03 NABIRE');
  assert.equal(
    lines.alamat,
    'Jl. Merdeka No. 12, Desa/Kel. Karang Mulia, Kec. Nabire, Kab. Nabire, Papua Tengah, Kode Pos 98811'
  );
  assert.equal(lines.metaLine, 'NPSN: 60301780  |  Status: Negeri  |  Akreditasi: A');
});

test('buildKopLaporanLines falls back cleanly when school name and address are empty', () => {
  const lines = buildKopLaporanLines(
    {
      namaSekolah: '   ',
      npsn: '',
    },
    { fallbackSchoolName: 'SATUAN PENDIDIKAN', metaSeparator: ' · ' }
  );

  assert.equal(lines.pemerintah, 'PEMERINTAH KABUPATEN NABIRE');
  assert.equal(lines.dinas, 'DINAS PENDIDIKAN');
  assert.equal(lines.namaSekolah, 'SATUAN PENDIDIKAN');
  assert.equal(lines.alamat, '');
  assert.equal(lines.metaLine, 'NPSN: -');
});
