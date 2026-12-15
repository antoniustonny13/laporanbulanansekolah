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
  IDENTITAS: ['NPSN','Nama_Sekolah','Jalan','Desa_Kelurahan','Kecamatan','Kabupaten_Kota','Provinsi','Kode_Pos','Status','Nama_Yayasan','Akreditasi','Ijin_Operasional','Ijin_Pendirian','Luas_Tanah','No_Sertifikat','Kepemilikan','Nama_Kepala_Sekolah','NIP_Kepala_Sekolah','Nama_Operator','NIP_Operator','Logo_Pemda_URL','Logo_URL'],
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
  var ss = getTargetSpreadsheet();
  Object.keys(TABS).forEach(function (key) {
    getOrCreateSheet(ss, TABS[key], TAB_HEADERS[key]);
  });
  Logger.log('Seluruh tab SIMLAPOR siap pada spreadsheet: ' + ss.getName());
  return 'OK: ' + ss.getName();
}

function getTargetSpreadsheet() {
  var ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'Spreadsheet tidak ditemukan. Pastikan skrip dipasang melalui menu Ekstensi -> Apps Script di dalam Google Sheet, atau isi variabel SPREADSHEET_ID.'
    );
  }
  return ss;
}

function getOrCreateSheet(ss, name, headers) {
  var targetSs = ss || getTargetSpreadsheet();
  if (!name) {
    Logger.log('Gunakan fungsi setupSheets() untuk membuat seluruh tab, bukan getOrCreateSheet() secara langsung.');
    return null;
  }
  var sh = targetSs.getSheetByName(name);
  if (!sh) {
    sh = targetSs.insertSheet(name);
    if (headers && headers.length) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  }
  return sh;
}

