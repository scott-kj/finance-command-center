// ─────────────────────────────────────────────────────────────
// server/investment-sync.ts — Investment_Portfolio_Summary.xlsx workflow
//
//   <workbook folder>/Investment_Portfolio_Summary.xlsx   (user drops the broker summary next to the master)
//        │  parseInvestmentSummary()                 domain/investment-summary.ts
//        ▼
//   local.db › investment_holdings                  (replaced in one transaction)
//        │  buildInvestmentSheet()                   domain/investments.ts
//        ▼
//   <master workbook> › Investment_Portfolio                (only that sheet; backup taken)
//
// Runs once on server start (src/server/bootstrap.ts) and on demand via
// POST /api/setup/investments/sync. Change detection: the summary file's
// mtime is compared with the last successful sync recorded in sync_log, so a
// restart with an unchanged file is a no-op — manual edits made in the grid
// are only replaced when the summary workbook is actually newer.
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import * as fs from 'fs';
import * as path from 'path';
import { and, desc, eq } from 'drizzle-orm';
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { parseInvestmentSummary, SUMMARY_FILE } from '@/domain/broker-summary';
import { deriveHolding, portfolioTotals } from '@/domain/portfolio-sheet';
import { writeInvestmentSheetToMaster, masterWorkbookPath } from '@/server/master-workbook';
import { summaryWorkbookPathFor } from './paths';
import { log } from './logger';
import { reconcileInvestmentAssets, type ReconcileResult } from './investment-reconcile';

const SYNC_DB_NAME = 'investment-summary';

/** The summary workbook is expected next to the master workbook. */
export async function summaryWorkbookPath(): Promise<string> {
  return summaryWorkbookPathFor(await masterWorkbookPath());
}

export interface InvestmentSyncResult {
  status: 'synced' | 'unchanged' | 'missing' | 'failed';
  file: string;
  fileModifiedAt: string | null;
  lastSyncedAt: string | null;
  holdings: number;
  totals: ReturnType<typeof portfolioTotals> | null;
  warnings: string[];
  masterBackupPath: string | null;
  /** Assets & Liabilities rows aligned to the new holding values */
  reconciled?: ReconcileResult | null;
  error?: string;
}

/** Most recent successful sync of the summary file, if any. */
async function lastInvestmentSync() {
  const [row] = await db.select().from(schema.syncLog)
    .where(and(eq(schema.syncLog.dbName, SYNC_DB_NAME), eq(schema.syncLog.status, 'success')))
    .orderBy(desc(schema.syncLog.id)).limit(1);
  return row ?? null;
}

/** Sync state without running anything — for the UI badge. */
export async function investmentSyncStatus() {
  await ensureDatabaseSchema();
  const SUMMARY_PATH = await summaryWorkbookPath();
  const exists = fs.existsSync(SUMMARY_PATH);
  const fileModifiedAt = exists ? fs.statSync(SUMMARY_PATH).mtime.toISOString() : null;
  const last = await lastInvestmentSync();
  // sync_log.error doubles as the "file mtime at sync" marker on success rows.
  const pending = exists && (!last || (last.error ?? '') !== fileModifiedAt);
  return { file: SUMMARY_FILE, path: SUMMARY_PATH, folder: path.dirname(SUMMARY_PATH), exists, fileModifiedAt, lastSyncedAt: last?.endedAt ?? null, holdings: last?.records ?? 0, pending };
}

/**
 * Run the workflow. `force` re-imports even when the file has not changed.
 * Never throws — every outcome is returned as a result and logged to sync_log.
 */
