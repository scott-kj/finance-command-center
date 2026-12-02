// ─────────────────────────────────────────────────────────────
// domain/engine/real-estate.ts — 3. Real estate
//
// Per-unit and portfolio metrics: collections history, vacancy, NOI, DSCR, cap rate,
// LTV, debt yield, cash-on-cash and the blended valuation.
// Pure, deterministic, side-effect free; see docs/FORMULAS.md.
// ─────────────────────────────────────────────────────────────

import type { NormalizedProperty, NormalizedRentalFee } from '../normalize';
import { safeDiv, type DataWarning, type Ratio } from './shared';

export interface RealEstateAssumptions {
  /** Default vacancy when fewer than `minHistoryMonths` fee records exist (decimal) */
  defaultVacancyRate: number;
  /** Monthly operating expense per unit (common fees etc.), THB */
  monthlyOperatingExpense: number;
  /** Maintenance reserve as share of gross rent (decimal) */
  maintenanceReservePct: number;
  /** Market cap rate used by the direct-capitalisation leg of the blended valuation (decimal) */
  marketCapRate: number;
  /** Blended valuation weights (sum to 1) */
  weightCapRate: number;
  weightComparable: number;
  weightBook: number;
  minHistoryMonths: number;
}

/** Exported for tests. @devonly */
export const DEFAULT_RE_ASSUMPTIONS: RealEstateAssumptions = {
  defaultVacancyRate: 0.042,
  monthlyOperatingExpense: 600,
  maintenanceReservePct: 0.05,
  marketCapRate: 0.0525,
  weightCapRate: 0.4,
  weightComparable: 0.4,
  weightBook: 0.2,
  minHistoryMonths: 6,
};

export interface UnitCollections {
  records: NormalizedRentalFee[];
  monthsTracked: number;
  occupiedMonths: number;
  /** occupiedMonths / monthsTracked (decimal) — null when no history */
  occupancyRate: Ratio;
  /** 1 − occupancy, null when no history */
  empiricalVacancyRate: Ratio;
  totalCollected: number;
  trailing12Collected: number;
  latestPeriod: string | null;
  latestAmount: number | null;
  latestStatus: NormalizedRentalFee['status'] | null;
  /**
   * Rent collected minus contract rent for the latest record. Itemised invoices compare `rentAmount`;
   * for un-itemised invoices any amount above the contract rent is treated as pass-through utilities
   * (variance 0), so only a shortfall is reported.
   */
  latestVsContract: number | null;
  /** True when the comparison used an itemised rent figure rather than the invoice total */
  latestIsItemised: boolean;
  /** Un-itemised latest invoice: total − contract rent when positive (the implied utilities part), else null */
  latestImpliedUtilities: number | null;
  /** Σ utilities across itemised records (pass-through, not income) */
  totalUtilities: number;
  /** Σ (total − contract rent) over un-itemised records that exceed the contract rent */
  totalImpliedUtilities: number;
}

/**
 * Split one invoice into rent and utilities. Itemised rows are used as-is; an un-itemised total at or
 * above the contract rent is rent + implied utilities (invoice totals routinely exceed the contract rent
 * because electricity / water / internet are billed on the same invoice).
 */
export function splitInvoice(fee: NormalizedRentalFee, contractRent: number): { rent: number; utilities: number; itemised: boolean; shortfall: number } {
  if (fee.rentAmount !== null && fee.rentAmount !== undefined) {
    return { rent: fee.rentAmount, utilities: fee.utilitiesAmount ?? Math.max(0, fee.amount - fee.rentAmount), itemised: true, shortfall: Math.max(0, contractRent - fee.rentAmount) };
  }
  if (contractRent > 0 && fee.amount >= contractRent) {
    return { rent: contractRent, utilities: fee.amount - contractRent, itemised: false, shortfall: 0 };
  }
  return { rent: fee.amount, utilities: 0, itemised: false, shortfall: Math.max(0, contractRent - fee.amount) };
}

