// ─────────────────────────────────────────────────────────────
// desktop/main.ts — Electron main process.
//
//   app.getPath('userData')  →  APP_DATA_DIR
//   <resources>/server        →  Next standalone server (child process, 127.0.0.1 only)
//   BrowserWindow             →  http://127.0.0.1:<port>
//
// Single instance, remembered window bounds, native menu, graceful
// shutdown (SIGTERM to the server, wait for SQLite to close).
// In development (`npm run desktop:dev`) DESKTOP_DEV_URL points at
// `next dev` and no server is spawned.
// ─────────────────────────────────────────────────────────────

import { app, BrowserWindow, dialog, ipcMain, Menu, shell, nativeImage } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { autoUpdater } from 'electron-updater';
import { startServer, stopServer, type ServerHandle } from './server';
import { buildMenu } from './menu';
import { loadWindowState, trackWindowState } from './window-state';
import { selectDataDirectory } from './data-directory';
import { navigationTarget } from './navigation';
import { smokeAccountingApi, captureAccountingSmoke } from './smoke-accounting';

/**
 * `--smoke-test=<png>`: automated release check. Starts the packaged app against
 * a required FCC_SMOKE_DATA_DIR scratch folder, completes first
 * run from the template, waits for the KPI compute, screenshots the Command
 * Center to <png>, checks accounting and captures <png>-accounting.png, then
 * exits 0 — or exits 1 with the failure on stderr.
 */
const smokeTestPng = process.argv.find((a) => a.startsWith('--smoke-test='))?.slice('--smoke-test='.length) ?? null;
const isDev = !app.isPackaged && !!process.env.DESKTOP_DEV_URL;
const legacyDataDir = app.getPath('userData');
const smokeDataDir = process.env.FCC_SMOKE_DATA_DIR;
const dataDir = smokeDataDir ? path.resolve(smokeDataDir)
  : selectDataDirectory(legacyDataDir, app.getPath('home'), process.platform, app.isPackaged);
// Keep the normal lock in the original location so older installed versions cannot run concurrently.
// Smoke tests use their own lock and never read the real user's data.
if (smokeDataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  app.setPath('userData', dataDir);
}
const hasInstanceLock = app.requestSingleInstanceLock();
let dataDirectoryError: unknown = null;
if (hasInstanceLock) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    app.setPath('userData', dataDir);
    app.setPath('sessionData', dataDir);
  } catch (error) { dataDirectoryError = error; }
}
const logsDir = path.join(dataDir, 'logs');
const resourcesDir = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', '..', 'resources');
const serverDir = app.isPackaged ? path.join(process.resourcesPath, 'server') : path.join(__dirname, '..', '..', '.next', 'standalone');

let server: ServerHandle | null = null;
let serverUrl = process.env.DESKTOP_DEV_URL ?? '';
let mainWindow: BrowserWindow | null = null;
let quitting = false;


// ── single instance ────────────────────────────────────────────
if (!hasInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

app.setAppUserModelId('com.financecommandcenter.app');

function appIcon() {
  const p = path.join(resourcesDir, 'icon.png');
  return fs.existsSync(p) ? nativeImage.createFromPath(p) : undefined;
}

async function pickWorkbook(): Promise<void> {
  const win = mainWindow ?? undefined;
  const r = await dialog.showOpenDialog(win as BrowserWindow, { title: 'Choose your Reference_Data_Master.xlsx', properties: ['openFile'], filters: [{ name: 'Excel workbook', extensions: ['xlsx', 'xls'] }] });
  if (r.canceled || r.filePaths.length === 0) return;
  try {
    const res = await fetch(`${serverUrl}/api/setup/workbook`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: r.filePaths[0] }) });
    const j = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
    if (!res.ok || !j.success) {
      await dialog.showMessageBox({ type: 'warning', message: 'Could not use that workbook', detail: j.error ?? `HTTP ${res.status}` });
      return;
    }
    mainWindow?.loadURL(`${serverUrl}/user-setup?tab=workbook`);
  } catch (e) {
    await dialog.showMessageBox({ type: 'error', message: 'Could not reach the app server', detail: e instanceof Error ? e.message : String(e) });
  }
}

