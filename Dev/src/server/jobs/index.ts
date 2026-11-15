// ─────────────────────────────────────────────────────────────
// server/jobs/index.ts — job registry, triggers and scheduler.
//
//   recompute(source)   → kpi.compute then quant.compute (what the old
//                          'finance/kpi.compute' event used to fan out to)
//   startScheduler()    → hourly KPI refresh, nightly 02:00 quant run
//
// Everything runs inside the Next server process; there is no external
// transport, queue service or signing key.
// ─────────────────────────────────────────────────────────────

import { registerJob, enqueue, queueState, whenIdle, type JobRun } from './queue';
import { computeKpis } from './compute-kpis';
import { computeQuantEngine } from './quant-engine';
import { log } from '../logger';
import { singleton } from '../singleton';

const st = singleton<{ hourly: NodeJS.Timeout | null; nightly: NodeJS.Timeout | null }>('jobScheduler', () => ({ hourly: null, nightly: null }));

function ensureRegistered() {
  // Cheap and idempotent; re-registering per bundle keeps the shared queue pointing at live functions.
  registerJob('kpi.compute', computeKpis);
  registerJob('quant.compute', computeQuantEngine);
}

/** Queue a full recompute (KPI row, valuations, Monte Carlo, dated snapshot). */
export function recompute(source: string): { kpi: JobRun; quant: JobRun } {
  ensureRegistered();
  return { kpi: enqueue('kpi.compute', { source }), quant: enqueue('quant.compute', { source }) };
}

/** Queue only the quant engine (e.g. `?recalculate=true`). */
function recomputeQuant(source: string): JobRun {
  ensureRegistered();
  return enqueue('quant.compute', { source });
}

/** Milliseconds until the next local 02:00. Exported for tests. @devonly */
export function msUntilNextRun(hour: number, now = new Date()): number {
  const next = new Date(now);
  next.setHours(hour, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** Start the periodic triggers once per process. Timers are unref'd so they never block shutdown. */
export function startScheduler(): void {
  ensureRegistered();
  if (st.hourly) return;
  const logger = log('jobs');
  st.hourly = setInterval(() => recompute('scheduler:hourly'), 60 * 60 * 1000);
  st.hourly.unref();
  const armNightly = () => {
    st.nightly = setTimeout(() => { recomputeQuant('scheduler:nightly'); armNightly(); }, msUntilNextRun(2));
    st.nightly.unref();
  };
  armNightly();
  logger.info('scheduler started', { hourlyKpi: true, nightlyQuantAt: '02:00' });
}

/** Stop timers and wait for the running job (graceful shutdown). */
export async function stopScheduler(): Promise<void> {
  if (st.hourly) clearInterval(st.hourly);
  if (st.nightly) clearTimeout(st.nightly);
  st.hourly = null;
  st.nightly = null;
  await whenIdle();
}

export { queueState, whenIdle };
