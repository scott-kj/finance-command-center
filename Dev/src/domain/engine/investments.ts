// ─────────────────────────────────────────────────────────────
// domain/engine/investments.ts — 8. Investment portfolio ⇄ balance sheet ⇄ ledger
//
// Cross-checks holdings against Assets_Liabilities rows and ledger DCA rows and
// summarises exposure by industry.
// Pure, deterministic, side-effect free; see docs/FORMULAS.md.
// ─────────────────────────────────────────────────────────────

import type { Transaction } from '@/domain/types';
import type { NormalizedAsset } from '../normalize';
import { portfolioTotals, type Holding, type PortfolioTotals } from '../holdings';
import type { DataWarning } from './shared';

export const UNCLASSIFIED_INDUSTRY = 'Unclassified';

export interface IndustrySlice {
  industry: string;
  value: number;
  /** Share of invested (non-cash) holdings, decimal */
  weight: number;
  count: number;
  symbols: string[];
}

export interface HoldingLink {
  holding: Holding;
  /** Assets_Liabilities row that represents this holding on the balance sheet, if any */
  asset: NormalizedAsset | null;
  /** Δ = asset current value − holding market value (THB); null when unlinked */
  valueDifference: number | null;
  /** Monthly-ledger DCA rows that feed this holding (current schedule only) */
  ledgerRows: Transaction[];
  /** Σ |amount| of `ledgerRows` */
  monthlyDca: number;
}

export interface InvestmentIntegrity {
  /** Holdings with derived THB figures (funds → stocks → cash) */
  holdings: Holding[];
  totals: PortfolioTotals;
  links: HoldingLink[];
  /** Investment-category asset rows that no holding explains */
  assetsWithoutHolding: NormalizedAsset[];
  /** Ledger Investment rows that match no holding (GPF / cooperative rows are excluded — they are not broker holdings) */
  ledgerRowsWithoutHolding: Transaction[];
  /** Cash wallets vs the brokerage-cash asset row */
  cash: { holdingsCash: number; asset: NormalizedAsset | null; valueDifference: number | null };
  /** Value of all Investment-category asset rows vs Σ holdings (funds + stocks) */
  reconciliation: { assetsValue: number; holdingsValue: number; difference: number; linkedCount: number; holdingCount: number };
  /** Exposure by industry over funds + stocks (cash excluded), largest first */
  byIndustry: IndustrySlice[];
  /** Largest industry weight and Herfindahl index over industries */
  industryConcentration: { industry: string | null; weight: number; hhi: number };
  /** Share of invested holdings with no industry set */
  unclassifiedWeight: number;
  warnings: DataWarning[];
}

