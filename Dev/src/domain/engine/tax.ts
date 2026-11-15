// ─────────────────────────────────────────────────────────────
// domain/engine/tax.ts — 5. Thai personal income tax
//
// Progressive PIT brackets, the annual tax estimate and deduction grouping by category.
// Pure, deterministic, side-effect free; see docs/FORMULAS.md.
// ─────────────────────────────────────────────────────────────

import type { TaxDeduction } from '@/domain/types';
import type { MonthlyCashflow } from './cashflow';
import { safeDiv, type DataWarning, type Ratio } from './shared';

/** Progressive PIT brackets (THB, net taxable income) — Revenue Department schedule in force since tax year 2560. */
export const THAI_PIT_BRACKETS: Array<{ upTo: number; rate: number }> = [
  { upTo: 150_000, rate: 0 },
  { upTo: 300_000, rate: 0.05 },
  { upTo: 500_000, rate: 0.10 },
  { upTo: 750_000, rate: 0.15 },
  { upTo: 1_000_000, rate: 0.20 },
  { upTo: 2_000_000, rate: 0.25 },
  { upTo: 5_000_000, rate: 0.30 },
  { upTo: Infinity, rate: 0.35 },
];

export interface TaxEstimate {
  taxYear: number | null;
  /** Annual salary + side + other earned income (Section 40(1)/(2)) */
  assessableEmploymentIncome: number;
  /** 50 % of employment income, capped at ฿100,000 */
  employmentExpenseDeduction: number;
  /** Annual contract rent (Section 40(5)) */
  assessableRentalIncome: number;
  /** 30 % standard expense on rental income (buildings) */
  rentalExpenseDeduction: number;
  totalAssessableIncome: number;
  /** Σ min(amount, maxDeductible) over the deduction rows of `taxYear` */
  allowancesClaimed: number;
  /** Σ max(0, maxDeductible − amount) — unused headroom */
  allowanceHeadroom: number;
  netTaxableIncome: number;
  estimatedTax: number;
  effectiveRate: Ratio;
  marginalRate: number;
  bracketCeiling: number;
  /** Additional taxable income before the next bracket applies */
  roomToNextBracket: number;
  deductions: Array<TaxDeduction & { used: number; headroom: number; utilisation: number }>;
  warnings: DataWarning[];
}

/** Thai progressive personal income tax on net taxable income: tax due, marginal rate and the ceiling of the bracket reached. Exported for tests. @devonly */
export function computeProgressiveTax(netTaxable: number): { tax: number; marginalRate: number; bracketCeiling: number } {
  let tax = 0;
  let prev = 0;
  let marginalRate = 0;
  let bracketCeiling = THAI_PIT_BRACKETS[0].upTo;
  for (const b of THAI_PIT_BRACKETS) {
    if (netTaxable > prev) {
      const slice = Math.min(netTaxable, b.upTo) - prev;
      tax += slice * b.rate;
      marginalRate = b.rate;
      bracketCeiling = b.upTo;
    }
    prev = b.upTo;
    if (netTaxable <= b.upTo) break;
  }
  return { tax, marginalRate, bracketCeiling };
}

/**
 * Personal income tax estimate for the latest tax year in `deductions`: annualised employment and rental
 * income, statutory expense deductions, allowances capped at their ceilings, progressive tax, effective and
 * marginal rates, headroom per allowance and warnings.
 */
export function computeTaxEstimate(cashflow: MonthlyCashflow, deductions: TaxDeduction[]): TaxEstimate {
  const warnings: DataWarning[] = [];
  const taxYear = deductions.length > 0 ? Math.max(...deductions.map((d) => d.taxYear)) : null;
  const yearRows = taxYear !== null ? deductions.filter((d) => d.taxYear === taxYear) : [];

  const assessableEmploymentIncome = cashflow.earnedIncome * 12;
  const employmentExpenseDeduction = Math.min(assessableEmploymentIncome * 0.5, 100_000);
  const assessableRentalIncome = cashflow.grossRentalRevenue * 12;
  const rentalExpenseDeduction = assessableRentalIncome * 0.3;

  const decorated = yearRows.map((d) => {
    const used = Math.max(0, Math.min(d.amount, d.maxDeductible));
    return { ...d, used, headroom: Math.max(0, d.maxDeductible - d.amount), utilisation: d.maxDeductible > 0 ? used / d.maxDeductible : 0 };
  });
  const allowancesClaimed = decorated.reduce((s, d) => s + d.used, 0);
  const allowanceHeadroom = decorated.reduce((s, d) => s + d.headroom, 0);
  if (yearRows.length === 0) warnings.push({ code: 'NO_TAX_DEDUCTIONS', severity: 'info', message: 'No Tax_Deductions rows; estimate uses zero allowances.' });

  const totalAssessableIncome = assessableEmploymentIncome + assessableRentalIncome;
  const netTaxableIncome = Math.max(0, totalAssessableIncome - employmentExpenseDeduction - rentalExpenseDeduction - allowancesClaimed);
  const { tax, marginalRate, bracketCeiling } = computeProgressiveTax(netTaxableIncome);

  return {
    taxYear,
    assessableEmploymentIncome,
    employmentExpenseDeduction,
    assessableRentalIncome,
    rentalExpenseDeduction,
    totalAssessableIncome,
    allowancesClaimed,
    allowanceHeadroom,
    netTaxableIncome,
    estimatedTax: tax,
    effectiveRate: safeDiv(tax, totalAssessableIncome),
    marginalRate,
    bracketCeiling,
    roomToNextBracket: Number.isFinite(bracketCeiling) ? bracketCeiling - netTaxableIncome : Infinity,
    deductions: decorated,
    warnings,
  };
}

export interface DeductionCategoryTotal { amount: number; max: number; claimed: boolean }

/**
 * Group tax deductions by category: contributed amount, statutory ceiling and
 * whether every row in the category has been claimed. Currently exercised only by
 * tests (the Tax Planning page groups client-side). @devonly
 */
export function groupDeductionsByCategory(deductions: TaxDeduction[]): Record<string, DeductionCategoryTotal> {
  const byCategory: Record<string, DeductionCategoryTotal> = {};
  for (const d of deductions) {
    const cur = byCategory[d.category] ?? { amount: 0, max: 0, claimed: true };
    cur.amount += d.amount;
    cur.max += d.maxDeductible;
    if (!d.claimed) cur.claimed = false;
    byCategory[d.category] = cur;
  }
  return byCategory;
}
