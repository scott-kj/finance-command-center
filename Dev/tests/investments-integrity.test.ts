import { describe, it, expect } from 'vitest';
import { computeInvestments, computeBalanceSheet, simulateNetWorth, yearTargetReached, mentionsSymbol, computeProjections, computeMonthlyCashflow } from '@/domain/engine';
import { normalizeAsset, normalizeTransaction, toGrowthDecimal } from '@/domain/normalize';
import { deriveHolding, normalizeHoldingInput } from '@/domain/holdings';
import type { Transaction } from '@/domain/types';

const asOf = new Date('2026-08-25T00:00:00Z');

const holdings = [
  { id: 'inv-fund-scbs-p500a', section: 'Fund', symbol: 'SCBS&P500A', currency: 'THB', units: 1000, avgCostCcy: 37, priceCcy: 40, exchangeRateThb: 1, industry: 'Broad market' },
  { id: 'inv-fund-kkp-semicon-h', section: 'Fund', symbol: 'KKP SEMICON-H', currency: 'THB', units: 1000, avgCostCcy: 30, priceCcy: 30, exchangeRateThb: 1, industry: 'Semiconductors' },
  { id: 'inv-stock-clbt', section: 'Stock', symbol: 'CLBT', currency: 'USD', units: 40, avgCostCcy: 14, priceCcy: 10, exchangeRateThb: 32, industry: null },
  { id: 'inv-cash-thb', section: 'Cash', symbol: 'Wallet (THB)', currency: 'THB', units: 5_000, avgCostCcy: 1, priceCcy: 1, exchangeRateThb: 1 },
].map((h) => deriveHolding(normalizeHoldingInput(h)));

const assets = [
  { id: 'asset-fund-scbsp500', name: 'SCBS&P500A — S&P 500 Index Fund', type: 'Asset', category: 'Investments', value: 40_000 },
  { id: 'asset-fund-kkp-semicon', name: 'KKP SEMICON-H — Semiconductor Fund', type: 'Asset', category: 'Investments', value: 31_000 },
  { id: 'asset-fund-orphan', name: 'Some old fund', type: 'Asset', category: 'Investments', value: 9_000 },
  { id: 'asset-brokerage-cash', name: 'Brokerage Cash Wallets THB/USD', type: 'Asset', category: 'Cash', value: 5_000 },
  { id: 'asset-gpf', name: 'GPF — Government Pension Fund (กบข.)', type: 'Asset', category: 'Retirement', value: 300_000, interest_rate: 7 },
  { id: 'asset-coop', name: 'สหกรณ์ออมทรัพย์', type: 'Asset', category: 'Cooperative', value: 100_000, growth_rate: 5 },
].map(normalizeAsset);

const ledger: Transaction[] = [
  { id: 't1', description: 'DCA SCBS&P500A — S&P 500', date: '2026-07-10', type: 'Investment', category: 'DCA', amount: -5_000, account: '', recurring: true, scheduleRole: 'current' },
  { id: 't2', description: 'DCA KKP GHC-A — Global Health Fund', date: '2026-07-10', type: 'Investment', category: 'DCA', amount: -2_000, account: '', recurring: true, scheduleRole: 'current' },
  { id: 't3', description: 'ลงทุน กบข. (GPF contribution)', date: '2026-07-25', type: 'Investment', category: 'GPF' as Transaction['category'], amount: -8_000, account: '', recurring: true, scheduleRole: 'current' },
  { id: 't4', description: 'DCA SCBS&P500A (old)', date: '2026-05-10', type: 'Investment', category: 'DCA', amount: -5_000, account: '', recurring: false, scheduleRole: 'ignored' },
];

describe('growth rate normalisation', () => {
  it('accepts percent or decimal and falls back to the interest rate', () => {
    expect(toGrowthDecimal(5)).toBeCloseTo(0.05);
    expect(toGrowthDecimal(0.05)).toBeCloseTo(0.05);
    expect(toGrowthDecimal(-3)).toBeCloseTo(-0.03);
    const gpf = assets.find((a) => a.id === 'asset-gpf')!;
    expect(gpf.effectiveGrowthRate).toBeCloseTo(0.07);
    expect(gpf.growthSource).toBe('interest_rate');
    const coop = assets.find((a) => a.id === 'asset-coop')!;
    expect(coop.effectiveGrowthRate).toBeCloseTo(0.05);
    expect(coop.growthSource).toBe('growth_rate');
  });
  it('balance sheet exposes allocation ex real estate and value-weighted yields', () => {
    const bs = computeBalanceSheet(assets, []);
    expect(bs.totalAssetsExRealEstate).toBe(bs.totalAssets);
    expect(bs.allocationExRealEstate.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1);
    // (300k×7% + 100k×5%) / 485k
    expect(bs.holdingsYield).toBeCloseTo((300_000 * 0.07 + 100_000 * 0.05) / 485_000);
    expect(bs.overallYield).toBeCloseTo(bs.holdingsYield as number);
  });
});

