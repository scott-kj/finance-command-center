import { NextRequest, NextResponse } from 'next/server';
import { reconcileInvestmentAssets } from '@/server/investment-reconcile';
import { recompute } from '@/server/jobs';
import { requireUnlocked } from '@/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * POST /api/setup/investments/reconcile — push the Investment Portfolio's market
 * values into the linked Assets & Liabilities rows (see server/investment-reconcile.ts).
 * Requires unlock when a PIN is enabled.
 */
export async function POST(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    const result = await reconcileInvestmentAssets();
    if (result.updated.length > 0) recompute('investments-reconcile');
    const msg = result.updated.length === 0
      ? `Assets & Liabilities already match the Investment Portfolio (${result.unchanged} linked row${result.unchanged === 1 ? '' : 's'}).`
      : `Updated ${result.updated.length} asset row${result.updated.length === 1 ? '' : 's'} from the Investment Portfolio.`;
    return NextResponse.json({ success: true, message: msg, data: result, timestamp: result.ranAt });
  } catch (error) {
    console.error('[API] POST /api/setup/investments/reconcile error:', error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Failed to reconcile investment assets' }, { status: 500 });
  }
}
