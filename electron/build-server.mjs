import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const outDir = path.resolve(rootDir, 'dist-electron');
const distDir = path.resolve(rootDir, 'dist');
const stagingDir = path.resolve(rootDir, 'dist-app');

fs.mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [path.resolve(rootDir, 'server.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: path.join(outDir, 'server.cjs'),
  external: ['vite'],
  minify: true,
  sourcemap: false,
});

console.log('Server bundle generated at dist-electron/server.cjs');

// Assemble a clean, zero-dependency Electron app staging folder (dist-app/)
// so electron-builder never runs npm/bun node_modules tree inspection or bundles dev packages.
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('dist/index.html tidak ditemukan. Jalankan "npm run build" terlebih dahulu.');
}

const rootPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

fs.rmSync(stagingDir, { recursive: true, force: true });
fs.mkdirSync(path.join(stagingDir, 'electron'), { recursive: true });
fs.mkdirSync(path.join(stagingDir, 'dist-electron'), { recursive: true });

const appPkg = {
  name: rootPkg.name || 'simlapor-satdik',
  version: rootPkg.version || '1.0.0',
  description: rootPkg.description || 'Aplikasi Laporan Bulanan Satuan Pendidikan (SIMLAPOR Satdik)',
  author: rootPkg.author || 'SIMLAPOR Satdik',
  main: 'electron/main.cjs',
};

fs.writeFileSync(
  path.join(stagingDir, 'package.json'),
  JSON.stringify(appPkg, null, 2) + '\n',
  'utf8'
);

fs.copyFileSync(
  path.join(rootDir, 'electron', 'main.cjs'),
  path.join(stagingDir, 'electron', 'main.cjs')
);
fs.copyFileSync(
  path.join(rootDir, 'electron', 'preload.cjs'),
  path.join(stagingDir, 'electron', 'preload.cjs')
);

// Optionally embed a pre-configured Google Apps Script Web App URL (public /exec URL only, never secrets)
function readDotEnvSheetUrl() {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return '';
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const match = line.match(/^SIMLAPOR_SHEET_WEBAPP_URL\s*=\s*(.*)$/);
      if (!match) continue;
      return match[1].trim().replace(/^["']|["']$/g, '').trim();
    }
  } catch {
    return '';
  }
  return '';
}

function validateSheetWebAppUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      ['script.google.com', 'script.googleusercontent.com'].includes(parsed.hostname.toLowerCase())
    ) {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

const embeddedSheetUrl = validateSheetWebAppUrl(
  process.env.SIMLAPOR_SHEET_WEBAPP_URL || readDotEnvSheetUrl()
);
fs.writeFileSync(
  path.join(stagingDir, 'electron', 'runtime-config.json'),
  JSON.stringify({ sheetWebAppUrl: embeddedSheetUrl }, null, 2) + '\n',
  'utf8'
);
if (embeddedSheetUrl) {
  console.log('Embedded default Google Apps Script URL into Electron runtime-config.json');
}

fs.copyFileSync(
  path.join(outDir, 'server.cjs'),
  path.join(stagingDir, 'dist-electron', 'server.cjs')
);
fs.cpSync(distDir, path.join(stagingDir, 'dist'), { recursive: true, force: true });
fs.copyFileSync(
  path.join(rootDir, 'electron-builder.yml'),
  path.join(stagingDir, 'electron-builder.yml')
);

console.log('Clean Electron staging folder assembled at dist-app/');
