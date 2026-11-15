/** Monte Carlo determinism (domain/monte-carlo.ts). */
import { describe, it, expect } from 'vitest';
import { runMonteCarlo, seededRandom, gaussian } from '@/domain/monte-carlo';

const base = { units: [{ rent: 9_000, vacancy: 0.05 }, { rent: 10_500, vacancy: 0.05 }, { rent: 15_000, vacancy: 0.05 }], earnedIncome: 80_000, nonMortgageOutflow: 35_500, mortgage: 25_500 };

describe('runMonteCarlo', () => {
  it('is deterministic for a seeded random source', () => {
    const a = runMonteCarlo({ ...base, simulations: 500, random: seededRandom(42) });
    const b = runMonteCarlo({ ...base, simulations: 500, random: seededRandom(42) });
    expect(a).toEqual(b);
    expect(a.simulations).toBe(500);
    expect(a.horizonMonths).toBe(36);
  });
  it('orders percentiles and bounds them by the deterministic surplus', () => {
    const r = runMonteCarlo({ ...base, simulations: 2_000, random: seededRandom(7) });
    expect(r.p10).toBeLessThanOrEqual(r.p50);
    expect(r.p50).toBeLessThanOrEqual(r.p90);
    const bestCase = base.earnedIncome + 34_500 - base.nonMortgageOutflow - base.mortgage * (1 - 0.015);
    expect(r.p90).toBeLessThanOrEqual(bestCase + 1);
  });
  it('reports no deficit tail when income always covers outflows', () => {
    const r = runMonteCarlo({ ...base, units: [], repairProbability: 0, rateShockSigma: 0, simulations: 100, random: seededRandom(1) });
    expect(r.var99).toBe(0);
    expect(r.cvar99).toBe(0);
    expect(r.recommendedCashBuffer).toBe(base.mortgage * 3);
    expect(r.p50).toBe(base.earnedIncome - base.nonMortgageOutflow - base.mortgage);
  });
  it('gaussian draws have roughly zero mean and unit variance', () => {
    const rnd = seededRandom(99);
    let s = 0, s2 = 0;
    const n = 20_000;
    for (let i = 0; i < n; i++) { const g = gaussian(rnd); s += g; s2 += g * g; }
    expect(Math.abs(s / n)).toBeLessThan(0.03);
    expect(Math.abs(s2 / n - 1)).toBeLessThan(0.05);
  });
});
