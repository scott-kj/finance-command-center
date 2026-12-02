// ─────────────────────────────────────────────────────────────
// domain/kpi.ts — headline KPI row derived from the portfolio snapshot.
//
// Pure mapping: nothing is computed here, every value is read from the
// engine output so the cached kpi_snapshots row can never drift from
// /api/portfolio/unified.
//
// The KpiFigures property names map 1:1 onto the kpi_snapshots columns,
// which are frozen by migration 0000 (src/db/migrations/0000_*.sql) —
// renaming a field here requires a new migration step.
// ─────────────────────────────────────────────────────────────

import type { PortfolioSnapshot } from './snapshot';

export interface KpiFigures {
  totalGrossInflow: number;
  totalGrossOutflow: number;
  monthlySurplus: number;
  grossRentalRevenue: number;
  totalMortgageExpense: number;
  netRentalCashFlow: number;
  livingExpenses: number;
  dcaInvestments: number;
  totalNetWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  /** Ratios are DECIMALS; 0 when not computable (columns are NOT NULL). */
  debtToAssetRatio: number;
  dscr: number;
  capRate: number;
  occupancyRate: number;
}

/** Same shape with the ratios left as `Ratio` (null when not computable) — what /api/kpis emits on the live path. */
export type KpiFiguresNullable = Omit<KpiFigures, 'debtToAssetRatio' | 'dscr' | 'capRate' | 'occupancyRate'> & {
  debtToAssetRatio: number | null;
  dscr: number | null;
  capRate: number | null;
  occupancyRate: number | null;
};

/** Flatten the engine snapshot into the kpi_snapshots column set (ratios coerced to 0 for the NOT NULL columns). */
export function kpiFiguresFromSnapshot(s: PortfolioSnapshot): KpiFigures {
  const n = kpiFiguresFromSnapshotNullable(s);
  return {
    ...n,
    debtToAssetRatio: n.debtToAssetRatio ?? 0,
    dscr: n.dscr ?? 0,
    capRate: n.capRate ?? 0,
    occupancyRate: n.occupancyRate ?? 0,
  };
}

/** Flatten the engine snapshot keeping null ratios as null (live /api/kpis response). Key order matches KpiFigures. */
export function kpiFiguresFromSnapshotNullable(s: PortfolioSnapshot): KpiFiguresNullable {
  const { cashflow: cf, balanceSheet: bs, realEstate: re } = s;
  return {
    totalGrossInflow: cf.grossInflow,
    totalGrossOutflow: cf.grossOutflow,
    monthlySurplus: cf.liquidSurplus,
    grossRentalRevenue: cf.grossRentalRevenue,
    totalMortgageExpense: cf.mortgageExpense,
    netRentalCashFlow: cf.netRentalCashFlow,
    livingExpenses: cf.livingExpenses,
    dcaInvestments: cf.dcaInvestments,
    totalNetWorth: bs.netWorth,
    totalAssets: bs.totalAssets,
    totalLiabilities: bs.totalLiabilities,
    debtToAssetRatio: bs.debtToAssetRatio,
    dscr: re.dscr,
    capRate: re.capRate,
    occupancyRate: re.occupancyRate,
  };
}
