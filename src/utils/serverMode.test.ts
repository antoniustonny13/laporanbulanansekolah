import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveFrontendServeMode } from './serverMode';

test('AI Studio dev preview on Cloud Run (K_SERVICE set, NODE_ENV=development, no dist) uses vite', () => {
  assert.equal(
    resolveFrontendServeMode({
      nodeEnv: 'development',
      kService: 'ais-dev-p4zsl7fio6mvn6y7iwknja',
      hasDistIndex: false,
    }),
    'vite'
  );
});

test('AI Studio dev preview on Cloud Run (K_SERVICE set, NODE_ENV=development, dist present) still uses vite', () => {
  assert.equal(
    resolveFrontendServeMode({
      nodeEnv: 'development',
      kService: 'ais-dev-p4zsl7fio6mvn6y7iwknja',
      hasDistIndex: true,
    }),
    'vite'
  );
});

test('Cloud Run production deployment with dist/index.html uses static serving', () => {
  assert.equal(
    resolveFrontendServeMode({
      nodeEnv: 'production',
      kService: 'simlapor-satdik-2026',
      hasDistIndex: true,
    }),
    'static'
  );

  // Even if NODE_ENV is unset on Cloud Run, static dist is served when built
  assert.equal(
    resolveFrontendServeMode({
      nodeEnv: undefined,
      kService: 'simlapor-satdik-2026',
      hasDistIndex: true,
    }),
    'static'
  );
});

test('Cloud Run or production mode falls back to vite when dist/index.html is missing', () => {
  assert.equal(
    resolveFrontendServeMode({
      nodeEnv: 'production',
      kService: 'simlapor-satdik-2026',
      hasDistIndex: false,
    }),
    'vite'
  );

  assert.equal(
    resolveFrontendServeMode({
      nodeEnv: 'production',
      hasDistIndex: false,
    }),
    'vite'
  );
});

test('Local development defaults to vite regardless of stale dist directory', () => {
  assert.equal(
    resolveFrontendServeMode({
      nodeEnv: undefined,
      kService: undefined,
      hasDistIndex: false,
    }),
    'vite'
  );

  assert.equal(
    resolveFrontendServeMode({
      nodeEnv: undefined,
      kService: undefined,
      hasDistIndex: true,
    }),
    'vite'
  );
});

test('Embedded Electron desktop build always uses static serving', () => {
  assert.equal(
    resolveFrontendServeMode({
      nodeEnv: 'production',
      simlaporEmbedded: '1',
      simlaporDistDir: '/app/dist',
      hasDistIndex: true,
    }),
    'static'
  );
});
