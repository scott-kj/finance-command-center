// ─────────────────────────────────────────────────────────────
// server/investments.ts — Investment_Portfolio ⇄ local.db
//
//   • listInvestments()            rows + totals with derived THB figures
//   • importInvestmentsFromWorkbook(wb)  replace the table from a workbook's
//                                  Investment_Portfolio sheet (upload / master)
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import * as fs from 'fs';
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { deriveHolding, parseInvestmentSheet, portfolioTotals, type Holding, type PortfolioTotals } from '@/domain/portfolio-sheet';
import { masterWorkbookPath } from '@/server/master-workbook';

const SECTION_ORDER: Record<string, number> = { Fund: 0, Stock: 1, Cash: 2 };

/** Holdings with derived THB figures, in workbook order (funds → stocks → cash). */
export async function listInvestments(): Promise<{ rows: Holding[]; totals: PortfolioTotals }> {
  await ensureDatabaseSchema();
  const rows = await db.select().from(schema.investmentHoldings);
  const derived = rows.map(deriveHolding).sort((a, b) => (SECTION_ORDER[a.section] ?? 9) - (SECTION_ORDER[b.section] ?? 9) || a.symbol.localeCompare(b.symbol));
  return { rows: derived, totals: portfolioTotals(derived) };
}

export interface ImportInvestmentsResult {
  imported: number;
  warnings: string[];
  sheetFound: boolean;
}

/** Replace investment_holdings with the rows in `wb`'s Investment_Portfolio sheet. No-op when the sheet is absent. */
export async function importInvestmentsFromWorkbook(wb: XLSX.WorkBook, asOf?: string): Promise<ImportInvestmentsResult> {
  await ensureDatabaseSchema();
  const { rows, warnings } = parseInvestmentSheet(wb, asOf);
  const sheetFound = Boolean(wb.Sheets['Investment_Portfolio']);
  if (!sheetFound) return { imported: 0, warnings, sheetFound };
  const now = new Date().toISOString();
  // Sheets written before the industry column existed carry none — keep what the user already set.
  const existing = new Map((await db.select().from(schema.investmentHoldings)).map((h) => [h.id, h]));
  for (const r of rows) {
    const prev = existing.get(r.id);
    if (prev) { r.industry = r.industry ?? prev.industry; r.name = r.name ?? prev.name; r.notes = r.notes ?? prev.notes; }
  }
  await db.transaction(async (tx) => {
    await tx.delete(schema.investmentHoldings);
    for (const r of rows) await tx.insert(schema.investmentHoldings).values({ ...r, syncedAt: now });
  });
  return { imported: rows.length, warnings, sheetFound };
}

/** Import from the master workbook on disk. */
export async function importInvestmentsFromMaster(): Promise<ImportInvestmentsResult & { path: string }> {
  const MASTER_PATH = await masterWorkbookPath();
  if (!fs.existsSync(MASTER_PATH)) throw new Error(`Reference_Data_Master.xlsx was not found at ${MASTER_PATH}`);
  const wb = XLSX.read(fs.readFileSync(MASTER_PATH), { type: 'buffer' });
  const asOf = new Date(fs.statSync(MASTER_PATH).mtime).toISOString().slice(0, 10);
  return { ...(await importInvestmentsFromWorkbook(wb, asOf)), path: MASTER_PATH };
}
