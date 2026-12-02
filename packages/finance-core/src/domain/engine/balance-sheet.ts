// ─────────────────────────────────────────────────────────────
// domain/engine/balance-sheet.ts — 1. Balance sheet
//
// Assets, liabilities, net worth, liquidity tiers, allocation, yield and concentration.
// Pure, deterministic, side-effect free; see docs/FORMULAS.md.
// ─────────────────────────────────────────────────────────────

import type { NormalizedAsset, NormalizedProperty, CanonicalAssetCategory } from '../normalize';
import { matchAssetToProperty } from '../normalize';
import { safeDiv, type DataWarning, type Ratio } from './shared';

export interface AllocationSlice {
  category: CanonicalAssetCategory;
  value: number;
  /** Share of total assets, decimal 0–1 */
  weight: number;
  count: number;
}

export interface BalanceSheet {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  /** totalLiabilities / totalAssets (decimal) */
  debtToAssetRatio: Ratio;
  /** totalAssets / netWorth (x) */
  equityMultiplier: Ratio;
  /** Liquidity tiers (THB) */
  tiers: { liquidCash: number; semiLiquid: number; illiquid: number };
  /** Months of gross outflow covered by liquid cash — filled by snapshot once cashflow is known */
  allocation: AllocationSlice[];
  /** Same buckets with Real Estate removed; `weight` is the share of non-real-estate assets. */
  allocationExRealEstate: AllocationSlice[];
  /** Σ non-real-estate asset value (denominator of `allocationExRealEstate`). */
  totalAssetsExRealEstate: number;
  /**
   * Value-weighted expected yield p.a. (decimal) of the asset side. Income properties are taken
   * at their gross rental yield (rent×12 ÷ market value), everything else at its
   * `effectiveGrowthRate` (growth rate, else interest rate). Null when there are no assets.
   */
  overallYield: Ratio;
  /** Same, excluding real estate — the yield of the investable (liquid + semi-liquid) holdings. */
  holdingsYield: Ratio;
  /** Largest single-category weight (decimal) */
  concentration: { category: CanonicalAssetCategory | null; weight: number };
  /** Herfindahl–Hirschman index over canonical asset categories (0–1) */
  hhi: number;
  /** Weighted average cost of debt, decimal (interest-bearing liabilities only) */
  weightedAvgCostOfDebt: Ratio;
  liabilities: Array<{ id: string; name: string; category: string; balance: number; interestRate: number }>;
  /** Income properties that were valued from the Properties sheet rather than the asset row */
  reconciledProperties: Array<{ propertyId: string; assetId: string | null; assetValue: number | null; propertyValue: number }>;
  warnings: DataWarning[];
}

/**
 * Balance-sheet basis:
 *   • Income properties (matched to a Properties row) are carried at Properties.market_value.
 *     If an Assets_Liabilities row exists for the same unit with a different value, the
 *     Properties value wins and a reconciliation warning is emitted.
 *   • Every other asset row is carried at its own current value.
 *   • Liabilities are magnitudes (normalize.ts guarantees this).
 */
