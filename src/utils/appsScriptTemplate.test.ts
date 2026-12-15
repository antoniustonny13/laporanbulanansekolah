import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  buildAppsScriptTemplate,
  extractSpreadsheetIdFromUrl,
} from './appsScriptTemplate';

function createMockAppsScriptEnv() {
  const sheets = new Map<string, any[][]>();
  const colFormats = new Map<string, Map<number, string>>();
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
      setNumberFormat: (fmt: string) => {
        if (!colFormats.has(name)) colFormats.set(name, new Map());
        const map = colFormats.get(name)!;
        for (let c = 0; c < numCols; c += 1) {
          map.set(col + c, fmt);
        }
      },
      setValues: (values: any[][]) => {
        const data = sheets.get(name) || [];
        const fmtMap = colFormats.get(name);
        for (let r = 0; r < numRows; r += 1) {
          const rowIdx = row - 1 + r;
          if (!data[rowIdx]) data[rowIdx] = [];
          for (let c = 0; c < numCols; c += 1) {
            const absRow = row + r;
            const absCol = col + c;
            let cell = values[r][c];
            // Simulate Google Sheets auto-parsing YYYY-MM into Date unless cell column is formatted '@'
            if (
              absRow >= 2 &&
              fmtMap?.get(absCol) !== '@' &&
              typeof cell === 'string' &&
              /^\d{4}-\d{2}$/.test(cell)
            ) {
              const [yy, mm] = cell.split('-').map(Number);
              cell = new Date(yy, mm - 1, 1);
            }
            data[rowIdx][absCol - 1] = cell;
          }
        }
        sheets.set(name, data);
      },
    }),
  });

  const mockSs = {
    getName: () => 'Database SIMLAPOR Test',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/TEST_ID/edit',
    getSpreadsheetTimeZone: () => 'Asia/Jayapura',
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
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {},
        releaseLock: () => {},
      }),
    },
    Utilities: {
      formatDate: (date: Date, _tz: string, fmt: string) => {
        const y = date.getFullYear();
        const m = date.getMonth() + 1;
        const d = date.getDate();
        if (fmt === 'yyyy-MM') {
          return `${y}-${m < 10 ? '0' + m : m}`;
        }
        if (fmt === 'yyyy-MM-dd') {
          return `${y}-${m < 10 ? '0' + m : m}-${d < 10 ? '0' + d : d}`;
        }
        return date.toISOString();
      },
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
  return { sandbox, sheets, colFormats, logs };
}

function makeSchoolPayload(opts: {
  schoolId: string;
  npsn: string;
  namaSekolah: string;
  periode: string;
  awalL: number;
  guruNama: string;
  operatorUsername: string;
}) {
  return {
    action: 'push',
    periode: opts.periode,
    schoolId: opts.schoolId,
    report: {
      periode: opts.periode,
      schoolId: opts.schoolId,
      identitas: {
        schoolId: opts.schoolId,
        jenjang: 'SD',
        npsn: opts.npsn,
        namaSekolah: opts.namaSekolah,
        logoPemdaUrl: 'https://example.com/pemda.png',
        logoUrl: 'https://example.com/sekolah.png',
      },
      siswaTingkat: [
        {
          kelas: 'Kelas I',
          jumlahRombel: 2,
          awalL: opts.awalL,
          awalP: 15,
          masukL: 0,
          masukP: 0,
          keluarL: 0,
          keluarP: 0,
        },
      ],
      siswaAgama: [],
      siswaOap: [],
      siswaDoMengulang: [],
      guru: [
        {
          nama: opts.guruNama,
          tempatLahir: 'Nabire',
          tanggalLahir: '1990-01-01',
          nip: '199001012015031001',
          jk: 'L',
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
          sertifikasi: 'Belum',
          bidangSertifikasi: '',
          ijazahTerakhir: 'S1',
          prodi: 'PGSD',
          tmtTugasSekolah: '',
        },
      ],
      tendik: [],
      saprasRuangan: [],
      saprasSarana: [],
      suratPengantar: { nomorSurat: `421/${opts.npsn}/2026`, perihal: 'Laporan' },
    },
    operators: [
      {
        username: opts.operatorUsername,
        nama: `Operator ${opts.namaSekolah}`,
        email: `${opts.operatorUsername}@sd.id`,
        peran: 'operator_sekolah',
        npsn: opts.npsn,
        jabatan: 'Operator',
        aktif: true,
      },
    ],
    logEntry: {
      timestamp: '2026-12-15T00:00:00Z',
      periode: opts.periode,
      aksi: 'KIRIM',
      operatorEmail: opts.operatorUsername,
      operatorPeran: 'operator_sekolah',
      ringkasan: 'OK',
    },
  };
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

  const setupResult = sandbox.setupSheets();
  assert.equal(setupResult, 'OK: Database SIMLAPOR Test');
  assert.equal(sheets.size, 13);

  assert.doesNotThrow(() => {
    const res = sandbox.getOrCreateSheet();
    assert.equal(res, null);
  });

  const getRes = JSON.parse(sandbox.doGet().text);
  assert.equal(getRes.ok, true);
  assert.equal(getRes.spreadsheetTitle, 'Database SIMLAPOR Test');

  const postRes = JSON.parse(sandbox.doPost().text);
  assert.equal(postRes.ok, false);
});

