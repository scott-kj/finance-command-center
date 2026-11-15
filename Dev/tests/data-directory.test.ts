import { afterAll, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { migrateDataDirectory, selectDataDirectory } from '../desktop/data-directory';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fcc-data-directory-'));
afterAll(() => fs.rmSync(temporaryRoot, { recursive: true, force: true, maxRetries: 3 }));

it('uses standard app data for new users and retains an existing Windows 1.4.1 profile without copying it', () => {
  const homeDir = path.join(temporaryRoot, 'profile-selection');
  const defaultDir = path.join(homeDir, 'AppData', 'Roaming', 'finance-command-center');
  const previousDir = path.join(homeDir, 'OneDrive', 'Desktop', 'Drive', '6.Finance', '6.Management', 'finance-command-center');
  expect(selectDataDirectory(defaultDir, homeDir, 'win32', true)).toBe(defaultDir);
  fs.mkdirSync(previousDir, { recursive: true });
  expect(selectDataDirectory(defaultDir, homeDir, 'win32', true)).toBe(defaultDir);
  fs.writeFileSync(path.join(previousDir, 'local.db'), 'existing profile');
  expect(selectDataDirectory(defaultDir, homeDir, 'win32', true)).toBe(previousDir);
  expect(selectDataDirectory(defaultDir, homeDir, 'win32', false)).toBe(defaultDir);
  expect(selectDataDirectory(defaultDir, homeDir, 'linux', true)).toBe(defaultDir);
  expect(selectDataDirectory(defaultDir, homeDir, 'darwin', true)).toBe(defaultDir);
  expect(fs.existsSync(defaultDir)).toBe(false);
  expect(fs.readFileSync(path.join(previousDir, 'local.db'), 'utf8')).toBe('existing profile');
});

it('preserves WAL records and settings, rebases internal workbooks, and never overwrites an existing destination', () => {
  const source = path.join(temporaryRoot, 'Roaming', 'finance-command-center');
  const destination = path.join(temporaryRoot, 'OneDrive', 'เดสก์ท็อป', 'finance-command-center');
  const workbook = path.join(source, 'Ref File', 'Reference_Data_Master.xlsx');
  const externalWorkbook = path.join(temporaryRoot, 'external.xlsx');
  fs.mkdirSync(path.dirname(workbook), { recursive: true });
  fs.writeFileSync(workbook, 'master workbook');
  fs.mkdirSync(path.join(source, 'backups'));
  fs.writeFileSync(path.join(source, 'backups', 'saved.xlsx'), 'backup');
  fs.writeFileSync(path.join(source, 'window-state.json'), '{"width":1440}');
  fs.mkdirSync(destination, { recursive: true });
  const original = new DatabaseSync(path.join(source, 'local.db'));
  try {
    original.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE user_settings (id TEXT PRIMARY KEY, master_workbook_path TEXT, theme TEXT, pin_hash TEXT); CREATE TABLE assets (value INTEGER)');
    const insert = original.prepare('INSERT INTO user_settings VALUES (?, ?, ?, ?)');
    insert.run('internal', workbook, 'light', 'kept-hash');
    insert.run('external', externalWorkbook, 'dark', 'other-hash');
    original.exec('INSERT INTO assets VALUES (123456)');
    expect(fs.statSync(path.join(source, 'local.db-wal')).size).toBeGreaterThan(0);

    migrateDataDirectory(source, destination);
    const migrated = new DatabaseSync(path.join(destination, 'local.db'));
    try {
      expect(migrated.prepare('SELECT value FROM assets').get()?.value).toBe(123456);
      expect(migrated.prepare('SELECT * FROM user_settings WHERE id = ?').get('internal')).toMatchObject({
        master_workbook_path: path.join(destination, 'Ref File', 'Reference_Data_Master.xlsx'), theme: 'light', pin_hash: 'kept-hash',
      });
      expect(migrated.prepare('SELECT master_workbook_path FROM user_settings WHERE id = ?').get('external')?.master_workbook_path).toBe(externalWorkbook);
      migrated.exec('UPDATE assets SET value = 999');
    } finally { migrated.close(); }
    expect(fs.readFileSync(path.join(destination, 'backups', 'saved.xlsx'), 'utf8')).toBe('backup');
    expect(fs.readFileSync(path.join(destination, 'window-state.json'), 'utf8')).toBe('{"width":1440}');
    expect(fs.readFileSync(path.join(destination, 'Ref File', 'Reference_Data_Master.xlsx'), 'utf8')).toBe('master workbook');
    expect(original.prepare('SELECT master_workbook_path FROM user_settings WHERE id = ?').get('internal')?.master_workbook_path).toBe(workbook);

    migrateDataDirectory(source, destination);
    const reopened = new DatabaseSync(path.join(destination, 'local.db'), { readOnly: true });
    try { expect(reopened.prepare('SELECT value FROM assets').get()?.value).toBe(999); } finally { reopened.close(); }
    expect(fs.existsSync(workbook)).toBe(true);
  } finally { original.close(); }
});

it('leaves both folders intact on a conflict or invalid database and creates a fresh folder without legacy data', () => {
  const source = path.join(temporaryRoot, 'broken');
  const destination = path.join(temporaryRoot, 'conflict');
  fs.mkdirSync(source);
  fs.writeFileSync(path.join(source, 'local.db'), 'invalid database');
  fs.mkdirSync(destination);
  fs.writeFileSync(path.join(destination, 'keep.txt'), 'existing data');
  expect(() => migrateDataDirectory(source, destination)).toThrow('not empty');
  expect(fs.readFileSync(path.join(destination, 'keep.txt'), 'utf8')).toBe('existing data');
  const emptyDestination = path.join(temporaryRoot, 'failed-copy');
  expect(() => migrateDataDirectory(source, emptyDestination)).toThrow();
  expect(fs.existsSync(emptyDestination)).toBe(false);
  expect(fs.readFileSync(path.join(source, 'local.db'), 'utf8')).toBe('invalid database');
  expect(fs.readdirSync(temporaryRoot).some((file) => file.includes('.migration-'))).toBe(false);
  expect(() => migrateDataDirectory(source, path.join(source, 'nested'))).toThrow('outside');
  const fresh = path.join(temporaryRoot, 'fresh');
  migrateDataDirectory(path.join(temporaryRoot, 'missing'), fresh);
  expect(fs.readdirSync(fresh)).toEqual([]);
});
