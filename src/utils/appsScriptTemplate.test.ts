import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  buildAppsScriptTemplate,
  extractSpreadsheetIdFromUrl,
} from './appsScriptTemplate';

function createMockAppsScriptEnv() {
  const sheets = new Map<string, any[][]>();
  const logs: string[] = [];

  const makeSheet = (name: string) => ({
    getName: () => name,
    appendRow: (row: any[]) => {
      const data = sheets.get(name) || [];
      data.push([...row]);
      sheets.set(name, data);
    },
    clearContents: () => {
      sheets.set(name, []);
    },
    getDataRange: () => ({
      getValues: () => (sheets.get(name) || []).map((r) => [...r]),
    }),
    getRange: (row: number, col: number, numRows: number, numCols: number) => ({
      setValues: (values: any[][]) => {
        const data = sheets.get(name) || [];
        for (let r = 0; r < numRows; r += 1) {
          const rowIdx = row - 1 + r;
          if (!data[rowIdx]) data[rowIdx] = [];
          for (let c = 0; c < numCols; c += 1) {
            data[rowIdx][col - 1 + c] = values[r][c];
          }
        }
        sheets.set(name, data);
      },
    }),
  });

  const mockSs = {
    getName: () => 'Database SIMLAPOR Test',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/TEST_ID/edit',
    getSheetByName: (name: string) => (sheets.has(name) ? makeSheet(name) : null),
    insertSheet: (name: string) => {
      sheets.set(name, []);
      return makeSheet(name);
    },
  };

  const sandbox: Record<string, any> = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => mockSs,
      openById: (_id: string) => mockSs,
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text: string) => ({
        text,
        mimeType: '',
        setMimeType(m: string) {
          this.mimeType = m;
          return this;
        },
      }),
    },
    Logger: {
      log: (msg: string) => logs.push(String(msg)),
    },
  };

  vm.createContext(sandbox);
  return { sandbox, sheets, logs };
}

test('extractSpreadsheetIdFromUrl extracts ID from standard Google Sheets URLs', () => {
  assert.equal(
    extractSpreadsheetIdFromUrl('https://docs.google.com/spreadsheets/d/1AbC_xYz-123456/edit#gid=0'),
    '1AbC_xYz-123456'
  );
  assert.equal(extractSpreadsheetIdFromUrl(''), '');
  assert.equal(extractSpreadsheetIdFromUrl('https://example.com/foo'), '');
});

test('Apps Script template executes safely when run directly without arguments', () => {
  const { sandbox, sheets } = createMockAppsScriptEnv();
  vm.runInContext(buildAppsScriptTemplate(), sandbox);

  // 1. Default first function setupSheets() initializes all 13 sheets (12 tabs + store)
  const setupResult = sandbox.setupSheets();
  assert.equal(setupResult, 'OK: Database SIMLAPOR Test');
  assert.equal(sheets.size, 13);

  // 2. Directly invoking getOrCreateSheet() with no args does NOT throw TypeError
  assert.doesNotThrow(() => {
    const res = sandbox.getOrCreateSheet();
    assert.equal(res, null);
  });

  // 3. Directly invoking doGet() and doPost() with no args does NOT throw TypeError
  const getRes = JSON.parse(sandbox.doGet().text);
  assert.equal(getRes.ok, true);
  assert.equal(getRes.spreadsheetTitle, 'Database SIMLAPOR Test');

  const postRes = JSON.parse(sandbox.doPost().text);
  assert.equal(postRes.ok, false);
});