test('Apps Script template uses var for top-level globals so duplicate paste or multi-file projects do not throw SyntaxError', () => {
  const { sandbox } = createMockAppsScriptEnv();
  const script = buildAppsScriptTemplate('https://docs.google.com/spreadsheets/d/1MySheetId/edit');
  assert.doesNotThrow(() => {
    vm.runInContext(`${script}\n\n${script}`, sandbox);
  });
  assert.equal(sandbox.setupSheets(), 'OK: Database SIMLAPOR Test');
});

test('Multi-school doPost appends new schools below existing schools, while editing a school overwrites ONLY that school in place', () => {
  const { sandbox, sheets, colFormats } = createMockAppsScriptEnv();
  vm.runInContext(buildAppsScriptTemplate('https://docs.google.com/spreadsheets/d/1MySheetId/edit'), sandbox);

  // 1. School A pushes initial data for 2026-12
  const postA1 = JSON.parse(
    sandbox.doPost({
      postData: {
        contents: JSON.stringify(
          makeSchoolPayload({
            schoolId: 'sch-60301780',
            npsn: '60301780',
            namaSekolah: 'SD Negeri 03 Nabire',
            periode: '2026-12',
            awalL: 20,
            guruNama: 'Guru A Awal',
            operatorUsername: '60301780',
          })
        ),
      },
    }).text
  );
  assert.equal(postA1.ok, true);
  assert.equal(sheets.get('Identitas_Sekolah')?.length, 2);
  assert.equal(sheets.get('Siswa_Tingkat')?.length, 2);
  assert.equal(sheets.get('Data_Guru')?.length, 2);
  assert.equal(colFormats.get('Siswa_Tingkat')?.get(3), '@');

  // 2. School B pushes data for SAME periode 2026-12 -> MUST append on row 3 below School A, NOT overwrite School A!
  sandbox.doPost({
    postData: {
      contents: JSON.stringify(
        makeSchoolPayload({
          schoolId: 'sch-60301999',
          npsn: '60301999',
          namaSekolah: 'SD Inpres 05 Jayapura',
          periode: '2026-12',
          awalL: 14,
          guruNama: 'Guru B Awal',
          operatorUsername: '60301999',
        })
      ),
    },
  });

  // Both schools coexist cleanly in EVERY tab
  assert.equal(sheets.get('Identitas_Sekolah')?.length, 3);
  assert.equal(sheets.get('Identitas_Sekolah')?.[1]?.[0], 'sch-60301780');
  assert.equal(sheets.get('Identitas_Sekolah')?.[2]?.[0], 'sch-60301999');

  assert.equal(sheets.get('Siswa_Tingkat')?.length, 3);
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[0], 'sch-60301780');
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[5], 20);
  assert.equal(sheets.get('Siswa_Tingkat')?.[2]?.[0], 'sch-60301999');
  assert.equal(sheets.get('Siswa_Tingkat')?.[2]?.[5], 14);

  assert.equal(sheets.get('Data_Guru')?.length, 3);
  assert.equal(sheets.get('Data_Guru')?.[1]?.[3], 'Guru A Awal');
  assert.equal(sheets.get('Data_Guru')?.[2]?.[3], 'Guru B Awal');

  assert.equal(sheets.get('Pengguna_Operator')?.length, 3);
  assert.equal(sheets.get('Surat_Pengantar')?.length, 3);

  // 3. School A edits & re-sends 2026-12 -> MUST overwrite ONLY School A in place (row 2), keeping School B untouched on row 3!
  sandbox.doPost({
    postData: {
      contents: JSON.stringify(
        makeSchoolPayload({
          schoolId: 'sch-60301780',
          npsn: '60301780',
          namaSekolah: 'SD Negeri 03 Nabire',
          periode: '2026-12',
          awalL: 27,
          guruNama: 'Guru A Revisi',
          operatorUsername: '60301780',
        })
      ),
    },
  });

  assert.equal(sheets.get('Identitas_Sekolah')?.length, 3);
  assert.equal(sheets.get('Siswa_Tingkat')?.length, 3);
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[0], 'sch-60301780');
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[5], 27); // overwritten in place!
  assert.equal(sheets.get('Siswa_Tingkat')?.[2]?.[0], 'sch-60301999');
  assert.equal(sheets.get('Siswa_Tingkat')?.[2]?.[5], 14); // School B untouched!

  assert.equal(sheets.get('Data_Guru')?.length, 3);
  assert.equal(sheets.get('Data_Guru')?.[1]?.[3], 'Guru A Revisi');
  assert.equal(sheets.get('Data_Guru')?.[2]?.[3], 'Guru B Awal');

  // 4. doGet (Tarik Data) returns each school's own data strictly isolated!
  const pullA = JSON.parse(
    sandbox.doGet({ parameter: { periode: '2026-12', schoolId: 'sch-60301780' } }).text
  );
  const pullB = JSON.parse(
    sandbox.doGet({ parameter: { periode: '2026-12', schoolId: 'sch-60301999' } }).text
  );
  assert.equal(pullA.identitas.namaSekolah, 'SD Negeri 03 Nabire');
  assert.equal(pullA.report.siswaTingkat[0].awalL, 27);
  assert.equal(pullB.identitas.namaSekolah, 'SD Inpres 05 Jayapura');
  assert.equal(pullB.report.siswaTingkat[0].awalL, 14);
});

