// ─────────────────────────────────────────────────────────────
// server/paths.ts — every filesystem location the app touches.
//
// Nothing else in src/ may build a path to local.db, the master
// workbook, backups or logs. Everything hangs off APP_DATA_DIR:
//
//   APP_DATA_DIR/                 (desktop: app.getPath('userData'); dev: repo root)
//   ├── local.db                  SQLite database
//   ├── Ref File/                 default workbook folder (user may point elsewhere)
//   │   ├── Reference_Data_Master.xlsx
//   │   └── Investment_Portfolio_Summary.xlsx   (optional broker export)
//   ├── backups/                  timestamped copies of local.db and the master workbook
//   └── logs/                     rotating app-YYYY-MM-DD.log files
//
// APP_RESOURCES_DIR points at read-only bundled assets (the template
// workbook, user guide). The desktop shell sets it to process.resourcesPath;
// in dev it is <repo>/resources.
// ─────────────────────────────────────────────────────────────

import * as fs from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'node:url';

const MASTER_WORKBOOK_FILE = 'Reference_Data_Master.xlsx';
const SUMMARY_WORKBOOK_FILE = 'Investment_Portfolio_Summary.xlsx';
const TEMPLATE_WORKBOOK_FILE = 'Reference_Data_Master.template.xlsx';

/** Root of all mutable user data. */
function dataDir(): string {
  const env = process.env.APP_DATA_DIR?.trim();
  return env ? path.resolve(env) : process.cwd();
}

/** Root of read-only bundled resources (template workbook, docs). */
function resourcesDir(): string {
  const env = process.env.APP_RESOURCES_DIR?.trim();
  return env ? path.resolve(env) : path.join(process.cwd(), 'resources');
}

/** Absolute path of the SQLite database file. */
export function dbPath(): string {
  return path.join(dataDir(), 'local.db');
}

/** Encode filesystem characters such as # and % before handing the path to libsql. */
export function dbUrl(): string {
  return pathToFileURL(dbPath()).href;
}

/** Default folder for workbooks when the user has not chosen a file yet. Exported for scripts/import-invoice.ts. @devonly */
export function workbookDir(): string {
  return path.join(dataDir(), 'Ref File');
}

/** Where the master workbook lives unless userSettings.masterWorkbookPath overrides it. */
export function defaultMasterWorkbookPath(): string {
  return path.join(workbookDir(), MASTER_WORKBOOK_FILE);
}

/**
 * Resolve the master workbook path. A configured path (from userSettings) wins;
 * relative configured paths are resolved against APP_DATA_DIR.
 */
export function resolveMasterWorkbookPath(configured: string | null | undefined): string {
  const c = configured?.trim();
  if (!c) return defaultMasterWorkbookPath();
  return path.isAbsolute(c) ? c : path.join(dataDir(), c);
}

/** The broker summary workbook is looked for next to the master workbook. */
export function summaryWorkbookPathFor(masterPath: string): string {
  return path.join(path.dirname(masterPath), SUMMARY_WORKBOOK_FILE);
}

/** Bundled template workbook (copied on first run). */
export function templateWorkbookPath(): string {
  return path.join(resourcesDir(), TEMPLATE_WORKBOOK_FILE);
}

/**
 * Bundled user guide (Markdown). Looks in APP_RESOURCES_DIR/docs first (packaged
 * app), then the repository docs/ folder (dev). Returns null when neither exists.
 */
export function userGuidePath(lang: 'en' | 'th' = 'en'): string | null {
  const file = lang === 'th' ? 'USER_GUIDE.th.md' : 'USER_GUIDE.md';
  const candidates = [path.join(resourcesDir(), 'docs')];
  // dev: <repo>/docs; standalone run from <repo>/.next/standalone: walk up to the repo root.
  let dir = process.cwd();
  for (let i = 0; i < 4; i++) {
    candidates.push(path.join(dir, 'docs'));
    dir = path.dirname(dir);
  }
  for (const d of candidates) {
    const p = path.join(d, file);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/** Folder for timestamped copies of local.db and the master workbook. */
export function backupDir(): string {
  return path.join(dataDir(), 'backups');
}

/** Folder for the rotating application logs. */
export function logDir(): string {
  return path.join(dataDir(), 'logs');
}

/** Create the data-directory skeleton. Idempotent. */
export function ensureDataDirs(): void {
  for (const d of [dataDir(), workbookDir(), backupDir(), logDir()]) fs.mkdirSync(d, { recursive: true });
}

/** ISO timestamp safe for filenames on every OS. */
export function fileStamp(d = new Date()): string {
  return d.toISOString().replace(/[:.]/g, '-');
}

/**
 * Copy `src` into the backups folder as `<basename>.<stamp><ext>` and prune old
 * copies of the same file beyond `keep`. Returns the backup path, or null when
 * `src` does not exist.
 */
export function backupFile(src: string, keep = 30): string | null {
  if (!fs.existsSync(src)) return null;
  fs.mkdirSync(backupDir(), { recursive: true });
  const ext = path.extname(src);
  const base = path.basename(src, ext);
  const dest = path.join(backupDir(), `${base}.${fileStamp()}${ext}`);
  fs.copyFileSync(src, dest);
  const prefix = `${base}.`;
  const siblings = fs
    .readdirSync(backupDir())
    .filter((f) => f.startsWith(prefix) && f.endsWith(ext))
    .sort();
  for (const old of siblings.slice(0, Math.max(0, siblings.length - keep))) {
    try { fs.unlinkSync(path.join(backupDir(), old)); } catch { /* best effort */ }
  }
  return dest;
}

/** Human-readable layout for the settings screen / About dialog. */
export function describeDataLayout() {
  return {
    dataDir: dataDir(),
    database: dbPath(),
    workbookDir: workbookDir(),
    backups: backupDir(),
    logs: logDir(),
    resources: resourcesDir(),
  };
}
