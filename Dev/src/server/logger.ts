// ─────────────────────────────────────────────────────────────
// server/logger.ts — rotating file logger (no dependencies).
//
// Writes APP_DATA_DIR/logs/app-YYYY-MM-DD.log, one JSON line per event,
// rotates daily and when a file exceeds MAX_BYTES, and keeps KEEP_FILES
// files. Also mirrors to the console so `next dev` output is unchanged.
// ─────────────────────────────────────────────────────────────

import * as fs from 'fs';
import * as path from 'path';
import { logDir } from './paths';
import { singleton } from './singleton';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const MAX_BYTES = 5 * 1024 * 1024;
const KEEP_FILES = 14;

const L = singleton<{ currentDay: string; currentPath: string; currentSize: number; disabled: boolean }>('logger', () => ({ currentDay: '', currentPath: '', currentSize: 0, disabled: false }));

function openFor(day: string) {
  const dir = logDir();
  fs.mkdirSync(dir, { recursive: true });
  let p = path.join(dir, `app-${day}.log`);
  let size = fs.existsSync(p) ? fs.statSync(p).size : 0;
  if (size >= MAX_BYTES) {
    // Size rotation within the same day: app-YYYY-MM-DD.1.log, .2.log …
    let n = 1;
    while (fs.existsSync(path.join(dir, `app-${day}.${n}.log`)) && fs.statSync(path.join(dir, `app-${day}.${n}.log`)).size >= MAX_BYTES) n++;
    p = path.join(dir, `app-${day}.${n}.log`);
    size = fs.existsSync(p) ? fs.statSync(p).size : 0;
  }
  L.currentDay = day;
  L.currentPath = p;
  L.currentSize = size;
  prune(dir);
}

function prune(dir: string) {
  try {
    const files = fs.readdirSync(dir).filter((f) => /^app-\d{4}-\d{2}-\d{2}(\.\d+)?\.log$/.test(f)).sort();
    for (const f of files.slice(0, Math.max(0, files.length - KEEP_FILES))) fs.unlinkSync(path.join(dir, f));
  } catch { /* best effort */ }
}

function write(level: LogLevel, scope: string, message: string, extra?: Record<string, unknown>) {
  const now = new Date();
  const line = JSON.stringify({ t: now.toISOString(), level, scope, message, ...(extra ?? {}) });
  const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  fn(`[${scope}] ${message}${extra && Object.keys(extra).length ? ' ' + JSON.stringify(extra) : ''}`);
  if (L.disabled) return;
  try {
    const day = now.toISOString().slice(0, 10);
    if (day !== L.currentDay || !L.currentPath || L.currentSize >= MAX_BYTES) openFor(day);
    fs.appendFileSync(L.currentPath, line + '\n');
    L.currentSize += line.length + 1;
  } catch (e) {
    // A read-only or missing data dir must never crash the app: log to console only.
    L.disabled = true;
    console.warn('[logger] file logging disabled:', e instanceof Error ? e.message : e);
  }
}

/** Scoped logger. `log('jobs').info('queued', { job })`. */
export function log(scope: string) {
  return {
    debug: (m: string, x?: Record<string, unknown>) => write('debug', scope, m, x),
    info: (m: string, x?: Record<string, unknown>) => write('info', scope, m, x),
    warn: (m: string, x?: Record<string, unknown>) => write('warn', scope, m, x),
    error: (m: string, x?: Record<string, unknown>) => write('error', scope, m, x),
  };
}

/** Path of the log file currently being written (for Help → Open logs). */
export function currentLogFile(): string | null {
  return L.currentPath || null;
}

/** Serialise an unknown thrown value for logging. */
export function errorInfo(e: unknown): Record<string, unknown> {
  if (e instanceof Error) return { error: e.message, stack: e.stack?.split('\n').slice(0, 4).join(' | ') };
  return { error: String(e) };
}
