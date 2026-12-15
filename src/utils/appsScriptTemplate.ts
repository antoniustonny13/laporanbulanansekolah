export function extractSpreadsheetIdFromUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  const match = rawUrl.trim().match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : '';
}

export function buildAppsScriptTemplate(spreadsheetUrl?: string): string {
  const spreadsheetId = extractSpreadsheetIdFromUrl(spreadsheetUrl);

  return `// SIMLAPOR Satdik — Google Apps Script Bridge (12 Tab Otomatis)
// Cara pasang:
// 1. Buka Google Sheet -> Ekstensi -> Apps Script -> Hapus isi lama Code.gs (Ctrl+A lalu Delete), kemudian tempel seluruh kode ini.
// 2. Pilih fungsi "setupSheets" di toolbar atas lalu klik Jalankan (Run) sekali untuk otorisasi & membuat tab.
// 3. Klik Terapkan (Deploy) -> Deployment Baru -> Aplikasi Web (Execute as: Me, Who has access: Anyone).

// Opsional: isi ID Spreadsheet jika skrip dibuat terpisah di script.google.com (kosongkan jika dibuka dari Ekstensi -> Apps Script).
var SPREADSHEET_ID = '${spreadsheetId}';

var TABS = {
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

var TAB_HEADERS = {
  IDENTITAS: ['NPSN','Nama_Sekolah','Jalan','Desa_Kelurahan','Kecamatan','Kabupaten_Kota','Provinsi','Kode_Pos','Status','Nama_Yayasan','Akreditasi','Ijin_Operasional','Ijin_Pendirian','Luas_Tanah','No_Sertifikat','Kepemilikan','Nama_Kepala_Sekolah','NIP_Kepala_Sekolah','Nama_Operator','NIP_Operator'],
  SISWA_TINGKAT: ['Periode','Kelas','Rombel','Awal_L','Awal_P','Masuk_L','Masuk_P','Keluar_L','Keluar_P'],
  SISWA_AGAMA: ['Periode','Kelas','Islam_L','Islam_P','Protestan_L','Protestan_P','Katolik_L','Katolik_P','Hindu_L','Hindu_P','Budha_L','Budha_P'],
  SISWA_OAP: ['Periode','Kelas','L','P','Jumlah'],
  SISWA_DO: ['Periode','Kelas','DO_L','DO_P','Mengulang_L','Mengulang_P'],
  GURU: ['Periode','Nama','Tempat_Lahir','Tgl_Lahir','NIP','JK','NIK','NUPTK','Karpeg','Pangkat','Golongan','SK_CPNS','TMT_CPNS','SK_PNS','SK_PPPK','TMT','Sertifikasi','Bidang','Ijazah','Prodi','TMT_Sekolah'],
  TENDIK: ['Periode','Nama','Tempat_Lahir','Tgl_Lahir','NIP','JK','NIK','NUPTK','Karpeg','Pangkat','Golongan','SK_CPNS','TMT_CPNS','SK_PNS','TMT_PNS','Ijazah','Prodi','TMT_Sekolah'],
  SAPRAS_RUANGAN: ['Periode','Nama_Ruangan','Panjang','Lebar','Luas','Kondisi','Persentase_Kerusakan'],
  SAPRAS_SARANA: ['Periode','Jenis_Sarana','Nama_Ruangan','Jumlah','Kondisi'],
  SURAT: ['Periode','Nomor_Surat','Lampiran','Perihal','Tujuan_Yth','Tujuan_Alamat','Tempat_Tanggal','Kepala_Sekolah','NIP_Kepsek','Operator','NIP_Operator'],
  OPERATOR: ['Username','Nama','Email','Peran','NPSN','Jabatan','Aktif'],
  LOG: ['Timestamp','Periode','Aksi','Operator','Peran','Ringkasan'],
  STORE: ['Key','Payload','UpdatedAt']
};

// Jalankan fungsi ini sekali dari editor Apps Script untuk otorisasi dan membuat seluruh tab otomatis.
function setupSheets() {
  const ss = getTargetSpreadsheet();
  Object.keys(TABS).forEach(function (key) {
    getOrCreateSheet(ss, TABS[key], TAB_HEADERS[key]);
  });
  Logger.log('Seluruh tab SIMLAPOR siap pada spreadsheet: ' + ss.getName());
  return 'OK: ' + ss.getName();
}

function getTargetSpreadsheet() {
  const ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'Spreadsheet tidak ditemukan. Pastikan skrip dipasang melalui menu Ekstensi -> Apps Script di dalam Google Sheet, atau isi konstanta SPREADSHEET_ID.'
    );
  }
  return ss;
}

function getOrCreateSheet(ss, name, headers) {
  const targetSs = ss || getTargetSpreadsheet();
  if (!name) {
    Logger.log('Gunakan fungsi setupSheets() untuk membuat seluruh tab, bukan getOrCreateSheet() secara langsung.');
    return null;
  }
  let sh = targetSs.getSheetByName(name);
  if (!sh) {
    sh = targetSs.insertSheet(name);
    if (headers && headers.length) sh.appendRow(headers);
  }
  return sh;
}

function doGet(e) {
  const ss = getTargetSpreadsheet();
  const params = (e && e.parameter) ? e.parameter : {};
  const periode = params.periode || '';
  const store = getOrCreateSheet(ss, TABS.STORE, TAB_HEADERS.STORE);
  const rows = store.getDataRange().getValues();
  let identitas = null;
  let report = null;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === 'IDENTITAS' && rows[i][1]) identitas = JSON.parse(rows[i][1]);
    if (periode && rows[i][0] === 'REPORT_' + periode && rows[i][1]) report = JSON.parse(rows[i][1]);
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
  if (!e || !e.postData || !e.postData.contents) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: 'Payload POST kosong. Gunakan aplikasi SIMLAPOR untuk mengirim data.'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  const ss = getTargetSpreadsheet();
  const body = JSON.parse(e.postData.contents);
  const periode = body.periode || '';
  const r = body.report || {};
  const id = r.identitas || {};

  // 1. Simpan snapshot JSON terstruktur per periode untuk Tarik Data akurat
  const store = getOrCreateSheet(ss, TABS.STORE, TAB_HEADERS.STORE);
  upsertJsonKey(store, 'IDENTITAS', JSON.stringify(id));
  if (periode) {
    upsertJsonKey(store, 'REPORT_' + periode, JSON.stringify(r));
  }

  // 2. Tulis ulang tab human-readable untuk rekapitulasi di Google Sheets
  writeTab(ss, TABS.IDENTITAS, TAB_HEADERS.IDENTITAS, [[
    id.npsn || '', id.namaSekolah || '', id.alamatJalan || '', id.desaKelurahan || '',
    id.kecamatan || '', id.kabupatenKota || '', id.provinsi || '', id.kodePos || '',
    id.statusSekolah || '', id.namaYayasan || '', id.akreditasi || '',
    id.nmrIjinOperasional || '', id.nmrIjinPendirian || '', id.luasTanahSekolah || '',
    id.nomorSertifikat || '', id.kepemilikanSertifikat || '',
    id.namaKepalaSekolah || '', id.nipKepalaSekolah || '',
    id.namaOperator || '', id.nipOperator || ''
  ]]);
  writePeriodTab(ss, TABS.SISWA_TINGKAT, periode, TAB_HEADERS.SISWA_TINGKAT,
    (r.siswaTingkat || []).map(function (x) { return [periode,x.kelas,x.jumlahRombel,x.awalL,x.awalP,x.masukL,x.masukP,x.keluarL,x.keluarP]; })
  );
  writePeriodTab(ss, TABS.SISWA_AGAMA, periode, TAB_HEADERS.SISWA_AGAMA,
    (r.siswaAgama || []).map(function (x) { return [periode,x.kelas,x.islamL,x.islamP,x.protestanL,x.protestanP,x.katolikL,x.katolikP,x.hinduL,x.hinduP,x.budhaL,x.budhaP]; })
  );
  writePeriodTab(ss, TABS.SISWA_OAP, periode, TAB_HEADERS.SISWA_OAP,
    (r.siswaOap || []).map(function (x) { return [periode,x.kelas,x.lakiLaki == null ? '' : x.lakiLaki,x.perempuan == null ? '' : x.perempuan,(Number(x.lakiLaki) || 0) + (Number(x.perempuan) || 0)]; })
  );
  writePeriodTab(ss, TABS.SISWA_DO, periode, TAB_HEADERS.SISWA_DO,
    (r.siswaDoMengulang || []).map(function (x) { return [periode,x.kelas,x.doL,x.doP,x.mengulangL,x.mengulangP]; })
  );
  writePeriodTab(ss, TABS.GURU, periode, TAB_HEADERS.GURU,
    (r.guru || []).map(function (x) { return [periode,x.nama,x.tempatLahir,x.tanggalLahir,x.nip,x.jk,x.nik,x.nuptk,x.karpeg,x.pangkat,x.golongan,x.skCpns,x.tmtCpns,x.skPns,x.skPppk,x.tmtPnsPppk,x.sertifikasi,x.bidangSertifikasi,x.ijazahTerakhir,x.prodi,x.tmtTugasSekolah]; })
  );
  writePeriodTab(ss, TABS.TENDIK, periode, TAB_HEADERS.TENDIK,
    (r.tendik || []).map(function (x) { return [periode,x.nama,x.tempatLahir,x.tanggalLahir,x.nip,x.jk,x.nik,x.nuptk,x.karpeg,x.pangkat,x.golongan,x.skCpns,x.tmtCpns,x.skPns,x.tmtPns,x.ijazahTerakhir,x.prodi,x.tmtTugasSekolah]; })
  );
  writePeriodTab(ss, TABS.SAPRAS_RUANGAN, periode, TAB_HEADERS.SAPRAS_RUANGAN,
    (r.saprasRuangan || []).map(function (x) { return [periode,x.namaRuangan,x.panjang,x.lebar,x.luas,x.kondisi,x.persentaseKerusakan]; })
  );
  writePeriodTab(ss, TABS.SAPRAS_SARANA, periode, TAB_HEADERS.SAPRAS_SARANA,
    (r.saprasSarana || []).map(function (x) { return [periode,x.jenisSarana,x.namaRuangan,x.jumlah,x.kondisi]; })
  );
  if (r.suratPengantar) {
    const sp = r.suratPengantar;
    writePeriodTab(ss, TABS.SURAT, periode, TAB_HEADERS.SURAT, [[
      periode, sp.nomorSurat || '', sp.lampiran || '', sp.perihal || '',
      sp.tujuanYth || '', sp.tujuanAlamat || '', sp.tempatTanggal || '',
      sp.namaKepalaSekolah || '', sp.nipKepalaSekolah || '',
      sp.namaOperator || '', sp.nipOperator || ''
    ]]);
  }
  writeTab(ss, TABS.OPERATOR, TAB_HEADERS.OPERATOR,
    (body.operators || []).map(function (o) { return [o.username,o.nama,o.email,o.peran,o.npsn,o.jabatan,o.aktif ? 'YA' : 'TIDAK']; })
  );

  const logSh = getOrCreateSheet(ss, TABS.LOG, TAB_HEADERS.LOG);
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
  const existing = sh.getDataRange().getValues().slice(1).filter(function (row) { return String(row[0]) !== String(periode); });
  const combined = existing.concat(newRows);
  sh.clearContents();
  sh.appendRow(headers);
  if (combined.length) sh.getRange(2, 1, combined.length, headers.length).setValues(combined);
}`;
}

export const APPS_SCRIPT_TEMPLATE = buildAppsScriptTemplate();
