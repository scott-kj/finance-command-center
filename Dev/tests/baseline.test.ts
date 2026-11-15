/**
 * The seven baseline invariants from the master specification (§8), folded
 * into the Vitest suite. `npm run verify:baseline` runs the same checks as a
 * script with console output.
 */
import { describe, it, expect } from 'vitest';
import { simulateDSCRScenario, simulateSurplusAllocation } from '@/domain/finance-engine';
import { BASELINE_PROPERTIES, BASELINE_CASHFLOW } from './fixtures/baseline';

describe('baseline regression', () => {
  const dscr = simulateDSCRScenario({ grossRent: BASELINE_CASHFLOW.grossRent, vacancyRate: 0, maintenanceRate: 0, monthlyMortgage: BASELINE_CASHFLOW.mortgage, outstandingLoan: 3_550_000 });
  it('1. baseline DSCR is 1.35x', () => expect(dscr.dscr).toBeCloseTo(1.35, 2));
  it('2. net real-estate cash flow is +฿9,000', () => expect(dscr.netCashFlow).toBe(9_000));
  const value = BASELINE_PROPERTIES.reduce((s, p) => s + p.marketValue, 0);
  const loan = BASELINE_PROPERTIES.reduce((s, p) => s + p.outstandingLoan, 0);
  it('3. total market value is ฿6,000,000', () => expect(value).toBe(6_000_000));
  it('4. total outstanding loan is ฿3,550,000', () => expect(loan).toBe(3_550_000));
  it('5. total equity is ฿2,450,000', () => expect(value - loan).toBe(2_450_000));
  it('6. monthly liquid surplus is ฿53,500', () => expect(BASELINE_CASHFLOW.grossInflow - BASELINE_CASHFLOW.grossOutflow - BASELINE_CASHFLOW.dca).toBe(53_500));
  it('7. surplus allocation splits sum to the surplus', () => {
    const s = simulateSurplusAllocation({ monthlySurplus: 53_500, mortgageInterestRate: 0.0545, dcaReturnRate: 0.08, dcaAllocationPct: 60, mortgagePrepayPct: 25, cashBufferPct: 15, years: 10 });
    expect(s.monthlyDCA + s.monthlyPrepay + s.monthlyBuffer).toBe(53_500);
  });
});
