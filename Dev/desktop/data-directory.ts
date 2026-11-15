import * as fs from 'node:fs';
import * as path from 'node:path';

// Node's loader also works with test runners that predate the node:sqlite import.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

/** Retain an existing 1.4.1 profile; fresh installs use Electron's per-user app data. */
export function selectDataDirectory(defaultDir: string, homeDir: string, platform: NodeJS.Platform, packaged: boolean): string {
  const previousDir = path.join(homeDir, 'OneDrive', 'Desktop', 'Drive', '6.Finance', '6.Management', 'finance-command-center');
  return packaged && platform === 'win32' && fs.existsSync(path.join(previousDir, 'local.db'))
    ? previousDir
    : defaultDir;
}

/** Copy once, leaving the old folder intact. The caller holds the legacy app's instance lock. */
export function migrateDataDirectory(legacyDir: string, destinationDir: string): void {
  const source = path.resolve(legacyDir);
  const destination = path.resolve(destinationDir);
  const relative = path.relative(source, destination);
  if (!relative) return;
  if (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative)) {
    throw new Error('The new data folder must be outside the old data folder.');
  }
  if (fs.existsSync(path.join(destination, 'local.db'))) return;
  if (fs.existsSync(destination) && fs.readdirSync(destination).length > 0) {
    throw new Error(`The new data folder is not empty and has no local.db: ${destination}`);
  }
  if (!fs.existsSync(source)) {
    fs.mkdirSync(destination, { recursive: true });
    return;
  }

  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const staging = fs.mkdtempSync(`${destination}.migration-`);
  try {
    fs.cpSync(source, staging, {
      recursive: true,
      filter: (file) => path.dirname(file) !== source
        || !/^(local\.db(?:-wal|-shm|-journal)?|SingletonLock|SingletonCookie|SingletonSocket)$/.test(path.basename(file)),
    });
    const oldDatabase = path.join(source, 'local.db');
    if (fs.existsSync(oldDatabase)) {
      // SQLite takes a consistent snapshot, including committed records still in the WAL.
      const oldDb = new DatabaseSync(oldDatabase, { readOnly: true });
      try {
        oldDb.exec('PRAGMA busy_timeout = 5000');
        oldDb.prepare('VACUUM INTO ?').run(path.join(staging, 'local.db'));
      } finally { oldDb.close(); }

      const newDb = new DatabaseSync(path.join(staging, 'local.db'));
      try {
        const checks = newDb.prepare('PRAGMA quick_check').all();
        if (checks.length !== 1 || checks[0].quick_check !== 'ok') {
          throw new Error('The copied database did not pass its integrity check.');
        }
        const columns = newDb.prepare('PRAGMA table_info(user_settings)').all();
        if (columns.some((column) => column.name === 'master_workbook_path')) {
          const rows = newDb.prepare('SELECT id, master_workbook_path FROM user_settings').all();
          for (const row of rows) {
            if (typeof row.master_workbook_path !== 'string' || !path.isAbsolute(row.master_workbook_path)) continue;
            const workbook = path.relative(source, row.master_workbook_path);
            if (!workbook || workbook === '..' || workbook.startsWith(`..${path.sep}`) || path.isAbsolute(workbook)) continue;
            newDb.prepare('UPDATE user_settings SET master_workbook_path = ? WHERE id = ?')
              .run(path.join(destination, workbook), row.id);
          }
        }
      } finally { newDb.close(); }
    }
    // Only an empty destination may be replaced; rename publishes the complete copy at once.
    if (fs.existsSync(destination)) fs.rmdirSync(destination);
    fs.renameSync(staging, destination);
  } finally {
    // staging is a unique sibling created above, never the source or destination itself.
    if (path.dirname(staging) === path.dirname(destination) && staging.startsWith(`${destination}.migration-`)) {
      fs.rmSync(staging, { recursive: true, force: true, maxRetries: 3 });
    }
  }
}