test('Apps Script doPost writes report data and doGet reads it back accurately', () => {
  const { sandbox, sheets } = createMockAppsScriptEnv();
  vm.runInContext(buildAppsScriptTemplate('https://docs.google.com/spreadsheets/d/1MySheetId/edit'), sandbox);

  const payload = {
    periode: '2026-12',
    report: {
      periode: '2026-12',
      identitas: { npsn: '60301234', namaSekolah: 'SDN 01 Abepura' },
      siswaTingkat: [{ kelas: 'Kelas I', jumlahRombel: 2, awalL: 15, awalP: 15, masukL: 1, masukP: 0, keluarL: 0, keluarP: 0 }],
      siswaAgama: [],
      siswaOap: [],
      siswaDoMengulang: [],
      guru: [],
      tendik: [],
      saprasRuangan: [],
      saprasSarana: [],
      suratPengantar: { nomorSurat: '421/01/2026', perihal: 'Laporan' },
    },
    operators: [{ username: 'admin', nama: 'Admin', email: 'a@b.id', peran: 'admin_dinas', npsn: '60301234', jabatan: 'Admin', aktif: true }],
    logEntry: { timestamp: '2026-12-14T10:00:00Z', periode: '2026-12', aksi: 'KIRIM', operatorEmail: 'admin', operatorPeran: 'admin_dinas', ringkasan: 'OK' },
  };

  const postOut = JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(payload) } }).text);
  assert.equal(postOut.ok, true);
  assert.equal(sheets.get('Identitas_Sekolah')?.length, 2);
  assert.equal(sheets.get('Siswa_Tingkat')?.length, 2);
  assert.equal(sheets.get('Surat_Pengantar')?.length, 2);

  const getOut = JSON.parse(sandbox.doGet({ parameter: { periode: '2026-12' } }).text);
  assert.equal(getOut.ok, true);
  assert.equal(getOut.identitas.namaSekolah, 'SDN 01 Abepura');
  assert.equal(getOut.report.siswaTingkat.length, 1);
});

test('Apps Script template uses var for top-level globals so duplicate paste or multi-file projects do not throw SyntaxError', () => {
  const { sandbox } = createMockAppsScriptEnv();
  const script = buildAppsScriptTemplate('https://docs.google.com/spreadsheets/d/1MySheetId/edit');
  assert.doesNotThrow(() => {
    vm.runInContext(`${script}\n\n${script}`, sandbox);
  });
  assert.equal(sandbox.setupSheets(), 'OK: Database SIMLAPOR Test');
});

