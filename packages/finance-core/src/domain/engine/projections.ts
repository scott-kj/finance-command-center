// ─────────────────────────────────────────────────────────────
// domain/engine/projections.ts — 7. Projections
//
// Deterministic net-worth path to retirement plus the GPF and DCA monthly-compounding
// projections shared with the in-browser simulators.
// Pure, deterministic, side-effect free; see docs/FORMULAS.md.
// ─────────────────────────────────────────────────────────────

import type { NormalizedAsset } from '../normalize';
import type { BalanceSheet } from './balance-sheet';
import type { MonthlyCashflow } from './cashflow';

export interface ProjectionPoint {
  year: number;
  age: number | null;
  netWorth: number;
  realNetWorth: number;
  /** Bucket balances at the start of the year (nominal) */
  liquid: number;
  realEstate: number;
  gpf: number;
  liabilities: number;
}

/** Default GPF (กบข.) return when the Retirement asset carries no rate of its own. */
const DEFAULT_GPF_RETURN = 0.0725;

/**
 * Every input of the deterministic net-worth simulation. `computeProjections()` derives the defaults
 * from the snapshot; the Command Center and Investments simulators let the user override any of them.
 */
export interface NetWorthSimulationParams {
  startYear: number;
  currentAge: number | null;
  horizonYears: number;
  /** Opening balances (THB) */
  liquid: number;
  realEstate: number;
  gpf: number;
  liabilities: number;
  /** Monthly flows (THB) */
  dcaMonthly: number;
  gpfMonthly: number;
  /** Extra monthly principal paid against liabilities (THB); liabilities never go below 0 */
  extraDebtPaymentMonthly: number;
  /** Rates, decimal p.a. */
  marketReturn: number;
  gpfReturn: number;
  realEstateGrowth: number;
  inflation: number;
  /** Annual growth applied to the monthly DCA and GPF contributions (salary progression), decimal */
  contributionGrowth: number;
}

/**
 * Deterministic net-worth path: liquid holdings and DCA compound monthly at the market return, GPF at
 * its own rate, real estate grows yearly, liabilities are held flat (or reduced by the extra payment).
 * Pure; shared by the engine and the in-browser simulators so both always agree.
 */
export function simulateNetWorth(p: NetWorthSimulationParams): ProjectionPoint[] {
  let liquid = p.liquid;
  let realEstate = p.realEstate;
  let gpf = p.gpf;
  let liabilities = p.liabilities;
  let dca = p.dcaMonthly;
  let gpfMonthly = p.gpfMonthly;
  const path: ProjectionPoint[] = [];
  for (let y = 0; y <= p.horizonYears; y++) {
    const nw = liquid + realEstate + gpf - liabilities;
    path.push({
      year: p.startYear + y,
      age: p.currentAge !== null ? p.currentAge + y : null,
      netWorth: Math.round(nw),
      realNetWorth: Math.round(nw / Math.pow(1 + p.inflation, y)),
      liquid: Math.round(liquid),
      realEstate: Math.round(realEstate),
      gpf: Math.round(gpf),
      liabilities: Math.round(liabilities),
    });
    for (let m = 0; m < 12; m++) {
      liquid = (liquid + dca) * (1 + p.marketReturn / 12);
      gpf = (gpf + gpfMonthly) * (1 + p.gpfReturn / 12);
      liabilities = Math.max(0, liabilities - p.extraDebtPaymentMonthly);
    }
    realEstate *= 1 + p.realEstateGrowth;
    dca *= 1 + p.contributionGrowth;
    gpfMonthly *= 1 + p.contributionGrowth;
  }
  return path;
}

/** First year in `path` whose nominal net worth reaches `target`, or null. */
export function yearTargetReached(path: ProjectionPoint[], target: number): ProjectionPoint | null {
  if (target <= 0) return null;
  return path.find((pt) => pt.netWorth >= target) ?? null;
}

