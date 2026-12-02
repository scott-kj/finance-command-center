// ─────────────────────────────────────────────────────────────
// finance-engine.ts — What-if simulators for the Simulation Studio.
// ─────────────────────────────────────────────────────────────
// Pure, deterministic functions. Every figure that describes the
// user's own position (rent, mortgage, balances, ages, surplus) is
// a REQUIRED input taken from the portfolio snapshot by the caller.
// Only model constants (vacancy, maintenance reserve, return
// assumptions) carry documented optional defaults.
// ─────────────────────────────────────────────────────────────

import { calculateDCAProjection } from './engine/projections';

/* ═══════════════════════════════════════════════════════════ */
/*  1. DSCR & STRESS TEST SIMULATOR                            */
/* ═══════════════════════════════════════════════════════════ */

export interface DSCRScenarioInput {
  /** Baseline monthly gross rental revenue (THB) — from realEstate.totalMonthlyRent */
  grossRent: number;
  /** Baseline monthly mortgage debt service (THB) — from realEstate.totalMonthlyMortgage */
  monthlyMortgage: number;
  /** Remaining loan balance the interest shock is applied to (THB) — from realEstate.totalOutstandingLoan */
  outstandingLoan: number;
  /** Expected vacancy rate, decimal 0–1 (default 0 = no vacancy stress) */
  vacancyRate?: number;
  /** Maintenance reserve as share of effective rent, decimal (default 0.05) */
  maintenanceRate?: number;
  /** Interest-rate shock in DECIMAL (e.g. 0.015 = +150 bps), default 0 */
  interestRateShock?: number;
}

export interface DSCRScenarioResult {
  effectiveRent: number;
  maintenanceReserve: number;
  netOperatingIncome: number;
  adjustedMortgage: number;
  /** NOI ÷ adjusted debt service; null when there is no debt service */
  dscr: number | null;
  netCashFlow: number;
  status: 'Comfortable' | 'Adequate' | 'Tight' | 'Negative cash flow';
}

/** DSCR band label computed from the value it sits next to. */
function dscrStatus(dscr: number | null, netCashFlow: number): DSCRScenarioResult['status'] {
  if (netCashFlow < 0 || (dscr !== null && dscr < 1)) return 'Negative cash flow';
  if (dscr === null || dscr >= 1.3) return 'Comfortable';
  if (dscr >= 1.1) return 'Adequate';
  return 'Tight';
}

/**
 * Debt Service Coverage Ratio under vacancy / maintenance / interest-rate stress.
 * The interest shock is approximated as (outstandingLoan × shock) ÷ 12 added to the monthly payment.
 */
export function simulateDSCRScenario(input: DSCRScenarioInput): DSCRScenarioResult {
  const vacancyRate = input.vacancyRate ?? 0;
  const maintenanceRate = input.maintenanceRate ?? 0.05;
  const interestShock = input.interestRateShock ?? 0;

  const effectiveRent = input.grossRent * (1 - vacancyRate);
  const maintenanceReserve = effectiveRent * maintenanceRate;
  const netOperatingIncome = effectiveRent - maintenanceReserve;

  const monthlyInterestDelta = (input.outstandingLoan * interestShock) / 12;
  const adjustedMortgage = Math.max(0, input.monthlyMortgage + monthlyInterestDelta);

  const dscr = adjustedMortgage > 0 ? netOperatingIncome / adjustedMortgage : null;
  const netCashFlow = netOperatingIncome - adjustedMortgage;

  return {
    effectiveRent: Math.round(effectiveRent),
    maintenanceReserve: Math.round(maintenanceReserve),
    netOperatingIncome: Math.round(netOperatingIncome),
    adjustedMortgage: Math.round(adjustedMortgage),
    dscr: dscr === null ? null : Number(dscr.toFixed(2)),
    netCashFlow: Math.round(netCashFlow),
    status: dscrStatus(dscr, netCashFlow),
  };
}

/* ═══════════════════════════════════════════════════════════ */
/*  2. SURPLUS ALLOCATION OPTIMIZER                            */
/* ═══════════════════════════════════════════════════════════ */

export interface SurplusAllocationInput {
  /** Monthly surplus available to allocate (THB) — from cashflow.liquidSurplus */
  monthlySurplus: number;
  /** Effective mortgage interest rate being avoided, DECIMAL — from balanceSheet.weightedAvgCostOfDebt */
  mortgageInterestRate: number;
  /** Assumed annual return on DCA investments, DECIMAL — from profile.assumedMarketReturn */
  dcaReturnRate: number;
  /** Percentage split to equity DCA (0–100), default 60 */
  dcaAllocationPct?: number;
  /** Percentage split to mortgage prepayment (0–100), default 25 */
  mortgagePrepayPct?: number;
  /** Percentage split to liquid cash buffer (0–100), default 15 */
  cashBufferPct?: number;
  /** Horizon in years (default 10) */
  years?: number;
}

export interface SurplusAllocationResult {
  monthlyDCA: number;
  monthlyPrepay: number;
  monthlyBuffer: number;
  totalDCAValue: number;
  totalMortgageInterestSaved: number;
  totalBufferAccumulated: number;
  combinedNetBenefit: number;
  years: number;
}

/**
 * Compounding benefit of a monthly surplus split between DCA, mortgage prepayment and cash buffer.
 */
