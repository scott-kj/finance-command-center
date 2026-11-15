import { NextResponse } from 'next/server';
import { buildMasterWorkbookBuffer } from '@/server/master-workbook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/setup/export — download the current database as a Reference_Data_Master.xlsx. */
export async function GET() {
  try {
    const buffer = await buildMasterWorkbookBuffer();
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Reference_Data_Master_${new Date().toISOString().slice(0, 10)}.xlsx"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    });
  } catch (error) {
    console.error('[API] GET /api/setup/export error:', error);
    return NextResponse.json({ success: false, error: 'Failed to export records to Excel' }, { status: 500 });
  }
}
