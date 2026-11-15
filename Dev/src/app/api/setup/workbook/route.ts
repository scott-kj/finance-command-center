import * as fs from 'fs';
import * as path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { masterWorkbookPath, setMasterWorkbookPath } from '@/server/master-workbook';
import { summaryWorkbookPath } from '@/server/investment-sync';
import { requireUnlocked } from '@/server/auth';
import { defaultMasterWorkbookPath, describeDataLayout, templateWorkbookPath } from '@/server/paths';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/setup/workbook — where the master workbook is (and whether it exists). */
export async function GET() {
  try {
    const master = await masterWorkbookPath();
    const summary = await summaryWorkbookPath();
    return NextResponse.json({
      success: true,
      data: {
        masterPath: master,
        masterExists: fs.existsSync(master),
        masterModifiedAt: fs.existsSync(master) ? fs.statSync(master).mtime.toISOString() : null,
        isDefaultLocation: master === defaultMasterWorkbookPath(),
        summaryPath: summary,
        summaryExists: fs.existsSync(summary),
        templateAvailable: fs.existsSync(templateWorkbookPath()),
        layout: describeDataLayout(),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[API] GET /api/setup/workbook error:', error);
    return NextResponse.json({ success: false, error: 'Could not read workbook location' }, { status: 500 });
  }
}

/**
 * PUT /api/setup/workbook { path } — point the app at a workbook the user picked
 * (absolute .xlsx path from the desktop file dialog). `{ path: null }` returns to the default.
 */
export async function PUT(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    const body = await request.json().catch(() => ({}));
    const p = body?.path === null ? null : typeof body?.path === 'string' ? body.path.trim() : undefined;
    if (p === undefined) return NextResponse.json({ success: false, error: 'Missing path' }, { status: 400 });
    if (p !== null) {
      if (!path.isAbsolute(p)) return NextResponse.json({ success: false, error: 'Path must be absolute' }, { status: 400 });
      if (!/\.xlsx?$/i.test(p)) return NextResponse.json({ success: false, error: 'Choose an .xlsx workbook' }, { status: 400 });
      if (!fs.existsSync(p)) return NextResponse.json({ success: false, error: `File not found: ${p}` }, { status: 404 });
    }
    const resolved = await setMasterWorkbookPath(p);
    return NextResponse.json({ success: true, message: p === null ? 'Using the default workbook location' : 'Workbook location saved', data: { masterPath: resolved }, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[API] PUT /api/setup/workbook error:', error);
    return NextResponse.json({ success: false, error: 'Could not save workbook location' }, { status: 500 });
  }
}