export function simulateSurplusAllocation(input: SurplusAllocationInput): SurplusAllocationResult {
  const surplus = Math.max(0, input.monthlySurplus);
  const dcaPct = input.dcaAllocationPct ?? 60;
  const prepayPct = input.mortgagePrepayPct ?? 25;
  const bufferPct = input.cashBufferPct ?? 15;
  const years = input.years ?? 10;

  const totalPct = dcaPct + prepayPct + bufferPct || 100;
  const monthlyDCA = Math.round((surplus * dcaPct) / totalPct);
  const monthlyPrepay = Math.round((surplus * prepayPct) / totalPct);
  const monthlyBuffer = Math.round((surplus * bufferPct) / totalPct);

  const totalDCAValue = calculateDCAProjection(monthlyDCA, input.dcaReturnRate, years).futureValue;

  // Each monthly prepayment avoids compound interest over the remaining horizon.
  let totalMortgageInterestSaved = 0;
  const monthlyLoanRate = input.mortgageInterestRate / 12;
  const totalMonths = years * 12;
  for (let m = 1; m <= totalMonths; m++) {
    const monthsRemaining = totalMonths - m + 1;
    totalMortgageInterestSaved += monthlyPrepay * (Math.pow(1 + monthlyLoanRate, monthsRemaining) - 1);
  }

  const totalBufferAccumulated = monthlyBuffer * totalMonths;
  const combinedNetBenefit = totalDCAValue + Math.round(totalMortgageInterestSaved) + totalBufferAccumulated;

  return {
    monthlyDCA,
    monthlyPrepay,
    monthlyBuffer,
    totalDCAValue,
    totalMortgageInterestSaved: Math.round(totalMortgageInterestSaved),
    totalBufferAccumulated,
    combinedNetBenefit,
    years,
  };
}

/* ═══════════════════════════════════════════════════════════ */
/*  3. MULTI-DECADE WEALTH & RETIREMENT TRAJECTORY             */
/* ═══════════════════════════════════════════════════════════ */

export interface RetirementTrajectoryInput {
  currentAge: number;
  targetAge: number;
  /** Liquid + semi-liquid investable balance (THB) — balanceSheet.tiers.liquidCash + semiLiquid */
  currentLiquidAssets: number;
  /** Real-estate equity (THB) — realEstate.totalEquity */
  currentRealEstateEquity: number;
  /** Monthly contribution into liquid investments (THB) */
  monthlyDCA: number;
  /** Expected annual return on liquid investments, DECIMAL */
  expectedEquityReturn: number;
  /** Expected annual inflation, DECIMAL */
  expectedInflation: number;
  /** Expected real-estate appreciation, DECIMAL (default 0.03) */
  expectedRealEstateAppreciation?: number;
  /** Annual principal paid down on mortgages, added to RE equity each year (THB, default 0) */
  annualPrincipalPaydown?: number;
  /** Net-worth level that marks "freedom"; when omitted no milestone age is reported */
  freedomTarget?: number | null;
  /** First projection year (default: current calendar year) */
  startYear?: number;
}

export interface TrajectoryYearlySnapshot {
  age: number;
  year: number;
  liquidInvestments: number;
  realEstateEquity: number;
  nominalNetWorth: number;
  /** Inflation-adjusted to today's money */
  realNetWorth: number;
}

export interface RetirementTrajectoryResult {
  snapshots: TrajectoryYearlySnapshot[];
  horizonYears: number;
  finalNominalNetWorth: number;
  finalRealNetWorth: number;
  /** Age when nominal net worth first reaches `freedomTarget`; null when not reached or no target */
  freedomMilestoneAge: number | null;
}

/**
 * Deterministic multi-asset net-worth path (no randomness): liquid investments compound monthly,
 * real-estate equity appreciates annually plus explicit principal paydown.
 */
export function simulateRetirementTrajectory(input: RetirementTrajectoryInput): RetirementTrajectoryResult {
  const horizonYears = Math.max(0, Math.round(input.targetAge - input.currentAge));
  const reAppreciation = input.expectedRealEstateAppreciation ?? 0.03;
  const paydown = input.annualPrincipalPaydown ?? 0;
  const startYear = input.startYear ?? new Date().getFullYear();
  const target = input.freedomTarget ?? null;

  let liquid = input.currentLiquidAssets;
  let reEquity = input.currentRealEstateEquity;
  const snapshots: TrajectoryYearlySnapshot[] = [];
  let freedomMilestoneAge: number | null = null;

  for (let y = 0; y <= horizonYears; y++) {
    const nominalNetWorth = Math.round(liquid + reEquity);
    const realNetWorth = Math.round(nominalNetWorth / Math.pow(1 + input.expectedInflation, y));
    const age = input.currentAge + y;
    snapshots.push({ age, year: startYear + y, liquidInvestments: Math.round(liquid), realEstateEquity: Math.round(reEquity), nominalNetWorth, realNetWorth });
    if (freedomMilestoneAge === null && target !== null && target > 0 && nominalNetWorth >= target) freedomMilestoneAge = age;

    for (let m = 0; m < 12; m++) liquid = (liquid + input.monthlyDCA) * (1 + input.expectedEquityReturn / 12);
    reEquity = reEquity * (1 + reAppreciation) + paydown;
  }

  const last = snapshots[snapshots.length - 1];
  return { snapshots, horizonYears, finalNominalNetWorth: last.nominalNetWorth, finalRealNetWorth: last.realNetWorth, freedomMilestoneAge };
}
