import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findMatchingSheetOperator,
  hasStoredPasswordHash,
  mergeSheetOperatorsIntoLocal,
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

test('findMatchingSheetOperator matches username, schoolId, and NPSN and ignores admin_dinas', () => {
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
      peran: 'operator_sekolah',
      schoolId: 'sch-60301780',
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

  // Matches valid school operator
  const found = findMatchingSheetOperator(sheetOps, {
    username: '60301780',
    schoolId: 'SCH-60301780',
    npsn: '60301780',
  });
  assert.ok(found);
  assert.equal(found.username, '60301780');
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
});
