import { type IdentitasSekolah } from '../types/report';

export const KOP_PEMERINTAH = 'PEMERINTAH KABUPATEN NABIRE';
export const KOP_DINAS = 'DINAS PENDIDIKAN';

export interface KopLaporanLines {
  pemerintah: string;
  dinas: string;
  namaSekolah: string;
  alamat: string;
  metaLine: string;
}

export interface KopLaporanOptions {
  fallbackSchoolName?: string;
  includeProvinsi?: boolean;
  metaSeparator?: string;
}

export function buildKopLaporanLines(
  identitas: Partial<IdentitasSekolah> | null | undefined,
  options?: KopLaporanOptions
): KopLaporanLines {
  const id = identitas ?? {};
  const fallbackName = options?.fallbackSchoolName ?? 'NAMA SATUAN PENDIDIKAN';
  const rawName = (id.namaSekolah || '').trim();
  const namaSekolah = (rawName || fallbackName).toUpperCase();

  const addressParts = [
    id.alamatJalan?.trim() || '',
    id.desaKelurahan?.trim() ? `Desa/Kel. ${id.desaKelurahan.trim()}` : '',
    id.kecamatan?.trim() ? `Kec. ${id.kecamatan.trim()}` : '',
    id.kabupatenKota?.trim() || '',
    options?.includeProvinsi ? id.provinsi?.trim() || '' : '',
    id.kodePos?.trim() ? `Kode Pos ${id.kodePos.trim()}` : '',
  ].filter(Boolean);

  const sep = options?.metaSeparator ?? '  |  ';
  const metaParts = [
    `NPSN: ${id.npsn?.trim() || '-'}`,
    id.statusSekolah ? `Status: ${id.statusSekolah}` : '',
    id.akreditasi ? `Akreditasi: ${id.akreditasi}` : '',
  ].filter(Boolean);

  return {
    pemerintah: KOP_PEMERINTAH,
    dinas: KOP_DINAS,
    namaSekolah,
    alamat: addressParts.join(', '),
    metaLine: metaParts.join(sep),
  };
}
