// ─────────────────────────────────────────────────────────────
// desktop/menu.ts — native application menu.
// ─────────────────────────────────────────────────────────────

import { app, dialog, Menu, shell, type BrowserWindow, type MenuItemConstructorOptions } from 'electron';
import * as path from 'path';

export interface MenuContext {
  win: () => BrowserWindow | null;
  serverUrl: () => string;
  dataDir: string;
  logsDir: string;
  isDev: boolean;
  checkForUpdates: () => Promise<void>;
  pickWorkbook: () => Promise<void>;
}

export function buildMenu(ctx: MenuContext): Menu {
  const isMac = process.platform === 'darwin';
  const navigate = (route: string) => { const w = ctx.win(); if (w) w.loadURL(`${ctx.serverUrl()}${route}`); };

  const fileMenu: MenuItemConstructorOptions = {
    label: 'File',
    submenu: [
      { label: 'Open master workbook…', accelerator: 'CmdOrCtrl+O', click: () => void ctx.pickWorkbook() },
      { label: 'Open data folder', click: () => void shell.openPath(ctx.dataDir) },
      { label: 'Export all data…', click: () => navigate('/api/setup/export-all') },
      { type: 'separator' },
      { label: 'User Setup', accelerator: 'CmdOrCtrl+,', click: () => navigate('/user-setup') },
      { type: 'separator' },
      isMac ? { role: 'close' } : { role: 'quit' },
    ],
  };

  const editMenu: MenuItemConstructorOptions = {
    label: 'Edit',
    submenu: [
      { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
      { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
    ],
  };

  const viewMenu: MenuItemConstructorOptions = {
    label: 'View',
    submenu: [
      { label: 'Command Center', accelerator: 'CmdOrCtrl+1', click: () => navigate('/') },
      { label: 'Cash Flow', accelerator: 'CmdOrCtrl+2', click: () => navigate('/cashflow') },
      { label: 'Asset & Liability', accelerator: 'CmdOrCtrl+3', click: () => navigate('/assets-liabilities') },
      { label: 'Real Estate Portfolio', accelerator: 'CmdOrCtrl+4', click: () => navigate('/portfolio') },
      { label: 'Investments', accelerator: 'CmdOrCtrl+5', click: () => navigate('/investments') },
      { label: 'Insurance', accelerator: 'CmdOrCtrl+6', click: () => navigate('/insurance') },
      { label: 'Tax Planning', accelerator: 'CmdOrCtrl+7', click: () => navigate('/tax-planning') },
      { type: 'separator' },
      { role: 'reload' }, { role: 'forceReload' },
      ...(ctx.isDev ? [{ role: 'toggleDevTools' } as MenuItemConstructorOptions] : []),
      { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
      { type: 'separator' },
      { role: 'togglefullscreen' },
    ],
  };

  const helpMenu: MenuItemConstructorOptions = {
    role: 'help',
    submenu: [
      { label: 'User guide', accelerator: 'F1', click: () => navigate('/guide') },
      { label: 'คู่มือผู้ใช้ (ภาษาไทย)', click: () => navigate('/guide?lang=th') },
      { type: 'separator' },
      { label: 'Check for updates…', click: () => void ctx.checkForUpdates() },
      { label: 'Open logs', click: () => void shell.openPath(ctx.logsDir) },
      { type: 'separator' },
      {
        label: 'About Finance Command Center',
        click: () => {
          void dialog.showMessageBox({
            type: 'info',
            title: 'About Finance Command Center',
            message: `Finance Command Center ${app.getVersion()}`,
            detail: [
              'Personal finance dashboard over your own Reference_Data_Master.xlsx.',
              '',
              `Data folder: ${ctx.dataDir}`,
              `Server: ${ctx.serverUrl()}`,
              `Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · Node ${process.versions.node}`,
              `Log folder: ${path.basename(ctx.logsDir)}/`,
            ].join('\n'),
          });
        },
      },
    ],
  };

  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] } as MenuItemConstructorOptions] : []),
    fileMenu,
    editMenu,
    viewMenu,
    { role: 'window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] },
    helpMenu,
  ];
  return Menu.buildFromTemplate(template);
}
