import { NextResponse } from 'next/server';
import { buildExportArchive } from '@/server/export-all';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/setup/export-all — zip of local.db, the master workbook, the summary workbook and recent backups. */
export async function GET() {
  try {
    const { buffer, fileName, entries } = await buildExportArchive();
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'X-Export-Entries': String(entries.length),
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[API] GET /api/setup/export-all error:', error);
    return NextResponse.json({ success: false, error: 'Could not build the export archive' }, { status: 500 });
  }
}
