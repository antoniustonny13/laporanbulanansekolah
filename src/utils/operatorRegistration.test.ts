import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSelfRegistrationInput } from './operatorRegistration';

test('validateSelfRegistrationInput normalizes valid operator registration and derives schoolId from NPSN', () => {
  const res = validateSelfRegistrationInput({
    username: ' @Op.SDN03 ',
    password: 'password123',
    confirmPassword: 'password123',
    nama: 'Budi Santoso',
    email: '',
    peran: 'operator_sekolah',
    jenjang: 'SD',
    npsn: '60302772',
    namaSekolah: 'SD Negeri 03 Nabire',
    jabatan: '',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.username, 'op.sdn03');
    assert.equal(res.data.email, 'op.sdn03@satdik.sch.id');
    assert.equal(res.data.schoolId, 'sch-60302772');
    assert.equal(res.data.jenjang, 'SD');
    assert.equal(res.data.peran, 'operator_sekolah');
    assert.equal(res.data.jabatan, 'Operator Sekolah');
  }
});

test('validateSelfRegistrationInput strictly blocks admin_dinas self-registration', () => {
  const res = validateSelfRegistrationInput({
    username: 'fakeadmin',
    password: 'password123',
    confirmPassword: 'password123',
    nama: 'Fake Admin',
    peran: 'admin_dinas',
    jenjang: 'SD',
    npsn: '60302772',
    namaSekolah: 'SD Negeri 03 Nabire',
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.match(res.error, /tingkat sekolah/i);
  }
});

test('validateSelfRegistrationInput rejects mismatched confirmation password or short password', () => {
  const mismatch = validateSelfRegistrationInput({
    username: 'op.sdn01',
    password: 'password123',
    confirmPassword: 'password999',
    nama: 'Ani',
    peran: 'kepala_sekolah',
    jenjang: 'SMP',
    npsn: '60301111',
    namaSekolah: 'SMP Negeri 1 Nabire',
  });
  assert.equal(mismatch.ok, false);

  const shortPw = validateSelfRegistrationInput({
    username: 'op.sdn01',
    password: '123',
    confirmPassword: '123',
    nama: 'Ani',
    peran: 'operator_sarpras',
    jenjang: 'SMA',
    npsn: '60301111',
    namaSekolah: 'SMA Negeri 1 Nabire',
  });
  assert.equal(shortPw.ok, false);
});

test('validateSelfRegistrationInput requires NPSN and namaSekolah', () => {
  const missingNpsn = validateSelfRegistrationInput({
    username: 'op.sdn02',
    password: 'password123',
    nama: 'Siti',
    peran: 'operator_sekolah',
    jenjang: 'SD',
    npsn: '',
    namaSekolah: 'SD Negeri 02',
  });
  assert.equal(missingNpsn.ok, false);

  const missingSchool = validateSelfRegistrationInput({
    username: 'op.sdn02',
    password: 'password123',
    nama: 'Siti',
    peran: 'operator_sekolah',
    jenjang: 'SD',
    npsn: '60301780',
    namaSekolah: '',
  });
  assert.equal(missingSchool.ok, false);
});