function normalizePeriodeKey(val, timeZone) {
  if (val === null || val === undefined || val === '') return '';
  var isDateObj =
    val &&
    (Object.prototype.toString.call(val) === '[object Date]' ||
      typeof val.getTime === 'function');
  if (isDateObj && !isNaN(val.getTime())) {
    if (typeof Utilities !== 'undefined' && Utilities.formatDate) {
      return Utilities.formatDate(val, timeZone || 'GMT+7', 'yyyy-MM');
    }
    var y = val.getFullYear();
    var m = val.getMonth() + 1;
    return String(y) + '-' + (m < 10 ? '0' + m : String(m));
  }
  var str = String(val).replace(/^'+/, '').trim();
  var match = str.match(/^(\d{4})[-/](\d{1,2})/);
  if (match) {
    var mm = Number(match[2]);
    return match[1] + '-' + (mm < 10 ? '0' + mm : String(mm));
  }
  return str;
}

function isBlankRow(row) {
  if (!row || !row.length) return true;
  for (var i = 0; i < row.length; i++) {
    if (row[i] !== null && row[i] !== undefined && String(row[i]).trim() !== '') {
      return false;
    }
  }
  return true;
}

function normalizeRowWidth(row, width) {
  var out = [];
  for (var i = 0; i < width; i++) {
    var v = row && i < row.length ? row[i] : '';
    out.push(v === null || v === undefined ? '' : v);
  }
  return out;
}

function doGet(e) {
  var ss = getTargetSpreadsheet();
  var params = (e && e.parameter) ? e.parameter : {};
  var periode = normalizePeriodeKey(params.periode || '', ss.getSpreadsheetTimeZone ? ss.getSpreadsheetTimeZone() : 'GMT+7');
  var store = getOrCreateSheet(ss, TABS.STORE, TAB_HEADERS.STORE);
  var rows = store.getDataRange().getValues();
  var identitas = null;
  var report = null;
  for (var i = 1; i < rows.length; i++) {
    var k = String(rows[i][0] || '').trim();
    if (k === 'IDENTITAS' && rows[i][1]) identitas = JSON.parse(rows[i][1]);
    if (periode && k === 'REPORT_' + periode && rows[i][1]) report = JSON.parse(rows[i][1]);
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

  var ss = getTargetSpreadsheet();
  var tz = ss.getSpreadsheetTimeZone ? ss.getSpreadsheetTimeZone() : 'GMT+7';
  var body = JSON.parse(e.postData.contents);
  var periode = normalizePeriodeKey(body.periode || '', tz);
  var r = body.report || {};
  var id = r.identitas || {};

  // 1. Simpan snapshot JSON terstruktur per periode (menimpa key lama tanpa duplikasi)
  var store = getOrCreateSheet(ss, TABS.STORE, TAB_HEADERS.STORE);
  upsertJsonKey(store, 'IDENTITAS', JSON.stringify(id));
  if (periode) {
    upsertJsonKey(store, 'REPORT_' + periode, JSON.stringify(r));
  }

  // 2. Timpa data pada tab human-readable mulai dari baris 2 (tidak menambah baris duplikat)
  writeTab(ss, TABS.IDENTITAS, TAB_HEADERS.IDENTITAS, [[
    id.npsn || '', id.namaSekolah || '', id.alamatJalan || '', id.desaKelurahan || '',
    id.kecamatan || '', id.kabupatenKota || '', id.provinsi || '', id.kodePos || '',
    id.statusSekolah || '', id.namaYayasan || '', id.akreditasi || '',
    id.nmrIjinOperasional || '', id.nmrIjinPendirian || '', id.luasTanahSekolah || '',
    id.nomorSertifikat || '', id.kepemilikanSertifikat || '',
    id.namaKepalaSekolah || '', id.nipKepalaSekolah || '',
    id.namaOperator || '', id.nipOperator || '', id.logoPemdaUrl || '', id.logoUrl || ''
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
    var sp = r.suratPengantar;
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

  if (body.logEntry) {
    var logSh = getOrCreateSheet(ss, TABS.LOG, TAB_HEADERS.LOG);
    var oldLogs = logSh.getDataRange().getValues().slice(1).filter(function (row) { return !isBlankRow(row); });
    var newLogRow = normalizeRowWidth([
      body.logEntry.timestamp, body.logEntry.periode, body.logEntry.aksi,
      body.logEntry.operatorEmail, body.logEntry.operatorPeran, body.logEntry.ringkasan
    ], TAB_HEADERS.LOG.length);
    var nextLogs = [newLogRow].concat(oldLogs.map(function (row) { return normalizeRowWidth(row, TAB_HEADERS.LOG.length); })).slice(0, 100);
    writeTab(ss, TABS.LOG, TAB_HEADERS.LOG, nextLogs);
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}

function upsertJsonKey(sheet, key, payload) {
  var rows = sheet.getDataRange().getValues();
  var header = TAB_HEADERS.STORE;
  var kept = [];
  var updated = false;
  var nowIso = new Date().toISOString();
  for (var i = 1; i < rows.length; i++) {
    if (isBlankRow(rows[i])) continue;
    var existingKey = String(rows[i][0] || '').trim();
    if (existingKey === String(key).trim()) {
      if (!updated) {
        kept.push([String(key).trim(), payload, nowIso]);
        updated = true;
      }
    } else {
      kept.push(normalizeRowWidth(rows[i], header.length));
    }
  }
  if (!updated) {
    kept.push([String(key).trim(), payload, nowIso]);
  }
  var allRows = [header].concat(kept);
  sheet.clearContents();
  var range = sheet.getRange(1, 1, allRows.length, header.length);
  if (range.setNumberFormat) {
    sheet.getRange(1, 1, allRows.length, 1).setNumberFormat('@');
  }
  range.setValues(allRows);
}

function writeTab(ss, name, headers, rows) {
  var sh = getOrCreateSheet(ss, name, headers);
  var cleanRows = (rows || []).map(function (row) { return normalizeRowWidth(row, headers.length); });
  var allRows = [headers].concat(cleanRows);
  sh.clearContents();
  var col1 = sh.getRange(1, 1, allRows.length, 1);
  if (col1.setNumberFormat) col1.setNumberFormat('@');
  sh.getRange(1, 1, allRows.length, headers.length).setValues(allRows);
}

function writePeriodTab(ss, name, periode, headers, newRows) {
  var sh = getOrCreateSheet(ss, name, headers);
  var tz = ss.getSpreadsheetTimeZone ? ss.getSpreadsheetTimeZone() : 'GMT+7';
  var targetPeriode = normalizePeriodeKey(periode, tz);
  var existing = sh.getDataRange().getValues().slice(1).filter(function (row) {
    if (isBlankRow(row)) return false;
    return normalizePeriodeKey(row[0], tz) !== targetPeriode;
  }).map(function (row) {
    var normalized = normalizeRowWidth(row, headers.length);
    normalized[0] = normalizePeriodeKey(normalized[0], tz);
    return normalized;
  });
  var incoming = (newRows || []).map(function (row) {
    var normalized = normalizeRowWidth(row, headers.length);
    normalized[0] = targetPeriode;
    return normalized;
  });
  var allRows = [headers].concat(existing).concat(incoming);
  sh.clearContents();
  var col1 = sh.getRange(1, 1, allRows.length, 1);
  if (col1.setNumberFormat) col1.setNumberFormat('@');
  sh.getRange(1, 1, allRows.length, headers.length).setValues(allRows);
}`;
}

export const APPS_SCRIPT_TEMPLATE = buildAppsScriptTemplate();
