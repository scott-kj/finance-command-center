/** Investments derivation — market value, P/L and totals per holding (domain/investments.ts). */
import { describe, it, expect } from 'vitest';
import { deriveHolding, normalizeHoldingInput, portfolioTotals, type HoldingInput } from '@/domain/portfolio-sheet';

const fund: HoldingInput = { id: 'f', section: 'Fund', symbol: 'K', currency: 'THB', units: 100, avgCostCcy: 10, priceCcy: 12, exchangeRateThb: 1 };
const stock: HoldingInput = { id: 's', section: 'Stock', symbol: 'AAPL', currency: 'USD', units: 10, avgCostCcy: 100, priceCcy: 90, exchangeRateThb: 35 };
const cash: HoldingInput = { id: 'c', section: 'Cash', symbol: 'USD', currency: 'USD', units: 250, avgCostCcy: 1, priceCcy: 1, exchangeRateThb: 35 };

describe('deriveHolding', () => {
  it('computes cost, market value and P/L in THB', () => {
    const h = deriveHolding(fund);
    expect(h.costAmountThb).toBe(1_000);
    expect(h.marketValueThb).toBe(1_200);
    expect(h.unrealizedPlThb).toBe(200);
    expect(h.unrealizedPlPct).toBeCloseTo(0.2, 9);
  });
  it('converts foreign holdings with the stored FX rate and handles losses', () => {
    const h = deriveHolding(stock);
    expect(h.marketValueCcy).toBe(900);
    expect(h.marketValueThb).toBe(31_500);
    expect(h.unrealizedPlThb).toBe(-3_500);
    expect(h.unrealizedPlPct).toBeCloseTo(-0.1, 9);
  });
  it('treats a non-positive FX rate as 1', () => {
    expect(deriveHolding({ ...fund, exchangeRateThb: 0 }).marketValueThb).toBe(1_200);
  });
  it('cash wallets always carry cost = price = 1', () => {
    const n = normalizeHoldingInput({ ...cash, avgCostCcy: 3, priceCcy: 9 });
    expect(n.avgCostCcy).toBe(1);
    expect(n.priceCcy).toBe(1);
    expect(normalizeHoldingInput(fund)).toEqual(fund);
  });
});

describe('portfolioTotals', () => {
  it('sums by section and overall', () => {
    const t = portfolioTotals([fund, stock, cash].map(deriveHolding));
    expect(t.total).toBe(1_200 + 31_500 + 8_750);
    expect(t.funds).toBe(1_200);
    expect(t.stocks).toBe(31_500);
    expect(t.cash).toBe(8_750);
    expect(t.costThb).toBe(1_000 + 35_000); // cash excluded
    expect(t.unrealizedPlThb).toBe(200 - 3_500);
    expect(t.unrealizedPlPct).toBeCloseTo(-3_300 / 36_000, 9);
  });
  it('is zero for an empty portfolio', () => {
    expect(portfolioTotals([]).total).toBe(0);
  });
});

describe('industry column round-trip', () => {
  it('survives buildInvestmentSheet → parseInvestmentSheet', async () => {
    const XLSX = await import('xlsx');
    const { buildInvestmentSheet, parseInvestmentSheet } = await import('@/domain/portfolio-sheet');
    const rows = [
      { id: 'inv-fund-a', section: 'Fund', symbol: 'AAA', currency: 'THB', units: 10, avgCostCcy: 1, priceCcy: 2, exchangeRateThb: 1, industry: 'Semiconductors' },
      { id: 'inv-stock-b', section: 'Stock', symbol: 'BBB', currency: 'USD', units: 3, avgCostCcy: 5, priceCcy: 6, exchangeRateThb: 32, industry: null },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, buildInvestmentSheet(rows), 'Investment_Portfolio');
    const parsed = parseInvestmentSheet(wb);
    expect(parsed.rows.find((r) => r.id === 'inv-fund-a')?.industry).toBe('Semiconductors');
    expect(parsed.rows.find((r) => r.id === 'inv-stock-b')?.industry).toBeNull();
  });
});
