/**
 * Workbook → engine reconciliation on the synthetic fixture. The engine must
 * reproduce the workbook's figures exactly; this is the end-to-end guard for
 * the import path (domain/workbook.ts → domain/snapshot.ts).
 */
import { describe, it, expect } from 'vitest';
import { buildPortfolioSnapshot } from '@/domain/snapshot';
import { workbookToSnapshotInput } from '@/domain/workbook';
import { parseInvestmentSheet, deriveHolding, portfolioTotals } from '@/domain/portfolio-sheet';
import { fixtureWorkbookViaBuffer, FIXTURE_AS_OF, FIXTURE_HOLDINGS } from './fixtures/workbook';

const wb = fixtureWorkbookViaBuffer();
const { input, issues, counts } = workbookToSnapshotInput(wb, 'fixture.xlsx');
const snap = buildPortfolioSnapshot(input, FIXTURE_AS_OF);

describe('fixture workbook reconciliation', () => {
  it('imports every sheet without errors', () => {
    expect(issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    expect(input.properties).toHaveLength(3);
    expect(input.rentalFees).toHaveLength(36);
    expect(input.assets).toHaveLength(12);
    expect(input.transactions).toHaveLength(4);
    expect(input.insurancePolicies).toHaveLength(2);
    expect(input.taxDeductions).toHaveLength(4);
    expect(input.milestones).toHaveLength(2);
    expect(counts.properties).toBe(3);
  });

  it('balance sheet equals the Assets_Liabilities sheet (properties at market value)', () => {
    const bs = snap.balanceSheet;
    expect(bs.totalAssets).toBe(6_000_000 + 180_000 + 260_000 + 640_000 + 360_000 + 220_000);
    expect(bs.totalLiabilities).toBe(3_550_000 + 75_000);
    expect(bs.netWorth).toBe(bs.totalAssets - bs.totalLiabilities);
    expect(bs.tiers.liquidCash).toBe(180_000);
    const wacd = (0.0525 * 650_000 + 0.0545 * 1_100_000 + 0.0565 * 1_800_000 + 0.06 * 75_000) / 3_625_000;
    expect(bs.weightedAvgCostOfDebt).toBeCloseTo(wacd, 6);
    expect(bs.warnings.filter((w) => w.code === 'PROPERTY_VALUE_MISMATCH')).toHaveLength(0);
  });

  it('monthly cash flow reproduces the synthetic baseline', () => {
    const cf = snap.cashflow;
    expect(cf.earnedIncome).toBe(80_000);
    expect(cf.grossRentalRevenue).toBe(34_500);
    expect(cf.grossInflow).toBe(114_500);
    expect(cf.mortgageExpense).toBe(25_500);
    expect(cf.livingExpenses).toBe(28_000);
    expect(cf.dcaInvestments).toBe(7_500);
    expect(cf.netRentalCashFlow).toBe(9_000);
    expect(cf.liquidSurplus).toBe(53_500);
  });

  it('real estate reconciles and fee rows join by room number', () => {
    const re = snap.realEstate;
    expect(re.totalMarketValue).toBe(6_000_000);
    expect(re.totalOutstandingLoan).toBe(3_550_000);
    expect(re.totalEquity).toBe(2_450_000);
    expect(re.grossRentCoverage).toBeCloseTo(34_500 / 25_500, 6);
    expect(re.units.every((u) => u.collections.occupiedMonths === 12)).toBe(true);
    expect(re.occupancyRate).toBe(1);
  });

  it('profile, freedom target and tax estimate come through', () => {
    expect(snap.profile.name).toBe('Fixture User');
    expect(snap.profile.currentAge).toBe(34);
    expect(snap.freedom.target).toBe(15_000_000);
    expect(snap.tax.taxYear).toBe(2569);
    expect(snap.tax.allowancesClaimed).toBe(60_000 + 84_000 + 18_000 + 45_000);
    expect(snap.insurance.totalAnnualPremium).toBe(27_000);
    expect(snap.isEmpty).toBe(false);
  });

  it('Investment_Portfolio sheet round-trips through build → parse', () => {
    const { rows, warnings } = parseInvestmentSheet(wb, '2026-08-01');
    expect(warnings).toHaveLength(0);
    expect(rows.map((r) => r.symbol).sort()).toEqual(FIXTURE_HOLDINGS.map((h) => h.symbol).sort());
    const totals = portfolioTotals(rows.map(deriveHolding));
    expect(totals.total).toBeCloseTo(25_000 + 10 * 200 * 36 + 500 * 36, 2);
  });
});