export interface UnitMetrics {
  property: NormalizedProperty;
  equity: number;
  equityPercent: Ratio;
  unrealizedGain: number;
  unrealizedGainPercent: Ratio;
  /** monthlyRent×12 / marketValue */
  grossYield: Ratio;
  netCashFlow: number;
  /** monthlyRent / monthlyMortgage — gross rent coverage, NOT DSCR */
  grossRentCoverage: Ratio;
  vacancyRateUsed: number;
  vacancySource: 'empirical' | 'default';
  annualNOI: number;
  /** annualNOI / annual debt service */
  dscr: Ratio;
  /** annualNOI / marketValue */
  capRate: Ratio;
  /** outstandingLoan / marketValue */
  ltv: Ratio;
  /** annualNOI / outstandingLoan */
  debtYield: Ratio;
  /** (annualNOI − annualDebtService) / equity */
  cashOnCashReturn: Ratio;
  /** Analytic only — not the balance-sheet basis */
  blendedValuation: { directCap: number; comparable: number; book: number; blended: number };
  collections: UnitCollections;
}

export interface RealEstatePortfolio {
  units: UnitMetrics[];
  unitCount: number;
  rentedCount: number;
  totalMarketValue: number;
  totalOutstandingLoan: number;
  totalEquity: number;
  equityPercent: Ratio;
  totalMonthlyRent: number;
  totalMonthlyMortgage: number;
  totalNetCashFlow: number;
  totalAnnualNOI: number;
  grossRentCoverage: Ratio;
  dscr: Ratio;
  capRate: Ratio;
  ltv: Ratio;
  grossYield: Ratio;
  totalBlendedValue: number;
  /** trailing 12-month occupancy across units with history, null when no history */
  occupancyRate: Ratio;
  trailing12Collected: number;
  /** Total collected per period across all units (ascending by period), split into rent and utilities via splitInvoice() */
  collectionsByPeriod: Array<{ period: string; total: number; rent: number; utilities: number; contractRent: number }>;
  assumptions: RealEstateAssumptions;
  warnings: DataWarning[];
}

function periodKey(p: string): number {
  const [y, m] = p.split('-').map(Number);
  return (y || 0) * 12 + ((m || 1) - 1);
}

/** Rent-collection history of one unit: months tracked, occupancy, trailing-12 collected, latest invoice vs contract rent. */
function computeUnitCollections(property: NormalizedProperty, fees: NormalizedRentalFee[], asOf: Date): UnitCollections {
  const records = fees
    .filter((f) => f.propertyId === property.id)
    .sort((a, b) => b.period.localeCompare(a.period));
  const monthsTracked = records.length;
  const occupied = records.filter((r) => r.status !== 'Vacant' && r.amount > 0);
  const asOfKey = asOf.getFullYear() * 12 + asOf.getMonth();
  const trailing12 = records.filter((r) => asOfKey - periodKey(r.period) < 12 && asOfKey - periodKey(r.period) >= 0);
  const latest = records[0] ?? null;
  const latestSplit = latest && latest.status !== 'Vacant' ? splitInvoice(latest, property.monthlyRent) : null;
  let totalUtilities = 0;
  let totalImpliedUtilities = 0;
  for (const r of records) {
    if (r.status === 'Vacant') continue;
    const s = splitInvoice(r, property.monthlyRent);
    if (s.itemised) totalUtilities += s.utilities;
    else totalImpliedUtilities += s.utilities;
  }
  return {
    records,
    monthsTracked,
    occupiedMonths: occupied.length,
    occupancyRate: monthsTracked > 0 ? occupied.length / monthsTracked : null,
    empiricalVacancyRate: monthsTracked > 0 ? 1 - occupied.length / monthsTracked : null,
    totalCollected: records.reduce((s, r) => s + r.amount, 0),
    trailing12Collected: trailing12.reduce((s, r) => s + r.amount, 0),
    latestPeriod: latest?.period ?? null,
    latestAmount: latest ? latest.amount : null,
    latestStatus: latest?.status ?? null,
    latestVsContract: latestSplit ? latestSplit.rent - property.monthlyRent : null,
    latestIsItemised: latestSplit?.itemised ?? false,
    latestImpliedUtilities: latestSplit && !latestSplit.itemised && latestSplit.utilities > 0 ? latestSplit.utilities : null,
    totalUtilities,
    totalImpliedUtilities,
  };
}