test('Apps Script migrates legacy single-school sheets cleanly when a second school pushes (preserving School A and appending School B below)', () => {
  const { sandbox, sheets } = createMockAppsScriptEnv();
  vm.runInContext(buildAppsScriptTemplate('https://docs.google.com/spreadsheets/d/1MySheetId/edit'), sandbox);

  // Pre-seed legacy sheets (without ID_Sekolah column & with Date-converted Periode + blank row)
  sheets.set('Identitas_Sekolah', [
    ['NPSN', 'Nama_Sekolah', 'Jalan', 'Desa_Kelurahan', 'Kecamatan', 'Kabupaten_Kota', 'Provinsi', 'Kode_Pos', 'Status'],
    ['60301780', 'SD Negeri 03 Nabire', 'Jl. Merdeka', '', '', 'Nabire', 'Papua Tengah', '', 'Negeri'],
  ]);
  sheets.set('Siswa_Tingkat', [
    ['Periode', 'Kelas', 'Rombel', 'Awal_L', 'Awal_P', 'Masuk_L', 'Masuk_P', 'Keluar_L', 'Keluar_P'],
    [new Date(2026, 11, 1), 'Kelas I', 2, 18, 16, 0, 0, 0, 0],
    ['', '', '', '', '', '', '', '', ''],
  ]);

  // School B pushes to this legacy spreadsheet
  sandbox.doPost({
    postData: {
      contents: JSON.stringify(
        makeSchoolPayload({
          schoolId: 'sch-60301999',
          npsn: '60301999',
          namaSekolah: 'SD Inpres 05 Jayapura',
          periode: '2026-12',
          awalL: 12,
          guruNama: 'Guru B',
          operatorUsername: '60301999',
        })
      ),
    },
  });

  // School A legacy data is migrated & preserved on row 2; School B appended cleanly on row 3; blank row purged!
  assert.equal(sheets.get('Identitas_Sekolah')?.length, 3);
  assert.equal(sheets.get('Identitas_Sekolah')?.[1]?.[0], 'sch-60301780');
  assert.equal(sheets.get('Identitas_Sekolah')?.[1]?.[2], 'SD Negeri 03 Nabire');
  assert.equal(sheets.get('Identitas_Sekolah')?.[2]?.[0], 'sch-60301999');
  assert.equal(sheets.get('Identitas_Sekolah')?.[2]?.[2], 'SD Inpres 05 Jayapura');

  assert.equal(sheets.get('Siswa_Tingkat')?.length, 3);
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[0], 'sch-60301780');
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[2], '2026-12');
  assert.equal(sheets.get('Siswa_Tingkat')?.[1]?.[5], 18);
  assert.equal(sheets.get('Siswa_Tingkat')?.[2]?.[0], 'sch-60301999');
  assert.equal(sheets.get('Siswa_Tingkat')?.[2]?.[5], 12);
});

