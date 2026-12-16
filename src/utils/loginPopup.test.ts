import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLoginSuccessPopupData,
  toggleSidebarForViewport,
} from './loginPopup';
import type { OperatorAccount } from '../types/report';

const sampleOperator: OperatorAccount = {
  id: 'op-1',
  username: 'op.60302772',
  nama: 'Budi Santoso, S.Pd',
  email: 'budi@sdn03.sch.id',
  peran: 'operator_sekolah',
  jabatan: 'Operator Sekolah',
  schoolId: 'sch-60302772',
  jenjang: 'SD',
  npsn: '60302772',
  namaSekolah: 'SD Negeri 03 Nabire',
  aktif: true,
  createdAt: '2026-12-01T00:00:00.000Z',
};

const sampleAdmin: OperatorAccount = {
  id: 'admin-1',
  username: 'admin',
  nama: 'Kepala Seksi Data',
  email: 'admin@dinas.go.id',
  peran: 'admin_dinas',
  jabatan: 'Admin Dinas',
  schoolId: 'dinas-kabupaten',
  npsn: '',
  aktif: true,
  createdAt: '2026-12-01T00:00:00.000Z',
};

test('buildLoginSuccessPopupData formats standard operator login message accurately', () => {
  const data = buildLoginSuccessPopupData(sampleOperator, '2026-12');
  assert.equal(data.title, 'Login Berhasil');
  assert.equal(data.greeting, 'Selamat datang, Budi Santoso, S.Pd');
  assert.equal(data.roleLabel, 'Operator Sekolah');
  assert.equal(data.username, 'op.60302772');
  assert.equal(data.schoolLabel, '[SD] SD Negeri 03 Nabire');
  assert.equal(data.periodeLabel, 'Desember 2026');
});

test('buildLoginSuccessPopupData formats admin login and self-registration modes cleanly', () => {
  const adminData = buildLoginSuccessPopupData(sampleAdmin, '2026-12', { source: 'login' });
  assert.equal(adminData.title, 'Login Berhasil');
  assert.equal(adminData.roleLabel, 'Admin Dinas / Koordinator');
  assert.match(adminData.schoolLabel, /Dinas Pendidikan/);

  const regData = buildLoginSuccessPopupData(sampleOperator, '2026-12', {
    source: 'register',
    extraNote: 'Akun tersimpan ke Google Sheet.',
  });
  assert.equal(regData.title, 'Registrasi & Login Berhasil');
  assert.equal(regData.extraNote, 'Akun tersimpan ke Google Sheet.');
});

test('toggleSidebarForViewport toggles desktopOpen on desktop and mobileOpen on mobile independently', () => {
  const initial = { desktopOpen: true, mobileOpen: false };

  const desktopHidden = toggleSidebarForViewport(initial, true);
  assert.deepEqual(desktopHidden, { desktopOpen: false, mobileOpen: false });

  const desktopShown = toggleSidebarForViewport(desktopHidden, true);
  assert.deepEqual(desktopShown, { desktopOpen: true, mobileOpen: false });

  const mobileShown = toggleSidebarForViewport(initial, false);
  assert.deepEqual(mobileShown, { desktopOpen: true, mobileOpen: true });

  const mobileHidden = toggleSidebarForViewport(mobileShown, false);
  assert.deepEqual(mobileHidden, { desktopOpen: true, mobileOpen: false });
});
