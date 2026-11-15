/**
 * Tax Planning — Thai personal income tax estimate (domain/engine.ts §5).
 * Brackets, the employment/rental expense deductions, allowance capping,
 * headroom and category grouping used by /tax-planning and /api/data/tax.
 */
import { describe, it, expect } from 'vitest';
import { computeProgressiveTax, computeTaxEstimate, computeMonthlyCashflow, groupDeductionsByCategory, THAI_PIT_BRACKETS } from '@/domain/engine';
import { normalizeProperty, normalizeTaxDeduction, normalizeTransaction } from '@/domain/normalize';

const asOf = new Date('2026-08-25T00:00:00Z');

describe('computeProgressiveTax', () => {
  it('is zero up to ฿150,000', () => {
    expect(computeProgressiveTax(0).tax).toBe(0);
    expect(computeProgressiveTax(150_000)).toEqual({ tax: 0, marginalRate: 0, bracketCeiling: 150_000 });
  });
  it('applies each slice at its own rate', () => {
    // 150k@0 + 150k@5% + 200k@10% + 250k@15% + 250k@20% = 7,500 + 20,000 + 37,500 + 50,000
    const r = computeProgressiveTax(1_000_000);
    expect(r.tax).toBe(115_000);
    expect(r.marginalRate).toBe(0.2);
    expect(r.bracketCeiling).toBe(1_000_000);
  });
  it('tops out at 35 % above ฿5M', () => {
    const r = computeProgressiveTax(6_000_000);
    expect(r.marginalRate).toBe(0.35);
    expect(r.bracketCeiling).toBe(Infinity);
    expect(r.tax).toBe(115_000 + 250_000 + 900_000 + 350_000);
  });
  it('brackets are contiguous and ascending', () => {
    for (let i = 1; i < THAI_PIT_BRACKETS.length; i++) {
      expect(THAI_PIT_BRACKETS[i].upTo).toBeGreaterThan(THAI_PIT_BRACKETS[i - 1].upTo);
      expect(THAI_PIT_BRACKETS[i].rate).toBeGreaterThanOrEqual(THAI_PIT_BRACKETS[i - 1].rate);
    }
  });
});

describe('computeTaxEstimate', () => {
  const props = [
    { id: 'prop-1', unit_number: '9001', room_number: '901', name: 'Unit', status: 'Rented', purchase_price: 1_000_000, market_value: 1_200_000, outstanding_loan: 800_000, monthly_rent: 10_000, monthly_mortgage: 7_000 },
  ].map(normalizeProperty);
  const txs = [
    { id: 't-salary', description: 'Salary', date: '2026-08-25', type: 'Income', category: 'Salary', amount: 80_000, recurring: true },
    { id: 't-living', description: 'Living', date: '2026-08-01', type: 'Expense', category: 'Living', amount: -25_000, recurring: true },
  ].map(normalizeTransaction);
  const cashflow = computeMonthlyCashflow(txs, props, asOf);

  const deductions = [
    { id: 'd1', item: 'Personal allowance', tax_year: 2569, category: 'ค่าลดหย่อนส่วนตัว', amount: 60_000, max_deductible: 60_000, claimed: true },
    { id: 'd2', item: 'GPF', tax_year: 2569, category: 'กบข.', amount: 120_000, max_deductible: 500_000, claimed: true },
    { id: 'd3', item: 'Life insurance', tax_year: 2569, category: 'ประกันชีวิต', amount: 130_000, max_deductible: 100_000, claimed: true }, // over the ceiling
    { id: 'old', item: 'Last year', tax_year: 2568, category: 'SSF', amount: 50_000, max_deductible: 200_000, claimed: true },
  ].map(normalizeTaxDeduction);

  const est = computeTaxEstimate(cashflow, deductions);

  it('uses the latest tax year only', () => {
    expect(est.taxYear).toBe(2569);
    expect(est.deductions).toHaveLength(3);
  });
  it('annualises income and applies statutory expense deductions', () => {
    expect(est.assessableEmploymentIncome).toBe(80_000 * 12);
    expect(est.employmentExpenseDeduction).toBe(100_000); // 50 % capped at 100k
    expect(est.assessableRentalIncome).toBe(10_000 * 12);
    expect(est.rentalExpenseDeduction).toBe(36_000); // 30 %
  });
  it('caps each allowance at its ceiling and reports headroom', () => {
    expect(est.allowancesClaimed).toBe(60_000 + 120_000 + 100_000);
    expect(est.allowanceHeadroom).toBe(0 + 380_000 + 0);
    const life = est.deductions.find((d) => d.id === 'd3')!;
    expect(life.used).toBe(100_000);
    expect(life.utilisation).toBe(1);
  });
  it('derives net taxable income, tax, marginal and effective rates consistently', () => {
    const net = 960_000 + 120_000 - 100_000 - 36_000 - 280_000;
    expect(est.netTaxableIncome).toBe(net);
    expect(est.estimatedTax).toBe(computeProgressiveTax(net).tax);
    expect(est.marginalRate).toBe(0.15);
    expect(est.roomToNextBracket).toBe(750_000 - net);
    expect(est.effectiveRate).toBeCloseTo(est.estimatedTax / est.totalAssessableIncome, 9);
  });
  it('warns when no deductions exist and never goes negative', () => {
    const e = computeTaxEstimate(cashflow, []);
    expect(e.taxYear).toBeNull();
    expect(e.warnings.some((w) => w.code === 'NO_TAX_DEDUCTIONS')).toBe(true);
    expect(e.netTaxableIncome).toBeGreaterThanOrEqual(0);
  });
  it('groups deductions by category for the utilisation grid', () => {
    const g = groupDeductionsByCategory(deductions.filter((d) => d.taxYear === 2569));
    expect(g['กบข.']).toEqual({ amount: 120_000, max: 500_000, claimed: true });
    expect(Object.keys(g)).toHaveLength(3);
    const unclaimed = groupDeductionsByCategory([{ ...deductions[0], claimed: false }, deductions[0]]);
    expect(unclaimed['ค่าลดหย่อนส่วนตัว'].claimed).toBe(false);
    expect(unclaimed['ค่าลดหย่อนส่วนตัว'].amount).toBe(120_000);
  });
});
