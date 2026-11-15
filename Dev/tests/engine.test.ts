import { describe, it, expect } from 'vitest';
import {
  computeBalanceSheet, computeMonthlyCashflow, computeRealEstate, computeFreedom,
  computeTaxEstimate, computeProgressiveTax, computeInsurance, safeDiv, DEFAULT_RE_ASSUMPTIONS,
} from '@/domain/engine';
import { normalizeAsset, normalizeProperty, normalizeRentalFee, normalizeTransaction, normalizeMilestone, toRateDecimal, canonicalAssetCategory } from '@/domain/normalize';

const asOf = new Date('2026-08-25T00:00:00Z');

const props = [
  { id: 'prop-example-901', unit_number: '9001', room_number: '901', name: 'Unit 901', status: 'Rented', purchase_price: 900_000, market_value: 1_250_000, outstanding_loan: 650_000, monthly_rent: 9_000, monthly_mortgage: 5_500 },
  { id: 'prop-example-902', unit_number: '9002', room_number: '902', name: 'Unit 902', status: 'Rented', purchase_price: 1_450_000, market_value: 1_750_000, outstanding_loan: 1_100_000, monthly_rent: 10_500, monthly_mortgage: 8_000 },
  { id: 'prop-example-903', unit_number: '9003', room_number: '903', name: 'Unit 903', status: 'Rented', purchase_price: 2_400_000, market_value: 3_000_000, outstanding_loan: 1_800_000, monthly_rent: 15_000, monthly_mortgage: 12_000 },
].map(normalizeProperty);

describe('normalize', () => {
  it('coerces liabilities to positive magnitudes', () => {
    const a = normalizeAsset({ id: 'l1', name: 'Loan', type: 'Liability', category: 'Real Estate', value: -650_000, interest_rate: 3.15 });
    expect(a.currentValue).toBe(650_000);
    expect(a.interestRate).toBeCloseTo(0.0315);
    expect(a.liabilityCategory).toBe('Real Estate');
  });
  it('accepts rates as percent or decimal', () => {
    expect(toRateDecimal(3.15)).toBeCloseTo(0.0315);
    expect(toRateDecimal(0.0315)).toBeCloseTo(0.0315);
    expect(toRateDecimal(0)).toBe(0);
    expect(toRateDecimal('abc')).toBe(0);
  });
  it('canonicalises category spellings', () => {
    expect(canonicalAssetCategory('Cash & Bank')).toBe('Cash');
    expect(canonicalAssetCategory('Investments')).toBe('Investment');
    expect(canonicalAssetCategory('Pension')).toBe('Retirement');
    expect(canonicalAssetCategory('???')).toBe('Other');
  });
  it('resolves fee rows to properties by room, unit, id suffix or property_id', () => {
    expect(normalizeRentalFee({ id: 'a', room_number: '901', period: '2026-07', amount: 1 }, props).propertyId).toBe('prop-example-901');
    expect(normalizeRentalFee({ id: 'b', unit_number: '9002', period: '2026-07', amount: 1 }, props).propertyId).toBe('prop-example-902');
    expect(normalizeRentalFee({ id: 'c', unit_number: 'zzz', period: '2026-07', amount: 1, property_id: 'prop-example-903' }, props).propertyId).toBe('prop-example-903');
    expect(normalizeRentalFee({ id: 'd', unit_number: '9999', period: '2026-07', amount: 1 }, props).propertyId).toBeNull();
  });
});

describe('safeDiv', () => {
  it('returns null on zero / non-finite denominators', () => {
    expect(safeDiv(1, 0)).toBeNull();
    expect(safeDiv(1, NaN)).toBeNull();
    expect(safeDiv(10, 4)).toBe(2.5);
  });
});

