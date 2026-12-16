const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');

let mainWindow = null;
let httpServer = null;

// Ensure single instance on Windows
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function resolveResourcePath(relativePath) {
  const unpacked = path.join(process.resourcesPath, 'app.asar.unpacked', relativePath);
  if (fs.existsSync(unpacked)) {
    return unpacked;
  }
  return path.join(__dirname, '..', relativePath);
}

function loadDefaultSheetWebAppUrl(dataDir) {
  const candidates = [
    path.join(dataDir, 'simlapor-config.json'),
    path.join(path.dirname(app.getPath('exe')), 'simlapor-config.json'),
    path.join(__dirname, 'runtime-config.json'),
    resolveResourcePath(path.join('electron', 'runtime-config.json')),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const rawUrl = String(parsed?.sheetWebAppUrl || parsed?.webAppUrl || '').trim();
      if (!rawUrl) continue;
      const u = new URL(rawUrl);
      if (
        u.protocol === 'https:' &&
        ['script.google.com', 'script.googleusercontent.com'].includes(u.hostname.toLowerCase())
      ) {
        return u.toString();
      }
    } catch {
      // Ignore malformed optional config file
    }
  }
  return '';
}

async function bootEmbeddedServer() {
  const dataDir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  const distDir = resolveResourcePath('dist');
  const serverEntry = resolveResourcePath(path.join('dist-electron', 'server.cjs'));

  process.env.NODE_ENV = 'production';
  process.env.SIMLAPOR_EMBEDDED = '1';
  process.env.SIMLAPOR_DATA_DIR = dataDir;
  process.env.SIMLAPOR_DIST_DIR = distDir;
  process.env.HOST = '127.0.0.1';
  process.env.PORT = '0';

  if (!process.env.SIMLAPOR_SHEET_WEBAPP_URL) {
    const bundledUrl = loadDefaultSheetWebAppUrl(dataDir);
    if (bundledUrl) {
      process.env.SIMLAPOR_SHEET_WEBAPP_URL = bundledUrl;
    }
  }

  const { startServer } = require(serverEntry);
  const started = await startServer();
  httpServer = started.server;
  return started.port;
}

function createWindow(port) {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    title: 'SIMLAPOR Satdik — Laporan Bulanan Satuan Pendidikan',
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Open external Google Sheets links in the user's default Windows browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(`http://127.0.0.1:${port}`)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    const port = await bootEmbeddedServer();
    createWindow(port);
  } catch (err) {
    dialog.showErrorBox(
      'Gagal Memulai SIMLAPOR Satdik',
      err && err.message ? err.message : String(err)
    );
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (httpServer) {
    try {
      httpServer.close();
    } catch {
      // Ignore shutdown error
    }
  }
  app.quit();
});
