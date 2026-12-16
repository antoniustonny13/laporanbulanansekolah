export interface ServerModeEnv {
  nodeEnv?: string;
  kService?: string;
  simlaporDistDir?: string;
  simlaporEmbedded?: string;
  hasDistIndex: boolean;
}

export type FrontendServeMode = 'static' | 'vite';

/**
 * Determines whether Express should serve pre-built static files from `dist/`
 * or mount Vite's dev middleware.
 *
 * Key invariants:
 * 1. Never attempt to serve static `dist/index.html` when the file does not exist
 *    (prevents `ENOENT: stat '.../dist/index.html'` crashes on fresh containers).
 * 2. When `NODE_ENV === 'development'` (including AI Studio dev previews running on
 *    Cloud Run where `K_SERVICE` is set), always use Vite middleware unless running
 *    in embedded Electron mode with an explicit `SIMLAPOR_DIST_DIR`.
 * 3. On production Cloud Run (`NODE_ENV === 'production'` or `K_SERVICE` set without
 *    `NODE_ENV === 'development'`) and Electron desktop builds, serve static `dist/`
 *    when `dist/index.html` exists so startup is instant and passes health checks.
 */
export function resolveFrontendServeMode(env: ServerModeEnv): FrontendServeMode {
  const nodeEnv = (env.nodeEnv || '').trim().toLowerCase();
  const isEmbedded = env.simlaporEmbedded === '1';
  const hasExplicitDistDir = Boolean((env.simlaporDistDir || '').trim());
  const isCloudRun = Boolean((env.kService || '').trim());

  if (isEmbedded) {
    return 'static';
  }

  if (!env.hasDistIndex) {
    return 'vite';
  }

  if (nodeEnv === 'development') {
    return hasExplicitDistDir ? 'static' : 'vite';
  }

  if (nodeEnv === 'production' || hasExplicitDistDir || isCloudRun) {
    return 'static';
  }

  return 'vite';
}