describe('balance sheet', () => {
  const assets = [
    { id: 'asset-re-901', name: 'Unit #9001 / 901', type: 'Asset', category: 'Real Estate', value: 1_250_000 },
    { id: 'asset-re-902', name: 'Unit #9002 / 902', type: 'Asset', category: 'Real Estate', value: 1_750_000 },
    { id: 'asset-re-903', name: 'Unit #9003 / 903', type: 'Asset', category: 'Real Estate', value: 3_000_000 },
    { id: 'asset-residence', name: 'Primary residence', type: 'Asset', category: 'Real Estate', value: 3_500_000 },
    { id: 'asset-cash', name: 'Cash', type: 'Asset', category: 'Cash', value: 850_000, interest_rate: 1.5 },
    { id: 'asset-gpf', name: 'GPF', type: 'Asset', category: 'Retirement', value: 420_000 },
    { id: 'asset-gold', name: 'Gold', type: 'Asset', category: 'Gold', value: 350_000 },
    { id: 'liability-mortgage-901', name: 'Mortgage 901', type: 'Liability', category: 'Real Estate', value: -650_000, interest_rate: 3.15 },
    { id: 'liability-mortgage-902', name: 'Mortgage 902', type: 'Liability', category: 'Real Estate', value: -1_100_000, interest_rate: 3.15 },
    { id: 'liability-mortgage-903', name: 'Mortgage 903', type: 'Liability', category: 'Real Estate', value: -1_800_000, interest_rate: 3.25 },
    { id: 'liability-credit-card', name: 'Card', type: 'Liability', category: 'Short-Term Debt', value: -15_000, interest_rate: 0 },
  ].map(normalizeAsset);

  it('sums assets and liabilities as magnitudes regardless of stored sign', () => {
    const bs = computeBalanceSheet(assets, props);
    expect(bs.totalLiabilities).toBe(3_565_000);
    expect(bs.totalAssets).toBe(1_250_000 + 1_750_000 + 3_000_000 + 3_500_000 + 850_000 + 420_000 + 350_000);
    expect(bs.netWorth).toBe(bs.totalAssets - bs.totalLiabilities);
    expect(bs.tiers.liquidCash).toBe(850_000);
    expect(bs.tiers.illiquid).toBe(9_500_000);
  });
  it('carries income units at the Properties market value and flags mismatches', () => {
    const drifted = assets.map((a) => (a.id === 'asset-re-901' ? { ...a, currentValue: 1_500_000 } : a));
    const bs = computeBalanceSheet(drifted, props);
    expect(bs.totalAssets).toBe(computeBalanceSheet(assets, props).totalAssets); // property value wins
    expect(bs.warnings.some((w) => w.code === 'PROPERTY_VALUE_MISMATCH')).toBe(true);
  });
  it('does not double count when a property has no asset row', () => {
    const noRe = assets.filter((a) => !a.id.startsWith('asset-re-'));
    const bs = computeBalanceSheet(noRe, props);
    expect(bs.tiers.illiquid).toBe(9_500_000);
  });
  it('computes WACD over interest-bearing liabilities only', () => {
    const bs = computeBalanceSheet(assets, props);
    const expected = (0.0315 * 650_000 + 0.0315 * 1_100_000 + 0.0325 * 1_800_000) / (650_000 + 1_100_000 + 1_800_000);
    expect(bs.weightedAvgCostOfDebt).toBeCloseTo(expected, 6);
  });
  it('handles an empty portfolio without NaN', () => {
    const bs = computeBalanceSheet([], []);
    expect(bs.netWorth).toBe(0);
    expect(bs.debtToAssetRatio).toBeNull();
    expect(bs.equityMultiplier).toBeNull();
    expect(bs.hhi).toBe(0);
  });
  it('allocation weights sum to 1 and HHI is bounded', () => {
    const bs = computeBalanceSheet(assets, props);
    expect(bs.allocation.reduce((s, a) => s + a.weight, 0)).toBeCloseTo(1, 9);
    expect(bs.hhi).toBeGreaterThan(0);
    expect(bs.hhi).toBeLessThanOrEqual(1);
  });
});