test('Apps Script repeated doPost overwrites initial period rows even if existing rows have Google Sheets Date values or blank rows', () => {
  const { sandbox, sheets } = createMockAppsScriptEnv();
  const colFormats = new Map<string, string>();

  // Enhance mock sheet with setNumberFormat & simulate Google Sheets Date auto-conversion when format is not '@'
  const origInsert = sandbox.SpreadsheetApp.getActiveSpreadsheet().insertSheet;
  const ss = sandbox.SpreadsheetApp.getActiveSpreadsheet();
  ss.getSpreadsheetTimeZone = () => 'Asia/Jayapura';
  sandbox.Utilities = {
    formatDate: (date: Date, _tz: string, fmt: string) => {
      if (fmt === 'yyyy-MM') {
        const y = date.getFullYear();
        const m = date.getMonth() + 1;
        return `${y}-${m < 10 ? '0' + m : m}`;
      }
      return date.toISOString();
    },
  };

  const wrapSheet = (name: string, base: any) => ({
    ...base,
    getRange: (row: number, col: number, numRows: number, numCols: number) => {
      const range = base.getRange(row, col, numRows, numCols);
      return {
        ...range,
        setNumberFormat: (fmt: string) => {
          if (col === 1) colFormats.set(name, fmt);
        },
        setValues: (values: any[][]) => {
          const isPlainTextCol1 = colFormats.get(name) === '@';
          const transformed = values.map((r, rIdx) =>
            r.map((cell, cIdx) => {
              const absRow = row + rIdx;
              const absCol = col + cIdx;
              if (
                absRow >= 2 &&
                absCol === 1 &&
                !isPlainTextCol1 &&
                typeof cell === 'string' &&
                /^\d{4}-\d{2}$/.test(cell)
              ) {
                const [yy, mm] = cell.split('-').map(Number);
                return new Date(yy, mm - 1, 1);
              }
              return cell;
            })
          );
          range.setValues(transformed);
        },
      };
    },
  });

  const origGetByName = ss.getSheetByName;
  ss.getSheetByName = (name: string) => {
    const sh = origGetByName(name);
    return sh ? wrapSheet(name, sh) : null;
  };
  ss.insertSheet = (name: string) => wrapSheet(name, origInsert(name));

  vm.runInContext(buildAppsScriptTemplate('https://docs.google.com/spreadsheets/d/1MySheetId/edit'), sandbox);

  // Pre-seed Siswa_Tingkat & Data_Guru with legacy Google-Sheets-corrupted Date cells + blank rows + duplicates
  sheets.set('Siswa_Tingkat', [
    ['Periode', 'Kelas', 'Rombel', 'Awal_L', 'Awal_P', 'Masuk_L', 'Masuk_P', 'Keluar_L', 'Keluar_P'],
    [new Date(2026, 11, 1), 'Kelas I', 2, 10, 10, 0, 0, 0, 0],
    ['', '', '', '', '', '', '', '', ''],
    [new Date(2026, 11, 1), 'Kelas I', 2, 12, 12, 0, 0, 0, 0],
  ]);

  const makePayload = (periode: string, awalL: number, guruNama: string) => ({
    periode,
    report: {
      periode,
      identitas: {
        npsn: '60301780',
        namaSekolah: 'SD Negeri 03 Nabire',
        logoPemdaUrl: 'https://example.com/pemda.png',
        logoUrl: 'https://example.com/sekolah.png',
      },
      siswaTingkat: [{ kelas: 'Kelas I', jumlahRombel: 2, awalL, awalP: 15, masukL: 0, masukP: 0, keluarL: 0, keluarP: 0 }],
      siswaAgama: [],
      siswaOap: [],
      siswaDoMengulang: [],
      guru: [{ nama: guruNama, tempatLahir: 'Nabire', tanggalLahir: '1990-01-01', nip: '199001012015031001', jk: 'L', nik: '', nuptk: '', karpeg: '', pangkat: '', golongan: '', skCpns: '', tmtCpns: '', skPns: '', skPppk: '', tmtPnsPppk: '', sertifikasi: 'Belum', bidangSertifikasi: '', ijazahTerakhir: 'S1', prodi: 'PGSD', tmtTugasSekolah: '' }],
      tendik: [],
      saprasRuangan: [],
      saprasSarana: [],
      suratPengantar: { nomorSurat: '421/01/2026', perihal: 'Laporan' },
    },
    operators: [{ username: '60301780', nama: 'Operator', email: 'op@sd.id', peran: 'operator_sekolah', npsn: '60301780', jabatan: 'Operator', aktif: true }],
    logEntry: { timestamp: '2026-12-15T00:00:00Z', periode, aksi: 'KIRIM', operatorEmail: 'op', operatorPeran: 'operator_sekolah', ringkasan: 'OK' },
  });

  // Push #1 for 2026-12: must wipe legacy Date duplicates + blank rows and write cleanly starting at row 2
  sandbox.doPost({ postData: { contents: JSON.stringify(makePayload('2026-12', 20, 'Guru Awal')) } });
  assert.equal(sheets.get('Siswa_Tingkat')?.length, 2); // 1 header + 1 row
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[0], '2026-12');
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[3], 20);
  assert.equal(sheets.get('Data_Guru')?.length, 2);
  assert.equal(sheets.get('Data_Guru')?.[1]?.[1], 'Guru Awal');
  assert.equal(colFormats.get('Siswa_Tingkat'), '@');

  // Push #2 for 2026-12 (updated): must OVERWRITE row 2, NOT append row 3
  sandbox.doPost({ postData: { contents: JSON.stringify(makePayload('2026-12', 25, 'Guru Revisi')) } });
  assert.equal(sheets.get('Siswa_Tingkat')?.length, 2);
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[3], 25);
  assert.equal(sheets.get('Data_Guru')?.length, 2);
  assert.equal(sheets.get('Data_Guru')?.[1]?.[1], 'Guru Revisi');
  assert.equal(sheets.get('Identitas_Sekolah')?.length, 2);
  assert.equal(sheets.get('Surat_Pengantar')?.length, 2);
  assert.equal(sheets.get('_SIMLAPOR_JSON')?.length, 3); // header + IDENTITAS + REPORT_2026-12

  // Push #3 for 2027-01 (next month): keeps 2026-12 AND overwrites 2027-01 cleanly on re-push
  sandbox.doPost({ postData: { contents: JSON.stringify(makePayload('2027-01', 26, 'Guru Jan 1')) } });
  sandbox.doPost({ postData: { contents: JSON.stringify(makePayload('2027-01', 28, 'Guru Jan 2')) } });
  assert.equal(sheets.get('Siswa_Tingkat')?.length, 3); // header + 2026-12 + 2027-01
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[0], '2026-12');
  assert.equal(sheets.get('Siswa_Tingkat')?.[2]?.[0], '2027-01');
  assert.equal(sheets.get('Siswa_Tingkat')?.[2]?.[3], 28);
  assert.equal(sheets.get('Data_Guru')?.length, 3);
  assert.equal(sheets.get('Data_Guru')?.[2]?.[1], 'Guru Jan 2');
});
