// ─────────────────────────────────────────────────────────────
// server/jobs/quant-engine.ts — background quantitative worker.
//
// Reads the domain snapshot, records the per-unit valuation assumptions
// the engine actually used, runs the 10,000-path Monte Carlo cash-flow
// simulation (domain/monte-carlo.ts) and writes a dated
// portfolio_snapshots row. No figure is hardcoded here.
// Trigger: after 'kpi.compute' and nightly at 02:00.
// ─────────────────────────────────────────────────────────────

import { db } from '@/db';
import * as schema from '@/db/schema';
import { loadSnapshot } from '@/server/portfolio';
import { runMonteCarlo, MC_DEFAULTS } from '@/domain/monte-carlo';
import { log } from '../logger';

/** Run valuations, Monte Carlo and the dated snapshot. Skips when the database is empty. */
export async function computeQuantEngine() {
  const logger = log('quant');
  const snapshot = await loadSnapshot();
  if (snapshot.isEmpty) return { status: 'skipped' as const, reason: 'No reference data available for quantitative calculation' };

  const { realEstate: re, cashflow: cf, balanceSheet: bs } = snapshot;
  const now = new Date().toISOString();

  // 1. Valuation assumptions actually applied per unit.
  for (const unit of re.units) {
    const row = {
      assetId: unit.property.id,
      valuationMethod: 'BLENDED',
      assumedCapRate: re.assumptions.marketCapRate,
      assumedGrowthRate: snapshot.projections.assumptions.realEstateGrowth,
      empiricalVacancyRate: unit.vacancyRateUsed,
      maintenanceReservePct: re.assumptions.maintenanceReservePct,
      lastCalculatedAt: now,
    };
    await db.insert(schema.assetValuationModels).values({ id: `val-${unit.property.id}`, ...row }).onConflictDoUpdate({ target: schema.assetValuationModels.id, set: row });
  }

  // 2. Monte Carlo seeded from the snapshot baselines.
  const mc = runMonteCarlo({
    units: re.units.map((u) => ({ rent: u.property.monthlyRent, vacancy: u.vacancyRateUsed })),
    earnedIncome: cf.earnedIncome,
    nonMortgageOutflow: cf.grossOutflow - cf.mortgageExpense,
    mortgage: re.totalMonthlyMortgage,
  });
  const forecast = { percentile10Surplus: mc.p10, percentile50Surplus: mc.p50, percentile90Surplus: mc.p90, valueAtRisk99: mc.var99, conditionalVaR99: mc.cvar99, recommendedCashBuffer: mc.recommendedCashBuffer, generatedAt: now };
  await db
    .insert(schema.cashflowForecasts)
    .values({ id: 'mc-10k-36mo', simulationType: 'MONTE_CARLO_10K', horizonMonths: MC_DEFAULTS.horizonMonths, ...forecast })
    .onConflictDoUpdate({ target: schema.cashflowForecasts.id, set: forecast });

  // 3. Dated time-series row.
  const values = {
    totalAssets: bs.totalAssets,
    totalLiabilities: bs.totalLiabilities,
    netWorth: bs.netWorth,
    liquidAssets: bs.tiers.liquidCash + bs.tiers.semiLiquid,
    illiquidAssets: bs.tiers.illiquid,
    portfolioCapRate: re.capRate ?? 0,
    portfolioDSCR: re.dscr ?? 0,
    portfolioLTV: re.ltv ?? 0,
    sharpeRatio3Yr: null,
    syncedAt: now,
  };
  await db.insert(schema.portfolioSnapshots).values({ id: now.slice(0, 10), timestamp: now, ...values }).onConflictDoUpdate({ target: schema.portfolioSnapshots.id, set: values });

  logger.info('quant engine complete', { units: re.units.length, p50: mc.p50, cvar99: mc.cvar99 });
  return { status: 'success' as const, valuationsCount: re.units.length, monteCarlo: mc };
}
