// ─────────────────────────────────────────────────────────────
// domain/snapshot.ts — Raw rows in, one PortfolioSnapshot out.
//
// This is the boundary between storage and everything else.
// /api/portfolio/unified, background workers and tests all call
// buildPortfolioSnapshot() so there is exactly one set of figures.
// ─────────────────────────────────────────────────────────────

import type { InsurancePolicy, Milestone, TaxDeduction, Transaction } from '@/domain/types';
import {
  normalizeAsset, normalizeProperty, normalizeRentalFee, normalizeTransaction,
  normalizeInsurance, normalizeTaxDeduction, normalizeMilestone,
  type NormalizedAsset, type NormalizedProperty, type NormalizedRentalFee,
} from './normalize';
import {
  computeBalanceSheet, computeMonthlyCashflow, computeRealEstate, computeFreedom,
  computeTaxEstimate, computeInsurance, computeProjections, computeInvestments, safeDiv,
  type BalanceSheet, type MonthlyCashflow, type RealEstatePortfolio, type FreedomProgress,
  type TaxEstimate, type InsuranceCoverage, type Projections, type DataWarning, type Ratio, type InvestmentIntegrity,
} from './engine';
import { deriveHolding, normalizeHoldingInput, type HoldingInput } from './holdings';
import { optimizeCapitalAllocation, type AllocationRecommendation } from '@/domain/quant-allocator';

export interface UserProfile {
  name: string | null;
  currentAge: number | null;
  targetRetirementAge: number | null;
  lifeExpectancy: number | null;
  targetNetWorth: number | null;
  targetMonthlyPassiveIncome: number | null;
  assumedInflationRate: number;
  assumedMarketReturn: number;
  assumedMarketVolatility: number;
  reCapRateWeight: number;
  reCompWeight: number;
  reBookWeight: number;
  dataSourceFile: string | null;
  dataSourceUploadedAt: string | null;
}

export interface SnapshotInput {
  properties: Record<string, unknown>[];
  rentalFees: Record<string, unknown>[];
  assets: Record<string, unknown>[];
  transactions: Record<string, unknown>[];
  insurancePolicies: Record<string, unknown>[];
  taxDeductions: Record<string, unknown>[];
  milestones: Record<string, unknown>[];
  /** Investment_Portfolio holdings (inputs only; THB figures are derived here) */
  holdings?: Record<string, unknown>[];
  userSettings: Record<string, unknown> | null;
  /** Optional stored per-property valuation overrides (asset_valuation_models) */
  valuationModels?: Array<{ assetId: string; assumedCapRate: number; empiricalVacancyRate: number; maintenanceReservePct: number }>;
  /** Optional Monte Carlo output (cashflow_forecasts) */
  cashflowForecast?: { recommendedCashBuffer: number; percentile10Surplus: number; percentile50Surplus: number; percentile90Surplus: number; valueAtRisk99: number; conditionalVaR99: number; generatedAt: string } | null;
  /** Marginal tax rate assumption for the allocator when the tax estimate is unavailable */
  taxMarginalRateOverride?: number;
}

export interface PortfolioSnapshot {
  asOf: string;
  profile: UserProfile;
  balanceSheet: BalanceSheet;
  cashflow: MonthlyCashflow;
  realEstate: RealEstatePortfolio;
  freedom: FreedomProgress;
  tax: TaxEstimate;
  insurance: InsuranceCoverage;
  projections: Projections;
  /** Investment Portfolio holdings reconciled against the balance sheet and the ledger */
  investments: InvestmentIntegrity;
  /** Liquid cash ÷ monthly gross outflow, months */
  liquidRunwayMonths: Ratio;
  allocationRecommendation: AllocationRecommendation | null;
  cashflowForecast: SnapshotInput['cashflowForecast'];
  /** Normalized rows for tables and drill-downs */
  rows: {
    properties: NormalizedProperty[];
    rentalFees: NormalizedRentalFee[];
    assets: NormalizedAsset[];
    transactions: Transaction[];
    insurancePolicies: InsurancePolicy[];
    taxDeductions: TaxDeduction[];
    milestones: Milestone[];
  };
  warnings: DataWarning[];
  /** True when there is no data at all (fresh install) */
  isEmpty: boolean;
}