async function checkForUpdates(): Promise<void> {
  if (!app.isPackaged) {
    await dialog.showMessageBox({ type: 'info', message: 'Updates are only checked in the installed app.' });
    return;
  }
  try {
    const r = await autoUpdater.checkForUpdates();
    if (!r?.updateInfo || r.updateInfo.version === app.getVersion()) {
      await dialog.showMessageBox({ type: 'info', message: 'You are on the latest version.', detail: `Finance Command Center ${app.getVersion()}` });
    }
  } catch (e) {
    await dialog.showMessageBox({ type: 'info', message: 'Could not check for updates', detail: e instanceof Error ? e.message : String(e) });
  }
}

function createWindow(): BrowserWindow {
  const state = loadWindowState(dataDir);
  const win = new BrowserWindow({
    width: state.width,
    height: state.height,
    ...(state.x >= 0 && state.y >= 0 ? { x: state.x, y: state.y } : {}),
    minWidth: 1280,
    minHeight: 800,
    title: 'Finance Command Center',
    icon: appIcon(),
    backgroundColor: '#0b0e13',
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: isDev,
    },
  });
  if (state.maximized) win.maximize();
  trackWindowState(win, dataDir);

  // Keep everything inside the app: external links open in the OS browser, navigation stays on our server.
  win.webContents.setWindowOpenHandler(({ url }) => {
    const target = navigationTarget(url, serverUrl);
    if (target === 'external') void shell.openExternal(url);
    else if (target === 'internal') void win.loadURL(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    const target = navigationTarget(url, serverUrl);
    if (target !== 'internal') {
      e.preventDefault();
      if (target === 'external') void shell.openExternal(url);
    }
  });

  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { mainWindow = null; });
  // Smoke owns its first navigation after preparing the synthetic profile.
  // Starting another navigation here can abort the restart screenshot load.
  if (!smokeTestPng) void win.loadURL(serverUrl);
  return win;
}

// ── IPC (the only surface exposed to the page via preload.ts) ──
ipcMain.handle('desktop:pickFile', async (_e, opts: { title?: string; extensions?: string[] } = {}) => {
  const exts = Array.isArray(opts.extensions) && opts.extensions.length ? opts.extensions.map(String) : ['xlsx', 'xls'];
  const r = await dialog.showOpenDialog(mainWindow as BrowserWindow, { title: typeof opts.title === 'string' ? opts.title : 'Choose a file', properties: ['openFile'], filters: [{ name: 'Excel workbook', extensions: exts }] });
  return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0];
});
ipcMain.handle('desktop:openDataFolder', async () => { await shell.openPath(dataDir); });
ipcMain.handle('desktop:appVersion', async () => app.getVersion());

// ── lifecycle ──────────────────────────────────────────────────
app.whenReady().then(async () => {
  if (!hasInstanceLock) return;
  if (smokeTestPng && !smokeDataDir) {
    console.error('[smoke-test] FCC_SMOKE_DATA_DIR must point to a scratch directory');
    app.exit(1);
    return;
  }
  if (dataDirectoryError) {
    if (smokeTestPng) {
      console.error('[smoke-test] data directory failed', dataDirectoryError);
      app.exit(1);
      return;
    }
    dialog.showErrorBox('Could not prepare the data folder', `${dataDirectoryError instanceof Error ? dataDirectoryError.message : String(dataDirectoryError)}\n\nOld folder: ${legacyDataDir}\nNew folder: ${dataDir}\n\nThe original data has been kept. Close the previous app and check that the new folder is writable.`);
    app.exit(1);
    return;
  }
  fs.mkdirSync(logsDir, { recursive: true });
  try {
    if (!isDev) {
      server = await startServer({ serverDir, dataDir, resourcesDir, appVersion: app.getVersion(), logFile: path.join(logsDir, 'server.out.log') });
      serverUrl = server.url;
    }
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    if (smokeTestPng) {
      console.error(`[smoke-test] server startup failed: ${detail}`);
      app.exit(1);
      return;
    }
    await dialog.showMessageBox({ type: 'error', title: 'Finance Command Center', message: 'The app server could not start.', detail: `${detail}\n\nLogs: ${logsDir}` });
    app.exit(1);
    return;
  }

  Menu.setApplicationMenu(buildMenu({ win: () => mainWindow, serverUrl: () => serverUrl, dataDir, logsDir, isDev, checkForUpdates, pickWorkbook }));
  mainWindow = createWindow();

  if (app.isPackaged) {
    autoUpdater.autoDownload = false;
    autoUpdater.on('update-available', (info) => {
      void dialog.showMessageBox({ type: 'info', message: `Version ${info.version} is available.`, detail: 'Back up your data before installing an update. Updates are downloaded and installed manually.', buttons: ['Open downloads', 'Later'], defaultId: 0, cancelId: 1 }).then(({ response }) => {
        if (response === 0) void shell.openExternal('https://github.com/scott-kj/finance-command-center/releases');
      });
    });
    autoUpdater.on('error', () => { /* offline is the normal case; ignore */ });
  }

  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow(); });

  if (smokeTestPng) void runSmokeTest(smokeTestPng);
});

