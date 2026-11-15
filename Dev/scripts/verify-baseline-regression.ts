// ─────────────────────────────────────────────────────────────
// verify-baseline-regression.ts — Zero Formula Regression Suite
//
// Seven invariants from the master specification (§8) that must hold
// regardless of how the engine is refactored. The fixture is the
// invented 3-unit example portfolio, not the user's live workbook.
//
//   npm run verify:baseline
// ─────────────────────────────────────────────────────────────

import { simulateDSCRScenario, simulateSurplusAllocation } from '../src/domain/finance-engine';
import { BASELINE_PROPERTIES, BASELINE_CASHFLOW } from '../tests/fixtures/baseline';

function runTests() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('🧪 ZERO FORMULA REGRESSION TEST SUITE');
  console.log('═══════════════════════════════════════════════════════════\n');

  let passed = 0;
  let failed = 0;

  function assertEqual(name: string, actual: unknown, expected: unknown) {
    if (actual === expected) {
      console.log(`✅ [PASS] ${name}: ${actual}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${name} — Expected: ${expected}, but got: ${actual}`);
      failed++;
    }
  }

  function assertClose(name: string, actual: number, expected: number, tolerance = 0.01) {
    if (Math.abs(actual - expected) <= tolerance) {
      console.log(`✅ [PASS] ${name}: ${actual} (Expected: ~${expected})`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${name} — Expected: ~${expected}, but got: ${actual}`);
      failed++;
    }
  }

  // Test 1–2: Baseline Real Estate DSCR (Gross Rent ฿34,500 / Mortgage ฿25,500)
  const dscrBase = simulateDSCRScenario({ grossRent: BASELINE_CASHFLOW.grossRent, vacancyRate: 0, maintenanceRate: 0, monthlyMortgage: BASELINE_CASHFLOW.mortgage, outstandingLoan: 3_550_000 });
  assertClose('Baseline DSCR (34500 / 25500)', dscrBase.dscr ?? NaN, 1.35, 0.01);
  assertEqual('Baseline Net Real Estate Cash Flow (+฿9,000)', dscrBase.netCashFlow, 9000);

  // Test 3–5: Baseline properties market value, loan and equity
  const totalValue = BASELINE_PROPERTIES.reduce((s, p) => s + p.marketValue, 0);
  const totalLoan = BASELINE_PROPERTIES.reduce((s, p) => s + p.outstandingLoan, 0);
  assertEqual('Total Portfolio Market Value (3 Units)', totalValue, 6_000_000);
  assertEqual('Total Portfolio Outstanding Loan Balance', totalLoan, 3_550_000);
  assertEqual('Total Built Real Estate Equity', totalValue - totalLoan, 2_450_000);

  // Test 6: Monthly liquid surplus (฿114,500 − ฿53,500 − ฿7,500 DCA)
  const surplus = BASELINE_CASHFLOW.grossInflow - (BASELINE_CASHFLOW.grossOutflow + BASELINE_CASHFLOW.dca);
  assertEqual('Verified Baseline Monthly Liquid Surplus', surplus, 53_500);

  // Test 7: Surplus allocation parity
  const split = simulateSurplusAllocation({ monthlySurplus: 53_500, mortgageInterestRate: 0.0545, dcaReturnRate: 0.08, dcaAllocationPct: 60, mortgagePrepayPct: 25, cashBufferPct: 15, years: 10 });
  assertEqual('Surplus Split Total Allocation Parity', split.monthlyDCA + split.monthlyPrepay + split.monthlyBuffer, 53_500);

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log(`Summary: ${passed} PASSED | ${failed} FAILED`);
  console.log('═══════════════════════════════════════════════════════════\n');
  if (failed > 0) process.exit(1);
}

runTests();
