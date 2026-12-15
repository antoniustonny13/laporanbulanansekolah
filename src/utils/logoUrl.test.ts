import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLogoFitBox,
  isSafeExternalLogoUrl,
  normalizeLogoUrl,
} from './logoUrl';

test('normalizeLogoUrl converts Google Drive share links and preserves direct HTTPS & data URLs', () => {
  assert.equal(
    normalizeLogoUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view?usp=sharing'),
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w512'
  );
  assert.equal(
    normalizeLogoUrl('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQr'),
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w512'
  );
  assert.equal(
    normalizeLogoUrl('https://sekolah.sch.id/assets/logo.png'),
    'https://sekolah.sch.id/assets/logo.png'
  );
  const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  assert.equal(normalizeLogoUrl(dataUrl), dataUrl);
  assert.equal(normalizeLogoUrl('javascript:alert(1)'), '');
  assert.equal(normalizeLogoUrl(''), '');
});

test('isSafeExternalLogoUrl blocks loopback, private LAN, and metadata addresses', () => {
  assert.equal(isSafeExternalLogoUrl('https://sekolah.sch.id/logo.png'), true);
  assert.equal(isSafeExternalLogoUrl('https://drive.google.com/thumbnail?id=1234567890&sz=w512'), true);
  assert.equal(isSafeExternalLogoUrl('http://localhost:3000/secret.png'), false);
  assert.equal(isSafeExternalLogoUrl('http://127.0.0.1/logo.png'), false);
  assert.equal(isSafeExternalLogoUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeExternalLogoUrl('http://192.168.1.5/logo.png'), false);
  assert.equal(isSafeExternalLogoUrl('http://10.0.0.1/logo.png'), false);
  assert.equal(isSafeExternalLogoUrl('file:///etc/passwd'), false);
});

test('computeLogoFitBox preserves aspect ratio and centers logo within header box', () => {
  // Square logo 200x200 in 16x16 box
  assert.deepEqual(computeLogoFitBox(200, 200, 16, 16), {
    width: 16,
    height: 16,
    offsetX: 0,
    offsetY: 0,
  });

  // Wide logo 400x200 in 16x16 box -> 16x8 centered vertically (+4mm)
  assert.deepEqual(computeLogoFitBox(400, 200, 16, 16), {
    width: 16,
    height: 8,
    offsetX: 0,
    offsetY: 4,
  });

  // Tall logo 100x200 in 18x18 box -> 9x18 centered horizontally (+4.5mm)
  assert.deepEqual(computeLogoFitBox(100, 200, 18, 18), {
    width: 9,
    height: 18,
    offsetX: 4.5,
    offsetY: 0,
  });
});