describe('monthly cashflow', () => {
  const txns = [
    { id: 't1', description: 'Salary', date: '2026-07-25', type: 'Income', category: 'Salary', amount: 50_000, recurring: true },
    { id: 't2', description: 'Consulting', date: '2026-07-15', type: 'Income', category: 'Side Income', amount: 25_000 },
    { id: 't3', description: 'Rental Income — Unit 901', date: '2026-07-05', type: 'Income', category: 'Rental', amount: 10_000, recurring: true }, // stale ledger value
    { id: 't4', description: 'Living', date: '2026-07-01', type: 'Expense', category: 'Living', amount: -20_000, recurring: true },
    { id: 't5', description: 'Mortgage — Unit 901', date: '2026-07-07', type: 'Expense', category: 'Mortgage', amount: -8_500, recurring: true },
    { id: 't6', description: 'DCA Gold', date: '2026-07-10', type: 'Investment', category: 'DCA', amount: -5_000, recurring: true },
    { id: 't7', description: 'DCA Fund', date: '2026-07-10', type: 'Investment', category: 'DCA', amount: -5_000, recurring: true },
    { id: 't8', description: 'Insurance', date: '2026-07-15', type: 'Expense', category: 'Insurance', amount: -2_500, recurring: true },
  ].map(normalizeTransaction);

  it('uses Properties for rent/mortgage and the ledger for everything else', () => {
    const cf = computeMonthlyCashflow(txns, props, asOf);
    expect(cf.referenceMonth).toBe('2026-07');
    expect(cf.earnedIncome).toBe(75_000);
    expect(cf.grossRentalRevenue).toBe(34_500);
    expect(cf.mortgageExpense).toBe(25_500);
    expect(cf.livingExpenses).toBe(20_000);
    expect(cf.insuranceExpenses).toBe(2_500);
    expect(cf.dcaInvestments).toBe(10_000);
    expect(cf.grossInflow).toBe(109_500);
    expect(cf.grossOutflow).toBe(48_000);
    expect(cf.liquidSurplus).toBe(51_500);
    expect(cf.savingsRate).toBeCloseTo(61_500 / 109_500, 9);
    expect(cf.liquidSurplusRate).toBeCloseTo(51_500 / 109_500, 9);
    expect(cf.warnings.map((w) => w.code)).toContain('LEDGER_RENT_MISMATCH');
  });
  it('does not double count a recurring item that appears in two months', () => {
    const multi = [...txns, normalizeTransaction({ id: 'old', description: 'Salary', date: '2026-06-25', type: 'Income', category: 'Salary', amount: 48_000, recurring: true })];
    const cf = computeMonthlyCashflow(multi, props, asOf);
    expect(cf.referenceMonth).toBe('2026-07');
    expect(cf.salaryIncome).toBe(50_000); // July row wins, June row ignored
    expect(cf.ledger.find((t) => t.id === 'old')?.scheduleRole).toBe('ignored');
  });
  it('carries recurring items forward when a new month has only one new row', () => {
    const aug = [...txns, normalizeTransaction({ id: 'bonus', description: 'Bonus', date: '2026-08-05', type: 'Income', category: 'Side Income', amount: 30_000, recurring: false })];
    const cf = computeMonthlyCashflow(aug, props, asOf);
    expect(cf.referenceMonth).toBe('2026-08');
    expect(cf.salaryIncome).toBe(50_000); // July recurring salary carried into August
    expect(cf.sideIncome).toBe(30_000); // July consulting was non-recurring → ignored; August bonus counted
    expect(cf.livingExpenses).toBe(20_000);
    expect(cf.dcaInvestments).toBe(10_000);
    expect(cf.ledger.find((t) => t.id === 't1')?.scheduleRole).toBe('carried');
    expect(cf.ledger.find((t) => t.id === 't2')?.scheduleRole).toBe('ignored');
    expect(cf.ledger.find((t) => t.id === 'bonus')?.scheduleRole).toBe('current');
    expect(cf.warnings.map((w) => w.code)).toContain('CARRIED_RECURRING_ROWS');
    expect(cf.scheduleCounts.carried).toBe(5); // rent + mortgage rows are carried but reported as superseded
  });
  it('keeps user rent/mortgage rows visible as superseded by the Properties sheet', () => {
    const cf = computeMonthlyCashflow(txns, props, asOf);
    const rent = cf.ledger.find((t) => t.id === 't3');
    expect(rent?.scheduleRole).toBe('superseded');
    expect(rent?.supersededBy).toBe(34_500);
    expect(cf.scheduleCounts.derived).toBe(6);
  });
  it('handles an empty ledger and no properties', () => {
    const cf = computeMonthlyCashflow([], [], asOf);
    expect(cf.grossInflow).toBe(0);
    expect(cf.savingsRate).toBeNull();
    expect(cf.ledger).toHaveLength(0);
  });
  it('orchestrated ledger contains exactly one rent and one mortgage row per property', () => {
    const cf = computeMonthlyCashflow(txns, props, asOf);
    expect(cf.ledger.filter((t) => t.id.startsWith('re-rent-'))).toHaveLength(3);
    expect(cf.ledger.filter((t) => t.id.startsWith('re-mortgage-'))).toHaveLength(3);
    expect(cf.ledger.find((t) => t.id === 't3')?.scheduleRole).toBe('superseded');
  });
});