function num(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Accept a database row or a workbook row for a holding (camelCase or snake_case). */
function toHoldingInput(row: Record<string, unknown>): HoldingInput {
  const str = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
  return {
    id: String(row.id),
    section: String(row.section ?? 'Fund'),
    symbol: String(row.symbol ?? ''),
    name: str(row.name),
    currency: String(row.currency ?? 'THB'),
    units: num(row.units, 0),
    avgCostCcy: num(row.avgCostCcy ?? row.avg_cost_ccy, 0),
    priceCcy: num(row.priceCcy ?? row.price_ccy, 0),
    exchangeRateThb: num(row.exchangeRateThb ?? row.exchange_rate_thb, 1),
    accountNo: str(row.accountNo ?? row.account_no),
    industry: str(row.industry),
    asOf: str(row.asOf ?? row.as_of),
    notes: str(row.notes),
  };
}

/** User profile from the user_settings row (or defaults when null): ages, targets, macro assumptions, valuation weights. */
function buildProfile(row: Record<string, unknown> | null): UserProfile {
  return {
    name: row?.name ? String(row.name) : null,
    currentAge: numOrNull(row?.currentAge),
    targetRetirementAge: numOrNull(row?.targetRetirementAge),
    lifeExpectancy: numOrNull(row?.lifeExpectancy),
    targetNetWorth: numOrNull(row?.targetNetWorth),
    targetMonthlyPassiveIncome: numOrNull(row?.targetMonthlyPassiveIncome),
    assumedInflationRate: num(row?.assumedInflationRate, 0.03),
    assumedMarketReturn: num(row?.assumedMarketReturn, 0.08),
    assumedMarketVolatility: num(row?.assumedMarketVolatility, 0.142),
    reCapRateWeight: num(row?.reCapRateWeight, 0.4),
    reCompWeight: num(row?.reCompWeight, 0.4),
    reBookWeight: num(row?.reBookWeight, 0.2),
    dataSourceFile: row?.dataSourceFile ? String(row.dataSourceFile) : null,
    dataSourceUploadedAt: row?.dataSourceUploadedAt ? String(row.dataSourceUploadedAt) : null,
  };
}

/**
 * Run the whole engine over normalised inputs and assemble the single PortfolioSnapshot the UI reads:
 * balance sheet, cash flow, real estate, freedom progress, tax, insurance, projections, allocation
 * recommendation, Monte Carlo forecast, warnings and the normalised rows. Pure — no IO.
 */
export function buildPortfolioSnapshot(input: SnapshotInput, asOf: Date = new Date()): PortfolioSnapshot {
  const profile = buildProfile(input.userSettings);

  const properties = input.properties.map(normalizeProperty);
  const rentalFees = input.rentalFees.map((r) => normalizeRentalFee(r, properties));
  const assets = input.assets.map(normalizeAsset);
  const transactions = input.transactions.map(normalizeTransaction);
  const insurancePolicies = input.insurancePolicies.map(normalizeInsurance);
  const taxDeductions = input.taxDeductions.map(normalizeTaxDeduction);
  const milestones = input.milestones.map(normalizeMilestone);

  const balanceSheet = computeBalanceSheet(assets, properties);
  const cashflow = computeMonthlyCashflow(transactions, properties, asOf);

  // Per-property assumption overrides are applied to a portfolio-wide default only when uniform;
  // the engine keeps one assumption set per snapshot for auditability.
  const model = input.valuationModels?.[0];
  const realEstate = computeRealEstate(properties, rentalFees, {
    weightCapRate: profile.reCapRateWeight,
    weightComparable: profile.reCompWeight,
    weightBook: profile.reBookWeight,
    ...(model ? { marketCapRate: model.assumedCapRate, maintenanceReservePct: model.maintenanceReservePct } : {}),
  }, asOf);

  const freedom = computeFreedom(balanceSheet.netWorth, milestones, profile.targetNetWorth, profile.assumedMarketReturn, asOf);
  const tax = computeTaxEstimate(cashflow, taxDeductions);
  const insurance = computeInsurance(insurancePolicies, cashflow, balanceSheet, realEstate.totalMarketValue, asOf);
  const projections = computeProjections(balanceSheet, cashflow, assets, {
    currentAge: profile.currentAge,
    targetAge: profile.targetRetirementAge,
    assumedMarketReturn: profile.assumedMarketReturn,
    inflation: profile.assumedInflationRate,
  }, asOf);

  const liquidRunwayMonths = safeDiv(balanceSheet.tiers.liquidCash, cashflow.grossOutflow);

  const holdings = (input.holdings ?? []).map((h) => deriveHolding(normalizeHoldingInput(toHoldingInput(h))));
  const investments = computeInvestments(holdings, assets, cashflow.ledger);

  // Capital allocation recommendation (engine inputs only)
  const highestRateLiability = [...balanceSheet.liabilities].filter((l) => l.interestRate > 0).sort((a, b) => b.interestRate - a.interestRate)[0] ?? null;
  const highestUnit = highestRateLiability
    ? properties.find((p) => p.joinKeys.some((k) => k !== p.id && highestRateLiability.id.endsWith(k))) ?? null
    : null;
  const allocationRecommendation = properties.length > 0 || assets.length > 0
    ? optimizeCapitalAllocation({
        monthlySurplus: cashflow.liquidSurplus,
        currentLiquidCash: balanceSheet.tiers.liquidCash,
        recommendedCashBuffer: input.cashflowForecast?.recommendedCashBuffer ?? Math.round(cashflow.grossOutflow * 6),
        portfolioDSCR: realEstate.dscr ?? 99,
        highestMortgageInterestRate: highestRateLiability?.interestRate ?? balanceSheet.weightedAvgCostOfDebt ?? 0,
        highestInterestUnitId: highestUnit?.name ?? highestRateLiability?.name ?? 'n/a',
        taxMarginalRate: input.taxMarginalRateOverride ?? tax.marginalRate,
        remainingTaxDeductionCeiling: tax.allowanceHeadroom,
        currentMonth: asOf.getMonth() + 1,
        expectedLiquidMarketReturn: profile.assumedMarketReturn,
      })
    : null;

  const warnings: DataWarning[] = [...balanceSheet.warnings, ...cashflow.warnings, ...realEstate.warnings, ...tax.warnings, ...investments.warnings];
  if (profile.currentAge !== null && milestones.length > 0) {
    const m = milestones[0];
    const impliedAge = profile.currentAge + (m.targetYear - asOf.getFullYear());
    if (m.targetAge > 0 && Math.abs(impliedAge - m.targetAge) > 1) {
      warnings.push({ code: 'AGE_INCONSISTENT', severity: 'warning', message: `User_Assumptions age (${profile.currentAge}) implies age ${impliedAge} in ${m.targetYear}, but Milestones says ${m.targetAge}.` });
    }
  }

  return {
    asOf: asOf.toISOString(),
    profile,
    balanceSheet,
    cashflow,
    realEstate,
    freedom,
    tax,
    insurance,
    projections,
    investments,
    liquidRunwayMonths,
    allocationRecommendation,
    cashflowForecast: input.cashflowForecast ?? null,
    rows: { properties, rentalFees, assets, transactions, insurancePolicies, taxDeductions, milestones },
    warnings,
    isEmpty: properties.length === 0 && assets.length === 0 && transactions.length === 0,
  };
}