async function runSmokeTest(png: string): Promise<void> {
  let failed = false;
  const fail = async (msg: string) => {
    if (failed) return;
    failed = true;
    console.error(`[smoke-test] FAIL: ${msg}`);
    quitting = true;
    try { await stopServer(server); } finally { app.exit(1); }
  };
  // A failed navigation or stalled request must fail the build, never wait indefinitely.
  const deadline = setTimeout(() => { void fail('timed out after 60 seconds'); }, 60_000);
  try {
    if (!smokeDataDir) throw new Error('FCC_SMOKE_DATA_DIR must point to a scratch directory for smoke tests');
    type Health = { data: { status: string; firstRun: boolean; issues: unknown[] } };
    let health: Health;
    do {
      const response = await fetch(`${serverUrl}/api/health`, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`health endpoint HTTP ${response.status}`);
      health = await response.json() as Health;
      if (health.data.status === 'pending' || health.data.status === 'running') await new Promise((resolve) => setTimeout(resolve, 250));
    } while (health.data.status === 'pending' || health.data.status === 'running');
    console.log(`[smoke-test] health=${health.data.status} firstRun=${health.data.firstRun} issues=${health.data.issues.length}`);
    if (health.data.status !== 'ready' || health.data.issues.length > 0) throw new Error('bootstrap is not healthy');
    if (health.data.firstRun) {
      const r = await fetch(`${serverUrl}/api/setup/first-run`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'template' }) });
      const j = await r.json() as { success: boolean; message?: string; error?: string };
      if (!j.success) return fail(`first-run: ${j.error}`);
      console.log(`[smoke-test] ${j.message}`);
    }
    const kpi = await (await fetch(`${serverUrl}/api/kpis`)).json() as { success: boolean; data?: { totalNetWorth: number } };
    if (!kpi.success || !Number.isFinite(kpi.data?.totalNetWorth)) return fail('kpis endpoint returned invalid data');
    console.log(`[smoke-test] KPI net worth = ${kpi.data?.totalNetWorth}`);
    await smokeAccountingApi(serverUrl);
    const win = mainWindow;
    if (!win) return fail('no window');
    // Reload so the page shows the data imported above, then let charts animate in.
    await win.webContents.loadURL(`${serverUrl}/`);
    await new Promise((r) => setTimeout(r, 4000));
    const image = await win.webContents.capturePage();
    if (failed) return;
    if (image.isEmpty()) throw new Error('captured an empty window');
    fs.mkdirSync(path.dirname(png), { recursive: true });
    fs.writeFileSync(png, image.toPNG());
    console.log(`[smoke-test] screenshot ${png} (${image.getSize().width}x${image.getSize().height})`);
    await captureAccountingSmoke(win, serverUrl, png);
    if (failed) return;
    console.log('[smoke-test] PASS');
    app.quit();
  } catch (e) {
    await fail(e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(deadline);
  }
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

app.on('before-quit', (e) => {
  if (quitting) return;
  e.preventDefault();
  quitting = true;
  void (async () => {
    try { await stopServer(server); } finally { app.exit(0); }
  })();
});