test('doGet pulls edits made directly in visible Google Sheet tabs (even when _SIMLAPOR_JSON has stale data) and preserves blank cells as null', () => {
  const { sandbox, sheets } = createMockAppsScriptEnv();
  vm.runInContext(buildAppsScriptTemplate('https://docs.google.com/spreadsheets/d/1MySheetId/edit'), sandbox);

  // Push initial data
  sandbox.doPost({
    postData: {
      contents: JSON.stringify(
        makeSchoolPayload({
          schoolId: 'sch-60301780',
          npsn: '60301780',
          namaSekolah: 'SD Negeri 03 Nabire',
          periode: '2026-12',
          awalL: 20,
          guruNama: 'Guru Lama',
          operatorUsername: '60301780',
        })
      ),
    },
  });

  // Simulate user directly editing Google Sheet tabs WITHOUT touching _SIMLAPOR_JSON:
  // 1. Update Kepala Sekolah in Identitas_Sekolah
  const idRows = sheets.get('Identitas_Sekolah')!;
  idRows[1][18] = 'Drs. Kepala Baru';
  idRows[1][19] = '197001011995031001';
  // 2. Edit Awal_L from 20 -> 33 and clear Masuk_L to blank '' in Siswa_Tingkat
  const siswaRows = sheets.get('Siswa_Tingkat')!;
  siswaRows[1][5] = 33;
  siswaRows[1][7] = '';
  // 3. Edit Guru name in Data_Guru and add a second teacher directly in Sheets
  const guruRows = sheets.get('Data_Guru')!;
  guruRows[1][3] = 'Guru Edit di Sheet';
  guruRows.push([
    'sch-60301780', 'SD Negeri 03 Nabire', '2026-12', 'Guru Tambahan Sheet',
    'Jayapura', new Date(1988, 4, 15), '198805152014022001', 'P', '', '', '', '', '', '', '', '', '', '', 'Sudah', 'PGSD', 'S1', 'PGSD', ''
  ]);

  const pulled = JSON.parse(
    sandbox.doGet({ parameter: { periode: '2026-12', schoolId: 'sch-60301780' } }).text
  );

  assert.equal(pulled.ok, true);
  assert.equal(pulled.found, true);
  assert.equal(pulled.identitas.namaKepalaSekolah, 'Drs. Kepala Baru');
  assert.equal(pulled.identitas.nipKepalaSekolah, '197001011995031001');
  assert.equal(pulled.report.siswaTingkat[0].awalL, 33);
  assert.equal(pulled.report.siswaTingkat[0].masukL, null);
  assert.equal(pulled.report.guru.length, 2);
  assert.equal(pulled.report.guru[0].nama, 'Guru Edit di Sheet');
  assert.equal(pulled.report.guru[1].nama, 'Guru Tambahan Sheet');
  assert.equal(pulled.report.guru[1].jk, 'P');
  assert.equal(pulled.report.guru[1].tanggalLahir, '1988-05-15');
  assert.equal(pulled.report.guru[1].sertifikasi, 'Sudah');
});

