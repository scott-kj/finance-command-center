// ─────────────────────────────────────────────────────────────
// domain/engine/insurance.ts — 6. Insurance coverage
//
// Life & CI cover vs need, gap, ratio, premiums, premium burden and expiring policies.
// Pure, deterministic, side-effect free; see docs/FORMULAS.md.
// ─────────────────────────────────────────────────────────────

import type { InsurancePolicy } from '@/domain/types';
import type { BalanceSheet } from './balance-sheet';
import type { MonthlyCashflow } from './cashflow';
import { safeDiv, type Ratio } from './shared';

export interface InsuranceCoverage {
  activePolicies: InsurancePolicy[];
  lifeAndCICoverage: number;
  propertyCoverage: number;
  healthCoverage: number;
  totalAnnualPremium: number;
  taxDeductiblePremium: number;
  /** premiums / annual gross inflow, decimal */
  premiumBurden: Ratio;
  /** Needs-based: incomeReplacementYears × annual earned income + liabilities − liquid assets */
  coverageNeed: number;
  coverageGap: number;
  /** lifeAndCICoverage / coverageNeed, decimal */
  coverageRatio: Ratio;
  /** propertyCoverage / real-estate market value, decimal */
  propertyCoverageRatio: Ratio;
  assumptions: { incomeReplacementYears: number };
  expiringWithinMonths: Array<InsurancePolicy & { monthsToMaturity: number }>;
}

/** Insurance adequacy: life & CI cover vs need (income × years to retirement + liabilities), gap, ratio, premiums and premium burden. */
export function computeInsurance(policies: InsurancePolicy[], cashflow: MonthlyCashflow, balance: BalanceSheet, realEstateValue: number, asOf: Date, incomeReplacementYears = 10): InsuranceCoverage {
  const active = policies.filter((p) => p.status === 'Active' || p.status === 'Paid-Up');
  const sum = (types: InsurancePolicy['type'][]) => active.filter((p) => types.includes(p.type)).reduce((s, p) => s + p.coverage, 0);
  const lifeAndCICoverage = sum(['Life', 'Critical Illness']);
  const propertyCoverage = sum(['Property']);
  const healthCoverage = sum(['Health']);
  const totalAnnualPremium = active.reduce((s, p) => s + p.annualPremium, 0);
  const taxDeductiblePremium = active.filter((p) => p.taxDeductible).reduce((s, p) => s + p.annualPremium, 0);
  const coverageNeed = Math.max(0, cashflow.earnedIncome * 12 * incomeReplacementYears + balance.totalLiabilities - balance.tiers.liquidCash);
  const expiring = active
    .map((p) => {
      const d = new Date(p.maturityDate);
      const months = Number.isNaN(d.getTime()) ? Infinity : (d.getFullYear() - asOf.getFullYear()) * 12 + (d.getMonth() - asOf.getMonth());
      return { ...p, monthsToMaturity: months };
    })
    .filter((p) => p.monthsToMaturity <= 12)
    .sort((a, b) => a.monthsToMaturity - b.monthsToMaturity);
  return {
    activePolicies: active,
    lifeAndCICoverage,
    propertyCoverage,
    healthCoverage,
    totalAnnualPremium,
    taxDeductiblePremium,
    premiumBurden: safeDiv(totalAnnualPremium, cashflow.grossInflow * 12),
    coverageNeed,
    coverageGap: Math.max(0, coverageNeed - lifeAndCICoverage),
    coverageRatio: safeDiv(lifeAndCICoverage, coverageNeed),
    propertyCoverageRatio: safeDiv(propertyCoverage, realEstateValue),
    assumptions: { incomeReplacementYears },
    expiringWithinMonths: expiring,
  };
}
