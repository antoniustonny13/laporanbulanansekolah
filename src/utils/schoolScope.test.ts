import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type SchoolDataRecord,
  aggregateSchoolReports,
  deriveSchoolId,
  resolveAuthorizedSchoolScope,
  resolveDefaultAdminSchoolId,
  resolveOpenEntryAction,
} from './schoolScope';
import {
  canViewUserManagement,
  createEmptyIdentitas,
  createEmptyReport,
} from '../types/report';

function makeSchool(
  schoolId: string,
  jenjang: 'SD' | 'SMP' | 'SMA' | 'SMK',
  namaSekolah: string,
  npsn: string,
  periode: string,
  siswaCountL: number,
  guruNama: string
): SchoolDataRecord {
  const rep = createEmptyReport(periode, { schoolId, jenjang, namaSekolah, npsn });
  rep.siswaTingkat.push({
    id: 'st-1',
    kelas: 'Kelas I',
    jumlahRombel: 1,
    awalL: siswaCountL,
    awalP: 5,
    masukL: null,
    masukP: null,
    keluarL: null,
    keluarP: null,
  });
  rep.guru.push({
    id: 'g-1',
    nama: guruNama,
    tempatLahir: '',
    tanggalLahir: '',
    nip: '',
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
    sertifikasi: 'Sudah',
    bidangSertifikasi: 'Umum',
    ijazahTerakhir: 'S1',
    prodi: '',
    tmtTugasSekolah: '',
  });
  const { identitas: _omit, ...periodPayload } = rep;
  return {
    schoolId,
    jenjang,
    identitas: createEmptyIdentitas({ schoolId, jenjang, namaSekolah, npsn }),
    reportsByPeriode: { [periode]: periodPayload },
    syncLogs: [],
    sheetConfig: { webAppUrl: '', spreadsheetUrl: '', spreadsheetTitle: namaSekolah },
  };
}

test('canViewUserManagement allows only admin_dinas and hides it from all school roles', () => {
  assert.equal(canViewUserManagement('admin_dinas'), true);
  assert.equal(canViewUserManagement('operator_sekolah'), false);
  assert.equal(canViewUserManagement('kepala_sekolah'), false);
  assert.equal(canViewUserManagement('operator_sarpras'), false);
});

test('deriveSchoolId creates stable school ID from NPSN so operators of same school share ownership', () => {
  assert.equal(deriveSchoolId({ npsn: '20100001', namaSekolah: 'SDN 01' }), 'sch-20100001');
  assert.equal(deriveSchoolId({ schoolId: 'SCH_CUSTOM_1', npsn: '20100001' }), 'sch_custom_1');
});

test('resolveAuthorizedSchoolScope strictly isolates school-level users to their own schoolId', () => {
  const sdOperator = { peran: 'operator_sekolah' as const, schoolId: 'sch-20100001', jenjang: 'SD' as const };
  // Attempt to access another school or ALL must be ignored
  const scopeOther = resolveAuthorizedSchoolScope(sdOperator, 'sch-20200002', 'SMP');
  assert.deepEqual(scopeOther, {
    mode: 'single',
    schoolId: 'sch-20100001',
    jenjangFilter: 'SD',
  });

  const scopeAll = resolveAuthorizedSchoolScope(sdOperator, 'ALL', 'ALL');
  assert.equal(scopeAll.schoolId, 'sch-20100001');

  // Admin Dinas can view ALL filtered by Jenjang or a specific schoolId
  const admin = { peran: 'admin_dinas' as const, schoolId: '' };
  assert.deepEqual(resolveAuthorizedSchoolScope(admin, 'ALL', 'SMP'), {
    mode: 'aggregate',
    schoolId: 'ALL',
    jenjangFilter: 'SMP',
  });
  assert.deepEqual(resolveAuthorizedSchoolScope(admin, 'sch-20200002', 'SMP'), {
    mode: 'single',
    schoolId: 'sch-20200002',
    jenjangFilter: 'SMP',
  });
});

test('aggregateSchoolReports filters schools and rows accurately by Jenjang SD, SMP, SMA, SMK', () => {
  const schools: SchoolDataRecord[] = [
    makeSchool('sch-sd1', 'SD', 'SDN 01 Harapan', '20100001', '2026-12', 10, 'Guru SD'),
    makeSchool('sch-smp1', 'SMP', 'SMPN 02 Nusantara', '20200002', '2026-12', 20, 'Guru SMP'),
    makeSchool('sch-sma1', 'SMA', 'SMAN 03 Papua', '20300003', '2026-12', 30, 'Guru SMA'),
    makeSchool('sch-smk1', 'SMK', 'SMKN 04 Karya', '20400004', '2026-12', 40, 'Guru SMK'),
  ];

  const sdOnly = aggregateSchoolReports(schools, '2026-12', 'SD');
  assert.equal(sdOnly.filteredSummaries.length, 1);
  assert.equal(sdOnly.filteredSummaries[0].namaSekolah, 'SDN 01 Harapan');
  assert.equal(sdOnly.report.guru.length, 1);
  assert.equal(sdOnly.report.guru[0].nama, 'Guru SD');
  assert.equal(sdOnly.report.guru[0]._schoolName, 'SDN 01 Harapan');
  assert.equal(sdOnly.allSummaries.length, 4);

  const smkOnly = aggregateSchoolReports(schools, '2026-12', 'SMK');
  assert.equal(smkOnly.filteredSummaries.length, 1);
  assert.equal(smkOnly.report.guru[0].nama, 'Guru SMK');

  const all = aggregateSchoolReports(schools, '2026-12', 'ALL');
  assert.equal(all.filteredSummaries.length, 4);
  assert.equal(all.report.guru.length, 4);
});

test('resolveDefaultAdminSchoolId auto-selects when exactly 1 school exists and aggregates otherwise', () => {
  assert.equal(resolveDefaultAdminSchoolId([]), 'ALL');
  assert.equal(resolveDefaultAdminSchoolId([{ schoolId: 'sch-101' }]), 'sch-101');
  assert.equal(
    resolveDefaultAdminSchoolId([{ schoolId: 'sch-101' }, { schoolId: 'sch-102' }]),
    'ALL'
  );
});

test('resolveOpenEntryAction returns create for 0 schools, select for 1 school, and pick for multiple', () => {
  assert.deepEqual(resolveOpenEntryAction([]), { type: 'create' });
  assert.deepEqual(resolveOpenEntryAction([{ schoolId: 'sch-101' }]), {
    type: 'select',
    schoolId: 'sch-101',
  });
  assert.deepEqual(
    resolveOpenEntryAction([{ schoolId: 'sch-101' }, { schoolId: 'sch-102' }]),
    { type: 'pick' }
  );
});
