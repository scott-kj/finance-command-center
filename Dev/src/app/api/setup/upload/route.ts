// ─────────────────────────────────────────────────────────────
// POST /api/setup/upload — import Reference_Data_Master.xlsx
//
// Pipeline: multipart file → XLSX → domain/workbook (validate +
// reconcile) → db/persist-snapshot-input (transactional replace).
// Rejects the whole file when any sheet has a row-level error so the
// database never ends up half-replaced with a broken workbook.
// ─────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { ensureDatabaseSchema } from '@/db';
import { persistSnapshotInput } from '@/db/persist-snapshot-input';
import { workbookToSnapshotInput } from '@/domain/workbook';
import { recompute } from '@/server/jobs';
import { requireUnlocked } from '@/server/auth';
import { importInvestmentsFromWorkbook } from '@/server/investments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    await ensureDatabaseSchema();
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: 'No file uploaded. Please upload Reference_Data_Master.xlsx' }, { status: 400 });
    }
    if (!/\.xlsx?$/i.test(file.name)) {
      return NextResponse.json({ success: false, error: 'Only .xlsx / .xls workbooks are accepted' }, { status: 415 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ success: false, error: 'Workbook exceeds the 10 MB limit' }, { status: 413 });
    }

    const arrayBuffer = await file.arrayBuffer();
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(arrayBuffer, { type: 'array' });
    } catch {
      return NextResponse.json({ success: false, error: 'The file could not be read as an Excel workbook' }, { status: 422 });
    }

    const { input, issues, counts } = workbookToSnapshotInput(workbook, file.name);
    const errors = issues.filter((i) => i.severity === 'error');
    if (errors.length > 0) {
      return NextResponse.json(
        { success: false, error: `Workbook has ${errors.length} row error(s); nothing was imported.`, data: { issues, counts } },
        { status: 422 },
      );
    }
    if (input.properties.length + input.assets.length + input.transactions.length === 0) {
      return NextResponse.json({ success: false, error: 'Workbook contains no Properties, Assets_Liabilities or Transactions rows.', data: { issues, counts } }, { status: 422 });
    }

    const { records } = await persistSnapshotInput(input, file.name);

    // Investment_Portfolio is optional and sectioned, so it is parsed separately (domain/investments.ts).
    const inv = await importInvestmentsFromWorkbook(workbook, new Date().toISOString().slice(0, 10));
    for (const w of inv.warnings) issues.push({ severity: 'warning', sheet: 'Investment_Portfolio', message: w });
    if (inv.sheetFound) counts.Investment_Portfolio = inv.imported;

    // Recompute downstream analytics in the background (in-process job queue)
    recompute('excel-upload');

    return NextResponse.json({
      success: true,
      message: `Imported ${records + inv.imported} records from ${file.name}`,
      data: { file: file.name, importedCounts: counts, warnings: issues.map((i) => `${i.sheet}${i.row ? ` row ${i.row}` : ''}: ${i.message}`), issues, timestamp: new Date().toISOString() },
    });
  } catch (error) {
    console.error('[API] POST /api/setup/upload error:', error);
    return NextResponse.json({ success: false, error: 'Failed to import workbook' }, { status: 500 });
  }
}