describe('investment integrity', () => {
  const inv = computeInvestments(holdings, assets, ledger);

  it('links holdings to asset rows by symbol and reports value drift', () => {
    const sp = inv.links.find((l) => l.holding.symbol === 'SCBS&P500A')!;
    expect(sp.asset?.id).toBe('asset-fund-scbsp500');
    expect(sp.valueDifference).toBe(0);
    expect(sp.monthlyDca).toBe(5_000);
    expect(sp.ledgerRows.map((t) => t.id)).toEqual(['t1']); // ignored rows are not part of the schedule

    const semi = inv.links.find((l) => l.holding.symbol === 'KKP SEMICON-H')!;
    expect(semi.valueDifference).toBe(1_000);
    expect(inv.warnings.some((w) => w.code === 'HOLDING_VALUE_MISMATCH' && w.context?.assetId === 'asset-fund-kkp-semicon')).toBe(true);

    const clbt = inv.links.find((l) => l.holding.symbol === 'CLBT')!;
    expect(clbt.asset).toBeNull();
    expect(inv.warnings.some((w) => w.code === 'HOLDING_WITHOUT_ASSET_ROW')).toBe(true);
  });
  it('reports asset rows and DCA rows that match no holding, and cash wallets vs the brokerage cash row', () => {
    expect(inv.assetsWithoutHolding.map((a) => a.id)).toEqual(['asset-fund-orphan']);
    expect(inv.ledgerRowsWithoutHolding.map((t) => t.id)).toEqual(['t2']); // GPF row excluded on purpose
    expect(inv.cash.asset?.id).toBe('asset-brokerage-cash');
    expect(inv.cash.valueDifference).toBe(0);
  });
  it('summarises exposure by industry over invested holdings only', () => {
    const invested = 40_000 + 30_000 + 40 * 10 * 32;
    expect(inv.byIndustry.map((s) => s.industry)).toEqual(['Broad market', 'Semiconductors', 'Unclassified']);
    expect(inv.byIndustry[0].weight).toBeCloseTo(40_000 / invested);
    expect(inv.unclassifiedWeight).toBeCloseTo(12_800 / invested);
    expect(inv.industryConcentration.industry).toBe('Broad market');
    expect(inv.warnings.some((w) => w.code === 'HOLDINGS_WITHOUT_INDUSTRY')).toBe(true);
  });
  it('symbol matching is token based', () => {
    expect(mentionsSymbol('DCA SCBNDQ(A) — NASDAQ', 'SCBNDQ(A)')).toBe(true);
    expect(mentionsSymbol('SCBNDQ fund', 'SCBNDQ(A)')).toBe(true);
    expect(mentionsSymbol('XSCBNDQ', 'SCBNDQ(A)')).toBe(false);
    expect(mentionsSymbol('CLBT — Cellebrite', 'CLBT')).toBe(true);
  });
});

describe('net-worth simulation', () => {
  const base = {
    startYear: 2026, currentAge: 29, horizonYears: 10, liquid: 1_000_000, realEstate: 5_000_000, gpf: 300_000, liabilities: 4_000_000,
    dcaMonthly: 10_000, gpfMonthly: 8_000, extraDebtPaymentMonthly: 0, marketReturn: 0.08, gpfReturn: 0.07, realEstateGrowth: 0.03, inflation: 0.03, contributionGrowth: 0,
  };
  it('starts at the opening net worth and grows every bucket', () => {
    const path = simulateNetWorth(base);
    expect(path).toHaveLength(11);
    expect(path[0].netWorth).toBe(2_300_000);
    expect(path[10].liquid).toBeGreaterThan(path[0].liquid);
    expect(path[10].realEstate).toBeCloseTo(5_000_000 * 1.03 ** 10, -2);
    expect(path[10].liabilities).toBe(4_000_000);
    expect(path[10].realNetWorth).toBeLessThan(path[10].netWorth);
  });
  it('extra debt payments reduce liabilities and never go negative', () => {
    const path = simulateNetWorth({ ...base, extraDebtPaymentMonthly: 50_000 });
    expect(path[10].liabilities).toBe(0);
    expect(path[10].netWorth).toBeGreaterThan(simulateNetWorth(base)[10].netWorth);
  });
  it('finds the first year a target is reached', () => {
    const path = simulateNetWorth({ ...base, horizonYears: 40 });
    const hit = yearTargetReached(path, 10_000_000);
    expect(hit).not.toBeNull();
    expect(hit!.netWorth).toBeGreaterThanOrEqual(10_000_000);
    expect(yearTargetReached(path, 1e12)).toBeNull();
  });
  it('computeProjections uses the GPF asset rate and exposes its params', () => {
    const cashflow = computeMonthlyCashflow(ledger.map((t) => normalizeTransaction(t as unknown as Record<string, unknown>)), [], asOf);
    const bs = computeBalanceSheet(assets, []);
    const p = computeProjections(bs, cashflow, assets, { currentAge: 29, targetAge: 60, assumedMarketReturn: 0.08, inflation: 0.03 }, asOf);
    expect(p.assumptions.gpfReturn).toBeCloseTo(0.07);
    expect(p.assumptions.gpfReturnSource).toBe('asset_interest_rate');
    expect(p.assumptions.gpfMonthly).toBe(8_000);
    expect(p.assumptions.dcaMonthly).toBe(7_000);
    expect(p.params.gpf).toBe(300_000);
    expect(p.netWorthPath).toEqual(simulateNetWorth(p.params));
  });
});
