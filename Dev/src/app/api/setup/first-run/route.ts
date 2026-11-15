import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';
import { NextRequest, NextResponse } from 'next/server';
import { ensureDatabaseSchema } from '@/db';
import { persistSnapshotInput } from '@/db/persist-snapshot-input';
import { workbookToSnapshotInput } from '@/domain/workbook';
import { importInvestmentsFromWorkbook } from '@/server/investments';
import { masterWorkbookPath, setMasterWorkbookPath } from '@/server/master-workbook';
import { recompute, whenIdle } from '@/server/jobs';
import { requireUnlocked } from '@/server/auth';
import { defaultMasterWorkbookPath, templateWorkbookPath } from '@/server/paths';
import { bootstrapState } from '@/server/bootstrap';
import { log } from '@/server/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/setup/first-run
 *   { mode: 'template' }               copy the bundled template to the default location and import it
 *   { mode: 'existing', path: '…' }    use a workbook the user picked and import it
 * Imports synchronously and waits for the first KPI compute so the Command
 * Center has figures the moment the wizard finishes.
 */
export async function POST(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    await ensureDatabaseSchema();
    const body = await request.json().catch(() => ({}));
    const mode = body?.mode === 'existing' ? 'existing' : 'template';

    let target: string;
    if (mode === 'template') {
      target = defaultMasterWorkbookPath();
      if (!fs.existsSync(target)) {
        const template = templateWorkbookPath();
        if (!fs.existsSync(template)) return NextResponse.json({ success: false, error: 'Template workbook is not bundled with this build' }, { status: 500 });
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(template, target);
      }
      await setMasterWorkbookPath(null);
    } else {
      const p = typeof body?.path === 'string' ? body.path.trim() : '';
      if (!p || !path.isAbsolute(p) || !fs.existsSync(p)) return NextResponse.json({ success: false, error: 'Choose an existing .xlsx file' }, { status: 400 });
      await setMasterWorkbookPath(p);
      target = await masterWorkbookPath();
    }

    const wb = XLSX.read(fs.readFileSync(target), { type: 'buffer' });
    const { input, issues, counts } = workbookToSnapshotInput(wb, path.basename(target));
    const errors = issues.filter((i) => i.severity === 'error');
    if (errors.length > 0) return NextResponse.json({ success: false, error: `Workbook has ${errors.length} row error(s); nothing was imported.`, data: { issues, counts } }, { status: 422 });
    const { records } = await persistSnapshotInput(input, path.basename(target));
    const inv = await importInvestmentsFromWorkbook(wb, new Date().toISOString().slice(0, 10));
    recompute('first-run');
    await whenIdle();
    bootstrapState().firstRun = false;
    log('first-run').info('completed', { mode, workbook: target, records: records + inv.imported });
    return NextResponse.json({ success: true, message: `Imported ${records + inv.imported} records from ${path.basename(target)}`, data: { workbook: target, counts, issues }, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[API] POST /api/setup/first-run error:', error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'First-run setup failed' }, { status: 500 });
  }
}
