import { NextResponse } from 'next/server';
import { generateMasterExcelWorkbook } from '@/domain/template-workbook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const buffer = generateMasterExcelWorkbook();
    // Convert Node Buffer to Uint8Array/ArrayBuffer for Next.js App Router binary streaming
    const uint8Array = new Uint8Array(buffer);

    return new NextResponse(uint8Array, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="Reference_Data_Master.xlsx"',
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    });
  } catch (error) {
    console.error('[API] GET /api/setup/template error:', error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Failed to generate template workbook' }, { status: 500 });
  }
}
