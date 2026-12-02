// ─────────────────────────────────────────────────────────────
// domain/holdings.ts — Investment_Portfolio holdings (pure, no xlsx).
//
// The database stores only *inputs* (units, average cost, price, FX rate).
// Everything the workbook shows as a formula (cost in THB, market value,
// unrealised P/L) is derived here so the website, the API and the
// Investment_Portfolio sheet can never disagree. Kept free of the xlsx
// dependency so the engine and client bundles can import it.
// ─────────────────────────────────────────────────────────────

export type InvestmentSection = 'Fund' | 'Stock' | 'Cash';

export interface HoldingInput {
  id: string;
  section: string;
  symbol: string;
  name?: string | null;
  currency: string;
  units: number;
  avgCostCcy: number;
  priceCcy: number;
  exchangeRateThb: number;
  accountNo?: string | null;
  /** Sector / industry the holding is exposed to (free text, e.g. 'Technology', 'Semiconductors', 'Broad market'). */
  industry?: string | null;
  asOf?: string | null;
  notes?: string | null;
}

export interface HoldingDerived {
  costAmountCcy: number;
  costAmountThb: number;
  marketValueCcy: number;
  marketValueThb: number;
  unrealizedPlThb: number;
  /** Decimal, e.g. 0.05 = +5% */
  unrealizedPlPct: number;
}

export type Holding = HoldingInput & HoldingDerived;

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Cash wallets: the balance is the unit count, cost and price are exactly 1. */
export function normalizeHoldingInput<T extends Partial<HoldingInput>>(h: T): T {
  if (h.section !== 'Cash') return h;
  return { ...h, avgCostCcy: 1, priceCcy: 1 };
}

/** Add derived THB figures (cost, market value, unrealised P/L and %) to a holding input. */
export function deriveHolding(h: HoldingInput): Holding {
  const fx = h.exchangeRateThb > 0 ? h.exchangeRateThb : 1;
  const costAmountCcy = h.units * h.avgCostCcy;
  const marketValueCcy = h.units * h.priceCcy;
  const costAmountThb = costAmountCcy * fx;
  const marketValueThb = marketValueCcy * fx;
  const unrealizedPlThb = marketValueThb - costAmountThb;
  return {
    ...h,
    costAmountCcy: r2(costAmountCcy),
    costAmountThb: r2(costAmountThb),
    marketValueCcy: r2(marketValueCcy),
    marketValueThb: r2(marketValueThb),
    unrealizedPlThb: r2(unrealizedPlThb),
    unrealizedPlPct: costAmountThb > 0 ? unrealizedPlThb / costAmountThb : 0,
  };
}

export interface PortfolioTotals {
  funds: number;
  stocks: number;
  cash: number;
  total: number;
  costThb: number;
  unrealizedPlThb: number;
  unrealizedPlPct: number;
}

/** Totals by section (funds / stocks / cash) and overall, with cost basis and unrealised P/L (cash excluded). */
export function portfolioTotals(rows: Holding[]): PortfolioTotals {
  const sum = (s: InvestmentSection) => rows.filter((r) => r.section === s).reduce((a, r) => a + r.marketValueThb, 0);
  const funds = sum('Fund'), stocks = sum('Stock'), cash = sum('Cash');
  const invested = rows.filter((r) => r.section !== 'Cash');
  const costThb = invested.reduce((a, r) => a + r.costAmountThb, 0);
  const pl = invested.reduce((a, r) => a + r.unrealizedPlThb, 0);
  return { funds: r2(funds), stocks: r2(stocks), cash: r2(cash), total: r2(funds + stocks + cash), costThb: r2(costThb), unrealizedPlThb: r2(pl), unrealizedPlPct: costThb > 0 ? pl / costThb : 0 };
}
