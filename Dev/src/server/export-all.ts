// ─────────────────────────────────────────────────────────────
// server/export-all.ts — "Export all data" archive.
//
// Zips everything a user needs to move or restore their installation:
// local.db (fresh consistent copy), the master workbook, the broker
// summary workbook when present, the most recent backups and a manifest.
// ─────────────────────────────────────────────────────────────

import * as fs from 'fs';
import * as path from 'path';
import { getClient } from '@/db';
import { masterWorkbookPath } from './master-workbook';
import { summaryWorkbookPath } from './investment-sync';
import { backupDir, dbPath, fileStamp, describeDataLayout } from './paths';
import { buildZip, type ZipEntry } from './zip';
import { CURRENT_SCHEMA_VERSION } from '@/db/migrate';

const RECENT_BACKUPS = 5;

/** Build the export zip in memory. Returns the archive and its entry list. */
export async function buildExportArchive(): Promise<{ buffer: Buffer; fileName: string; entries: string[] }> {
  const entries: ZipEntry[] = [];
  const add = (name: string, file: string) => {
    if (!fs.existsSync(file)) return;
    entries.push({ name, data: fs.readFileSync(file), mtime: fs.statSync(file).mtime });
  };

  // Make sure everything in WAL has reached the main file before copying it.
  await getClient().execute('PRAGMA wal_checkpoint(FULL);').catch(() => {});
  add('local.db', dbPath());

  const master = await masterWorkbookPath();
  add(`workbooks/${path.basename(master)}`, master);
  const summary = await summaryWorkbookPath();
  add(`workbooks/${path.basename(summary)}`, summary);

  if (fs.existsSync(backupDir())) {
    const recent = fs.readdirSync(backupDir()).sort().reverse().slice(0, RECENT_BACKUPS * 2);
    for (const f of recent) add(`backups/${f}`, path.join(backupDir(), f));
  }

  const manifest = {
    exportedAt: new Date().toISOString(),
    appVersion: process.env.APP_VERSION ?? null,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    layout: describeDataLayout(),
    masterWorkbook: master,
    files: entries.map((e) => ({ name: e.name, bytes: e.data.length })),
    restore: 'Quit the app, copy local.db into APP_DATA_DIR and the workbook into its folder (or pick it in User Setup), then start the app.',
  };
  entries.push({ name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') });

  return { buffer: buildZip(entries), fileName: `finance-command-center-export-${fileStamp().slice(0, 19)}.zip`, entries: entries.map((e) => e.name) };
}
