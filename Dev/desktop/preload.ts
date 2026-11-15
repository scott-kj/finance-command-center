// ─────────────────────────────────────────────────────────────
// desktop/preload.ts — the only bridge between the page and Electron.
//
// contextIsolation is on and nodeIntegration is off: the renderer sees
// exactly three functions under window.desktop, each backed by an IPC
// handler in main.ts that validates its input.
// ─────────────────────────────────────────────────────────────

import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('desktop', {
  pickFile: (opts?: { title?: string; extensions?: string[] }): Promise<string | null> => ipcRenderer.invoke('desktop:pickFile', opts ?? {}),
  openDataFolder: (): Promise<void> => ipcRenderer.invoke('desktop:openDataFolder'),
  appVersion: (): Promise<string> => ipcRenderer.invoke('desktop:appVersion'),
});