test('doGet reconstructs full school data directly from visible tabs even when _SIMLAPOR_JSON is deleted and matches by NPSN fallback', () => {
  const { sandbox, sheets } = createMockAppsScriptEnv();
  vm.runInContext(buildAppsScriptTemplate(), sandbox);
  sandbox.setupSheets();

  // Delete _SIMLAPOR_JSON completely and populate only visible tabs
  sheets.delete('_SIMLAPOR_JSON');
  sheets.set('Identitas_Sekolah', [
    ['ID_Sekolah','NPSN','Nama_Sekolah','Jenjang','Jalan','Desa_Kelurahan','Kecamatan','Kabupaten_Kota','Provinsi','Kode_Pos','Status','Nama_Yayasan','Akreditasi','Ijin_Operasional','Ijin_Pendirian','Luas_Tanah','No_Sertifikat','Kepemilikan','Nama_Kepala_Sekolah','NIP_Kepala_Sekolah','Nama_Operator','NIP_Operator','Logo_Pemda_URL','Logo_URL'],
    ['sch-manual-1','60308888','SMP Negeri 2 Nabire','SMP','Jl. Sudirman','','Nabire','Kab. Nabire','Papua Tengah','98811','Negeri','','A','','','','','','Ibu Kepsek','197502022000032001','Pak Ops','198501012010011002','',''],
  ]);
  sheets.set('Sapras_Ruangan', [
    ['ID_Sekolah','Nama_Sekolah','Periode','Nama_Ruangan','Panjang','Lebar','Luas','Kondisi','Persentase_Kerusakan'],
    ['sch-manual-1','SMP Negeri 2 Nabire','2026-12','Ruang Kelas VII-A',8,7,'','Baik',''],
  ]);

  // Pull using a DIFFERENT local schoolId slug, relying on NPSN fallback!
  const pulled = JSON.parse(
    sandbox.doGet({
      parameter: { periode: '2026-12', schoolId: 'sch-60308888', npsn: '60308888' },
    }).text
  );

  assert.equal(pulled.ok, true);
  assert.equal(pulled.found, true);
  assert.equal(pulled.identitas.namaSekolah, 'SMP Negeri 2 Nabire');
  assert.equal(pulled.identitas.jenjang, 'SMP');
  assert.equal(pulled.report.saprasRuangan.length, 1);
  assert.equal(pulled.report.saprasRuangan[0].luas, 56);
  assert.equal(pulled.report.saprasRuangan[0].persentaseKerusakan, null);
});

