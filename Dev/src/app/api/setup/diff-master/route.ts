import { NextResponse } from 'next/server';
import { diffMasterWorkbook } from '@/server/master-diff';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/setup/diff-master — is the workbook on disk in sync with the database? */
export async function GET() {
  try {
    const diff = await diffMasterWorkbook();
    return NextResponse.json({ success: true, data: diff });
  } catch (error) {
    console.error('[API] GET /api/setup/diff-master error:', error);
    const msg = error instanceof Error ? error.message : '';
    return NextResponse.json({ success: false, error: /EBUSY|EPERM|EACCES/i.test(msg) ? 'The workbook is locked (open in Excel?) — close it and re-check.' : 'Could not compare the workbook with the database' }, { status: 500 });
  }
}