describe('real estate', () => {
  it('computes NOI-based DSCR and gross coverage separately', () => {
    const re = computeRealEstate(props, [], {}, asOf);
    // NOI per unit with default assumptions: rent×12×(1−0.042) − 7,200 − rent×12×0.05
    const noi = (rent: number) => rent * 12 * (1 - 0.042) - 7_200 - rent * 12 * 0.05;
    const totalNOI = noi(9_000) + noi(10_500) + noi(15_000);
    expect(re.totalAnnualNOI).toBeCloseTo(totalNOI, 6);
    expect(re.dscr).toBeCloseTo(totalNOI / (25_500 * 12), 6);
    expect(re.grossRentCoverage).toBeCloseTo(34_500 / 25_500, 6);
    expect(re.capRate).toBeCloseTo(totalNOI / 6_000_000, 6);
    expect(re.ltv).toBeCloseTo(3_550_000 / 6_000_000, 6);
    expect(re.totalEquity).toBe(2_450_000);
    expect(re.units[0].vacancySource).toBe('default');
  });
  it('uses empirical vacancy once enough history exists and joins fees by room', () => {
    const fees = [
      ...Array.from({ length: 6 }, (_, i) => ({ id: `f${i}`, room_number: '901', period: `2026-0${i + 1}`, amount: i === 0 ? 0 : 9_000, status: i === 0 ? 'Vacant' : 'Paid' })),
    ].map((r) => normalizeRentalFee(r, props));
    const re = computeRealEstate(props, fees, {}, asOf);
    const u = re.units.find((x) => x.property.id === 'prop-example-901')!;
    expect(u.collections.monthsTracked).toBe(6);
    expect(u.collections.occupancyRate).toBeCloseTo(5 / 6);
    expect(u.vacancySource).toBe('empirical');
    expect(u.vacancyRateUsed).toBeCloseTo(1 / 6);
    expect(u.collections.latestPeriod).toBe('2026-06');
    expect(re.occupancyRate).toBeCloseTo(5 / 6);
  });
  it('flags orphan fees; an un-itemised invoice far above rent is implausible utilities, not a rent variance', () => {
    const fees = [
      { id: 'x', room_number: '901', period: '2026-07', amount: 16_500, status: 'Paid' },
      { id: 'y', room_number: '0000', period: '2026-07', amount: 1, status: 'Paid' },
    ].map((r) => normalizeRentalFee(r, props));
    const re = computeRealEstate(props, fees, {}, asOf);
    expect(re.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['ORPHAN_RENTAL_FEES', 'UTILITIES_IMPLAUSIBLE']));
    expect(re.warnings.map((w) => w.code)).not.toContain('COLLECTION_VS_CONTRACT');
    // rent is deemed fully collected; the excess is implied utilities
    expect(re.units[0].collections.latestVsContract).toBe(0);
    expect(re.units[0].collections.latestImpliedUtilities).toBe(7_500);
  });
  it('invoice totals above the contract rent are rent + utilities (no data-quality note)', () => {
    const fees = [{ id: 'x', room_number: '901', period: '2026-07', amount: 9_310, status: 'Paid' }].map((r) => normalizeRentalFee(r, props));
    const re = computeRealEstate(props, fees, {}, asOf);
    const c = re.units[0].collections;
    expect(c.latestVsContract).toBe(0);
    expect(c.latestImpliedUtilities).toBe(310);
    expect(c.latestIsItemised).toBe(false);
    expect(c.totalImpliedUtilities).toBe(310);
    expect(re.warnings.map((w) => w.code)).not.toContain('COLLECTION_VS_CONTRACT');
  });
  it('itemised invoices compare the rent portion; a shortfall is still reported', () => {
    const fees = [
      { id: 'x', room_number: '901', period: '2026-07', amount: 8_310, rent_amount: 8_000, utilities_amount: 310, status: 'Partial' },
    ].map((r) => normalizeRentalFee(r, props));
    const re = computeRealEstate(props, fees, {}, asOf);
    const c = re.units[0].collections;
    expect(c.latestIsItemised).toBe(true);
    expect(c.latestVsContract).toBe(-1_000);
    expect(c.totalUtilities).toBe(310);
    expect(re.warnings.map((w) => w.code)).toContain('COLLECTION_VS_CONTRACT');
  });
  it('a paid-off unit yields null DSCR/coverage rather than Infinity', () => {
    const paid = [normalizeProperty({ id: 'p', name: 'p', unit_number: '1', market_value: 1_000_000, outstanding_loan: 0, monthly_rent: 5_000, monthly_mortgage: 0 })];
    const re = computeRealEstate(paid, [], {}, asOf);
    expect(re.dscr).toBeNull();
    expect(re.units[0].grossRentCoverage).toBeNull();
    expect(re.units[0].debtYield).toBeNull();
    expect(re.ltv).toBe(0);
  });
  it('normalises blended weights that do not sum to one', () => {
    const re = computeRealEstate(props, [], { weightCapRate: 1, weightComparable: 1, weightBook: 0 }, asOf);
    expect(re.assumptions.weightCapRate).toBeCloseTo(0.5);
    expect(re.warnings.some((w) => w.code === 'RE_WEIGHTS_NOT_NORMALISED')).toBe(true);
  });
  it('default assumptions are exported and sane', () => {
    expect(DEFAULT_RE_ASSUMPTIONS.weightCapRate + DEFAULT_RE_ASSUMPTIONS.weightComparable + DEFAULT_RE_ASSUMPTIONS.weightBook).toBe(1);
  });
});

