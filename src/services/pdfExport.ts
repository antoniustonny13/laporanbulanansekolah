import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  type MonthlyReportData,
  calcSiswaTingkatTotals,
  formatPeriodeLabel,
} from '../types/report';
import { formatNullableCell, toNum } from '../utils/numericInput';
import { resolveReportSignatories } from '../utils/reportDefaults';
import { computeLogoFitBox, normalizeLogoUrl } from '../utils/logoUrl';
import { fetchLogoDataUrl } from './apiClient';

export type ExportSectionKey =
  | 'lengkap'
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'sapras'
  | 'surat';

interface PdfLogoAsset {
  dataUrl: string;
  width: number;
  height: number;
}

interface PdfKopLogos {
  pemda: PdfLogoAsset | null;
  sekolah: PdfLogoAsset | null;
}

const pdfLogoCache = new Map<string, PdfLogoAsset>();

function rasterizeImageToPng(src: string): Promise<PdfLogoAsset | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(null);
      return;
    }

    const img = new Image();
    let settled = false;
    const finish = (asset: PdfLogoAsset | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(asset);
    };

    const timer = window.setTimeout(() => finish(null), 8000);

    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 240;
        const natH = img.naturalHeight || img.height || 240;
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(natW, natH));
        const targetW = Math.max(1, Math.round(natW * scale));
        const targetH = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const pngDataUrl = canvas.toDataURL('image/png');
        finish({ dataUrl: pngDataUrl, width: natW, height: natH });
      } catch {
        finish(null);
      }
    };

    img.onerror = () => finish(null);
    img.src = src;
  });
}

async function loadPdfLogoAsset(logoUrl?: string): Promise<PdfLogoAsset | null> {
  const normalized = normalizeLogoUrl(logoUrl);
  if (!normalized) return null;

  const cached = pdfLogoCache.get(normalized);
  if (cached) return cached;

  let asset: PdfLogoAsset | null = null;
  if (normalized.startsWith('data:image/')) {
    asset = await rasterizeImageToPng(normalized);
  } else {
    const proxiedDataUrl = await fetchLogoDataUrl(normalized);
    if (proxiedDataUrl) {
      asset = await rasterizeImageToPng(proxiedDataUrl);
    }
    if (!asset) {
      asset = await rasterizeImageToPng(normalized);
    }
  }

  if (asset) {
    if (pdfLogoCache.size >= 20) {
      const oldestKey = pdfLogoCache.keys().next().value;
      if (oldestKey) pdfLogoCache.delete(oldestKey);
    }
    pdfLogoCache.set(normalized, asset);
  }
  return asset;
}

function addInstitutionalHeader(
  doc: jsPDF,
  report: MonthlyReportData,
  sectionTitle: string,
  logos?: PdfKopLogos
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const id = report.identitas;
  const schoolName = (id.namaSekolah || 'SATUAN PENDIDIKAN').toUpperCase();
  const addressParts = [
    id.alamatJalan,
    id.desaKelurahan ? `Desa/Kel. ${id.desaKelurahan}` : '',
    id.kecamatan ? `Kec. ${id.kecamatan}` : '',
    id.kabupatenKota,
    id.kodePos ? `Kode Pos ${id.kodePos}` : '',
  ].filter(Boolean);

  const hasAnyLogo = Boolean(logos?.pemda || logos?.sekolah);
  const textMaxWidth = hasAnyLogo ? pageWidth - 68 : pageWidth - 28;
  let textY = 13.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  const nameLines = doc.splitTextToSize(schoolName, textMaxWidth) as string[];
  doc.text(nameLines, pageWidth / 2, textY, { align: 'center' });
  textY += nameLines.length * 4.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const subline = [
    id.npsn ? `NPSN: ${id.npsn}` : '',
    id.statusSekolah ? `Status: ${id.statusSekolah}` : '',
    id.akreditasi ? `Akreditasi: ${id.akreditasi}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (subline) {
    doc.text(subline, pageWidth / 2, textY, { align: 'center' });
    textY += 4.3;
  }
  if (addressParts.length > 0) {
    const addrLines = doc.splitTextToSize(addressParts.join(', '), textMaxWidth) as string[];
    doc.text(addrLines, pageWidth / 2, textY, { align: 'center' });
    textY += addrLines.length * 3.8;
  }

  const ruleY = Math.max(26.5, textY + 1.5);
  const logoBoxSize = 16;
  const logoTop = Math.max(8, (ruleY - 2 - logoBoxSize) / 2 + 4);

  if (logos?.pemda) {
    const fit = computeLogoFitBox(logos.pemda.width, logos.pemda.height, logoBoxSize, logoBoxSize);
    try {
      doc.addImage(
        logos.pemda.dataUrl,
        'PNG',
        14 + fit.offsetX,
        logoTop + fit.offsetY,
        fit.width,
        fit.height
      );
    } catch {
      // Skip logo drawing if image buffer fails to decode
    }
  }

  if (logos?.sekolah) {
    const fit = computeLogoFitBox(
      logos.sekolah.width,
      logos.sekolah.height,
      logoBoxSize,
      logoBoxSize
    );
    try {
      doc.addImage(
        logos.sekolah.dataUrl,
        'PNG',
        pageWidth - 14 - logoBoxSize + fit.offsetX,
        logoTop + fit.offsetY,
        fit.width,
        fit.height
      );
    } catch {
      // Skip logo drawing if image buffer fails to decode
    }
  }

  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.6);
  doc.line(14, ruleY, pageWidth - 14, ruleY);
  doc.setLineWidth(0.2);
  doc.line(14, ruleY + 1.1, pageWidth - 14, ruleY + 1.1);

  const titleY = ruleY + 7.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(sectionTitle, 14, titleY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Periode Laporan: ${formatPeriodeLabel(report.periode)}`, pageWidth - 14, titleY, {
    align: 'right',
  });

  return titleY + 5;
}