export interface Projections {
  /** Deterministic net-worth path (see simulateNetWorth) */
  netWorthPath: ProjectionPoint[];
  horizonYears: number;
  gpf: ReturnType<typeof calculateGPFProjection> | null;
  dca: ReturnType<typeof calculateDCAProjection> | null;
  assumptions: { assumedMarketReturn: number; inflation: number; realEstateGrowth: number; dcaMonthly: number; gpfMonthly: number; gpfReturn: number; gpfReturnSource: 'asset_growth_rate' | 'asset_interest_rate' | 'override' | 'default'; gpfBalance: number };
  /** Baseline simulation inputs — seed for the interactive simulators */
  params: NetWorthSimulationParams;
}

/**
 * Deterministic net-worth path to retirement (nominal and inflation-adjusted): liquid assets and DCA compound
 * at the assumed market return, GPF at its own rate (the Retirement asset's growth or interest rate, else
 * 7.25 %), real estate at a fixed growth rate, liabilities flat.
 */
export function computeProjections(
  balance: BalanceSheet,
  cashflow: MonthlyCashflow,
  assets: NormalizedAsset[],
  opts: { currentAge: number | null; targetAge: number | null; assumedMarketReturn: number; inflation: number; realEstateGrowth?: number; horizonYears?: number; gpfReturn?: number },
  asOf: Date,
): Projections {
  const startYear = asOf.getFullYear();
  const horizon = opts.horizonYears ?? (opts.currentAge && opts.targetAge && opts.targetAge > opts.currentAge ? opts.targetAge - opts.currentAge : 30);
  const reGrowth = opts.realEstateGrowth ?? 0.03;
  const gpfAsset = assets.find((a) => a.type === 'Asset' && a.category === 'Retirement');
  const gpfMonthly = cashflow.ledger
    .filter((t) => t.type === 'Investment' && (t.scheduleRole === 'current' || t.scheduleRole === 'carried' || t.scheduleRole === undefined) && /gpf|กบข/i.test(t.description))
    .reduce((s, t) => s + Math.abs(t.amount), 0);
  const dcaMonthly = Math.max(0, cashflow.dcaInvestments - gpfMonthly);

  const gpfReturnSource: Projections['assumptions']['gpfReturnSource'] =
    opts.gpfReturn !== undefined ? 'override'
      : gpfAsset?.growthSource === 'growth_rate' ? 'asset_growth_rate'
      : gpfAsset?.growthSource === 'interest_rate' ? 'asset_interest_rate'
      : 'default';
  const gpfReturn = opts.gpfReturn ?? (gpfAsset && gpfAsset.effectiveGrowthRate > 0 ? gpfAsset.effectiveGrowthRate : DEFAULT_GPF_RETURN);
  const r = opts.assumedMarketReturn;

  const params: NetWorthSimulationParams = {
    startYear,
    currentAge: opts.currentAge,
    horizonYears: horizon,
    liquid: balance.tiers.semiLiquid + balance.tiers.liquidCash - (gpfAsset?.currentValue ?? 0),
    realEstate: balance.tiers.illiquid,
    gpf: gpfAsset?.currentValue ?? 0,
    liabilities: balance.totalLiabilities,
    dcaMonthly,
    gpfMonthly,
    extraDebtPaymentMonthly: 0,
    marketReturn: r,
    gpfReturn,
    realEstateGrowth: reGrowth,
    inflation: opts.inflation,
    contributionGrowth: 0,
  };

  return {
    netWorthPath: simulateNetWorth(params),
    horizonYears: horizon,
    gpf: gpfAsset ? calculateGPFProjection(gpfAsset.currentValue, gpfMonthly, gpfReturn, horizon) : null,
    dca: dcaMonthly > 0 ? calculateDCAProjection(dcaMonthly, r, horizon) : null,
    assumptions: { assumedMarketReturn: r, inflation: opts.inflation, realEstateGrowth: reGrowth, dcaMonthly, gpfMonthly, gpfReturn, gpfReturnSource, gpfBalance: gpfAsset?.currentValue ?? 0 },
    params,
  };
}


/* ═══════════════════════════════════════════════════════════ */
/*  GPF (Government Pension Fund) PROJECTION                   */
/* ═══════════════════════════════════════════════════════════ */

export interface GPFProjectionResult {
  /** Projected future value at retirement */
  futureValue: number;
  /** Total contributions over the period */
  totalContributions: number;
  /** Total investment returns (futureValue − totalContributions − currentBalance) */
  totalReturns: number;
  /** Year-by-year breakdown for chart rendering */
  yearlyBreakdown: Array<{
    year: number;
    balance: number;
    contributions: number;
    returns: number;
  }>;
}

