// ─────────────────────────────────────────────────────────────
// desktop/window-state.ts — remember window size / position.
// ─────────────────────────────────────────────────────────────

import * as fs from 'fs';
import * as path from 'path';
import { screen, type BrowserWindow, type Rectangle } from 'electron';

export interface WindowState extends Rectangle { maximized: boolean }

const DEFAULT: WindowState = { x: -1, y: -1, width: 1440, height: 900, maximized: false };

export function loadWindowState(dir: string): WindowState {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'window-state.json'), 'utf8')) as Partial<WindowState>;
    const s = { ...DEFAULT, ...raw };
    // Make sure the saved rectangle is still on a connected display.
    const visible = screen.getAllDisplays().some((d) => s.x >= d.bounds.x - 50 && s.y >= d.bounds.y - 50 && s.x < d.bounds.x + d.bounds.width && s.y < d.bounds.y + d.bounds.height);
    return visible ? s : { ...s, x: -1, y: -1 };
  } catch {
    return DEFAULT;
  }
}

export function trackWindowState(win: BrowserWindow, dir: string): void {
  const save = () => {
    try {
      const maximized = win.isMaximized();
      const b = maximized ? (win as unknown as { getNormalBounds: () => Rectangle }).getNormalBounds() : win.getBounds();
      fs.writeFileSync(path.join(dir, 'window-state.json'), JSON.stringify({ ...b, maximized }));
    } catch { /* best effort */ }
  };
  let t: NodeJS.Timeout | null = null;
  const debounced = () => { if (t) clearTimeout(t); t = setTimeout(save, 400); };
  win.on('resize', debounced);
  win.on('move', debounced);
  win.on('maximize', debounced);
  win.on('unmaximize', debounced);
  win.on('close', save);
}