test('doGet supports mode=all for Admin Dinas to pull all schools at once and returns found=false for missing school', () => {
  const { sandbox } = createMockAppsScriptEnv();
  vm.runInContext(buildAppsScriptTemplate(), sandbox);

  sandbox.doPost({
    postData: {
      contents: JSON.stringify(
        makeSchoolPayload({
          schoolId: 'sch-60301780',
          npsn: '60301780',
          namaSekolah: 'SD Negeri 03 Nabire',
          periode: '2026-12',
          awalL: 21,
          guruNama: 'Guru A',
          operatorUsername: '60301780',
        })
      ),
    },
  });
  sandbox.doPost({
    postData: {
      contents: JSON.stringify(
        makeSchoolPayload({
          schoolId: 'sch-60301999',
          npsn: '60301999',
          namaSekolah: 'SD Inpres 05 Jayapura',
          periode: '2026-12',
          awalL: 16,
          guruNama: 'Guru B',
          operatorUsername: '60301999',
        })
      ),
    },
  });

  const allRes = JSON.parse(
    sandbox.doGet({ parameter: { mode: 'all', schoolId: 'ALL', periode: '2026-12' } }).text
  );
  assert.equal(allRes.ok, true);
  assert.equal(allRes.mode, 'all');
  assert.equal(allRes.found, true);
  assert.equal(allRes.schools.length, 2);
  const names = allRes.schools.map((s: any) => s.identitas.namaSekolah).sort();
  assert.deepEqual(names, ['SD Inpres 05 Jayapura', 'SD Negeri 03 Nabire']);

  const missingRes = JSON.parse(
    sandbox.doGet({ parameter: { schoolId: 'sch-nonexistent', npsn: '99999999', periode: '2026-12' } }).text
  );
  assert.equal(missingRes.ok, true);
  assert.equal(missingRes.found, false);
  assert.equal(missingRes.identitas, null);
  assert.equal(missingRes.report, null);
  assert.deepEqual(missingRes.operators, []);
});

test('doPost action=sync_operators stores salted passwordHash in _SIMLAPOR_JSON and doGet returns operators without exposing raw hash in visible tab', () => {
  const { sandbox, sheets } = createMockAppsScriptEnv();
  vm.runInContext(buildAppsScriptTemplate(), sandbox);

  const hashA = 'a'.repeat(128);
  const saltA = 's'.repeat(32);

  const syncRes = JSON.parse(
    sandbox.doPost({
      postData: {
        contents: JSON.stringify({
          action: 'sync_operators',
          schools: [
            {
              schoolId: 'sch-60301780',
              schoolName: 'SD Negeri 03 Nabire',
              operators: [
                {
                  id: 'op-1',
                  username: '60301780',
                  nama: 'Operator SDN 03',
                  email: '60301780@satdik.sch.id',
                  peran: 'operator_sekolah',
                  schoolId: 'sch-60301780',
                  jenjang: 'SD',
                  npsn: '60301780',
                  namaSekolah: 'SD Negeri 03 Nabire',
                  jabatan: 'Operator Sekolah',
                  aktif: true,
                  passwordHash: hashA,
                  passwordSalt: saltA,
                },
              ],
            },
          ],
        }),
      },
    }).text
  );

  assert.equal(syncRes.ok, true);
  assert.equal(syncRes.syncedSchools, 1);
  assert.equal(syncRes.syncedOperators, 1);

  // Visible Pengguna_Operator tab shows Status_Sandi label, never the raw hash or plaintext
  const opSheetRows = sheets.get('Pengguna_Operator') || [];
  assert.equal(opSheetRows.length, 2);
  assert.equal(opSheetRows[0][9], 'Status_Sandi');
  assert.equal(opSheetRows[1][9], 'Tersimpan (Terenkripsi)');
  assert.equal(opSheetRows[1].join(',').includes(hashA), false);

  // doGet returns the operator including passwordHash & passwordSalt for server-side verification
  const pulled = JSON.parse(
    sandbox.doGet({
      parameter: { schoolId: 'sch-60301780', npsn: '60301780', periode: '2026-12' },
    }).text
  );
  assert.equal(pulled.ok, true);
  assert.equal(pulled.found, true);
  assert.equal(pulled.operators.length, 1);
  assert.equal(pulled.operators[0].username, '60301780');
  assert.equal(pulled.operators[0].passwordHash, hashA);
  assert.equal(pulled.operators[0].passwordSalt, saltA);
});