/** Per-unit real-estate metrics: vacancy used, NOI, DSCR, cap rate, LTV, debt yield, cash-on-cash and the blended valuation. */
function computeUnitMetrics(property: NormalizedProperty, fees: NormalizedRentalFee[], a: RealEstateAssumptions, asOf: Date): UnitMetrics {
  const collections = computeUnitCollections(property, fees, asOf);
  const useEmpirical = collections.monthsTracked >= a.minHistoryMonths && collections.empiricalVacancyRate !== null;
  const vacancyRateUsed = useEmpirical ? Math.min(0.5, Math.max(0, collections.empiricalVacancyRate as number)) : a.defaultVacancyRate;

  const grossAnnualRent = property.monthlyRent * 12;
  const annualNOI = Math.max(0, grossAnnualRent * (1 - vacancyRateUsed) - a.monthlyOperatingExpense * 12 - grossAnnualRent * a.maintenanceReservePct);
  const annualDebtService = property.monthlyMortgage * 12;
  const equity = property.marketValue - property.outstandingLoan;

  const directCap = a.marketCapRate > 0 ? annualNOI / a.marketCapRate : property.marketValue;
  const comparable = property.marketValue;
  const book = property.purchasePrice > 0 ? property.purchasePrice : property.marketValue;
  const blended = a.weightCapRate * directCap + a.weightComparable * comparable + a.weightBook * book;

  return {
    property,
    equity,
    equityPercent: safeDiv(equity, property.marketValue),
    unrealizedGain: property.marketValue - property.purchasePrice,
    unrealizedGainPercent: safeDiv(property.marketValue - property.purchasePrice, property.purchasePrice),
    grossYield: safeDiv(grossAnnualRent, property.marketValue),
    netCashFlow: property.monthlyRent - property.monthlyMortgage,
    grossRentCoverage: safeDiv(property.monthlyRent, property.monthlyMortgage),
    vacancyRateUsed,
    vacancySource: useEmpirical ? 'empirical' : 'default',
    annualNOI,
    dscr: safeDiv(annualNOI, annualDebtService),
    capRate: safeDiv(annualNOI, property.marketValue),
    ltv: safeDiv(property.outstandingLoan, property.marketValue),
    debtYield: safeDiv(annualNOI, property.outstandingLoan),
    cashOnCashReturn: equity > 0 ? (annualNOI - annualDebtService) / equity : null,
    blendedValuation: { directCap, comparable, book, blended },
    collections,
  };
}

/**
 * Portfolio-level real-estate view: every unit through computeUnitMetrics plus totals
 * (market value, loan, equity, rent, mortgage, NOI), portfolio DSCR / LTV / cap rate / occupancy
 * and the assumptions actually applied.
 */
