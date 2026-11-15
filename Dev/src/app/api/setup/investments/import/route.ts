import { NextRequest, NextResponse } from 'next/server';
import { importInvestmentsFromMaster } from '@/server/investments';
import { recompute } from '@/server/jobs';
import { requireUnlocked } from '@/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * POST /api/setup/investments/import — (re)load the Investment_Portfolio sheet
 * from the master workbook into local.db, replacing every holding.
 * Requires unlock when a PIN is enabled. Use after editing the sheet by hand in Excel.
 */
export async function POST(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    const result = await importInvestmentsFromMaster();
    if (!result.sheetFound) {
      return NextResponse.json({ success: false, error: 'Reference_Data_Master.xlsx has no Investment_Portfolio sheet', data: result }, { status: 422 });
    }
    recompute('investments-import');
    return NextResponse.json({ success: true, message: `Imported ${result.imported} holding(s) from Investment_Portfolio`, data: result, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[API] POST /api/setup/investments/import error:', error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Failed to import Investment_Portfolio' }, { status: 500 });
  }
}