export async function syncInvestmentSummary(opts: { force?: boolean; source?: string } = {}): Promise<InvestmentSyncResult> {
  const source = opts.source ?? 'manual';
  const startedAt = new Date().toISOString();
  await ensureDatabaseSchema();
  const SUMMARY_PATH = await summaryWorkbookPath();

  if (!fs.existsSync(SUMMARY_PATH)) {
    return { status: 'missing', file: SUMMARY_FILE, fileModifiedAt: null, lastSyncedAt: (await lastInvestmentSync())?.endedAt ?? null, holdings: 0, totals: null, warnings: [`${SUMMARY_FILE} not found in ${path.dirname(SUMMARY_PATH)}`], masterBackupPath: null };
  }

  const stat = fs.statSync(SUMMARY_PATH);
  const fileModifiedAt = stat.mtime.toISOString();
  const last = await lastInvestmentSync();
  if (!opts.force && last && (last.error ?? '') === fileModifiedAt) {
    return { status: 'unchanged', file: SUMMARY_FILE, fileModifiedAt, lastSyncedAt: last.endedAt, holdings: last.records ?? 0, totals: null, warnings: [], masterBackupPath: null };
  }

  try {
    const wb = XLSX.read(fs.readFileSync(SUMMARY_PATH), { type: 'buffer' });
    const asOf = fileModifiedAt.slice(0, 10);
    const { rows, warnings, sheetsFound } = parseInvestmentSummary(wb, asOf);
    if (rows.length === 0) throw new Error(`No holdings found (sheets seen: ${sheetsFound.join(', ') || 'none'})`);

    // 1. local.db — replace atomically. The broker file carries no name / industry / notes, so those
    //    user-maintained columns are carried over from the existing row with the same id.
    const now = new Date().toISOString();
    const existing = new Map((await db.select().from(schema.investmentHoldings)).map((h) => [h.id, h]));
    for (const r of rows) {
      const prev = existing.get(r.id);
      if (prev) { r.name = r.name ?? prev.name; r.industry = r.industry ?? prev.industry; r.notes = r.notes ?? prev.notes; }
    }
    await db.transaction(async (tx) => {
      await tx.delete(schema.investmentHoldings);
      for (const r of rows) await tx.insert(schema.investmentHoldings).values({ ...r, syncedAt: now });
    });

    // 1b. Keep Assets_Liabilities in step with the new market values (balance sheet ⇄ portfolio).
    let reconciled: ReconcileResult | null = null;
    try { reconciled = await reconcileInvestmentAssets(); } catch (e) { warnings.push(`Assets & Liabilities were not updated: ${e instanceof Error ? e.message : String(e)}`); }

    // 2. Reference_Data_Master.xlsx › Investment_Portfolio (only that sheet)
    let masterBackupPath: string | null = null;
    try {
      masterBackupPath = (await writeInvestmentSheetToMaster(rows, asOf)).backupPath;
    } catch (e) {
      // DB is already updated — report the workbook problem but do not fail the sync.
      const msg = e instanceof Error ? e.message : String(e);
      warnings.push(/EBUSY|EPERM|EACCES/i.test(msg) ? 'Reference_Data_Master.xlsx is open in Excel or locked by OneDrive — sheet not written; press "Save to Master Data" later.' : `Could not write Reference_Data_Master.xlsx: ${msg}`);
    }

    const endedAt = new Date().toISOString();
    await db.insert(schema.syncLog).values({ source, dbName: SYNC_DB_NAME, status: 'success', records: rows.length, error: fileModifiedAt, startedAt, endedAt });
    const totals = portfolioTotals(rows.map(deriveHolding));
    log('investment-sync').info(`${source}: ${rows.length} holdings from ${SUMMARY_FILE} → local.db + Investment_Portfolio`, { modified: fileModifiedAt, total: totals.total });
    return { status: 'synced', file: SUMMARY_FILE, fileModifiedAt, lastSyncedAt: endedAt, holdings: rows.length, totals, warnings, masterBackupPath, reconciled };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await db.insert(schema.syncLog).values({ source, dbName: SYNC_DB_NAME, status: 'failed', records: 0, error, startedAt, endedAt: new Date().toISOString() }).catch(() => {});
    log('investment-sync').error('failed', { error });
    return { status: 'failed', file: SUMMARY_FILE, fileModifiedAt, lastSyncedAt: last?.endedAt ?? null, holdings: 0, totals: null, warnings: [], masterBackupPath: null, error };
  }
}
