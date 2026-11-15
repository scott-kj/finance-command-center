/** KPI compute mapping and the in-process job queue. */
import { describe, it, expect, beforeEach } from 'vitest';
import { kpiFiguresFromSnapshot, kpiFiguresFromSnapshotNullable } from '@/domain/kpi';
import { buildPortfolioSnapshot } from '@/domain/snapshot';
import { workbookToSnapshotInput } from '@/domain/workbook';
import { fixtureWorkbookViaBuffer, FIXTURE_AS_OF } from './fixtures/workbook';
import { registerJob, enqueue, whenIdle, queueState } from '@/server/jobs/queue';
import { msUntilNextRun } from '@/server/jobs';

describe('kpiFiguresFromSnapshot', () => {
  const { input } = workbookToSnapshotInput(fixtureWorkbookViaBuffer(), 'fixture.xlsx');
  const snap = buildPortfolioSnapshot(input, FIXTURE_AS_OF);
  const k = kpiFiguresFromSnapshot(snap);

  it('mirrors the engine headline figures 1:1', () => {
    expect(k.totalGrossInflow).toBe(114_500);
    expect(k.monthlySurplus).toBe(53_500);
    expect(k.grossRentalRevenue).toBe(34_500);
    expect(k.totalMortgageExpense).toBe(25_500);
    expect(k.netRentalCashFlow).toBe(9_000);
    expect(k.totalNetWorth).toBe(snap.balanceSheet.netWorth);
    expect(k.totalAssets).toBe(snap.balanceSheet.totalAssets);
    expect(k.dscr).toBe(snap.realEstate.dscr ?? 0);
    expect(k.occupancyRate).toBe(1);
  });
  it('stores ratios as decimals and never null', () => {
    const empty = kpiFiguresFromSnapshot(buildPortfolioSnapshot({ properties: [], rentalFees: [], assets: [], transactions: [], insurancePolicies: [], taxDeductions: [], milestones: [], userSettings: null }, FIXTURE_AS_OF));
    for (const v of Object.values(empty)) expect(Number.isFinite(v)).toBe(true);
    expect(k.debtToAssetRatio).toBeLessThan(1);
  });
  it('nullable variant keeps null ratios and the same key order (live /api/kpis path)', () => {
    const emptyInput = { properties: [], rentalFees: [], assets: [], transactions: [], insurancePolicies: [], taxDeductions: [], milestones: [], userSettings: null };
    const emptySnap = buildPortfolioSnapshot(emptyInput, FIXTURE_AS_OF);
    const nullable = kpiFiguresFromSnapshotNullable(emptySnap);
    expect(nullable.debtToAssetRatio).toBeNull();
    expect(nullable.dscr).toBeNull();
    expect(nullable.capRate).toBeNull();
    expect(nullable.occupancyRate).toBeNull();
    const coerced = kpiFiguresFromSnapshot(emptySnap);
    expect(coerced).toMatchObject({ debtToAssetRatio: 0, dscr: 0, capRate: 0, occupancyRate: 0 });
    // Same 15 keys in the same order → identical JSON layout for the API.
    expect(Object.keys(nullable)).toEqual(Object.keys(coerced));
    expect(Object.keys(nullable)).toEqual([
      'totalGrossInflow', 'totalGrossOutflow', 'monthlySurplus', 'grossRentalRevenue', 'totalMortgageExpense', 'netRentalCashFlow',
      'livingExpenses', 'dcaInvestments', 'totalNetWorth', 'totalAssets', 'totalLiabilities', 'debtToAssetRatio', 'dscr', 'capRate', 'occupancyRate',
    ]);
    // When every ratio is computable both variants agree exactly.
    expect(JSON.stringify(kpiFiguresFromSnapshotNullable(snap))).toBe(JSON.stringify(k));
  });
});

describe('job queue', () => {
  const log: string[] = [];
  beforeEach(() => { log.length = 0; });

  it('runs jobs serially and coalesces duplicate queued jobs', async () => {
    registerJob('kpi.compute', async ({ source }) => { log.push(`kpi:${source}`); await new Promise((r) => setTimeout(r, 5)); });
    registerJob('quant.compute', async ({ source }) => { log.push(`quant:${source}`); });
    const a = enqueue('kpi.compute', { source: 'a' });
    const b = enqueue('quant.compute', { source: 'b' });
    const c = enqueue('quant.compute', { source: 'c' }); // coalesces into b
    expect(c.id).toBe(b.id);
    expect(a.id).not.toBe(b.id);
    await whenIdle();
    expect(log).toEqual(['kpi:a', 'quant:c']);
    const st = queueState();
    expect(st.running).toBeNull();
    expect(st.pending).toHaveLength(0);
    expect(st.history[0].status).toBe('success');
  });

  it('records failures without throwing', async () => {
    registerJob('kpi.compute', async () => { throw new Error('boom'); });
    enqueue('kpi.compute', { source: 'x' });
    await whenIdle();
    const last = queueState().history.find((h) => h.source === 'x');
    expect(last?.status).toBe('failed');
    expect(last?.error).toBe('boom');
  });

  it('computes the delay to the next 02:00 run', () => {
    const at1 = new Date('2026-08-25T01:00:00'); // local
    const at3 = new Date('2026-08-25T03:00:00');
    expect(msUntilNextRun(2, at1)).toBe(60 * 60 * 1000);
    expect(msUntilNextRun(2, at3)).toBe(23 * 60 * 60 * 1000);
  });
});
