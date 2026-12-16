export function extractSpreadsheetIdFromUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  const match = rawUrl.trim().match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : '';
}

export function buildAppsScriptTemplate(spreadsheetUrl?: string): string {
  const spreadsheetId = extractSpreadsheetIdFromUrl(spreadsheetUrl);

  return `// SIMLAPOR Satdik — Google Apps Script Bridge Multi-Sekolah (12 Tab Otomatis)
// Cara pasang / perbarui:
// 1. Buka Google Sheet -> Ekstensi -> Apps Script -> Hapus isi lama Code.gs (Ctrl+A lalu Delete), kemudian tempel seluruh kode ini.
// 2. Pilih fungsi "setupSheets" di toolbar atas lalu klik Jalankan (Run) sekali untuk otorisasi & membuat tab.
// 3. Klik Terapkan (Deploy) -> Deployment Baru (atau Kelola Deployment -> Edit -> Versi Baru) -> Aplikasi Web (Execute as: Me, Who has access: Anyone).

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
  IDENTITAS: ['ID_Sekolah','NPSN','Nama_Sekolah','Jenjang','Jalan','Desa_Kelurahan','Kecamatan','Kabupaten_Kota','Provinsi','Kode_Pos','Status','Nama_Yayasan','Akreditasi','Ijin_Operasional','Ijin_Pendirian','Luas_Tanah','No_Sertifikat','Kepemilikan','Nama_Kepala_Sekolah','NIP_Kepala_Sekolah','Nama_Operator','NIP_Operator','Logo_Pemda_URL','Logo_URL'],
  SISWA_TINGKAT: ['ID_Sekolah','Nama_Sekolah','Periode','Kelas','Rombel','Awal_L','Awal_P','Masuk_L','Masuk_P','Keluar_L','Keluar_P'],
  SISWA_AGAMA: ['ID_Sekolah','Nama_Sekolah','Periode','Kelas','Islam_L','Islam_P','Protestan_L','Protestan_P','Katolik_L','Katolik_P','Hindu_L','Hindu_P','Budha_L','Budha_P'],
  SISWA_OAP: ['ID_Sekolah','Nama_Sekolah','Periode','Kelas','L','P','Jumlah'],
  SISWA_DO: ['ID_Sekolah','Nama_Sekolah','Periode','Kelas','DO_L','DO_P','Mengulang_L','Mengulang_P'],
  GURU: ['ID_Sekolah','Nama_Sekolah','Periode','Nama','Tempat_Lahir','Tgl_Lahir','NIP','JK','NIK','NUPTK','Karpeg','Pangkat','Golongan','SK_CPNS','TMT_CPNS','SK_PNS','SK_PPPK','TMT','Sertifikasi','Bidang','Ijazah','Prodi','TMT_Sekolah'],
  TENDIK: ['ID_Sekolah','Nama_Sekolah','Periode','Nama','Tempat_Lahir','Tgl_Lahir','NIP','JK','NIK','NUPTK','Karpeg','Pangkat','Golongan','SK_CPNS','TMT_CPNS','SK_PNS','TMT_PNS','Ijazah','Prodi','TMT_Sekolah'],
  SAPRAS_RUANGAN: ['ID_Sekolah','Nama_Sekolah','Periode','Nama_Ruangan','Panjang','Lebar','Luas','Kondisi','Persentase_Kerusakan'],
  SAPRAS_SARANA: ['ID_Sekolah','Nama_Sekolah','Periode','Jenis_Sarana','Nama_Ruangan','Jumlah','Kondisi'],
  SURAT: ['ID_Sekolah','Nama_Sekolah','Periode','Nomor_Surat','Lampiran','Perihal','Tujuan_Yth','Tujuan_Alamat','Tempat_Tanggal','Kepala_Sekolah','NIP_Kepsek','Operator','NIP_Operator'],
  OPERATOR: ['ID_Sekolah','Nama_Sekolah','Username','Nama','Email','Peran','NPSN','Jabatan','Aktif','Status_Sandi'],
  LOG: ['Timestamp','ID_Sekolah','Nama_Sekolah','Periode','Aksi','Operator','Peran','Ringkasan'],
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

function cleanText(val) {
  if (val === null || val === undefined) return '';
  return String(val).replace(/^'+/, '').trim();
}

function isDateObject(val) {
  return Boolean(
    val &&
    (Object.prototype.toString.call(val) === '[object Date]' ||
      typeof val.getTime === 'function') &&
    !isNaN(val.getTime())
  );
}

function formatDateCell(val, timeZone) {
  if (val === null || val === undefined || val === '') return '';
  if (isDateObject(val)) {
    if (typeof Utilities !== 'undefined' && Utilities.formatDate) {
      return Utilities.formatDate(val, timeZone || 'GMT+7', 'yyyy-MM-dd');
    }
    var y = val.getFullYear();
    var m = val.getMonth() + 1;
    var d = val.getDate();
    return String(y) + '-' + (m < 10 ? '0' + m : String(m)) + '-' + (d < 10 ? '0' + d : String(d));
  }
  return cleanText(val);
}

function parseNullableNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return isNaN(val) ? null : val;
  }
  var cleaned = cleanText(val).replace(',', '.');
  if (cleaned === '') return null;
  var n = Number(cleaned);
  return isNaN(n) ? null : n;
}

function normalizeSchoolKey(raw) {
  return cleanText(raw).toLowerCase();
}

function normalizeNpsn(raw) {
  return cleanText(raw).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function resolveSchoolKey(schoolId, identitas) {
  var id = identitas || {};
  var raw = schoolId || id.schoolId || (id.npsn ? 'sch-' + String(id.npsn).replace(/[^a-zA-Z0-9]/g, '') : '') || id.namaSekolah || 'default';
  return normalizeSchoolKey(raw);
}

function normalizePeriodeKey(val, timeZone) {
  if (val === null || val === undefined || val === '') return '';
  if (isDateObject(val)) {
    if (typeof Utilities !== 'undefined' && Utilities.formatDate) {
      return Utilities.formatDate(val, timeZone || 'GMT+7', 'yyyy-MM');
    }
    var y = val.getFullYear();
    var m = val.getMonth() + 1;
    return String(y) + '-' + (m < 10 ? '0' + m : String(m));
  }
  var str = cleanText(val);
  var match = str.match(/^(\\d{4})[-/](\\d{1,2})/);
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

function safeJsonParse(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(String(raw));
  } catch (err) {
    return null;
  }
}

function detectLegacySchoolMeta(ss) {
  var fallback = { schoolKey: 'legacy', schoolName: '', npsn: '' };
  var idSh = ss.getSheetByName(TABS.IDENTITAS);
  if (idSh) {
    var vals = idSh.getDataRange().getValues();
    if (vals.length >= 2) {
      var h0 = cleanText(vals[0][0]);
      for (var i = 1; i < vals.length; i++) {
        if (isBlankRow(vals[i])) continue;
        if (h0 === 'ID_Sekolah') {
          return {
            schoolKey: normalizeSchoolKey(vals[i][0]) || 'legacy',
            schoolName: cleanText(vals[i][2]),
            npsn: cleanText(vals[i][1])
          };
        }
        var npsn = cleanText(vals[i][0]);
        var nama = cleanText(vals[i][1]);
        return {
          schoolKey: resolveSchoolKey('', { npsn: npsn, namaSekolah: nama }),
          schoolName: nama,
          npsn: npsn
        };
      }
    }
  }
  return fallback;
}

function normalizeKondisiSapras(raw) {
  var v = cleanText(raw).toLowerCase();
  if (v === 'rusak ringan') return 'Rusak Ringan';
  if (v === 'rusak sedang') return 'Rusak Sedang';
  if (v === 'rusak berat') return 'Rusak Berat';
  return 'Baik';
}

function normalizeStatusSekolah(raw) {
  return cleanText(raw).toLowerCase() === 'swasta' ? 'Swasta' : 'Negeri';
}

function normalizeAkreditasi(raw) {
  var v = cleanText(raw).toUpperCase();
  if (v === 'A' || v === 'B' || v === 'C') return v;
  return 'Belum Terakreditasi';
}

function normalizeJenjangValue(raw, namaSekolah) {
  var v = cleanText(raw).toUpperCase();
  if (v === 'SD' || v === 'SMP' || v === 'SMA' || v === 'SMK') return v;
  var upper = cleanText(namaSekolah).toUpperCase();
  if (/\\bSMK\\b|SMKN|SMKS|KEJURUAN/.test(upper)) return 'SMK';
  if (/\\bSMA\\b|SMAN|SMAS|\\bMA\\b|MAN\\b/.test(upper)) return 'SMA';
  if (/\\bSMP\\b|SMPN|SMPS|MTS/.test(upper)) return 'SMP';
  return 'SD';
}

function rowToIdentitasObj(rawRow, hasSchoolCol, baseJson) {
  var base = baseJson || {};
  var row;
  if (hasSchoolCol) {
    row = normalizeRowWidth(rawRow, TAB_HEADERS.IDENTITAS.length);
  } else {
    var legNpsn = cleanText(rawRow[0]);
    var legNama = cleanText(rawRow[1]);
    var legKey = resolveSchoolKey('', { npsn: legNpsn, namaSekolah: legNama });
    row = normalizeRowWidth([
      legKey, legNpsn, legNama, '',
      rawRow[2] || '', rawRow[3] || '', rawRow[4] || '', rawRow[5] || '',
      rawRow[6] || '', rawRow[7] || '', rawRow[8] || '', rawRow[9] || '',
      rawRow[10] || '', rawRow[11] || '', rawRow[12] || '', rawRow[13] || '',
      rawRow[14] || '', rawRow[15] || '', rawRow[16] || '', rawRow[17] || '',
      rawRow[18] || '', rawRow[19] || '', rawRow[20] || '', rawRow[21] || ''
    ], TAB_HEADERS.IDENTITAS.length);
  }
  var schoolKey = normalizeSchoolKey(row[0]);
  var npsn = cleanText(row[1]);
  var namaSekolah = cleanText(row[2]);
  var jenjang = normalizeJenjangValue(row[3] || base.jenjang, namaSekolah || base.namaSekolah);
  var logoPemdaUrl = cleanText(row[22]);
  var logoUrl = cleanText(row[23]);

  return {
    schoolId: schoolKey || base.schoolId || '',
    jenjang: jenjang,
    npsn: npsn || base.npsn || '',
    namaSekolah: namaSekolah || base.namaSekolah || '',
    alamatJalan: cleanText(row[4]),
    desaKelurahan: cleanText(row[5]),
    kecamatan: cleanText(row[6]),
    kabupatenKota: cleanText(row[7]),
    provinsi: cleanText(row[8]),
    kodePos: cleanText(row[9]),
    statusSekolah: cleanText(row[10]) ? normalizeStatusSekolah(row[10]) : (base.statusSekolah || 'Negeri'),
    namaYayasan: cleanText(row[11]),
    yayasanJalan: base.yayasanJalan || '',
    yayasanDesaKelurahan: base.yayasanDesaKelurahan || '',
    yayasanKecamatan: base.yayasanKecamatan || '',
    yayasanKodePos: base.yayasanKodePos || '',
    akreditasi: cleanText(row[12]) ? normalizeAkreditasi(row[12]) : (base.akreditasi || 'Belum Terakreditasi'),
    nmrIjinOperasional: cleanText(row[13]),
    nmrIjinPendirian: cleanText(row[14]),
    luasTanahSekolah: cleanText(row[15]),
    nomorSertifikat: cleanText(row[16]),
    kepemilikanSertifikat: cleanText(row[17]) || base.kepemilikanSertifikat || 'Milik Pemerintah / Negara',
    namaKepalaSekolah: cleanText(row[18]),
    nipKepalaSekolah: cleanText(row[19]),
    namaOperator: cleanText(row[20]),
    nipOperator: cleanText(row[21]),
    logoPemdaUrl: logoPemdaUrl !== '' ? logoPemdaUrl : (hasSchoolCol && rawRow.length >= 23 ? '' : (base.logoPemdaUrl || '')),
    logoUrl: logoUrl !== '' ? logoUrl : (hasSchoolCol && rawRow.length >= 24 ? '' : (base.logoUrl || ''))
  };
}

function readIdentitasTabEntries(ss) {
  var out = [];
  var sh = ss.getSheetByName(TABS.IDENTITAS);
  if (!sh) return out;
  var vals = sh.getDataRange().getValues();
  if (vals.length < 2) return out;
  var hasSchoolCol = cleanText(vals[0][0]) === 'ID_Sekolah';
  for (var i = 1; i < vals.length; i++) {
    if (isBlankRow(vals[i])) continue;
    var rowSchoolKey = hasSchoolCol
      ? normalizeSchoolKey(vals[i][0])
      : resolveSchoolKey('', { npsn: cleanText(vals[i][0]), namaSekolah: cleanText(vals[i][1]) });
    var rowNpsn = hasSchoolCol ? normalizeNpsn(vals[i][1]) : normalizeNpsn(vals[i][0]);
    out.push({
      schoolKey: rowSchoolKey,
      npsn: rowNpsn,
      hasSchoolCol: hasSchoolCol,
      rawRow: vals[i]
    });
  }
  return out;
}

function readPeriodicTabRows(ss, tabName, headers, targetSchoolKey, targetNpsn, targetPeriode, legacyMeta, tz) {
  var sh = ss.getSheetByName(tabName);
  if (!sh) return { exists: false, rows: [] };
  var vals = sh.getDataRange().getValues();
  if (vals.length < 2) return { exists: true, rows: [] };
  var hasSchoolCol = cleanText(vals[0][0]) === 'ID_Sekolah';
  var matched = [];
  for (var i = 1; i < vals.length; i++) {
    if (isBlankRow(vals[i])) continue;
    var row;
    if (hasSchoolCol) {
      row = normalizeRowWidth(vals[i], headers.length);
      row[0] = normalizeSchoolKey(row[0]);
      row[2] = normalizePeriodeKey(row[2], tz);
    } else {
      var legPeriode = normalizePeriodeKey(vals[i][0], tz);
      row = normalizeRowWidth([legacyMeta.schoolKey, legacyMeta.schoolName, legPeriode].concat(vals[i].slice(1)), headers.length);
    }
    var schoolOk =
      (!targetSchoolKey && !targetNpsn) ||
      (targetSchoolKey && row[0] === targetSchoolKey) ||
      (targetNpsn && (normalizeNpsn(row[0]) === targetNpsn || row[0] === 'sch-' + targetNpsn));
    var periodOk = !targetPeriode || row[2] === targetPeriode;
    if (schoolOk && periodOk) {
      matched.push(row);
    }
  }
  return { exists: true, rows: matched };
}

function readJsonStore(ss) {
  var storeSh = ss.getSheetByName(TABS.STORE);
  var result = {
    identitasByKey: {},
    reportsByKeyAndPeriod: {},
    operatorsByKey: {},
    legacyIdentitas: null,
    legacyReportsByPeriod: {}
  };
  if (!storeSh) return result;
  var rows = storeSh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var k = cleanText(rows[i][0]);
    if (!k || !rows[i][1]) continue;
    var parsed = safeJsonParse(rows[i][1]);
    if (!parsed) continue;
    if (k === 'IDENTITAS') {
      result.legacyIdentitas = parsed;
    } else if (k.indexOf('IDENTITAS_') === 0) {
      var idKey = normalizeSchoolKey(k.slice('IDENTITAS_'.length));
      if (idKey) result.identitasByKey[idKey] = parsed;
    } else if (k.indexOf('OPERATORS_') === 0) {
      var opKey = normalizeSchoolKey(k.slice('OPERATORS_'.length));
      if (opKey && Array.isArray(parsed)) result.operatorsByKey[opKey] = parsed;
    } else if (k.indexOf('REPORT_') === 0) {
      var rest = k.slice('REPORT_'.length);
      if (/^\\d{4}-\\d{2}$/.test(rest)) {
        result.legacyReportsByPeriod[rest] = parsed;
      } else {
        var lastUnderscore = rest.lastIndexOf('_');
        if (lastUnderscore > 0) {
          var rk = normalizeSchoolKey(rest.slice(0, lastUnderscore));
          var rp = rest.slice(lastUnderscore + 1);
          if (rk && /^\\d{4}-\\d{2}$/.test(rp)) {
            if (!result.reportsByKeyAndPeriod[rk]) result.reportsByKeyAndPeriod[rk] = {};
            result.reportsByKeyAndPeriod[rk][rp] = parsed;
          }
        }
      }
    }
  }
  return result;
}

function readOperatorsForSchool(ss, effectiveKey, targetKey, effectiveNpsn, storeData, legacyMeta) {
  var byUsername = {};
  var order = [];

  function addOp(op) {
    if (!op) return;
    var uname = cleanText(op.username).toLowerCase();
    if (!uname) return;
    if (!byUsername[uname]) {
      order.push(uname);
      byUsername[uname] = {};
    }
    var cur = byUsername[uname];
    cur.id = op.id || cur.id || '';
    cur.username = uname;
    cur.nama = cleanText(op.nama) || cur.nama || uname;
    cur.email = cleanText(op.email).toLowerCase() || cur.email || '';
    cur.peran = cleanText(op.peran) || cur.peran || 'operator_sekolah';
    cur.schoolId = normalizeSchoolKey(op.schoolId) || cur.schoolId || effectiveKey || targetKey || '';
    cur.jenjang = cleanText(op.jenjang) || cur.jenjang || '';
    cur.npsn = cleanText(op.npsn) || cur.npsn || effectiveNpsn || '';
    cur.namaSekolah = cleanText(op.namaSekolah) || cur.namaSekolah || '';
    cur.jabatan = cleanText(op.jabatan) || cur.jabatan || 'Operator Sekolah';
    if (typeof op.aktif === 'boolean') cur.aktif = op.aktif;
    else if (op.aktif !== undefined && op.aktif !== '') cur.aktif = cleanText(op.aktif).toUpperCase() !== 'TIDAK';
    else if (cur.aktif === undefined) cur.aktif = true;
    if (typeof op.registered === 'boolean') cur.registered = op.registered;
    if (op.registeredAt) cur.registeredAt = cleanText(op.registeredAt);
    if (op.createdAt) cur.createdAt = cleanText(op.createdAt);
    if (op.passwordHash) cur.passwordHash = cleanText(op.passwordHash);
    if (op.passwordSalt) cur.passwordSalt = cleanText(op.passwordSalt);
  }

  // 1. Load salted passwordHash + passwordSalt snapshots from _SIMLAPOR_JSON
  var jsonOps =
    (effectiveKey && storeData.operatorsByKey[effectiveKey]) ||
    (targetKey && storeData.operatorsByKey[targetKey]) ||
    (effectiveNpsn && storeData.operatorsByKey['sch-' + effectiveNpsn]) ||
    (effectiveNpsn && storeData.operatorsByKey[effectiveNpsn]) ||
    null;
  if (!jsonOps && effectiveNpsn) {
    var opKeys = Object.keys(storeData.operatorsByKey);
    for (var okIdx = 0; okIdx < opKeys.length; okIdx++) {
      var list = storeData.operatorsByKey[opKeys[okIdx]] || [];
      for (var li = 0; li < list.length; li++) {
        if (normalizeNpsn(list[li] && list[li].npsn) === effectiveNpsn) {
          jsonOps = list;
          break;
        }
      }
      if (jsonOps) break;
    }
  }
  if (Array.isArray(jsonOps)) {
    for (var ji = 0; ji < jsonOps.length; ji++) addOp(jsonOps[ji]);
  }

  // 2. Merge visible Pengguna_Operator tab rows (in case admin edited Aktif/Nama/Jabatan directly)
  var opSh = ss.getSheetByName(TABS.OPERATOR);
  if (opSh) {
    var vals = opSh.getDataRange().getValues();
    if (vals.length >= 2) {
      var hasSchoolCol = cleanText(vals[0][0]) === 'ID_Sekolah';
      for (var r = 1; r < vals.length; r++) {
        if (isBlankRow(vals[r])) continue;
        var row = hasSchoolCol
          ? normalizeRowWidth(vals[r], TAB_HEADERS.OPERATOR.length)
          : normalizeRowWidth([legacyMeta.schoolKey, legacyMeta.schoolName].concat(vals[r]), TAB_HEADERS.OPERATOR.length);
        var rKey = normalizeSchoolKey(row[0]);
        var rNpsn = normalizeNpsn(row[6]);
        var matched =
          (!effectiveKey && !targetKey && !effectiveNpsn) ||
          (effectiveKey && (rKey === effectiveKey || 'sch-' + rKey === effectiveKey)) ||
          (targetKey && (rKey === targetKey || 'sch-' + rKey === targetKey)) ||
          (effectiveNpsn && (rNpsn === effectiveNpsn || rKey === 'sch-' + effectiveNpsn || rKey === effectiveNpsn));
        if (!matched) continue;
        addOp({
          schoolId: rKey,
          namaSekolah: cleanText(row[1]),
          username: cleanText(row[2]),
          nama: cleanText(row[3]),
          email: cleanText(row[4]),
          peran: cleanText(row[5]),
          npsn: cleanText(row[6]),
          jabatan: cleanText(row[7]),
          aktif: cleanText(row[8]).toUpperCase() !== 'TIDAK'
        });
      }
    }
  }

  return order.map(function (u) { return byUsername[u]; });
}

function buildSingleSchoolPayload(ss, requestedKey, requestedNpsn, periode, storeData, identitasEntries, legacyMeta, tz) {
  var targetKey = normalizeSchoolKey(requestedKey);
  var targetNpsn = normalizeNpsn(requestedNpsn);
  var matchedIdEntry = null;
  var i;

  // 1. Cari baris Identitas_Sekolah yang cocok lewat ID_Sekolah atau NPSN
  for (i = 0; i < identitasEntries.length; i++) {
    var ent = identitasEntries[i];
    if ((targetKey && ent.schoolKey === targetKey) || (targetNpsn && ent.npsn && ent.npsn === targetNpsn)) {
      matchedIdEntry = ent;
      break;
    }
  }
  if (!matchedIdEntry && !targetKey && !targetNpsn && identitasEntries.length > 0) {
    matchedIdEntry = identitasEntries[0];
  }

  // Tentukan effectiveKey & effectiveNpsn (key yang benar-benar dipakai di tab Google Sheet)
  var effectiveKey = matchedIdEntry ? matchedIdEntry.schoolKey : targetKey;
  var effectiveNpsn = (matchedIdEntry && matchedIdEntry.npsn) ? matchedIdEntry.npsn : targetNpsn;

  // Cari snapshot JSON identitas (by effectiveKey, targetKey, atau scan NPSN)
  var jsonIdentitas = (effectiveKey && storeData.identitasByKey[effectiveKey]) || (targetKey && storeData.identitasByKey[targetKey]) || null;
  if (!jsonIdentitas && effectiveNpsn) {
    var idKeys = Object.keys(storeData.identitasByKey);
    for (i = 0; i < idKeys.length; i++) {
      var cand = storeData.identitasByKey[idKeys[i]];
      if (cand && normalizeNpsn(cand.npsn) === effectiveNpsn) {
        jsonIdentitas = cand;
        if (!effectiveKey) effectiveKey = idKeys[i];
        break;
      }
    }
  }
  if (!jsonIdentitas && storeData.legacyIdentitas) {
    var legIdKey = resolveSchoolKey(storeData.legacyIdentitas.schoolId, storeData.legacyIdentitas);
    var legIdNpsn = normalizeNpsn(storeData.legacyIdentitas.npsn);
    if ((!effectiveKey && !effectiveNpsn) || legIdKey === effectiveKey || (effectiveNpsn && legIdNpsn === effectiveNpsn)) {
      jsonIdentitas = storeData.legacyIdentitas;
      if (!effectiveKey) effectiveKey = legIdKey;
    }
  }

  // Cari snapshot JSON laporan
  var jsonReport = null;
  if (periode) {
    if (effectiveKey && storeData.reportsByKeyAndPeriod[effectiveKey] && storeData.reportsByKeyAndPeriod[effectiveKey][periode]) {
      jsonReport = storeData.reportsByKeyAndPeriod[effectiveKey][periode];
    } else if (targetKey && storeData.reportsByKeyAndPeriod[targetKey] && storeData.reportsByKeyAndPeriod[targetKey][periode]) {
      jsonReport = storeData.reportsByKeyAndPeriod[targetKey][periode];
    } else if (effectiveNpsn) {
      var repKeys = Object.keys(storeData.reportsByKeyAndPeriod);
      for (i = 0; i < repKeys.length; i++) {
        var rCand = storeData.reportsByKeyAndPeriod[repKeys[i]][periode];
        if (rCand && rCand.identitas && normalizeNpsn(rCand.identitas.npsn) === effectiveNpsn) {
          jsonReport = rCand;
          if (!effectiveKey) effectiveKey = repKeys[i];
          break;
        }
      }
    }
    if (!jsonReport && storeData.legacyReportsByPeriod[periode]) {
      var legRep = storeData.legacyReportsByPeriod[periode];
      var legRepKey = resolveSchoolKey(legRep.schoolId, legRep.identitas);
      var legRepNpsn = legRep.identitas ? normalizeNpsn(legRep.identitas.npsn) : '';
      if ((!effectiveKey && !effectiveNpsn) || legRepKey === effectiveKey || (effectiveNpsn && legRepNpsn === effectiveNpsn)) {
        jsonReport = legRep;
        if (!effectiveKey) effectiveKey = legRepKey;
      }
    }
  }

  // 2. Bangun identitas: baris di tab Identitas_Sekolah selalu menang atas snapshot JSON lama
  var identitas = matchedIdEntry
    ? rowToIdentitasObj(matchedIdEntry.rawRow, matchedIdEntry.hasSchoolCol, jsonIdentitas)
    : jsonIdentitas;

  // 3. Baca seluruh tab periodik dari Google Sheet (mengutamakan isi sel tab agar edit langsung di Sheet ikut tertarik!)
  var tSiswaTingkat = readPeriodicTabRows(ss, TABS.SISWA_TINGKAT, TAB_HEADERS.SISWA_TINGKAT, effectiveKey, effectiveNpsn, periode, legacyMeta, tz);
  var tSiswaAgama = readPeriodicTabRows(ss, TABS.SISWA_AGAMA, TAB_HEADERS.SISWA_AGAMA, effectiveKey, effectiveNpsn, periode, legacyMeta, tz);
  var tSiswaOap = readPeriodicTabRows(ss, TABS.SISWA_OAP, TAB_HEADERS.SISWA_OAP, effectiveKey, effectiveNpsn, periode, legacyMeta, tz);
  var tSiswaDo = readPeriodicTabRows(ss, TABS.SISWA_DO, TAB_HEADERS.SISWA_DO, effectiveKey, effectiveNpsn, periode, legacyMeta, tz);
  var tGuru = readPeriodicTabRows(ss, TABS.GURU, TAB_HEADERS.GURU, effectiveKey, effectiveNpsn, periode, legacyMeta, tz);
  var tTendik = readPeriodicTabRows(ss, TABS.TENDIK, TAB_HEADERS.TENDIK, effectiveKey, effectiveNpsn, periode, legacyMeta, tz);
  var tRuangan = readPeriodicTabRows(ss, TABS.SAPRAS_RUANGAN, TAB_HEADERS.SAPRAS_RUANGAN, effectiveKey, effectiveNpsn, periode, legacyMeta, tz);
  var tSarana = readPeriodicTabRows(ss, TABS.SAPRAS_SARANA, TAB_HEADERS.SAPRAS_SARANA, effectiveKey, effectiveNpsn, periode, legacyMeta, tz);
  var tSurat = readPeriodicTabRows(ss, TABS.SURAT, TAB_HEADERS.SURAT, effectiveKey, effectiveNpsn, periode, legacyMeta, tz);

  var hasTabRowsForPeriod =
    tSiswaTingkat.rows.length > 0 ||
    tSiswaAgama.rows.length > 0 ||
    tSiswaOap.rows.length > 0 ||
    tSiswaDo.rows.length > 0 ||
    tGuru.rows.length > 0 ||
    tTendik.rows.length > 0 ||
    tRuangan.rows.length > 0 ||
    tSarana.rows.length > 0 ||
    tSurat.rows.length > 0;

  var report = null;
  if (hasTabRowsForPeriod || jsonReport) {
    var baseRep = jsonReport || {};
    var useTabs = hasTabRowsForPeriod;
    var siswaTingkat = (useTabs && tSiswaTingkat.exists)
      ? tSiswaTingkat.rows.map(function (row, idx) {
          return {
            id: 'st-' + (idx + 1),
            kelas: cleanText(row[3]),
            jumlahRombel: parseNullableNumber(row[4]),
            awalL: parseNullableNumber(row[5]),
            awalP: parseNullableNumber(row[6]),
            masukL: parseNullableNumber(row[7]),
            masukP: parseNullableNumber(row[8]),
            keluarL: parseNullableNumber(row[9]),
            keluarP: parseNullableNumber(row[10])
          };
        })
      : (baseRep.siswaTingkat || []);

    var siswaAgama = (useTabs && tSiswaAgama.exists)
      ? tSiswaAgama.rows.map(function (row, idx) {
          return {
            id: 'sa-' + (idx + 1),
            kelas: cleanText(row[3]),
            islamL: parseNullableNumber(row[4]),
            islamP: parseNullableNumber(row[5]),
            protestanL: parseNullableNumber(row[6]),
            protestanP: parseNullableNumber(row[7]),
            katolikL: parseNullableNumber(row[8]),
            katolikP: parseNullableNumber(row[9]),
            hinduL: parseNullableNumber(row[10]),
            hinduP: parseNullableNumber(row[11]),
            budhaL: parseNullableNumber(row[12]),
            budhaP: parseNullableNumber(row[13])
          };
        })
      : (baseRep.siswaAgama || []);

    var siswaOap = (useTabs && tSiswaOap.exists)
      ? tSiswaOap.rows.map(function (row, idx) {
          return {
            id: 'so-' + (idx + 1),
            kelas: cleanText(row[3]),
            lakiLaki: parseNullableNumber(row[4]),
            perempuan: parseNullableNumber(row[5])
          };
        })
      : (baseRep.siswaOap || []);

    var siswaDoMengulang = (useTabs && tSiswaDo.exists)
      ? tSiswaDo.rows.map(function (row, idx) {
          return {
            id: 'sd-' + (idx + 1),
            kelas: cleanText(row[3]),
            doL: parseNullableNumber(row[4]),
            doP: parseNullableNumber(row[5]),
            mengulangL: parseNullableNumber(row[6]),
            mengulangP: parseNullableNumber(row[7])
          };
        })
      : (baseRep.siswaDoMengulang || []);

    var guru = (useTabs && tGuru.exists)
      ? tGuru.rows.map(function (row, idx) {
          var jkRaw = cleanText(row[7]).toUpperCase();
          var sertRaw = cleanText(row[18]).toLowerCase();
          return {
            id: 'gr-' + (idx + 1),
            nama: cleanText(row[3]),
            tempatLahir: cleanText(row[4]),
            tanggalLahir: formatDateCell(row[5], tz),
            nip: cleanText(row[6]),
            jk: jkRaw.indexOf('P') === 0 ? 'P' : 'L',
            nik: cleanText(row[8]),
            nuptk: cleanText(row[9]),
            karpeg: cleanText(row[10]),
            pangkat: cleanText(row[11]),
            golongan: cleanText(row[12]),
            skCpns: cleanText(row[13]),
            tmtCpns: formatDateCell(row[14], tz),
            skPns: cleanText(row[15]),
            skPppk: cleanText(row[16]),
            tmtPnsPppk: formatDateCell(row[17], tz),
            sertifikasi: (sertRaw.indexOf('s') === 0 || sertRaw.indexOf('y') === 0) ? 'Sudah' : 'Belum',
            bidangSertifikasi: cleanText(row[19]),
            ijazahTerakhir: cleanText(row[20]),
            prodi: cleanText(row[21]),
            tmtTugasSekolah: formatDateCell(row[22], tz)
          };
        })
      : (baseRep.guru || []);

    var tendik = (useTabs && tTendik.exists)
      ? tTendik.rows.map(function (row, idx) {
          var jkRaw = cleanText(row[7]).toUpperCase();
          return {
            id: 'td-' + (idx + 1),
            nama: cleanText(row[3]),
            tempatLahir: cleanText(row[4]),
            tanggalLahir: formatDateCell(row[5], tz),
            nip: cleanText(row[6]),
            jk: jkRaw.indexOf('P') === 0 ? 'P' : 'L',
            nik: cleanText(row[8]),
            nuptk: cleanText(row[9]),
            karpeg: cleanText(row[10]),
            pangkat: cleanText(row[11]),
            golongan: cleanText(row[12]),
            skCpns: cleanText(row[13]),
            tmtCpns: formatDateCell(row[14], tz),
            skPns: cleanText(row[15]),
            tmtPns: formatDateCell(row[16], tz),
            ijazahTerakhir: cleanText(row[17]),
            prodi: cleanText(row[18]),
            tmtTugasSekolah: formatDateCell(row[19], tz)
          };
        })
      : (baseRep.tendik || []);

    var saprasRuangan = (useTabs && tRuangan.exists)
      ? tRuangan.rows.map(function (row, idx) {
          var panjang = parseNullableNumber(row[4]);
          var lebar = parseNullableNumber(row[5]);
          var luas = parseNullableNumber(row[6]);
          if (luas === null && panjang !== null && lebar !== null) {
            luas = Math.round(panjang * lebar * 100) / 100;
          }
          return {
            id: 'rg-' + (idx + 1),
            namaRuangan: cleanText(row[3]),
            panjang: panjang,
            lebar: lebar,
            luas: luas,
            kondisi: normalizeKondisiSapras(row[7]),
            persentaseKerusakan: parseNullableNumber(row[8])
          };
        })
      : (baseRep.saprasRuangan || []);

    var saprasSarana = (useTabs && tSarana.exists)
      ? tSarana.rows.map(function (row, idx) {
          return {
            id: 'sr-' + (idx + 1),
            jenisSarana: cleanText(row[3]),
            namaRuangan: cleanText(row[4]),
            jumlah: parseNullableNumber(row[5]),
            kondisi: normalizeKondisiSapras(row[6])
          };
        })
      : (baseRep.saprasSarana || []);

    var baseSurat = baseRep.suratPengantar || {};
    var suratPengantar = baseSurat;
    if (tSurat.rows.length > 0) {
      var sRow = tSurat.rows[0];
      suratPengantar = {
        nomorSurat: cleanText(sRow[3]),
        lampiran: cleanText(sRow[4]) || baseSurat.lampiran || '',
        perihal: cleanText(sRow[5]) || baseSurat.perihal || '',
        tujuanYth: cleanText(sRow[6]) || baseSurat.tujuanYth || '',
        tujuanAlamat: cleanText(sRow[7]) || baseSurat.tujuanAlamat || '',
        isiPembuka: baseSurat.isiPembuka || '',
        isiPenutup: baseSurat.isiPenutup || '',
        tempatTanggal: cleanText(sRow[8]),
        namaKepalaSekolah: cleanText(sRow[9]),
        nipKepalaSekolah: cleanText(sRow[10]),
        namaOperator: cleanText(sRow[11]),
        nipOperator: cleanText(sRow[12])
      };
    }

    report = {
      periode: periode || baseRep.periode || '',
      schoolId: effectiveKey || baseRep.schoolId || '',
      jenjang: (identitas && identitas.jenjang) || baseRep.jenjang || 'SD',
      identitas: identitas || baseRep.identitas || null,
      siswaTingkat: siswaTingkat,
      siswaAgama: siswaAgama,
      siswaOap: siswaOap,
      siswaDoMengulang: siswaDoMengulang,
      guru: guru,
      tendik: tendik,
      saprasRuangan: saprasRuangan,
      saprasSarana: saprasSarana,
      suratPengantar: suratPengantar
    };
  }

  var operators = readOperatorsForSchool(ss, effectiveKey, targetKey, effectiveNpsn, storeData, legacyMeta);

  return {
    schoolId: effectiveKey || targetKey || '',
    found: Boolean(identitas || report || operators.length > 0),
    identitas: identitas,
    report: report,
    operators: operators
  };
}

function collectAllOperators(ss, storeData, legacyMeta) {
  var byUsername = {};
  var order = [];

  function addOp(op, fallbackSchoolKey) {
    if (!op) return;
    var uname = cleanText(op.username).toLowerCase();
    if (!uname) return;
    var roleRaw = cleanText(op.peran).toLowerCase();
    if (roleRaw === 'admin_dinas' || roleRaw === 'admin') return;
    if (!byUsername[uname]) {
      order.push(uname);
      byUsername[uname] = {};
    }
    var cur = byUsername[uname];
    cur.id = op.id || cur.id || '';
    cur.username = uname;
    cur.nama = cleanText(op.nama) || cur.nama || uname;
    cur.email = cleanText(op.email).toLowerCase() || cur.email || '';
    cur.peran = cleanText(op.peran) || cur.peran || 'operator_sekolah';
    cur.schoolId = normalizeSchoolKey(op.schoolId) || cur.schoolId || fallbackSchoolKey || '';
    cur.jenjang = cleanText(op.jenjang) || cur.jenjang || '';
    cur.npsn = cleanText(op.npsn) || cur.npsn || '';
    cur.namaSekolah = cleanText(op.namaSekolah) || cur.namaSekolah || '';
    cur.jabatan = cleanText(op.jabatan) || cur.jabatan || 'Operator Sekolah';
    if (typeof op.aktif === 'boolean') cur.aktif = op.aktif;
    else if (op.aktif !== undefined && op.aktif !== '') cur.aktif = cleanText(op.aktif).toUpperCase() !== 'TIDAK';
    else if (cur.aktif === undefined) cur.aktif = true;
    if (typeof op.registered === 'boolean') cur.registered = op.registered;
    else if (cur.registered === undefined) cur.registered = true;
    if (op.registeredAt) cur.registeredAt = cleanText(op.registeredAt);
    if (op.createdAt) cur.createdAt = cleanText(op.createdAt);
    if (op.passwordHash) cur.passwordHash = cleanText(op.passwordHash);
    if (op.passwordSalt) cur.passwordSalt = cleanText(op.passwordSalt);
  }

  Object.keys(storeData.operatorsByKey).forEach(function (k) {
    var list = storeData.operatorsByKey[k] || [];
    for (var i = 0; i < list.length; i++) {
      addOp(list[i], k);
    }
  });

  var opSh = ss.getSheetByName(TABS.OPERATOR);
  if (opSh) {
    var vals = opSh.getDataRange().getValues();
    if (vals.length >= 2) {
      var hasSchoolCol = cleanText(vals[0][0]) === 'ID_Sekolah';
      for (var r = 1; r < vals.length; r++) {
        if (isBlankRow(vals[r])) continue;
        var row = hasSchoolCol
          ? normalizeRowWidth(vals[r], TAB_HEADERS.OPERATOR.length)
          : normalizeRowWidth([legacyMeta.schoolKey, legacyMeta.schoolName].concat(vals[r]), TAB_HEADERS.OPERATOR.length);
        addOp({
          schoolId: normalizeSchoolKey(row[0]),
          namaSekolah: cleanText(row[1]),
          username: cleanText(row[2]),
          nama: cleanText(row[3]),
          email: cleanText(row[4]),
          peran: cleanText(row[5]),
          npsn: cleanText(row[6]),
          jabatan: cleanText(row[7]),
          aktif: cleanText(row[8]).toUpperCase() !== 'TIDAK'
        }, normalizeSchoolKey(row[0]));
      }
    }
  }

  return order.map(function (u) { return byUsername[u]; });
}

function collectAllSchoolKeys(ss, storeData, identitasEntries, periode, legacyMeta, tz) {
  var keySet = {};
  var i;
  for (i = 0; i < identitasEntries.length; i++) {
    if (identitasEntries[i].schoolKey) keySet[identitasEntries[i].schoolKey] = true;
  }
  Object.keys(storeData.identitasByKey).forEach(function (k) {
    if (k) keySet[k] = true;
  });
  Object.keys(storeData.operatorsByKey).forEach(function (k) {
    if (k) keySet[k] = true;
  });
  Object.keys(storeData.reportsByKeyAndPeriod).forEach(function (k) {
    if (k && (!periode || storeData.reportsByKeyAndPeriod[k][periode])) {
      keySet[k] = true;
    }
  });
  var periodicTabKeys = ['SISWA_TINGKAT','SISWA_AGAMA','SISWA_OAP','SISWA_DO','GURU','TENDIK','SAPRAS_RUANGAN','SAPRAS_SARANA','SURAT'];
  for (i = 0; i < periodicTabKeys.length; i++) {
    var tabKey = periodicTabKeys[i];
    var res = readPeriodicTabRows(ss, TABS[tabKey], TAB_HEADERS[tabKey], '', '', periode, legacyMeta, tz);
    for (var j = 0; j < res.rows.length; j++) {
      if (res.rows[j][0]) keySet[res.rows[j][0]] = true;
    }
  }
  if (Object.keys(keySet).length === 0 && (storeData.legacyIdentitas || (periode && storeData.legacyReportsByPeriod[periode]))) {
    var legObj = storeData.legacyIdentitas || (storeData.legacyReportsByPeriod[periode] && storeData.legacyReportsByPeriod[periode].identitas) || {};
    keySet[resolveSchoolKey(legObj.schoolId, legObj)] = true;
  }
  return Object.keys(keySet);
}

function doGet(e) {
  try {
    var ss = getTargetSpreadsheet();
    var tz = ss.getSpreadsheetTimeZone ? ss.getSpreadsheetTimeZone() : 'GMT+7';
    var params = (e && e.parameter) ? e.parameter : {};
    var action = cleanText(params.action || '').toLowerCase();
    var periode = normalizePeriodeKey(params.periode || '', tz);
    var schoolKey = normalizeSchoolKey(params.schoolId || '');
    var npsn = normalizeNpsn(params.npsn || '');
    var mode = cleanText(params.mode || '').toLowerCase();

    var storeData = readJsonStore(ss);
    var identitasEntries = readIdentitasTabEntries(ss);
    var legacyMeta = detectLegacySchoolMeta(ss);

    if (mode === 'operators' || action === 'list_operators') {
      var allOperators = collectAllOperators(ss, storeData, legacyMeta);
      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        mode: 'operators',
        found: allOperators.length > 0,
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        operators: allOperators
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (mode === 'all' || schoolKey === 'all') {
      var allKeys = collectAllSchoolKeys(ss, storeData, identitasEntries, periode, legacyMeta, tz);
      var schools = [];
      for (var i = 0; i < allKeys.length; i++) {
        var payload = buildSingleSchoolPayload(ss, allKeys[i], '', periode, storeData, identitasEntries, legacyMeta, tz);
        if (payload.found) {
          schools.push({
            schoolId: payload.schoolId,
            identitas: payload.identitas,
            report: payload.report,
            operators: payload.operators || []
          });
        }
      }
      var allOpsList = collectAllOperators(ss, storeData, legacyMeta);
      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        mode: 'all',
        found: schools.length > 0 || allOpsList.length > 0,
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        schools: schools,
        operators: allOpsList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var single = buildSingleSchoolPayload(ss, schoolKey, npsn, periode, storeData, identitasEntries, legacyMeta, tz);

    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      mode: 'single',
      found: single.found,
      schoolId: single.schoolId,
      spreadsheetTitle: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      identitas: single.identitas,
      report: single.report,
      operators: single.operators || []
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: (err && err.message) ? String(err.message) : 'Gagal membaca data dari Google Sheets.'
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  if (!e || !e.postData || !e.postData.contents) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: 'Payload POST kosong. Gunakan aplikasi SIMLAPOR untuk mengirim data.'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var lock = (typeof LockService !== 'undefined' && LockService.getScriptLock) ? LockService.getScriptLock() : null;
  if (lock) lock.waitLock(15000);

  try {
    var ss = getTargetSpreadsheet();
    var tz = ss.getSpreadsheetTimeZone ? ss.getSpreadsheetTimeZone() : 'GMT+7';
    var body = JSON.parse(e.postData.contents);
    var legacyMeta = detectLegacySchoolMeta(ss);
    var store = getOrCreateSheet(ss, TABS.STORE, TAB_HEADERS.STORE);

    // Mode pendaftaran mandiri operator sekolah (menggabungkan tanpa menimpa operator lain di sekolah yang sama)
    if (body.action === 'register_operator' && body.operator) {
      var regOp = body.operator;
      var regKey = normalizeSchoolKey(body.schoolId || regOp.schoolId || (regOp.npsn ? 'sch-' + regOp.npsn : ''));
      if (!regKey) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: 'ID Sekolah operator tidak valid.'
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var regSchoolName = String(body.schoolName || regOp.namaSekolah || regKey).trim();
      var storeSnapshot = readJsonStore(ss);
      var existingOps = readOperatorsForSchool(ss, regKey, regKey, normalizeNpsn(regOp.npsn || ''), storeSnapshot, legacyMeta);
      var regUname = cleanText(regOp.username).toLowerCase();
      var mergedOps = [];
      var replaced = false;
      for (var ri = 0; ri < existingOps.length; ri++) {
        if (cleanText(existingOps[ri].username).toLowerCase() === regUname) {
          mergedOps.push(regOp);
          replaced = true;
        } else {
          mergedOps.push(existingOps[ri]);
        }
      }
      if (!replaced) mergedOps.push(regOp);

      upsertJsonKey(store, 'OPERATORS_' + regKey, JSON.stringify(mergedOps));
      writeSchoolTab(ss, TABS.OPERATOR, regKey, TAB_HEADERS.OPERATOR,
        mergedOps.map(function (o) {
          return [
            regKey, String(o.namaSekolah || regSchoolName).trim(), o.username, o.nama, o.email, o.peran, o.npsn, o.jabatan,
            o.aktif !== false ? 'YA' : 'TIDAK',
            (o.passwordHash && o.passwordSalt) ? 'Tersimpan (Terenkripsi)' : 'Belum Diatur'
          ];
        }),
        function (legacyRow) {
          var legNpsn = cleanText(legacyRow[4]);
          var legKey = legNpsn ? resolveSchoolKey('', { npsn: legNpsn }) : legacyMeta.schoolKey;
          return [legKey, legacyMeta.schoolName].concat(legacyRow);
        }
      );
      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        schoolId: regKey,
        totalSchoolOperators: mergedOps.length
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Mode khusus sinkronisasi akun operator (termasuk hash sandi terenkripsi) tanpa mengubah tab laporan
    if (body.action === 'sync_operators') {
      var groups = Array.isArray(body.schools)
        ? body.schools
        : [{ schoolId: body.schoolId, schoolName: body.schoolName, operators: body.operators || [] }];
      var syncedSchools = 0;
      var syncedOps = 0;
      for (var gi = 0; gi < groups.length; gi++) {
        var grp = groups[gi] || {};
        var grpKey = normalizeSchoolKey(grp.schoolId || '');
        if (!grpKey) continue;
        var grpName = String(grp.schoolName || grpKey).trim();
        var grpOps = Array.isArray(grp.operators) ? grp.operators : [];
        upsertJsonKey(store, 'OPERATORS_' + grpKey, JSON.stringify(grpOps));
        writeSchoolTab(ss, TABS.OPERATOR, grpKey, TAB_HEADERS.OPERATOR,
          grpOps.map(function (o) {
            return [
              grpKey, grpName, o.username, o.nama, o.email, o.peran, o.npsn, o.jabatan,
              o.aktif !== false ? 'YA' : 'TIDAK',
              (o.passwordHash && o.passwordSalt) ? 'Tersimpan (Terenkripsi)' : 'Belum Diatur'
            ];
          }),
          function (legacyRow) {
            var legNpsn = cleanText(legacyRow[4]);
            var legKey = legNpsn ? resolveSchoolKey('', { npsn: legNpsn }) : legacyMeta.schoolKey;
            return [legKey, legacyMeta.schoolName].concat(legacyRow);
          }
        );
        syncedSchools += 1;
        syncedOps += grpOps.length;
      }
      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        syncedSchools: syncedSchools,
        syncedOperators: syncedOps
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var periode = normalizePeriodeKey(body.periode || '', tz);
    var r = body.report || {};
    var id = r.identitas || {};
    var schoolKey = resolveSchoolKey(body.schoolId || r.schoolId, id);
    var schoolName = String(id.namaSekolah || schoolKey).trim();

    // 1. Simpan snapshot JSON terpisah per ID_Sekolah & Periode agar sekolah lain tidak saling menimpa
    upsertJsonKey(store, 'IDENTITAS_' + schoolKey, JSON.stringify(id));
    if (periode) {
      upsertJsonKey(store, 'REPORT_' + schoolKey + '_' + periode, JSON.stringify(r));
    }

    // 2. Identitas Sekolah: sekolah baru mengisi baris baru di bawah, sekolah yang sama menimpa barisnya sendiri
    writeSchoolTab(ss, TABS.IDENTITAS, schoolKey, TAB_HEADERS.IDENTITAS, [[
      schoolKey, id.npsn || '', schoolName, id.jenjang || '',
      id.alamatJalan || '', id.desaKelurahan || '',
      id.kecamatan || '', id.kabupatenKota || '', id.provinsi || '', id.kodePos || '',
      id.statusSekolah || '', id.namaYayasan || '', id.akreditasi || '',
      id.nmrIjinOperasional || '', id.nmrIjinPendirian || '', id.luasTanahSekolah || '',
      id.nomorSertifikat || '', id.kepemilikanSertifikat || '',
      id.namaKepalaSekolah || '', id.nipKepalaSekolah || '',
      id.namaOperator || '', id.nipOperator || '', id.logoPemdaUrl || '', id.logoUrl || ''
    ]], function (legacyRow) {
      var legNpsn = cleanText(legacyRow[0]);
      var legNama = cleanText(legacyRow[1]);
      var legKey = resolveSchoolKey('', { npsn: legNpsn, namaSekolah: legNama });
      return [
        legKey, legNpsn, legNama, '',
        legacyRow[2] || '', legacyRow[3] || '', legacyRow[4] || '', legacyRow[5] || '',
        legacyRow[6] || '', legacyRow[7] || '', legacyRow[8] || '', legacyRow[9] || '',
        legacyRow[10] || '', legacyRow[11] || '', legacyRow[12] || '', legacyRow[13] || '',
        legacyRow[14] || '', legacyRow[15] || '', legacyRow[16] || '', legacyRow[17] || '',
        legacyRow[18] || '', legacyRow[19] || '', legacyRow[20] || '', legacyRow[21] || ''
      ];
    });

    // 3. Tab periodik: dipisahkan per (ID_Sekolah + Periode)
    //    - Sekolah baru / periode baru -> mengisi baris baru di bawah data yang ada
    //    - Sekolah sama & periode sama (edit/kirim ulang) -> menimpa data sekolah tersebut saja
    writeSchoolPeriodTab(ss, TABS.SISWA_TINGKAT, schoolKey, periode, TAB_HEADERS.SISWA_TINGKAT,
      (r.siswaTingkat || []).map(function (x) { return [schoolKey,schoolName,periode,x.kelas,x.jumlahRombel,x.awalL,x.awalP,x.masukL,x.masukP,x.keluarL,x.keluarP]; }),
      legacyMeta
    );
    writeSchoolPeriodTab(ss, TABS.SISWA_AGAMA, schoolKey, periode, TAB_HEADERS.SISWA_AGAMA,
      (r.siswaAgama || []).map(function (x) { return [schoolKey,schoolName,periode,x.kelas,x.islamL,x.islamP,x.protestanL,x.protestanP,x.katolikL,x.katolikP,x.hinduL,x.hinduP,x.budhaL,x.budhaP]; }),
      legacyMeta
    );
    writeSchoolPeriodTab(ss, TABS.SISWA_OAP, schoolKey, periode, TAB_HEADERS.SISWA_OAP,
      (r.siswaOap || []).map(function (x) {
        var hasVal = x.lakiLaki != null || x.perempuan != null;
        return [schoolKey,schoolName,periode,x.kelas,x.lakiLaki == null ? '' : x.lakiLaki,x.perempuan == null ? '' : x.perempuan,hasVal ? (Number(x.lakiLaki) || 0) + (Number(x.perempuan) || 0) : ''];
      }),
      legacyMeta
    );
    writeSchoolPeriodTab(ss, TABS.SISWA_DO, schoolKey, periode, TAB_HEADERS.SISWA_DO,
      (r.siswaDoMengulang || []).map(function (x) { return [schoolKey,schoolName,periode,x.kelas,x.doL,x.doP,x.mengulangL,x.mengulangP]; }),
      legacyMeta
    );
    writeSchoolPeriodTab(ss, TABS.GURU, schoolKey, periode, TAB_HEADERS.GURU,
      (r.guru || []).map(function (x) { return [schoolKey,schoolName,periode,x.nama,x.tempatLahir,x.tanggalLahir,x.nip,x.jk,x.nik,x.nuptk,x.karpeg,x.pangkat,x.golongan,x.skCpns,x.tmtCpns,x.skPns,x.skPppk,x.tmtPnsPppk,x.sertifikasi,x.bidangSertifikasi,x.ijazahTerakhir,x.prodi,x.tmtTugasSekolah]; }),
      legacyMeta
    );
    writeSchoolPeriodTab(ss, TABS.TENDIK, schoolKey, periode, TAB_HEADERS.TENDIK,
      (r.tendik || []).map(function (x) { return [schoolKey,schoolName,periode,x.nama,x.tempatLahir,x.tanggalLahir,x.nip,x.jk,x.nik,x.nuptk,x.karpeg,x.pangkat,x.golongan,x.skCpns,x.tmtCpns,x.skPns,x.tmtPns,x.ijazahTerakhir,x.prodi,x.tmtTugasSekolah]; }),
      legacyMeta
    );
    writeSchoolPeriodTab(ss, TABS.SAPRAS_RUANGAN, schoolKey, periode, TAB_HEADERS.SAPRAS_RUANGAN,
      (r.saprasRuangan || []).map(function (x) { return [schoolKey,schoolName,periode,x.namaRuangan,x.panjang,x.lebar,x.luas,x.kondisi,x.persentaseKerusakan]; }),
      legacyMeta
    );
    writeSchoolPeriodTab(ss, TABS.SAPRAS_SARANA, schoolKey, periode, TAB_HEADERS.SAPRAS_SARANA,
      (r.saprasSarana || []).map(function (x) { return [schoolKey,schoolName,periode,x.jenisSarana,x.namaRuangan,x.jumlah,x.kondisi]; }),
      legacyMeta
    );
    if (r.suratPengantar) {
      var sp = r.suratPengantar;
      writeSchoolPeriodTab(ss, TABS.SURAT, schoolKey, periode, TAB_HEADERS.SURAT, [[
        schoolKey, schoolName, periode, sp.nomorSurat || '', sp.lampiran || '', sp.perihal || '',
        sp.tujuanYth || '', sp.tujuanAlamat || '', sp.tempatTanggal || '',
        sp.namaKepalaSekolah || '', sp.nipKepalaSekolah || '',
        sp.namaOperator || '', sp.nipOperator || ''
      ]], legacyMeta);
    }

    // 4. Operator per sekolah (tidak menimpa operator sekolah lain; simpan hash sandi terenkripsi di _SIMLAPOR_JSON)
    var pushOperators = Array.isArray(body.operators) ? body.operators : [];
    if (pushOperators.length > 0) {
      upsertJsonKey(store, 'OPERATORS_' + schoolKey, JSON.stringify(pushOperators));
    }
    writeSchoolTab(ss, TABS.OPERATOR, schoolKey, TAB_HEADERS.OPERATOR,
      pushOperators.map(function (o) {
        return [
          schoolKey, schoolName, o.username, o.nama, o.email, o.peran, o.npsn, o.jabatan,
          o.aktif !== false ? 'YA' : 'TIDAK',
          (o.passwordHash && o.passwordSalt) ? 'Tersimpan (Terenkripsi)' : 'Belum Diatur'
        ];
      }),
      function (legacyRow) {
        var legNpsn = cleanText(legacyRow[4]);
        var legKey = legNpsn ? resolveSchoolKey('', { npsn: legNpsn }) : legacyMeta.schoolKey;
        return [legKey, legacyMeta.schoolName].concat(legacyRow);
      }
    );

    // 5. Log sinkronisasi (riwayat terbaru di atas, maks 200 baris)
    if (body.logEntry) {
      var logSh = getOrCreateSheet(ss, TABS.LOG, TAB_HEADERS.LOG);
      var logVals = logSh.getDataRange().getValues();
      var hasNewLogCols = logVals.length > 0 && cleanText(logVals[0][1]) === 'ID_Sekolah';
      var oldLogs = logVals.slice(1).filter(function (row) { return !isBlankRow(row); }).map(function (row) {
        if (hasNewLogCols) return normalizeRowWidth(row, TAB_HEADERS.LOG.length);
        return normalizeRowWidth([row[0], legacyMeta.schoolKey, legacyMeta.schoolName, row[1], row[2], row[3], row[4], row[5]], TAB_HEADERS.LOG.length);
      });
      var newLogRow = normalizeRowWidth([
        body.logEntry.timestamp, schoolKey, schoolName, body.logEntry.periode, body.logEntry.aksi,
        body.logEntry.operatorEmail, body.logEntry.operatorPeran, body.logEntry.ringkasan
      ], TAB_HEADERS.LOG.length);
      writeRawTab(ss, TABS.LOG, TAB_HEADERS.LOG, [newLogRow].concat(oldLogs).slice(0, 200), [1, 2, 4]);
    }

    return ContentService.createTextOutput(JSON.stringify({ ok: true, schoolId: schoolKey })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: (err && err.message) ? String(err.message) : 'Gagal menyimpan data ke Google Sheets.'
    })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    if (lock) lock.releaseLock();
  }
}

function upsertJsonKey(sheet, key, payload) {
  var rows = sheet.getDataRange().getValues();
  var header = TAB_HEADERS.STORE;
  var kept = [];
  var updated = false;
  var nowIso = new Date().toISOString();
  var targetKey = String(key).trim();
  for (var i = 1; i < rows.length; i++) {
    if (isBlankRow(rows[i])) continue;
    var existingKey = cleanText(rows[i][0]);
    if (existingKey === targetKey) {
      if (!updated) {
        kept.push([targetKey, payload, nowIso]);
        updated = true;
      }
    } else {
      kept.push(normalizeRowWidth(rows[i], header.length));
    }
  }
  if (!updated) {
    kept.push([targetKey, payload, nowIso]);
  }
  var allRows = [header].concat(kept);
  sheet.clearContents();
  var col1 = sheet.getRange(1, 1, allRows.length, 1);
  if (col1.setNumberFormat) col1.setNumberFormat('@');
  sheet.getRange(1, 1, allRows.length, header.length).setValues(allRows);
}

function writeRawTab(ss, name, headers, rows, textCols) {
  var sh = getOrCreateSheet(ss, name, headers);
  var cleanRows = (rows || []).map(function (row) { return normalizeRowWidth(row, headers.length); });
  var allRows = [headers].concat(cleanRows);
  sh.clearContents();
  var cols = textCols || [1];
  for (var i = 0; i < cols.length; i++) {
    var colRange = sh.getRange(1, cols[i], allRows.length, 1);
    if (colRange.setNumberFormat) colRange.setNumberFormat('@');
  }
  sh.getRange(1, 1, allRows.length, headers.length).setValues(allRows);
}

// Menimpa baris milik schoolKey pada posisi semula (jika edit), atau menambahkan di baris baru di bawah (jika sekolah baru)
function writeSchoolTab(ss, name, schoolKey, headers, newRows, migrateLegacyRow) {
  var sh = getOrCreateSheet(ss, name, headers);
  var rawValues = sh.getDataRange().getValues();
  var hasSchoolCol = rawValues.length > 0 && cleanText(rawValues[0][0]) === 'ID_Sekolah';
  var normalizedNew = (newRows || []).map(function (row) {
    var r = normalizeRowWidth(row, headers.length);
    r[0] = schoolKey;
    return r;
  });

  var out = [];
  var inserted = false;
  for (var i = 1; i < rawValues.length; i++) {
    if (isBlankRow(rawValues[i])) continue;
    var row = hasSchoolCol
      ? normalizeRowWidth(rawValues[i], headers.length)
      : normalizeRowWidth(migrateLegacyRow ? migrateLegacyRow(rawValues[i]) : rawValues[i], headers.length);
    var rowSchoolKey = normalizeSchoolKey(row[0]);
    if (rowSchoolKey === schoolKey) {
      if (!inserted) {
        for (var j = 0; j < normalizedNew.length; j++) out.push(normalizedNew[j]);
        inserted = true;
      }
    } else {
      row[0] = rowSchoolKey;
      out.push(row);
    }
  }
  if (!inserted) {
    for (var k = 0; k < normalizedNew.length; k++) out.push(normalizedNew[k]);
  }
  writeRawTab(ss, name, headers, out, [1, 2]);
}

// Menimpa baris milik (schoolKey + periode) pada posisi semula (jika edit), atau menambahkan di baris baru di bawah (jika sekolah/periode baru)
function writeSchoolPeriodTab(ss, name, schoolKey, periode, headers, newRows, legacyMeta) {
  var sh = getOrCreateSheet(ss, name, headers);
  var tz = ss.getSpreadsheetTimeZone ? ss.getSpreadsheetTimeZone() : 'GMT+7';
  var targetPeriode = normalizePeriodeKey(periode, tz);
  var rawValues = sh.getDataRange().getValues();
  var hasSchoolCol = rawValues.length > 0 && cleanText(rawValues[0][0]) === 'ID_Sekolah';

  var normalizedNew = (newRows || []).map(function (row) {
    var r = normalizeRowWidth(row, headers.length);
    r[0] = schoolKey;
    r[2] = targetPeriode;
    return r;
  });

  var out = [];
  var inserted = false;
  for (var i = 1; i < rawValues.length; i++) {
    if (isBlankRow(rawValues[i])) continue;
    var row;
    if (hasSchoolCol) {
      row = normalizeRowWidth(rawValues[i], headers.length);
      row[0] = normalizeSchoolKey(row[0]);
      row[2] = normalizePeriodeKey(row[2], tz);
    } else {
      var legPeriode = normalizePeriodeKey(rawValues[i][0], tz);
      var rest = rawValues[i].slice(1);
      row = normalizeRowWidth([legacyMeta.schoolKey, legacyMeta.schoolName, legPeriode].concat(rest), headers.length);
    }

    if (row[0] === schoolKey && row[2] === targetPeriode) {
      if (!inserted) {
        for (var j = 0; j < normalizedNew.length; j++) out.push(normalizedNew[j]);
        inserted = true;
      }
    } else {
      out.push(row);
    }
  }
  if (!inserted) {
    for (var k = 0; k < normalizedNew.length; k++) out.push(normalizedNew[k]);
  }
  writeRawTab(ss, name, headers, out, [1, 3]);
}`;
}

export const APPS_SCRIPT_TEMPLATE = buildAppsScriptTemplate();
