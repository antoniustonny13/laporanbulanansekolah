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