export function computeBalanceSheet(assets: NormalizedAsset[], properties: NormalizedProperty[]): BalanceSheet {
  const warnings: DataWarning[] = [];
  const byCategory = new Map<CanonicalAssetCategory, { value: number; count: number }>();
  const add = (cat: CanonicalAssetCategory, value: number) => {
    const cur = byCategory.get(cat) ?? { value: 0, count: 0 };
    byCategory.set(cat, { value: cur.value + value, count: cur.count + 1 });
  };

  let totalLiabilities = 0;
  let rateWeighted = 0;
  let rateBase = 0;
  const liabilities: BalanceSheet['liabilities'] = [];
  const matchedProps = new Map<string, { assetId: string; assetValue: number }>();
  // Value-weighted yield accumulators (assets only)
  let yieldWeightedAll = 0;
  let yieldWeightedEx = 0;

  for (const a of assets) {
    if (a.type === 'Liability') {
      totalLiabilities += a.currentValue;
      liabilities.push({ id: a.id, name: a.name, category: a.liabilityCategory ?? 'Other', balance: a.currentValue, interestRate: a.interestRate });
      if (a.interestRate > 0) {
        rateWeighted += a.interestRate * a.currentValue;
        rateBase += a.currentValue;
      }
      continue;
    }
    if (a.category === 'Real Estate') {
      const prop = matchAssetToProperty(a, properties);
      if (prop) {
        if (matchedProps.has(prop.id)) {
          warnings.push({ code: 'DUPLICATE_PROPERTY_ASSET', severity: 'warning', message: `More than one asset row maps to property ${prop.id}; extra row "${a.name}" ignored.`, context: { assetId: a.id } });
          continue;
        }
        matchedProps.set(prop.id, { assetId: a.id, assetValue: a.currentValue });
        continue; // valued from the Properties sheet below
      }
    }
    add(a.category, a.currentValue);
    yieldWeightedAll += a.effectiveGrowthRate * a.currentValue;
    if (a.category !== 'Real Estate') yieldWeightedEx += a.effectiveGrowthRate * a.currentValue;
  }

  const reconciledProperties: BalanceSheet['reconciledProperties'] = [];
  for (const p of properties) {
    const m = matchedProps.get(p.id);
    add('Real Estate', p.marketValue);
    yieldWeightedAll += p.monthlyRent * 12; // gross rental yield × value = annual rent
    reconciledProperties.push({ propertyId: p.id, assetId: m?.assetId ?? null, assetValue: m?.assetValue ?? null, propertyValue: p.marketValue });
    if (m && Math.abs(m.assetValue - p.marketValue) > 0.5) {
      warnings.push({
        code: 'PROPERTY_VALUE_MISMATCH',
        severity: 'warning',
        message: `Asset row "${m.assetId}" carries ฿${m.assetValue.toLocaleString()} but Properties sheet says ฿${p.marketValue.toLocaleString()} for ${p.name}; using the Properties value.`,
        context: { propertyId: p.id, assetId: m.assetId },
      });
    }
    if (!m) {
      warnings.push({ code: 'PROPERTY_WITHOUT_ASSET_ROW', severity: 'info', message: `${p.name} has no Assets_Liabilities row; valued from the Properties sheet.`, context: { propertyId: p.id } });
    }
  }

  let totalAssets = 0;
  for (const { value } of byCategory.values()) totalAssets += value;

  const allocation: AllocationSlice[] = Array.from(byCategory.entries())
    .map(([category, { value, count }]) => ({ category, value, count, weight: totalAssets > 0 ? value / totalAssets : 0 }))
    .sort((x, y) => y.value - x.value);

  const totalAssetsExRealEstate = totalAssets - (byCategory.get('Real Estate')?.value ?? 0);
  const allocationExRealEstate: AllocationSlice[] = allocation
    .filter((s) => s.category !== 'Real Estate')
    .map((s) => ({ ...s, weight: totalAssetsExRealEstate > 0 ? s.value / totalAssetsExRealEstate : 0 }));

  const hhi = allocation.reduce((s, sl) => s + sl.weight * sl.weight, 0);
  const top = allocation[0];

  const tiers = {
    liquidCash: byCategory.get('Cash')?.value ?? 0,
    semiLiquid: (['Investment', 'Retirement', 'Gold', 'Cooperative', 'Other'] as CanonicalAssetCategory[]).reduce((s, c) => s + (byCategory.get(c)?.value ?? 0), 0),
    illiquid: byCategory.get('Real Estate')?.value ?? 0,
  };

  const netWorth = totalAssets - totalLiabilities;

  return {
    totalAssets,
    totalLiabilities,
    netWorth,
    debtToAssetRatio: safeDiv(totalLiabilities, totalAssets),
    equityMultiplier: netWorth > 0 ? totalAssets / netWorth : null,
    tiers,
    allocation,
    allocationExRealEstate,
    totalAssetsExRealEstate,
    overallYield: safeDiv(yieldWeightedAll, totalAssets),
    holdingsYield: safeDiv(yieldWeightedEx, totalAssetsExRealEstate),
    concentration: { category: top?.category ?? null, weight: top?.weight ?? 0 },
    hhi,
    weightedAvgCostOfDebt: rateBase > 0 ? rateWeighted / rateBase : null,
    liabilities: liabilities.sort((x, y) => y.balance - x.balance),
    reconciledProperties,
    warnings,
  };
}
