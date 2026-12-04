import { afterAll, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { createClient } from '@libsql/client';

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fcc-accounting-upgrade-'));
const previousDataDir = process.env.APP_DATA_DIR;
process.env.APP_DATA_DIR = temp;
afterAll(() => {
  if (previousDataDir === undefined) delete process.env.APP_DATA_DIR;
  else process.env.APP_DATA_DIR = previousDataDir;
  try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch { /* Windows driver lock */ }
});

it('upgrades v3 without losing existing data and backs up committed WAL rows', async () => {
  const { runMigrations } = await import('@/db/migrate');
  const { dbUrl } = await import('@/server/paths');
  const client = createClient({ url: dbUrl() });
  try {
    await runMigrations(client);
    await client.execute('DROP TABLE accounting_transactions');
    await client.execute('DROP TABLE accounting_wallets');
    await client.execute("UPDATE app_meta SET value = '3' WHERE key = 'schema_version'");
    await client.execute('CREATE TABLE migration_probe (value TEXT NOT NULL)');
    await client.execute('PRAGMA wal_checkpoint(TRUNCATE)');
    await client.execute('PRAGMA wal_autocheckpoint = 0');
    await client.execute("INSERT INTO migration_probe VALUES ('committed in WAL')");
    const migration = await runMigrations(client);
    expect(migration).toMatchObject({ from: 3, to: 4 });
    expect(migration.backupPath).toBeTruthy();
    expect((await client.execute('SELECT value FROM migration_probe')).rows[0].value).toBe('committed in WAL');
    const backup = createClient({ url: pathToFileURL(migration.backupPath!).href });
    try {
      expect((await backup.execute('SELECT value FROM migration_probe')).rows[0].value).toBe('committed in WAL');
      expect((await backup.execute("SELECT value FROM app_meta WHERE key = 'schema_version'")).rows[0].value).toBe('3');
    } finally { backup.close(); }
    const columns = (await client.execute('PRAGMA table_info(accounting_transactions)')).rows.map((row) => row.name);
    expect(columns).toEqual(expect.arrayContaining(['with_person', 'event', 'members', 'exclude_from_report', 'amount_minor']));
    expect((await runMigrations(client)).applied).toEqual([]);
  } finally { client.close(); }
});
