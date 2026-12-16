import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSheetRegisterAuth,
  findMatchingSheetOperator,
  hasStoredPasswordHash,
  mergeSheetOperatorsIntoLocal,
  normalizeUsernameInput,
  sanitizeSyncRole,
  serializeOperatorForSheet,
  type StoredOperatorLike,
} from './operatorSheetSync';

const FAKE_HASH = 'a'.repeat(128);
const FAKE_SALT = 'b'.repeat(32);

function makeOperator(overrides?: Partial<StoredOperatorLike>): StoredOperatorLike {
  return {
    id: 'op-1',
    username: '60301780',
    email: '60301780@satdik.sch.id',
    nama: 'Operator SDN 03',
    peran: 'operator_sekolah',
    schoolId: 'sch-60301780',
    jenjang: 'SD',
    npsn: '60301780',
    namaSekolah: 'SD Negeri 03 Nabire',
    jabatan: 'Operator Sekolah',
    aktif: true,
    registered: false,
    passwordHash: FAKE_HASH,
    passwordSalt: FAKE_SALT,
    ...overrides,
  };
}

test('serializeOperatorForSheet exports salted hash for school roles and blocks admin_dinas', () => {
  const schoolOp = serializeOperatorForSheet(makeOperator());
  assert.ok(schoolOp);
  assert.equal(schoolOp.username, '60301780');
  assert.equal(schoolOp.passwordHash, FAKE_HASH);
  assert.equal(schoolOp.passwordSalt, FAKE_SALT);
  assert.equal(hasStoredPasswordHash(schoolOp), true);

  const adminOp = serializeOperatorForSheet(
    makeOperator({ username: 'admin', peran: 'admin_dinas', schoolId: '' })
  );
  assert.equal(adminOp, null);
});

test('sanitizeSyncRole normalizes Indonesian role labels and blocks admin roles', () => {
  assert.equal(sanitizeSyncRole('Operator Sekolah'), 'operator_sekolah');
  assert.equal(sanitizeSyncRole('Kepala Sekolah'), 'kepala_sekolah');
  assert.equal(sanitizeSyncRole('Operator Sarpras'), 'operator_sarpras');
  assert.equal(sanitizeSyncRole('Admin Dinas / Koordinator'), null);
  assert.equal(sanitizeSyncRole('admin_dinas'), null);
  assert.equal(normalizeUsernameInput(' @60302772 '), '60302772');
});

test('findMatchingSheetOperator matches username, schoolId, bare NPSN key, @prefix, and ignores admin_dinas', () => {
  const sheetOps = [
    {
      username: 'admin',
      peran: 'admin_dinas',
      schoolId: 'sch-60301780',
      npsn: '60301780',
      passwordHash: FAKE_HASH,
      passwordSalt: FAKE_SALT,
    },
    {
      username: '60301780',
      email: 'ops@sdn03.sch.id',
      nama: 'Operator SDN 03',
      peran: 'Operator Sekolah',
      schoolId: '60301780',
      npsn: '60301780',
      aktif: true,
      passwordHash: FAKE_HASH,
      passwordSalt: FAKE_SALT,
    },
  ];

  // Never matches admin_dinas from Sheet
  assert.equal(
    findMatchingSheetOperator(sheetOps, {
      username: 'admin',
      schoolId: 'sch-60301780',
      npsn: '60301780',
    }),
    null
  );

  // Matches valid school operator with @ prefix and sch- prefix equivalence
  const found = findMatchingSheetOperator(sheetOps, {
    username: '@60301780',
    schoolId: 'SCH-60301780',
    npsn: '60301780',
  });
  assert.ok(found);
  assert.equal(found.username, '60301780');
  assert.equal(found.peran, 'operator_sekolah');
  assert.equal(found.passwordHash, FAKE_HASH);

  // Rejects mismatched schoolId
  assert.equal(
    findMatchingSheetOperator(sheetOps, {
      username: '60301780',
      schoolId: 'sch-99999999',
      npsn: '60301780',
    }),
    null
  );
});

