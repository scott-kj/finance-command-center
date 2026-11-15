import { NextRequest, NextResponse } from 'next/server';
import { requireUnlocked } from '@/server/auth';
import { writeMasterWorkbook } from '@/server/master-workbook';
import { db } from '@/db';
import * as schema from '@/db/schema';
import { eq } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/setup/write-master — commit the current database to
 * the master workbook on disk. Requires unlock when a PIN is enabled; takes a
 * timestamped backup first; rewrites only the managed sheets.
 */
export async function POST(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    const result = await writeMasterWorkbook();
    const now = new Date().toISOString();
    await db
      .update(schema.userSettings)
      .set({ dataSourceFile: 'Reference_Data_Master.xlsx', dataSourceUploadedAt: now, updatedAt: now })
      .where(eq(schema.userSettings.id, 'current_user'))
      .catch(() => {});
    await db.insert(schema.syncLog).values({ source: 'manual', dbName: 'write-master', status: 'success', records: result.sheetsWritten.length, startedAt: now, endedAt: now }).catch(() => {});
    return NextResponse.json({ success: true, message: `Saved ${result.sheetsWritten.length} sheets to Reference_Data_Master.xlsx`, data: result, timestamp: now });
  } catch (error) {
    console.error('[API] POST /api/setup/write-master error:', error);
    const msg = error instanceof Error ? error.message : '';
    const locked = /EBUSY|EPERM|EACCES/i.test(msg);
    return NextResponse.json(
      { success: false, error: locked ? 'The workbook is open in Excel or locked by OneDrive — close it and try again.' : 'Failed to write the master workbook' },
      { status: locked ? 423 : 500 },
    );
  }
}