/**
 * Projects GPF (กบข.) growth using monthly compounding.
 *
 * The GPF uses a defined-contribution model where both the
 * government and employee contribute monthly. The fund's
 * historical return is ~7.25% p.a.
 *
 * @param currentBalance      - Current GPF balance in THB
 * @param monthlyContribution - Monthly contribution in THB
 * @param annualReturn        - Expected annual return rate (decimal, e.g. 0.0725)
 * @param yearsRemaining      - Years until retirement (age 60)
 *
 * @example
 * calculateGPFProjection(270_394, 3_000, 0.0725, 31)
 * // → { futureValue: ~3.8M, totalContributions: ~1.4M, ... }
 */
export function calculateGPFProjection(
  currentBalance: number,
  monthlyContribution: number,
  annualReturn: number,
  yearsRemaining: number,
): GPFProjectionResult {
  const monthlyRate = annualReturn / 12;

  let balance = currentBalance;
  let totalContributions = currentBalance;
  const yearlyBreakdown: GPFProjectionResult['yearlyBreakdown'] = [];

  for (let year = 1; year <= yearsRemaining; year++) {
    let yearContributions = 0;
    for (let month = 0; month < 12; month++) {
      // Add monthly contribution first, then apply returns
      balance += monthlyContribution;
      yearContributions += monthlyContribution;
      balance *= (1 + monthlyRate);
    }
    totalContributions += yearContributions;

    yearlyBreakdown.push({
      year,
      balance: Math.round(balance),
      contributions: Math.round(totalContributions),
      returns: Math.round(balance - totalContributions),
    });
  }

  const futureValue = Math.round(balance);
  const totalReturns = futureValue - Math.round(totalContributions);

  return {
    futureValue,
    totalContributions: Math.round(totalContributions),
    totalReturns,
    yearlyBreakdown,
  };
}

/* ═══════════════════════════════════════════════════════════ */
/*  DCA (Dollar Cost Averaging) PROJECTION                     */
/* ═══════════════════════════════════════════════════════════ */

export interface DCAProjectionResult {
  /** Projected future value of the DCA portfolio */
  futureValue: number;
  /** Total amount invested over the period */
  totalInvested: number;
  /** Total investment returns */
  totalReturns: number;
  /** Year-by-year breakdown for chart rendering */
  yearlyBreakdown: Array<{
    year: number;
    portfolioValue: number;
    totalInvested: number;
    returns: number;
  }>;
}

/**
 * Projects future value of a monthly DCA investment plan.
 *
 * Uses monthly compounding with fixed contributions — suitable
 * for index fund, gold, or crypto DCA strategies.
 *
 * @param monthlyAmount - Fixed monthly investment in THB
 * @param annualReturn  - Expected annual return (decimal, e.g. 0.08 = 8%)
 * @param years         - Investment horizon in years
 *
 * @example
 * calculateDCAProjection(10_000, 0.08, 20)
 * // → { futureValue: ~5.9M, totalInvested: 2.4M, totalReturns: ~3.5M }
 */
export function calculateDCAProjection(
  monthlyAmount: number,
  annualReturn: number,
  years: number,
): DCAProjectionResult {
  const monthlyRate = annualReturn / 12;
  let portfolioValue = 0;
  let totalInvested = 0;
  const yearlyBreakdown: DCAProjectionResult['yearlyBreakdown'] = [];

  for (let year = 1; year <= years; year++) {
    for (let month = 0; month < 12; month++) {
      portfolioValue += monthlyAmount;
      totalInvested += monthlyAmount;
      portfolioValue *= (1 + monthlyRate);
    }

    yearlyBreakdown.push({
      year,
      portfolioValue: Math.round(portfolioValue),
      totalInvested: Math.round(totalInvested),
      returns: Math.round(portfolioValue - totalInvested),
    });
  }

  return {
    futureValue: Math.round(portfolioValue),
    totalInvested: Math.round(totalInvested),
    totalReturns: Math.round(portfolioValue - totalInvested),
    yearlyBreakdown,
  };
}
