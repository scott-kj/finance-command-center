import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import * as schema from '@/db/schema';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { recompute } from '@/server/jobs';
import { requireUnlocked } from '@/server/auth';
import { loadSnapshot } from '@/server/portfolio';
import { kpiFiguresFromSnapshotNullable } from '@/domain/kpi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KpiQuerySchema = z.object({ id: z.string().min(1).max(64).default('current') });

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = KpiQuerySchema.safeParse({ id: searchParams.get('id') || 'current' });
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.flatten() }, { status: 400 });
    }

    const [row] = await db.select().from(schema.kpiSnapshots).where(eq(schema.kpiSnapshots.id, parsed.data.id));
    if (row) {
      return NextResponse.json({ success: true, data: row, source: 'kpi-snapshot', timestamp: new Date().toISOString() });
    }

    // No cached row yet: compute live from the engine (same figures the worker would store).
    // Ratios stay null (not 0) on this path — the nullable variant preserves that contract.
    const s = await loadSnapshot();
    return NextResponse.json({
      success: true,
      data: {
        id: 'current',
        ...kpiFiguresFromSnapshotNullable(s),
        computedAt: s.asOf,
        excelSyncedAt: s.profile.dataSourceUploadedAt,
      },
      source: 'live',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[API] GET /api/kpis error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error fetching KPIs' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    const runs = recompute('api-trigger');
    return NextResponse.json({ success: true, message: 'KPI recomputation queued', data: runs });
  } catch (error) {
    console.error('[API] POST /api/kpis error:', error);
    return NextResponse.json({ success: false, error: 'Failed to trigger KPI computation' }, { status: 500 });
  }
}
