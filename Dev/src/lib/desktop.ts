// ─────────────────────────────────────────────────────────────
// lib/desktop.ts — typed access to the Electron preload bridge.
//
// desktop/preload.ts exposes exactly these three functions via contextBridge
// under window.desktop. In a plain browser (next dev) `desktop()` is null and
// callers fall back to browser-only behaviour.
// ─────────────────────────────────────────────────────────────

export interface DesktopBridge {
  /** Open a native file dialog; resolves with an absolute path or null when cancelled. */
  pickFile: (opts?: { title?: string; extensions?: string[] }) => Promise<string | null>;
  /** Reveal APP_DATA_DIR in Explorer / Finder / the file manager. */
  openDataFolder: () => Promise<void>;
  /** Desktop app version (package.json). */
  appVersion: () => Promise<string>;
}

declare global {
  interface Window { desktop?: DesktopBridge }
}

/** The bridge when running inside the desktop shell, else null. */
export function desktop(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  return window.desktop ?? null;
}