const symbolTokens = (symbol: string): string[] => {
  const raw = symbol.trim();
  const base = raw.replace(/\(.*?\)/g, '').trim(); // "SCBNDQ(A)" → "SCBNDQ"
  return Array.from(new Set([raw, base].filter((t) => t.length >= 3)));
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when `text` mentions the holding's symbol as a whole token (case-insensitive). Exported for tests. @devonly */
export function mentionsSymbol(text: string, symbol: string): boolean {
  const t = text.toLowerCase();
  return symbolTokens(symbol).some((tok) => new RegExp(`(^|[^a-z0-9])${esc(tok.toLowerCase())}([^a-z0-9]|$)`).test(t));
}

/** Is this asset row the balance-sheet counterpart of a broker cash wallet? */
function isBrokerageCashAsset(a: NormalizedAsset): boolean {
  return a.type === 'Asset' && a.category === 'Cash' && /broker|wallet|port|พอร์ต/i.test(`${a.name} ${a.notes ?? ''}`);
}

/**
 * Cross-check the three places an investment appears — Investment_Portfolio (holdings),
 * Assets_Liabilities (balance-sheet value) and the monthly ledger (DCA) — and summarise the
 * portfolio's exposure by industry. Pure.
 */
export function computeInvestments(holdingsIn: Holding[], assets: NormalizedAsset[], ledger: Transaction[]): InvestmentIntegrity {
  const warnings: DataWarning[] = [];
  const order: Record<string, number> = { Fund: 0, Stock: 1, Cash: 2 };
  const holdings = [...holdingsIn].sort((a, b) => (order[a.section] ?? 9) - (order[b.section] ?? 9) || b.marketValueThb - a.marketValueThb);
  const totals = portfolioTotals(holdings);

  const investmentAssets = assets.filter((a) => a.type === 'Asset' && a.category === 'Investment');
  const scheduleRows = ledger.filter((t) => t.type === 'Investment' && (t.scheduleRole === undefined || t.scheduleRole === 'current' || t.scheduleRole === 'carried'));
  const usedAssets = new Set<string>();
  const usedLedger = new Set<string>();

  const links: HoldingLink[] = holdings.filter((h) => h.section !== 'Cash').map((h) => {
    const asset = investmentAssets.find((a) => !usedAssets.has(a.id) && mentionsSymbol(`${a.name} ${a.notes ?? ''}`, h.symbol)) ?? null;
    if (asset) usedAssets.add(asset.id);
    const ledgerRows = scheduleRows.filter((t) => !usedLedger.has(t.id) && mentionsSymbol(t.description, h.symbol));
    for (const t of ledgerRows) usedLedger.add(t.id);
    const valueDifference = asset ? asset.currentValue - h.marketValueThb : null;
    if (!asset) {
      warnings.push({ code: 'HOLDING_WITHOUT_ASSET_ROW', severity: 'warning', message: `${h.symbol} (${h.section}) is in the Investment Portfolio but has no Assets & Liabilities row — its ฿${h.marketValueThb.toLocaleString()} is missing from net worth. Add an Investment asset row whose name contains "${h.symbol}".`, context: { holdingId: h.id } });
    } else if (valueDifference !== null && Math.abs(valueDifference) > 1) {
      warnings.push({ code: 'HOLDING_VALUE_MISMATCH', severity: 'warning', message: `${h.symbol}: Assets & Liabilities carries ฿${asset.currentValue.toLocaleString()} but the Investment Portfolio values it at ฿${h.marketValueThb.toLocaleString()} (${valueDifference > 0 ? '+' : ''}฿${valueDifference.toLocaleString()}). Use "Sync assets from portfolio" in Data quality to align them.`, context: { holdingId: h.id, assetId: asset.id } });
    }
    return { holding: h, asset, valueDifference, ledgerRows, monthlyDca: ledgerRows.reduce((s, t) => s + Math.abs(t.amount), 0) };
  });

  const assetsWithoutHolding = investmentAssets.filter((a) => !usedAssets.has(a.id));
  for (const a of assetsWithoutHolding) {
    warnings.push({ code: 'ASSET_WITHOUT_HOLDING', severity: 'info', message: `Asset row "${a.name}" (฿${a.currentValue.toLocaleString()}) is not backed by any Investment Portfolio holding — its value is maintained by hand.`, context: { assetId: a.id } });
  }

  const ledgerRowsWithoutHolding = scheduleRows.filter((t) => !usedLedger.has(t.id) && !/gpf|กบข|สหกรณ์|coop|cooperative/i.test(`${t.description} ${t.category}`));
  for (const t of ledgerRowsWithoutHolding) {
    warnings.push({ code: 'DCA_WITHOUT_HOLDING', severity: 'info', message: `Ledger row "${t.description}" (฿${Math.abs(t.amount).toLocaleString()}/mo) does not name any Investment Portfolio holding — the DCA cannot be attributed to a fund or stock.`, context: { transactionId: t.id } });
  }

  const holdingsCash = totals.cash;
  const cashAsset = holdings.some((h) => h.section === 'Cash') ? assets.find(isBrokerageCashAsset) ?? null : null;
  const cashDiff = cashAsset ? cashAsset.currentValue - holdingsCash : null;
  if (holdingsCash > 0 && !cashAsset) {
    warnings.push({ code: 'BROKERAGE_CASH_WITHOUT_ASSET_ROW', severity: 'info', message: `Cash wallets in the Investment Portfolio total ฿${holdingsCash.toLocaleString()} but no Cash asset row mentions a brokerage wallet.` });
  } else if (cashDiff !== null && Math.abs(cashDiff) > 1) {
    warnings.push({ code: 'BROKERAGE_CASH_MISMATCH', severity: 'warning', message: `Brokerage cash: Assets & Liabilities says ฿${cashAsset!.currentValue.toLocaleString()}, Investment Portfolio wallets total ฿${holdingsCash.toLocaleString()}.`, context: { assetId: cashAsset!.id } });
  }

  // Industry exposure (invested holdings only)
  const invested = holdings.filter((h) => h.section !== 'Cash');
  const investedValue = invested.reduce((s, h) => s + h.marketValueThb, 0);
  const byInd = new Map<string, { value: number; count: number; symbols: string[] }>();
  for (const h of invested) {
    const key = (h.industry ?? '').trim() || UNCLASSIFIED_INDUSTRY;
    const cur = byInd.get(key) ?? { value: 0, count: 0, symbols: [] };
    byInd.set(key, { value: cur.value + h.marketValueThb, count: cur.count + 1, symbols: [...cur.symbols, h.symbol] });
  }
  const byIndustry: IndustrySlice[] = Array.from(byInd.entries())
    .map(([industry, v]) => ({ industry, ...v, weight: investedValue > 0 ? v.value / investedValue : 0 }))
    .sort((a, b) => b.value - a.value);
  const classified = byIndustry.filter((s) => s.industry !== UNCLASSIFIED_INDUSTRY);
  const topInd = classified[0];
  const unclassifiedWeight = byIndustry.find((s) => s.industry === UNCLASSIFIED_INDUSTRY)?.weight ?? 0;
  if (unclassifiedWeight > 0) {
    warnings.push({ code: 'HOLDINGS_WITHOUT_INDUSTRY', severity: 'info', message: `${Math.round(unclassifiedWeight * 100)}% of invested holdings have no industry set (Edit records → Investment portfolio → Industry), so sector concentration is understated.` });
  }
  if (topInd && topInd.weight >= 0.5) {
    warnings.push({ code: 'INDUSTRY_CONCENTRATION', severity: 'info', message: `${Math.round(topInd.weight * 100)}% of invested holdings sit in one industry (${topInd.industry}: ${topInd.symbols.join(', ')}).` });
  }

  const linkedAssetsValue = links.reduce((s, l) => s + (l.asset?.currentValue ?? 0), 0);
  return {
    holdings,
    totals,
    links,
    assetsWithoutHolding,
    ledgerRowsWithoutHolding,
    cash: { holdingsCash, asset: cashAsset, valueDifference: cashDiff },
    reconciliation: {
      assetsValue: investmentAssets.reduce((s, a) => s + a.currentValue, 0),
      holdingsValue: totals.funds + totals.stocks,
      difference: linkedAssetsValue - links.reduce((s, l) => s + l.holding.marketValueThb, 0),
      linkedCount: links.filter((l) => l.asset).length,
      holdingCount: links.length,
    },
    byIndustry,
    industryConcentration: { industry: topInd?.industry ?? null, weight: topInd?.weight ?? 0, hhi: byIndustry.reduce((s, x) => s + x.weight * x.weight, 0) },
    unclassifiedWeight,
    warnings,
  };
}
