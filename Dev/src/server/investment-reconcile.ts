// ─────────────────────────────────────────────────────────────
// server/investment-reconcile.ts — Investment_Portfolio → Assets_Liabilities
//
// The balance sheet (Assets_Liabilities) and the broker holdings
// (Investment_Portfolio) describe the same money. The engine links them by
// symbol (domain/engine.ts computeInvestments); this module pushes the
// portfolio's market values into the linked asset rows so net worth, the
// Investments page and the Edit-records grid never drift apart.
//
//   • runs after every summary sync (server/investment-sync.ts)
//   • on demand: POST /api/setup/investments/reconcile (Data quality tab)
//
// Only linked rows are touched: current_value ← market value (THB),
// purchase_value ← cost (THB). Unlinked asset rows are reported, never
// invented, because the user may track them elsewhere on purpose.
// ─────────────────────────────────────────────────────────────

import { eq } from 'drizzle-orm';
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { computeInvestments } from '@/domain/engine';
import { normalizeAsset } from '@/domain/normalize';
import { deriveHolding, normalizeHoldingInput } from '@/domain/holdings';
import { log } from './logger';

export interface ReconcileChange {
  assetId: string;
  assetName: string;
  symbol: string;
  before: number;
  after: number;
}

export interface ReconcileResult {
  /** Asset rows whose value moved */
  updated: ReconcileChange[];
  /** Linked rows that already matched */
  unchanged: number;
  /** Holdings with no asset row (nothing written) */
  unlinkedHoldings: string[];
  /** Investment asset rows with no holding (nothing written) */
  unlinkedAssets: string[];
  ranAt: string;
}

/** Align linked Assets_Liabilities rows with the Investment Portfolio's current THB values. */
export async function reconcileInvestmentAssets(): Promise<ReconcileResult> {
  await ensureDatabaseSchema();
  const [assetRows, holdingRows] = await Promise.all([db.select().from(schema.assets), db.select().from(schema.investmentHoldings)]);
  const assets = assetRows.map((a) => normalizeAsset(a as unknown as Record<string, unknown>));
  const holdings = holdingRows.map((h) => deriveHolding(normalizeHoldingInput({ ...h, name: h.name ?? null })));
  const integrity = computeInvestments(holdings, assets, []);

  const now = new Date().toISOString();
  const updated: ReconcileChange[] = [];
  let unchanged = 0;

  const writes: Array<{ id: string; name: string; symbol: string; before: number; value: number; cost: number }> = [];
  for (const link of integrity.links) {
    if (!link.asset) continue;
    writes.push({ id: link.asset.id, name: link.asset.name, symbol: link.holding.symbol, before: link.asset.currentValue, value: link.holding.marketValueThb, cost: link.holding.costAmountThb });
  }
  if (integrity.cash.asset) {
    writes.push({ id: integrity.cash.asset.id, name: integrity.cash.asset.name, symbol: 'Cash wallets', before: integrity.cash.asset.currentValue, value: integrity.cash.holdingsCash, cost: integrity.cash.holdingsCash });
  }

  for (const w of writes) {
    if (Math.abs(w.before - w.value) <= 0.005) { unchanged++; continue; }
    await db.update(schema.assets)
      .set({ currentValue: w.value, purchaseValue: w.cost, lastUpdated: now.slice(0, 10), syncedAt: now })
      .where(eq(schema.assets.id, w.id));
    updated.push({ assetId: w.id, assetName: w.name, symbol: w.symbol, before: w.before, after: w.value });
  }

  const result: ReconcileResult = {
    updated,
    unchanged,
    unlinkedHoldings: integrity.links.filter((l) => !l.asset).map((l) => l.holding.symbol),
    unlinkedAssets: integrity.assetsWithoutHolding.map((a) => a.name),
    ranAt: now,
  };
  if (updated.length > 0) log('investment-reconcile').info(`${updated.length} asset row(s) aligned to the Investment Portfolio`, { ids: updated.map((u) => u.assetId) });
  return result;
}
