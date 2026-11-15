/** Runtime migrator on a temporary database, and the export ZIP writer. */
import { describe, it, expect, afterAll } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { createClient } from '@libsql/client';
import { buildZip, crc32 } from '@/server/zip';

// Exercise URL escaping on every host, including Windows drive-letter paths.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fcc-test-#% space-'));
const originalDataDir = process.env.APP_DATA_DIR;
process.env.APP_DATA_DIR = tmp;

/**
 * Windows keeps SQLite files locked until the libsql client is garbage-collected, so a
 * synchronous delete can fail with EPERM even after client.close(). Retry briefly, then give up
 * quietly — a leftover temp folder is not a test failure.
 */
afterAll(async () => {
  if (originalDataDir === undefined) delete process.env.APP_DATA_DIR;
  else process.env.APP_DATA_DIR = originalDataDir;
  for (let attempt = 0; attempt < 5; attempt++) {
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); return; }
    catch { await new Promise((r) => setTimeout(r, 300)); }
  }
});

describe('runMigrations', () => {
  it('creates a fresh database at the current schema version, idempotently', async () => {
    const { runMigrations, CURRENT_SCHEMA_VERSION } = await import('@/db/migrate');
    const { dbUrl, dbPath } = await import('@/server/paths');
    const client = createClient({ url: dbUrl() });
    const first = await runMigrations(client);
    expect(first.from).toBe(0);
    expect(first.to).toBe(CURRENT_SCHEMA_VERSION);
    expect(first.applied.length).toBe(CURRENT_SCHEMA_VERSION);
    expect(first.backupPath).toBeNull(); // nothing to back up on a brand-new file
    const cols = await client.execute(`PRAGMA table_info(user_settings)`);
    const names = cols.rows.map((r) => String(r.name));
    expect(names).toEqual(expect.arrayContaining(['pin_hash', 'pin_enabled', 'master_workbook_path', 'locale']));
    const second = await runMigrations(client);
    expect(second.applied).toHaveLength(0);
    expect(second.from).toBe(CURRENT_SCHEMA_VERSION);
    expect(fs.existsSync(dbPath())).toBe(true);
    client.close();
  });

  it('backs up a pre-existing unversioned database before migrating it', async () => {
    const { runMigrations } = await import('@/db/migrate');
    const { backupDir, dbUrl } = await import('@/server/paths');
    const legacy = path.join(tmp, 'legacy');
    fs.mkdirSync(legacy);
    process.env.APP_DATA_DIR = legacy;
    const client = createClient({ url: dbUrl() });
    await client.execute(`CREATE TABLE assets (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, type TEXT NOT NULL, current_value REAL NOT NULL, purchase_value REAL NOT NULL)`);
    await client.execute(`INSERT INTO assets VALUES ('x', 'Loan', 'Real Estate', 'Liability', -500, 500)`);
    const r = await runMigrations(client);
    expect(r.from).toBe(0);
    expect(r.backupPath).not.toBeNull();
    expect(fs.existsSync(backupDir())).toBe(true);
    const row = await client.execute(`SELECT current_value, synced_at FROM assets`);
    expect(Number(row.rows[0].current_value)).toBe(500); // normalised to a magnitude, legacy column added
    client.close();
    process.env.APP_DATA_DIR = tmp;
  });
});

describe('buildZip', () => {
  it('writes a valid archive with correct CRCs and entry count', () => {
    const entries = [{ name: 'a.txt', data: Buffer.from('hello world') }, { name: 'dir/b.bin', data: Buffer.alloc(5000, 1) }];
    const zip = buildZip(entries);
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    expect(zip.readUInt32LE(zip.length - 22)).toBe(0x06054b50);
    expect(zip.readUInt16LE(zip.length - 22 + 10)).toBe(2);
    expect(crc32(Buffer.from('hello world'))).toBe(0x0d4a1185);
  });
});