function addSignatureBlock(doc: jsPDF, report: MonthlyReportData, startY: number) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = startY + 10;
  if (y + 38 > pageHeight - 10) {
    doc.addPage();
    y = 20;
  }

  const sig = resolveReportSignatories(report);
  const leftX = 24;
  const rightX = pageWidth - 82;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  if (sig.tempatTanggal) {
    doc.text(sig.tempatTanggal, rightX, y);
  }
  y += 5;

  doc.text('Operator Sekolah,', leftX, y);
  doc.text('Mengetahui, Kepala Sekolah,', rightX, y);

  y += 22;
  doc.setFont('helvetica', 'bold');
  doc.text(sig.namaOperator || '(........................................)', leftX, y);
  doc.text(sig.namaKepalaSekolah || '(........................................)', rightX, y);

  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.text(`NIP. ${sig.nipOperator || '-'}`, leftX, y);
  doc.text(`NIP. ${sig.nipKepalaSekolah || '-'}`, rightX, y);
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  return (doc as any).lastAutoTable?.finalY ?? fallback;
}

function renderSectionA(doc: jsPDF, report: MonthlyReportData, logos?: PdfKopLogos) {
  let y = addInstitutionalHeader(
    doc,
    report,
    'BAGIAN A — RINGKASAN EKSEKUTIF LAPORAN BULANAN',
    logos
  );

  const siswaSummary = report.siswaTingkat.reduce(
    (acc, r) => {
      const t = calcSiswaTingkatTotals(r);
      acc.rombel += toNum(r.jumlahRombel);
      acc.awal += t.awalTotal;
      acc.masuk += t.masukTotal;
      acc.keluar += t.keluarTotal;
      acc.akhirL += t.akhirL;
      acc.akhirP += t.akhirP;
      acc.akhir += t.akhirTotal;
      return acc;
    },
    { rombel: 0, awal: 0, masuk: 0, keluar: 0, akhirL: 0, akhirP: 0, akhir: 0 }
  );

  const guruSertif = report.guru.filter((g) => g.sertifikasi === 'Sudah').length;
  const oapTotal = report.siswaOap.reduce((s, r) => s + toNum(r.lakiLaki) + toNum(r.perempuan), 0);
  const doTotal = report.siswaDoMengulang.reduce((s, r) => s + toNum(r.doL) + toNum(r.doP), 0);
  const mengulangTotal = report.siswaDoMengulang.reduce(
    (s, r) => s + toNum(r.mengulangL) + toNum(r.mengulangP),
    0
  );
  const ruangBaik = report.saprasRuangan.filter((r) => r.kondisi === 'Baik').length;
  const ruangRusak = report.saprasRuangan.length - ruangBaik;
  const totalSaranaUnit = report.saprasSarana.reduce((s, r) => s + toNum(r.jumlah), 0);

  autoTable(doc, {
    startY: y,
    head: [['Indikator Utama Satuan Pendidikan', 'Nilai', 'Keterangan']],
    body: [
      ['Nama Sekolah / NPSN', `${report.identitas.namaSekolah || '-'}`, `NPSN: ${report.identitas.npsn || '-'}`],
      ['Jumlah Rombongan Belajar (Rombel)', String(siswaSummary.rombel), `${report.siswaTingkat.length} tingkat/kelas terdata`],
      ['Total Siswa Awal Bulan', String(siswaSummary.awal), `Masuk: +${siswaSummary.masuk} | Keluar: -${siswaSummary.keluar}`],
      ['Total Siswa Akhir Bulan', String(siswaSummary.akhir), `Laki-laki: ${siswaSummary.akhirL} | Perempuan: ${siswaSummary.akhirP}`],
      ['Siswa Orang Asli Papua (OAP)', String(oapTotal), `${report.siswaOap.length} baris kelas terdata`],
      ['Siswa Drop Out / Mengulang', `${doTotal} / ${mengulangTotal}`, 'Drop Out / Mengulang bulan ini'],
      ['Jumlah Guru', String(report.guru.length), `Tersertifikasi: ${guruSertif} | Belum: ${report.guru.length - guruSertif}`],
      ['Jumlah Tenaga Kependidikan (Tendik)', String(report.tendik.length), 'Tendik aktif pada periode laporan'],
      ['Prasarana / Ruangan', String(report.saprasRuangan.length), `Baik: ${ruangBaik} | Rusak (Ringan/Sedang/Berat): ${ruangRusak}`],
      ['Sarana / Peralatan', `${totalSaranaUnit} unit`, `${report.saprasSarana.length} jenis sarana terdata`],
    ],
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    theme: 'grid',
  });

  y = getLastTableY(doc, y + 60);
  addSignatureBlock(doc, report, y);
}