export function computeRealEstate(properties: NormalizedProperty[], fees: NormalizedRentalFee[], assumptions: Partial<RealEstateAssumptions>, asOf: Date): RealEstatePortfolio {
  const a: RealEstateAssumptions = { ...DEFAULT_RE_ASSUMPTIONS, ...assumptions };
  const warnings: DataWarning[] = [];
  const wSum = a.weightCapRate + a.weightComparable + a.weightBook;
  if (Math.abs(wSum - 1) > 1e-6) {
    warnings.push({ code: 'RE_WEIGHTS_NOT_NORMALISED', severity: 'warning', message: `Blended valuation weights sum to ${wSum.toFixed(2)}; normalised to 1.` });
    a.weightCapRate /= wSum; a.weightComparable /= wSum; a.weightBook /= wSum;
  }
  const orphanFees = fees.filter((f) => !f.propertyId);
  if (orphanFees.length > 0) {
    warnings.push({ code: 'ORPHAN_RENTAL_FEES', severity: 'warning', message: `${orphanFees.length} rental-fee record(s) do not match any property (keys: ${Array.from(new Set(orphanFees.map((f) => f.unitNumber))).join(', ')}).` });
  }

  const units = properties.map((p) => computeUnitMetrics(p, fees, a, asOf));
  for (const u of units) {
    const c = u.collections;
    const tolerance = Math.max(500, u.property.monthlyRent * 0.1);
    // Only a genuine rent variance is a note. An un-itemised invoice above the contract rent is rent +
    // pass-through utilities (electricity / water / internet), which is expected and not reported.
    if (c.latestVsContract !== null && Math.abs(c.latestVsContract) > tolerance) {
      warnings.push({
        code: 'COLLECTION_VS_CONTRACT',
        severity: 'info',
        message: `${u.property.name}: latest ${c.latestIsItemised ? 'rent' : 'invoice'} ฿${((c.latestIsItemised ? c.records[0].rentAmount : c.latestAmount) ?? 0).toLocaleString()} (${c.latestPeriod}) vs contract rent ฿${u.property.monthlyRent.toLocaleString()} (${c.latestVsContract < 0 ? 'shortfall' : 'over-collection'} ฿${Math.abs(c.latestVsContract).toLocaleString()}).`,
        context: { propertyId: u.property.id },
      });
    }
    // Implausibly large implied utilities usually mean a double payment or a mis-keyed amount.
    if (c.latestImpliedUtilities !== null && u.property.monthlyRent > 0 && c.latestImpliedUtilities > u.property.monthlyRent * 0.5) {
      warnings.push({
        code: 'UTILITIES_IMPLAUSIBLE',
        severity: 'info',
        message: `${u.property.name}: invoice ${c.latestPeriod} is ฿${c.latestImpliedUtilities.toLocaleString()} above the contract rent — more than half the rent. Itemise rent and utilities on the record if this is not a utilities charge.`,
        context: { propertyId: u.property.id },
      });
    }
  }

  const totalMarketValue = units.reduce((s, u) => s + u.property.marketValue, 0);
  const totalOutstandingLoan = units.reduce((s, u) => s + u.property.outstandingLoan, 0);
  const totalMonthlyRent = units.reduce((s, u) => s + u.property.monthlyRent, 0);
  const totalMonthlyMortgage = units.reduce((s, u) => s + u.property.monthlyMortgage, 0);
  const totalAnnualNOI = units.reduce((s, u) => s + u.annualNOI, 0);
  const withHistory = units.filter((u) => u.collections.monthsTracked > 0);
  const byPeriod = new Map<string, { total: number; rent: number; utilities: number }>();
  for (const u of units) for (const r of u.collections.records) {
    const cur = byPeriod.get(r.period) ?? { total: 0, rent: 0, utilities: 0 };
    const s = r.status === 'Vacant' ? { rent: 0, utilities: 0 } : splitInvoice(r, u.property.monthlyRent);
    byPeriod.set(r.period, { total: cur.total + r.amount, rent: cur.rent + s.rent, utilities: cur.utilities + s.utilities });
  }
  const collectionsByPeriod = Array.from(byPeriod.entries())
    .map(([period, v]) => ({ period, ...v, contractRent: units.reduce((s, u) => s + (u.collections.records.some((r) => r.period === period) ? u.property.monthlyRent : 0), 0) }))
    .sort((a, b) => a.period.localeCompare(b.period));
  const trackedMonths = withHistory.reduce((s, u) => s + u.collections.monthsTracked, 0);
  const occupiedMonths = withHistory.reduce((s, u) => s + u.collections.occupiedMonths, 0);

  return {
    units,
    unitCount: units.length,
    rentedCount: units.filter((u) => u.property.status === 'Rented').length,
    totalMarketValue,
    totalOutstandingLoan,
    totalEquity: totalMarketValue - totalOutstandingLoan,
    equityPercent: safeDiv(totalMarketValue - totalOutstandingLoan, totalMarketValue),
    totalMonthlyRent,
    totalMonthlyMortgage,
    totalNetCashFlow: totalMonthlyRent - totalMonthlyMortgage,
    totalAnnualNOI,
    grossRentCoverage: safeDiv(totalMonthlyRent, totalMonthlyMortgage),
    dscr: safeDiv(totalAnnualNOI, totalMonthlyMortgage * 12),
    capRate: safeDiv(totalAnnualNOI, totalMarketValue),
    ltv: safeDiv(totalOutstandingLoan, totalMarketValue),
    grossYield: safeDiv(totalMonthlyRent * 12, totalMarketValue),
    totalBlendedValue: units.reduce((s, u) => s + u.blendedValuation.blended, 0),
    occupancyRate: trackedMonths > 0 ? occupiedMonths / trackedMonths : null,
    trailing12Collected: units.reduce((s, u) => s + u.collections.trailing12Collected, 0),
    collectionsByPeriod,
    assumptions: a,
    warnings,
  };
}
