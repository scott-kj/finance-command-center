import { NextRequest, NextResponse } from 'next/server';
import { investmentSyncStatus, syncInvestmentSummary } from '@/server/investment-sync';
import { recompute } from '@/server/jobs';
import { requireUnlocked } from '@/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

/** GET /api/setup/investments/sync — is Investment_Portfolio_Summary.xlsx present / newer than the last sync? */
export async function GET() {
  try {
    return NextResponse.json({ success: true, data: await investmentSyncStatus(), timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[API] GET /api/setup/investments/sync error:', error);
    return NextResponse.json({ success: false, error: 'Failed to read sync status' }, { status: 500 });
  }
}

/**
 * POST /api/setup/investments/sync[?force=true] — run the workflow now:
 * Investment_Portfolio_Summary.xlsx → local.db → Reference_Data_Master.xlsx › Investment_Portfolio.
 * Requires unlock when a PIN is enabled. Without `force`, an unchanged file is a no-op.
 */
export async function POST(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    const force = new URL(request.url).searchParams.get('force') === 'true';
    const result = await syncInvestmentSummary({ force, source: 'manual' });
    if (result.status === 'failed') return NextResponse.json({ success: false, error: result.error, data: result }, { status: 500 });
    if (result.status === 'missing') return NextResponse.json({ success: false, error: result.warnings[0] ?? `${result.file} was not found`, data: result }, { status: 404 });
    if (result.status === 'synced') recompute('investment-sync');
    const message = result.status === 'unchanged'
      ? `${result.file} has not changed since ${result.lastSyncedAt ? new Date(result.lastSyncedAt).toLocaleString('en-GB') : 'the last sync'} — nothing to do.`
      : `Synced ${result.holdings} holding(s) from ${result.file} to local.db and Investment_Portfolio.`;
    return NextResponse.json({ success: true, message, data: result, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[API] POST /api/setup/investments/sync error:', error);
    return NextResponse.json({ success: false, error: 'Failed to sync Investment_Portfolio_Summary.xlsx' }, { status: 500 });
  }
}