test('evaluateSheetRegisterAuth distinguishes outdated Code.gs, unsynced operator, missing hash, and bad password', () => {
  const outdated = evaluateSheetRegisterAuth({
    sheetOperators: undefined,
    sheetOp: null,
    hasSchoolDataInSheet: true,
    verifyPasswordFn: () => false,
  });
  assert.equal(outdated.ok, false);
  if (!outdated.ok) {
    assert.equal(outdated.status, 409);
    assert.equal(outdated.code, 'outdated_script');
  }

  const unsynced = evaluateSheetRegisterAuth({
    sheetOperators: [],
    sheetOp: null,
    hasSchoolDataInSheet: true,
    verifyPasswordFn: () => false,
  });
  assert.equal(unsynced.ok, false);
  if (!unsynced.ok) {
    assert.equal(unsynced.status, 409);
    assert.equal(unsynced.code, 'operator_not_synced');
  }

  const noHashOp = findMatchingSheetOperator(
    [{ username: '60302772', peran: 'operator_sekolah', schoolId: 'sch-60302772', npsn: '60302772', aktif: true }],
    { username: '60302772', schoolId: 'sch-60302772', npsn: '60302772' }
  );
  const missingHash = evaluateSheetRegisterAuth({
    sheetOperators: [noHashOp],
    sheetOp: noHashOp,
    hasSchoolDataInSheet: true,
    verifyPasswordFn: () => false,
  });
  assert.equal(missingHash.ok, false);
  if (!missingHash.ok) {
    assert.equal(missingHash.status, 409);
    assert.equal(missingHash.code, 'missing_password_hash');
  }

  const fullOp = findMatchingSheetOperator(
    [{ username: '60302772', peran: 'operator_sekolah', schoolId: 'sch-60302772', npsn: '60302772', aktif: true, passwordHash: FAKE_HASH, passwordSalt: FAKE_SALT }],
    { username: '60302772', schoolId: 'sch-60302772', npsn: '60302772' }
  );
  const wrongPass = evaluateSheetRegisterAuth({
    sheetOperators: [fullOp],
    sheetOp: fullOp,
    hasSchoolDataInSheet: true,
    verifyPasswordFn: () => false,
  });
  assert.equal(wrongPass.ok, false);
  if (!wrongPass.ok) {
    assert.equal(wrongPass.status, 401);
    assert.equal(wrongPass.code, 'invalid_credentials');
  }

  const okRes = evaluateSheetRegisterAuth({
    sheetOperators: [fullOp],
    sheetOp: fullOp,
    hasSchoolDataInSheet: true,
    verifyPasswordFn: (s, h) => s === FAKE_SALT && h === FAKE_HASH,
  });
  assert.equal(okRes.ok, true);
});

test('mergeSheetOperatorsIntoLocal imports hashed operators, preserves local hashes, and never escalates admin', () => {
  const local: StoredOperatorLike[] = [
    makeOperator({
      id: 'op-admin',
      username: 'admin',
      peran: 'admin_dinas',
      schoolId: '',
      npsn: '',
    }),
    makeOperator({
      id: 'op-existing',
      username: '60301780',
      nama: 'Old Name',
      passwordHash: FAKE_HASH,
      passwordSalt: FAKE_SALT,
    }),
  ];

  const incoming = [
    // Attempt to overwrite admin -> must be ignored
    {
      username: 'admin',
      peran: 'admin_dinas',
      schoolId: 'sch-60301780',
      passwordHash: 'c'.repeat(128),
      passwordSalt: 'd'.repeat(32),
    },
    // Legacy sheet row for existing operator WITHOUT hash -> updates metadata, keeps local hash
    {
      username: '60301780',
      nama: 'Updated Operator Name',
      peran: 'operator_sekolah',
      schoolId: 'sch-60301780',
      npsn: '60301780',
      aktif: true,
    },
    // New operator WITH hash -> imported into local DB
    {
      username: 'kepsek03',
      nama: 'Drs. Yohanes',
      peran: 'kepala_sekolah',
      schoolId: 'sch-60301780',
      npsn: '60301780',
      aktif: true,
      passwordHash: 'e'.repeat(128),
      passwordSalt: 'f'.repeat(32),
    },
    // New operator WITHOUT hash -> NOT imported (cannot create passwordless account)
    {
      username: 'nopass03',
      nama: 'No Password User',
      peran: 'operator_sekolah',
      schoolId: 'sch-60301780',
      npsn: '60301780',
      aktif: true,
    },
  ];

  const res = mergeSheetOperatorsIntoLocal(
    local,
    incoming,
    { schoolId: 'sch-60301780', jenjang: 'SD', npsn: '60301780', namaSekolah: 'SD Negeri 03 Nabire' },
    () => 'op-new'
  );

  assert.equal(res.mergedCount, 2);
  assert.equal(local.length, 3);
  assert.equal(local.find((o) => o.username === 'admin')?.passwordHash, FAKE_HASH);
  assert.equal(local.find((o) => o.username === '60301780')?.nama, 'Updated Operator Name');
  assert.equal(local.find((o) => o.username === '60301780')?.passwordHash, FAKE_HASH);
  assert.equal(local.find((o) => o.username === 'kepsek03')?.passwordHash, 'e'.repeat(128));
  assert.equal(local.find((o) => o.username === 'nopass03'), undefined);

  const adminPull = mergeSheetOperatorsIntoLocal(
    local,
    [
      {
        username: 'dir_op04',
        nama: 'Operator SD 04',
        peran: 'Operator Sekolah',
        schoolId: 'sch-60304444',
        npsn: '60304444',
        namaSekolah: 'SD Negeri 04 Nabire',
        aktif: true,
      },
      {
        username: 'rogue_admin',
        nama: 'Rogue Admin',
        peran: 'admin_dinas',
        schoolId: '',
        aktif: true,
      },
    ],
    { schoolId: '' },
    () => 'op-dir',
    { allowWithoutPasswordHash: true }
  );
  assert.equal(adminPull.mergedCount, 1);
  assert.equal(local.find((o) => o.username === 'dir_op04')?.schoolId, 'sch-60304444');
  assert.equal(local.find((o) => o.username === 'dir_op04')?.passwordHash, '');
  assert.equal(local.find((o) => o.username === 'rogue_admin'), undefined);
});
