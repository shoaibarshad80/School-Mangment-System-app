// ═══════════════════════════════════════════════════════════════
// Electron Main Process — wraps the Next.js app in a desktop window
//
// This file launches a local Next.js server (if not already running)
// and opens it in a native desktop window (no browser needed).
//
// For production builds, electron-builder packages this + the
// Next.js standalone server into a single .exe/.dmg/.AppImage.
// ═══════════════════════════════════════════════════════════════

const { app, BrowserWindow, Menu } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const http = require('http');

// ─── Configuration ───
const NEXT_PORT = 3000;
const NEXT_URL = `http://localhost:${NEXT_PORT}`;
const isDev = !app.isPackaged;

let mainWindow = null;
let nextServer = null;

// ─── Check if Next.js server is already running ───
function isServerRunning() {
  return new Promise((resolve) => {
    const req = http.get(NEXT_URL, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(2000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

// ─── Start Next.js server (production standalone) ───
function startNextServer() {
  return new Promise((resolve, reject) => {
    const serverPath = path.join(process.resourcesPath || __dirname, '..', 'server.js');
    nextServer = spawn('node', [serverPath], {
      cwd: path.dirname(serverPath),
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(NEXT_PORT),
        HOSTNAME: '127.0.0.1',
      },
    });

    nextServer.stdout.on('data', (data) => {
      const msg = data.toString().trim();
      if (msg.includes('Ready') || msg.includes('started')) {
        resolve();
      }
    });

    nextServer.stderr.on('data', (data) => {
      console.error('[Next.js stderr]', data.toString());
    });

    nextServer.on('error', reject);

    // Timeout after 15 seconds
    setTimeout(() => resolve(), 15000);
  });
}

// ─── Wait for server to be ready ───
async function waitForServer(maxRetries = 30) {
  for (let i = 0; i < maxRetries; i++) {
    if (await isServerRunning()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

// ─── Create main window ───
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'EduDesk — School Management System',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
    // Show only when ready (prevents white flash)
    show: false,
    backgroundColor: '#0f172a',
  });

  // Remove the default menu bar (we have our own sidebar)
  // Comment this out if you want the native menu
  Menu.setApplicationMenu(null);

  mainWindow.loadURL(NEXT_URL);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });

  // Open external links in default browser (not in-app)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      require('electron').shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ─── App lifecycle ───
app.whenReady().then(async () => {
  // Check if server is already running (e.g., during dev)
  let serverUp = await isServerRunning();

  if (!serverUp) {
    console.log('[Electron] Starting Next.js server...');
    try {
      await startNextServer();
      console.log('[Electron] Waiting for server to be ready...');
      serverUp = await waitForServer();
    } catch (e) {
      console.error('[Electron] Failed to start Next.js server:', e);
    }
  }

  if (!serverUp) {
    console.error('[Electron] Server not responding. Starting anyway — may show blank page.');
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // Kill the Next.js server when the app closes
  if (nextServer) {
    nextServer.kill();
    nextServer = null;
  }
  app.quit();
});

app.on('before-quit', () => {
  if (nextServer) {
    nextServer.kill();
    nextServer = null;
  }
});