describe('freedom', () => {
  const ms = [
    { id: 'a', milestone: '2M', phase: '', target_year: 2026, target_age: 29, target_net_worth: 2_000_000, status: 'Achieved' },
    { id: 'b', milestone: '100M', phase: '', target_year: 2054, target_age: 57, target_net_worth: 100_000_000, status: 'Upcoming' },
  ].map(normalizeMilestone);
  it('uses the ultimate milestone as the target and computes required CAGR', () => {
    const f = computeFreedom(5_000_000, ms, 15_000_000, 0.08, asOf);
    expect(f.target).toBe(100_000_000);
    expect(f.targetSource).toBe('milestone');
    expect(f.progress).toBeCloseTo(0.05);
    const years = 2054 - 2026 - 7 / 12;
    expect(f.requiredCAGR).toBeCloseTo(Math.pow(20, 1 / years) - 1, 6);
    expect(f.nextMilestone?.id).toBe('b');
  });
  it('falls back to settings target and handles non-positive net worth', () => {
    const f = computeFreedom(-10, [], 15_000_000, 0.08, asOf);
    expect(f.targetSource).toBe('settings');
    expect(f.progress).toBe(0);
    expect(f.requiredCAGR).toBeNull();
    expect(f.yearsAtAssumedReturn).toBeNull();
  });
});

