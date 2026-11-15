/** GPF / DCA projection helpers (domain/engine/projections.ts). */
import { describe, it, expect } from 'vitest';
import { calculateGPFProjection, calculateDCAProjection } from '@/domain/engine';

describe('calculations', () => {
  it('GPF and DCA projections compound monthly', () => {
    const g = calculateGPFProjection(270_394, 3_000, 0.0725, 31);
    expect(g.futureValue).toBeGreaterThan(g.totalContributions);
    expect(g.yearlyBreakdown).toHaveLength(31);
    const d = calculateDCAProjection(10_000, 0.08, 20);
    expect(d.totalInvested).toBe(2_400_000);
    expect(d.futureValue).toBeGreaterThan(5_000_000);
    expect(d.futureValue).toBeLessThan(6_500_000);
    expect(calculateDCAProjection(10_000, 0, 1).futureValue).toBeCloseTo(120_000, 6);
  });
});
