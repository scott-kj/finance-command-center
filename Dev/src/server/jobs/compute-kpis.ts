// ─────────────────────────────────────────────────────────────
// server/jobs/compute-kpis.ts — persist the headline KPI row.
//
// Reads the domain snapshot and writes kpi_snapshots.id = 'current'.
// Trigger: after every upload / record edit / profile change (enqueue
// 'kpi.compute') and hourly from the scheduler.
// ─────────────────────────────────────────────────────────────

import { db } from '@/db';
import * as schema from '@/db/schema';
import { loadSnapshot } from '@/server/portfolio';
import { kpiFiguresFromSnapshot } from '@/domain/kpi';

/** Recompute and upsert the 'current' KPI snapshot. Returns the stored figures. */
export async function computeKpis() {
  const now = new Date().toISOString();
  const s = await loadSnapshot();
  const figures = kpiFiguresFromSnapshot(s);
  await db
    .insert(schema.kpiSnapshots)
    .values({ id: 'current', ...figures, computedAt: now, excelSyncedAt: s.profile.dataSourceUploadedAt ?? now })
    .onConflictDoUpdate({ target: schema.kpiSnapshots.id, set: { ...figures, computedAt: now, excelSyncedAt: s.profile.dataSourceUploadedAt ?? now } });
  return { status: 'success' as const, snapshot: figures };
}