describe('thai PIT', () => {
  it('progressive brackets', () => {
    expect(computeProgressiveTax(0).tax).toBe(0);
    expect(computeProgressiveTax(150_000).tax).toBe(0);
    expect(computeProgressiveTax(300_000).tax).toBe(7_500);
    expect(computeProgressiveTax(500_000).tax).toBe(27_500);
    expect(computeProgressiveTax(1_000_000).tax).toBe(115_000);
    expect(computeProgressiveTax(1_000_000).marginalRate).toBe(0.2);
    expect(computeProgressiveTax(6_000_000).tax).toBe(115_000 + 250_000 + 900_000 + 350_000);
  });
  it('separates employment and rental income and applies allowances for the latest year', () => {
    const cf = computeMonthlyCashflow(
      [normalizeTransaction({ id: 's', description: 'Salary', date: '2026-07-01', type: 'Income', category: 'Salary', amount: 50_000 })],
      props, asOf,
    );
    const ded = [
      { id: 'd1', item: 'Personal', tax_year: 2568, category: '', amount: 60_000, max_deductible: 60_000 },
      { id: 'd2', item: 'Life', tax_year: 2568, category: '', amount: 42_000, max_deductible: 100_000 },
      { id: 'old', item: 'Old', tax_year: 2567, category: '', amount: 999_999, max_deductible: 999_999 },
    ].map((r) => ({ ...r, claimed: true }));
    const t = computeTaxEstimate(cf, ded.map((d) => ({ ...d, taxYear: d.tax_year, maxDeductible: d.max_deductible })));
    expect(t.taxYear).toBe(2568);
    expect(t.assessableEmploymentIncome).toBe(600_000);
    expect(t.employmentExpenseDeduction).toBe(100_000);
    expect(t.assessableRentalIncome).toBe(414_000);
    expect(t.rentalExpenseDeduction).toBeCloseTo(124_200);
    expect(t.allowancesClaimed).toBe(102_000);
    expect(t.allowanceHeadroom).toBe(58_000);
    expect(t.netTaxableIncome).toBeCloseTo(600_000 + 414_000 - 100_000 - 124_200 - 102_000);
    expect(t.estimatedTax).toBeCloseTo(computeProgressiveTax(t.netTaxableIncome).tax);
  });
});

describe('insurance', () => {
  it('needs-based coverage gap', () => {
    const cf = computeMonthlyCashflow([normalizeTransaction({ id: 's', description: 'Salary', date: '2026-07-01', type: 'Income', category: 'Salary', amount: 50_000 })], [], asOf);
    const bs = computeBalanceSheet([normalizeAsset({ id: 'c', name: 'c', type: 'Asset', category: 'Cash', value: 100_000 }), normalizeAsset({ id: 'l', name: 'l', type: 'Liability', category: 'Other', value: -400_000 })], []);
    const pol = [
      { id: 'a', policy_name: 'Life', provider: 'x', type: 'Life', coverage: 500_000, annual_premium: 30_000, status: 'Active', tax_deductible: 'Yes', maturity_date: '2026-12-01' },
      { id: 'b', policy_name: 'Lapsed', provider: 'x', type: 'Life', coverage: 9_000_000, annual_premium: 1, status: 'Lapsed' },
    ];
    const ins = computeInsurance(pol.map((p) => ({ ...p, policyName: p.policy_name, annualPremium: p.annual_premium, taxDeductible: p.tax_deductible === 'Yes', beneficiary: '', startDate: '', maturityDate: p.maturity_date ?? '' })) as unknown as Parameters<typeof computeInsurance>[0], cf, bs, 0, asOf);
    expect(ins.lifeAndCICoverage).toBe(500_000);
    expect(ins.coverageNeed).toBe(600_000 * 10 + 400_000 - 100_000);
    expect(ins.coverageGap).toBe(ins.coverageNeed - 500_000);
    expect(ins.expiringWithinMonths.map((p) => p.id)).toEqual(['a']);
  });
});

describe('collections by period', () => {
  it('sums collections across units per period with the matching contract rent', () => {
    const fees = [
      { id: 'a', room_number: '901', period: '2026-07', amount: 9_000, status: 'Paid' },
      { id: 'b', room_number: '902', period: '2026-07', amount: 10_500, status: 'Paid' },
      { id: 'c', room_number: '901', period: '2026-06', amount: 8_900, status: 'Paid' },
    ].map((r) => normalizeRentalFee(r, props));
    const re = computeRealEstate(props, fees, {}, asOf);
    expect(re.collectionsByPeriod).toEqual([
      { period: '2026-06', total: 8_900, rent: 8_900, utilities: 0, contractRent: 9_000 },
      { period: '2026-07', total: 19_500, rent: 19_500, utilities: 0, contractRent: 19_500 },
    ]);
  });
});