function renderSectionB(doc: jsPDF, report: MonthlyReportData, logos?: PdfKopLogos) {
  let y = addInstitutionalHeader(doc, report, 'BAGIAN B — IDENTITAS SATUAN PENDIDIKAN', logos);
  const id = report.identitas;

  const sig = resolveReportSignatories(report);

  const rows: [string, string][] = [
    ['NPSN', id.npsn || '-'],
    ['Nama Sekolah', id.namaSekolah || '-'],
    ['Jenjang Pendidikan', id.jenjang || '-'],
    ['Nama Kepala Sekolah', sig.namaKepalaSekolah || '-'],
    ['NIP Kepala Sekolah', sig.nipKepalaSekolah || '-'],
    ['Nama Operator Sekolah', sig.namaOperator || '-'],
    ['NIP / NUPTK Operator', sig.nipOperator || '-'],
    ['Alamat — Jalan', id.alamatJalan || '-'],
    ['Alamat — Desa / Kelurahan', id.desaKelurahan || '-'],
    ['Alamat — Kecamatan', id.kecamatan || '-'],
    ['Alamat — Kabupaten / Kota', id.kabupatenKota || '-'],
    ['Alamat — Provinsi', id.provinsi || '-'],
    ['Kode Pos', id.kodePos || '-'],
    ['Status Sekolah', id.statusSekolah || '-'],
  ];

  if (id.statusSekolah === 'Swasta') {
    rows.push(
      ['Nama Yayasan', id.namaYayasan || '-'],
      ['Alamat Yayasan — Jalan', id.yayasanJalan || '-'],
      ['Alamat Yayasan — Desa / Kelurahan', id.yayasanDesaKelurahan || '-'],
      ['Alamat Yayasan — Kecamatan', id.yayasanKecamatan || '-'],
      ['Alamat Yayasan — Kode Pos', id.yayasanKodePos || '-']
    );
  }

  rows.push(
    ['Akreditasi', id.akreditasi || '-'],
    ['Nomor Izin Operasional', id.nmrIjinOperasional || '-'],
    ['Nomor Izin Pendirian', id.nmrIjinPendirian || '-'],
    ['Luas Tanah Sekolah', id.luasTanahSekolah ? `${id.luasTanahSekolah} m²` : '-'],
    ['Nomor Sertifikat Tanah', id.nomorSertifikat || '-'],
    ['Kepemilikan Sertifikat', id.kepemilikanSertifikat || '-']
  );

  autoTable(doc, {
    startY: y,
    head: [['Atribut Identitas Sekolah', 'Data Terdaftar']],
    body: rows,
    columnStyles: { 0: { cellWidth: 72, fontStyle: 'bold' } },
    styles: { fontSize: 9, cellPadding: 2.8 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    theme: 'grid',
  });

  y = getLastTableY(doc, y + 100);
  addSignatureBlock(doc, report, y);
}

function renderSectionC(doc: jsPDF, report: MonthlyReportData, logos?: PdfKopLogos) {
  let y = addInstitutionalHeader(doc, report, 'BAGIAN C — KEADAAN SISWA', logos);

  // C1. Tingkat / Kelas
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('C.1 Keadaan Siswa Menurut Tingkat / Kelas', 14, y);

  const c1Totals = {
    rombel: 0, awalL: 0, awalP: 0, awalJ: 0,
    masukL: 0, masukP: 0, masukJ: 0,
    keluarL: 0, keluarP: 0, keluarJ: 0,
    akhirL: 0, akhirP: 0, akhirJ: 0,
  };

  const c1Body = report.siswaTingkat.map((r) => {
    const t = calcSiswaTingkatTotals(r);
    c1Totals.rombel += toNum(r.jumlahRombel);
    c1Totals.awalL += toNum(r.awalL); c1Totals.awalP += toNum(r.awalP); c1Totals.awalJ += t.awalTotal;
    c1Totals.masukL += toNum(r.masukL); c1Totals.masukP += toNum(r.masukP); c1Totals.masukJ += t.masukTotal;
    c1Totals.keluarL += toNum(r.keluarL); c1Totals.keluarP += toNum(r.keluarP); c1Totals.keluarJ += t.keluarTotal;
    c1Totals.akhirL += t.akhirL; c1Totals.akhirP += t.akhirP; c1Totals.akhirJ += t.akhirTotal;
    return [
      r.kelas, formatNullableCell(r.jumlahRombel),
      formatNullableCell(r.awalL), formatNullableCell(r.awalP), t.awalTotal,
      formatNullableCell(r.masukL), formatNullableCell(r.masukP), t.masukTotal,
      formatNullableCell(r.keluarL), formatNullableCell(r.keluarP), t.keluarTotal,
      t.akhirL, t.akhirP, t.akhirTotal,
    ];
  });

  autoTable(doc, {
    startY: y + 3,
    head: [
      [
        { content: 'Kelas', rowSpan: 2 },
        { content: 'Rombel', rowSpan: 2 },
        { content: 'Awal Bulan', colSpan: 3 },
        { content: 'Masuk', colSpan: 3 },
        { content: 'Keluar', colSpan: 3 },
        { content: 'Akhir Bulan', colSpan: 3 },
      ],
      ['L', 'P', 'Jml', 'L', 'P', 'Jml', 'L', 'P', 'Jml', 'L', 'P', 'Jml'],
    ],
    body: c1Body.length > 0 ? c1Body : [['Belum ada data', '-', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
    foot: [[
      'TOTAL', c1Totals.rombel,
      c1Totals.awalL, c1Totals.awalP, c1Totals.awalJ,
      c1Totals.masukL, c1Totals.masukP, c1Totals.masukJ,
      c1Totals.keluarL, c1Totals.keluarP, c1Totals.keluarJ,
      c1Totals.akhirL, c1Totals.akhirP, c1Totals.akhirJ,
    ]],
    styles: { fontSize: 8, halign: 'center', cellPadding: 2 },
    columnStyles: { 0: { halign: 'left' } },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, halign: 'center' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    theme: 'grid',
  });

  // C2. Menurut Agama
  y = getLastTableY(doc, y + 30) + 8;
  if (y > doc.internal.pageSize.getHeight() - 45) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('C.2 Keadaan Siswa Menurut Agama / Kelas', 14, y);

  const c2Totals = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const c2Body = report.siswaAgama.map((r) => {
    const nums = [
      toNum(r.islamL), toNum(r.islamP), toNum(r.islamL) + toNum(r.islamP),
      toNum(r.protestanL), toNum(r.protestanP), toNum(r.protestanL) + toNum(r.protestanP),
      toNum(r.katolikL), toNum(r.katolikP), toNum(r.katolikL) + toNum(r.katolikP),
      toNum(r.hinduL), toNum(r.hinduP), toNum(r.hinduL) + toNum(r.hinduP),
      toNum(r.budhaL), toNum(r.budhaP), toNum(r.budhaL) + toNum(r.budhaP),
    ];
    nums.forEach((v, i) => (c2Totals[i] += v));
    return [
      r.kelas,
      formatNullableCell(r.islamL), formatNullableCell(r.islamP), nums[2],
      formatNullableCell(r.protestanL), formatNullableCell(r.protestanP), nums[5],
      formatNullableCell(r.katolikL), formatNullableCell(r.katolikP), nums[8],
      formatNullableCell(r.hinduL), formatNullableCell(r.hinduP), nums[11],
      formatNullableCell(r.budhaL), formatNullableCell(r.budhaP), nums[14],
    ];
  });

  autoTable(doc, {
    startY: y + 3,
    head: [
      [
        { content: 'Kelas', rowSpan: 2 },
        { content: 'Islam', colSpan: 3 },
        { content: 'Protestan', colSpan: 3 },
        { content: 'Katolik', colSpan: 3 },
        { content: 'Hindu', colSpan: 3 },
        { content: 'Buddha', colSpan: 3 },
      ],
      ['L', 'P', 'Jml', 'L', 'P', 'Jml', 'L', 'P', 'Jml', 'L', 'P', 'Jml', 'L', 'P', 'Jml'],
    ],
    body: c2Body.length > 0 ? c2Body : [['Belum ada data', ...Array(15).fill(0)]],
    foot: [['TOTAL', ...c2Totals]],
    styles: { fontSize: 7.5, halign: 'center', cellPadding: 1.8 },
    columnStyles: { 0: { halign: 'left' } },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, halign: 'center' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    theme: 'grid',
  });

  // C3 & C4 on next area
  y = getLastTableY(doc, y + 30) + 8;
  if (y > doc.internal.pageSize.getHeight() - 55) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('C.3 Siswa Orang Asli Papua (OAP)', 14, y);

  let oapL = 0, oapP = 0;
  const c3Body = report.siswaOap.map((r) => {
    oapL += toNum(r.lakiLaki);
    oapP += toNum(r.perempuan);
    return [r.kelas, formatNullableCell(r.lakiLaki), formatNullableCell(r.perempuan), toNum(r.lakiLaki) + toNum(r.perempuan)];
  });

  autoTable(doc, {
    startY: y + 3,
    head: [['Kelas', 'Laki-laki (L)', 'Perempuan (P)', 'Jumlah']],
    body: c3Body.length > 0 ? c3Body : [['Belum ada data', 0, 0, 0]],
    foot: [['TOTAL', oapL, oapP, oapL + oapP]],
    styles: { fontSize: 8, halign: 'center', cellPadding: 2 },
    columnStyles: { 0: { halign: 'left' } },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, halign: 'center' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    theme: 'grid',
    tableWidth: 120,
  });

  y = getLastTableY(doc, y + 25) + 8;
  if (y > doc.internal.pageSize.getHeight() - 55) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('C.4 Siswa Drop Out (DO) dan Mengulang', 14, y);

  let doL = 0, doP = 0, mL = 0, mP = 0;
  const c4Body = report.siswaDoMengulang.map((r) => {
    doL += toNum(r.doL); doP += toNum(r.doP); mL += toNum(r.mengulangL); mP += toNum(r.mengulangP);
    return [
      r.kelas,
      formatNullableCell(r.doL), formatNullableCell(r.doP), toNum(r.doL) + toNum(r.doP),
      formatNullableCell(r.mengulangL), formatNullableCell(r.mengulangP), toNum(r.mengulangL) + toNum(r.mengulangP),
    ];
  });

  autoTable(doc, {
    startY: y + 3,
    head: [
      [
        { content: 'Kelas', rowSpan: 2 },
        { content: 'Drop Out (DO)', colSpan: 3 },
        { content: 'Mengulang', colSpan: 3 },
      ],
      ['L', 'P', 'Jml', 'L', 'P', 'Jml'],
    ],
    body: c4Body.length > 0 ? c4Body : [['Belum ada data', 0, 0, 0, 0, 0, 0]],
    foot: [['TOTAL', doL, doP, doL + doP, mL, mP, mL + mP]],
    styles: { fontSize: 8, halign: 'center', cellPadding: 2 },
    columnStyles: { 0: { halign: 'left' } },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, halign: 'center' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    theme: 'grid',
    tableWidth: 165,
  });

  addSignatureBlock(doc, report, getLastTableY(doc, y + 30));
}

function renderSectionD(doc: jsPDF, report: MonthlyReportData, logos?: PdfKopLogos) {
  const y = addInstitutionalHeader(doc, report, 'BAGIAN D — KEADAAN GURU', logos);

  const body = report.guru.map((g, idx) => [
    idx + 1,
    g.nama,
    `${g.tempatLahir}${g.tanggalLahir ? `, ${g.tanggalLahir}` : ''}`,
    g.jk,
    `${g.nip || '-'}\n${g.nik ? `NIK: ${g.nik}` : ''}`,
    `${g.nuptk || '-'}\n${g.karpeg ? `Karpeg: ${g.karpeg}` : ''}`,
    `${g.pangkat || '-'}${g.golongan ? ` (${g.golongan})` : ''}`,
    `${g.skCpns || '-'}\nTMT: ${g.tmtCpns || '-'}`,
    `${g.skPns || g.skPppk || '-'}\nTMT: ${g.tmtPnsPppk || '-'}`,
    g.sertifikasi === 'Sudah'
      ? `Sudah\n${g.bidangSertifikasi || '-'}`
      : 'Belum',
    `${g.ijazahTerakhir || '-'}\n${g.prodi || '-'}`,
    g.tmtTugasSekolah || '-',
  ]);

  autoTable(doc, {
    startY: y,
    head: [[
      'No', 'Nama', 'TTL', 'JK', 'NIP / NIK', 'NUPTK / Karpeg',
      'Pangkat / Gol', 'SK CPNS / TMT', 'SK PNS / PPPK & TMT',
      'Sertifikasi & Bidang', 'Ijazah / Prodi', 'TMT Tugas',
    ]],
    body: body.length > 0 ? body : [['-', 'Belum ada data guru pada periode ini', '', '', '', '', '', '', '', '', '', '']],
    styles: { fontSize: 6.8, cellPadding: 1.8, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7 },
    theme: 'grid',
  });

  addSignatureBlock(doc, report, getLastTableY(doc, y + 40));
}

function renderSectionE(doc: jsPDF, report: MonthlyReportData, logos?: PdfKopLogos) {
  const y = addInstitutionalHeader(
    doc,
    report,
    'BAGIAN E — KEADAAN TENAGA KEPENDIDIKAN (TENDIK)',
    logos
  );

  const body = report.tendik.map((t, idx) => [
    idx + 1,
    t.nama,
    `${t.tempatLahir}${t.tanggalLahir ? `, ${t.tanggalLahir}` : ''}`,
    t.jk,
    `${t.nip || '-'}\n${t.nik ? `NIK: ${t.nik}` : ''}`,
    `${t.nuptk || '-'}\n${t.karpeg ? `Karpeg: ${t.karpeg}` : ''}`,
    `${t.pangkat || '-'}${t.golongan ? ` (${t.golongan})` : ''}`,
    `${t.skCpns || '-'}\nTMT: ${t.tmtCpns || '-'}`,
    `${t.skPns || '-'}\nTMT: ${t.tmtPns || '-'}`,
    `${t.ijazahTerakhir || '-'}\n${t.prodi || '-'}`,
    t.tmtTugasSekolah || '-',
  ]);

  autoTable(doc, {
    startY: y,
    head: [[
      'No', 'Nama', 'TTL', 'JK', 'NIP / NIK', 'NUPTK / Karpeg',
      'Pangkat / Gol', 'SK CPNS / TMT', 'SK PNS / TMT',
      'Ijazah / Prodi', 'TMT Tugas',
    ]],
    body: body.length > 0 ? body : [['-', 'Belum ada data tendik pada periode ini', '', '', '', '', '', '', '', '', '']],
    styles: { fontSize: 7, cellPadding: 1.9, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.2 },
    theme: 'grid',
  });

  addSignatureBlock(doc, report, getLastTableY(doc, y + 40));
}

function renderSectionSapras(doc: jsPDF, report: MonthlyReportData, logos?: PdfKopLogos) {
  let y = addInstitutionalHeader(doc, report, 'KEADAAN SARANA DAN PRASARANA (SARPRAS)', logos);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('1. Data Prasarana / Ruangan', 14, y);

  const ruangBody = report.saprasRuangan.map((r, idx) => [
    idx + 1,
    r.namaRuangan,
    r.panjang === null ? '-' : `${r.panjang} m`,
    r.lebar === null ? '-' : `${r.lebar} m`,
    r.luas === null ? '-' : `${r.luas} m²`,
    r.kondisi,
    r.persentaseKerusakan === null ? '-' : `${r.persentaseKerusakan}%`,
  ]);

  autoTable(doc, {
    startY: y + 3,
    head: [['No', 'Nama Ruangan', 'Panjang', 'Lebar', 'Luas', 'Kondisi', '% Kerusakan']],
    body: ruangBody.length > 0 ? ruangBody : [['-', 'Belum ada data ruangan', '-', '-', '-', '-', '-']],
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    theme: 'grid',
  });

  y = getLastTableY(doc, y + 30) + 10;
  if (y > doc.internal.pageSize.getHeight() - 45) {
    doc.addPage();
    y = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('2. Data Sarana / Peralatan', 14, y);

  const saranaBody = report.saprasSarana.map((s, idx) => [
    idx + 1,
    s.jenisSarana,
    s.namaRuangan,
    formatNullableCell(s.jumlah),
    s.kondisi,
  ]);

  autoTable(doc, {
    startY: y + 3,
    head: [['No', 'Jenis Sarana', 'Nama Ruangan', 'Jumlah', 'Kondisi']],
    body: saranaBody.length > 0 ? saranaBody : [['-', 'Belum ada data sarana', '-', '-', '-']],
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    theme: 'grid',
  });

  addSignatureBlock(doc, report, getLastTableY(doc, y + 30));
}

function renderSuratPengantar(doc: jsPDF, report: MonthlyReportData, logos?: PdfKopLogos) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const id = report.identitas;
  const sp = report.suratPengantar;

  // Official Kop Surat
  const hasAnyLogo = Boolean(logos?.pemda || logos?.sekolah);
  const textMaxWidth = hasAnyLogo ? pageWidth - 80 : pageWidth - 36;
  let kopY = 17.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  const titleLines = doc.splitTextToSize(
    (id.namaSekolah || 'NAMA SATUAN PENDIDIKAN').toUpperCase(),
    textMaxWidth
  ) as string[];
  doc.text(titleLines, pageWidth / 2, kopY, { align: 'center' });
  kopY += titleLines.length * 5.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const addr = [
    id.alamatJalan,
    id.desaKelurahan ? `Desa/Kel. ${id.desaKelurahan}` : '',
    id.kecamatan ? `Kec. ${id.kecamatan}` : '',
    id.kabupatenKota,
    id.provinsi,
    id.kodePos ? `Kode Pos ${id.kodePos}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  if (addr) {
    const addrLines = doc.splitTextToSize(addr, textMaxWidth) as string[];
    doc.text(addrLines, pageWidth / 2, kopY, { align: 'center' });
    kopY += addrLines.length * 4.2;
  }
  doc.text(
    `NPSN: ${id.npsn || '-'}  |  Status: ${id.statusSekolah}  |  Akreditasi: ${id.akreditasi}`,
    pageWidth / 2,
    kopY,
    { align: 'center' }
  );
  kopY += 4;

  const ruleY = Math.max(32, kopY);
  const logoBoxSize = 18;
  const logoTop = Math.max(11, (ruleY - 2 - logoBoxSize) / 2 + 4.5);

  if (logos?.pemda) {
    const fit = computeLogoFitBox(logos.pemda.width, logos.pemda.height, logoBoxSize, logoBoxSize);
    try {
      doc.addImage(
        logos.pemda.dataUrl,
        'PNG',
        18 + fit.offsetX,
        logoTop + fit.offsetY,
        fit.width,
        fit.height
      );
    } catch {
      // Skip logo drawing if image buffer fails to decode
    }
  }

  if (logos?.sekolah) {
    const fit = computeLogoFitBox(
      logos.sekolah.width,
      logos.sekolah.height,
      logoBoxSize,
      logoBoxSize
    );
    try {
      doc.addImage(
        logos.sekolah.dataUrl,
        'PNG',
        pageWidth - 18 - logoBoxSize + fit.offsetX,
        logoTop + fit.offsetY,
        fit.width,
        fit.height
      );
    } catch {
      // Skip logo drawing if image buffer fails to decode
    }
  }

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(18, ruleY, pageWidth - 18, ruleY);
  doc.setLineWidth(0.25);
  doc.line(18, ruleY + 1.2, pageWidth - 18, ruleY + 1.2);

  let y = ruleY + 11;
  doc.setFontSize(10);
  if (sp.tempatTanggal) {
    doc.text(sp.tempatTanggal, pageWidth - 18, y, { align: 'right' });
  }

  doc.text('Nomor', 18, y);
  doc.text(`: ${sp.nomorSurat || '-'}`, 42, y);
  y += 6;
  doc.text('Lampiran', 18, y);
  doc.text(`: ${sp.lampiran || '-'}`, 42, y);
  y += 6;
  doc.text('Perihal', 18, y);
  doc.setFont('helvetica', 'bold');
  const perihalLines = doc.splitTextToSize(`: ${sp.perihal || '-'}`, 135);
  doc.text(perihalLines, 42, y);
  y += perihalLines.length * 5.5 + 8;

  doc.setFont('helvetica', 'normal');
  doc.text('Kepada Yth.', 18, y);
  y += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.text(sp.tujuanYth || 'Kepala Dinas Pendidikan', 18, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.text(sp.tujuanAlamat || 'di Tempat', 18, y);
  y += 12;

  const pembukaLines = doc.splitTextToSize(sp.isiPembuka || '', pageWidth - 36);
  doc.text(pembukaLines, 18, y);
  y += pembukaLines.length * 5.5 + 6;

  // Rekap singkat lampiran dalam surat
  const totalSiswa = report.siswaTingkat.reduce((acc, r) => acc + calcSiswaTingkatTotals(r).akhirTotal, 0);
  autoTable(doc, {
    startY: y,
    margin: { left: 18, right: 18 },
    head: [['No', 'Jenis Dokumen / Lampiran', 'Ringkasan Data']],
    body: [
      ['1', 'Identitas Satuan Pendidikan', `${id.namaSekolah || '-'} (NPSN: ${id.npsn || '-'})`],
      ['2', 'Keadaan Siswa (Tingkat, Agama, OAP, DO & Mengulang)', `${totalSiswa} siswa akhir bulan`],
      ['3', 'Keadaan Guru', `${report.guru.length} orang`],
      ['4', 'Keadaan Tenaga Kependidikan (Tendik)', `${report.tendik.length} orang`],
      ['5', 'Keadaan Sarana dan Prasarana', `${report.saprasRuangan.length} ruangan, ${report.saprasSarana.length} jenis sarana`],
    ],
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    theme: 'grid',
  });

  y = getLastTableY(doc, y + 40) + 8;
  const penutupLines = doc.splitTextToSize(sp.isiPenutup || '', pageWidth - 36);
  doc.text(penutupLines, 18, y);
  y += penutupLines.length * 5.5 + 10;

  const sig = resolveReportSignatories(report);
  const rightX = pageWidth - 78;
  doc.text('Kepala Sekolah,', rightX, y);
  y += 24;
  doc.setFont('helvetica', 'bold');
  doc.text(sig.namaKepalaSekolah || '(........................................)', rightX, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.text(`NIP. ${sig.nipKepalaSekolah || '-'}`, rightX, y);
}

export async function exportReportPdf(
  report: MonthlyReportData,
  section: ExportSectionKey
): Promise<void> {
  const safeSchool = (report.identitas.namaSekolah || 'Satuan_Pendidikan')
    .replace(/[^a-zA-Z0-9-_ ]/g, '')
    .replace(/\s+/g, '_');
  const fileSuffix = `${safeSchool}_${report.periode}`;
  const [pemda, sekolah] = await Promise.all([
    loadPdfLogoAsset(report.identitas.logoPemdaUrl),
    loadPdfLogoAsset(report.identitas.logoUrl),
  ]);
  const logos: PdfKopLogos = { pemda, sekolah };

  if (section === 'surat') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    renderSuratPengantar(doc, report, logos);
    doc.save(`Surat_Pengantar_${fileSuffix}.pdf`);
    return;
  }

  if (section === 'A') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    renderSectionA(doc, report, logos);
    doc.save(`Bagian_A_Ringkasan_${fileSuffix}.pdf`);
    return;
  }

  if (section === 'B') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    renderSectionB(doc, report, logos);
    doc.save(`Bagian_B_Identitas_Sekolah_${fileSuffix}.pdf`);
    return;
  }

  if (section === 'C') {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    renderSectionC(doc, report, logos);
    doc.save(`Bagian_C_Keadaan_Siswa_${fileSuffix}.pdf`);
    return;
  }

  if (section === 'D') {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    renderSectionD(doc, report, logos);
    doc.save(`Bagian_D_Keadaan_Guru_${fileSuffix}.pdf`);
    return;
  }

  if (section === 'E') {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    renderSectionE(doc, report, logos);
    doc.save(`Bagian_E_Keadaan_Tendik_${fileSuffix}.pdf`);
    return;
  }

  if (section === 'sapras') {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    renderSectionSapras(doc, report, logos);
    doc.save(`Keadaan_Sarpras_${fileSuffix}.pdf`);
    return;
  }

  // Paket Lengkap (Surat Pengantar + A + B + C + D + E + Sarpras)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderSuratPengantar(doc, report, logos);

  doc.addPage('a4', 'portrait');
  renderSectionA(doc, report, logos);

  doc.addPage('a4', 'portrait');
  renderSectionB(doc, report, logos);

  doc.addPage('a4', 'landscape');
  renderSectionC(doc, report, logos);

  doc.addPage('a4', 'landscape');
  renderSectionD(doc, report, logos);

  doc.addPage('a4', 'landscape');
  renderSectionE(doc, report, logos);

  doc.addPage('a4', 'landscape');
  renderSectionSapras(doc, report, logos);

  doc.save(`Laporan_Bulanan_Lengkap_${fileSuffix}.pdf`);
}

export function exportSectionCsv(report: MonthlyReportData, section: 'C' | 'D' | 'E' | 'sapras') {
  let headers: string[] = [];
  let rows: (string | number)[][] = [];
  let name = '';

  if (section === 'C') {
    name = `Keadaan_Siswa_${report.periode}.csv`;
    headers = [
      'Kelas', 'Rombel', 'Awal_L', 'Awal_P', 'Awal_Jml',
      'Masuk_L', 'Masuk_P', 'Masuk_Jml', 'Keluar_L', 'Keluar_P', 'Keluar_Jml',
      'Akhir_L', 'Akhir_P', 'Akhir_Jml',
    ];
    rows = report.siswaTingkat.map((r) => {
      const t = calcSiswaTingkatTotals(r);
      return [
        r.kelas, formatNullableCell(r.jumlahRombel, ''), formatNullableCell(r.awalL, ''), formatNullableCell(r.awalP, ''), t.awalTotal,
        formatNullableCell(r.masukL, ''), formatNullableCell(r.masukP, ''), t.masukTotal, formatNullableCell(r.keluarL, ''), formatNullableCell(r.keluarP, ''), t.keluarTotal,
        t.akhirL, t.akhirP, t.akhirTotal,
      ];
    });
  } else if (section === 'D') {
    name = `Data_Guru_${report.periode}.csv`;
    headers = [
      'Nama', 'Tempat_Lahir', 'Tanggal_Lahir', 'NIP', 'JK', 'NIK', 'NUPTK',
      'Karpeg', 'Pangkat', 'Golongan', 'SK_CPNS', 'TMT_CPNS', 'SK_PNS',
      'SK_PPPK', 'TMT_PNS_PPPK', 'Sertifikasi', 'Bidang_Sertifikasi',
      'Ijazah_Terakhir', 'Prodi', 'TMT_Tugas_Sekolah',
    ];
    rows = report.guru.map((g) => [
      g.nama, g.tempatLahir, g.tanggalLahir, g.nip, g.jk, g.nik, g.nuptk,
      g.karpeg, g.pangkat, g.golongan, g.skCpns, g.tmtCpns, g.skPns,
      g.skPppk, g.tmtPnsPppk, g.sertifikasi, g.bidangSertifikasi,
      g.ijazahTerakhir, g.prodi, g.tmtTugasSekolah,
    ]);
  } else if (section === 'E') {
    name = `Data_Tendik_${report.periode}.csv`;
    headers = [
      'Nama', 'Tempat_Lahir', 'Tanggal_Lahir', 'NIP', 'JK', 'NIK', 'NUPTK',
      'Karpeg', 'Pangkat', 'Golongan', 'SK_CPNS', 'TMT_CPNS', 'SK_PNS',
      'TMT_PNS', 'Ijazah_Terakhir', 'Prodi', 'TMT_Tugas_Sekolah',
    ];
    rows = report.tendik.map((t) => [
      t.nama, t.tempatLahir, t.tanggalLahir, t.nip, t.jk, t.nik, t.nuptk,
      t.karpeg, t.pangkat, t.golongan, t.skCpns, t.tmtCpns, t.skPns,
      t.tmtPns, t.ijazahTerakhir, t.prodi, t.tmtTugasSekolah,
    ]);
  } else {
    name = `Data_Sarpras_Ruangan_${report.periode}.csv`;
    headers = ['Nama_Ruangan', 'Panjang_m', 'Lebar_m', 'Luas_m2', 'Kondisi', 'Persentase_Kerusakan'];
    rows = report.saprasRuangan.map((r) => [
      r.namaRuangan, formatNullableCell(r.panjang, ''), formatNullableCell(r.lebar, ''), formatNullableCell(r.luas, ''), r.kondisi, formatNullableCell(r.persentaseKerusakan, ''),
    ]);
  }

  const escape = (cell: string | number) => {
    const s = String(cell ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
