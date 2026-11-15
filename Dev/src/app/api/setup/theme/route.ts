import { NextRequest, NextResponse } from 'next/server';
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { eq } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const THEMES = ['dark', 'light'] as const;
export type Theme = (typeof THEMES)[number];

/** GET /api/setup/theme — the persisted colour scheme ('dark' by default). */
export async function GET() {
  try {
    await ensureDatabaseSchema();
    const [row] = await db.select({ theme: schema.userSettings.theme }).from(schema.userSettings).where(eq(schema.userSettings.id, 'current_user'));
    const theme: Theme = row?.theme === 'light' ? 'light' : 'dark';
    return NextResponse.json({ success: true, data: { theme } });
  } catch (error) {
    console.error('[API] GET /api/setup/theme error:', error);
    return NextResponse.json({ success: false, error: 'Failed to read theme' }, { status: 500 });
  }
}

/**
 * PUT /api/setup/theme { theme: 'dark' | 'light' } — persist the preference so it survives a
 * cleared browser profile. Not gated by the PIN: switching the colour scheme reveals nothing.
 */
export async function PUT(request: NextRequest) {
  try {
    await ensureDatabaseSchema();
    const body = await request.json().catch(() => null);
    const theme = body?.theme;
    if (!THEMES.includes(theme)) return NextResponse.json({ success: false, error: `theme must be one of ${THEMES.join(', ')}` }, { status: 400 });
    const now = new Date().toISOString();
    await db
      .insert(schema.userSettings)
      .values({ id: 'current_user', theme, updatedAt: now })
      .onConflictDoUpdate({ target: schema.userSettings.id, set: { theme, updatedAt: now } });
    return NextResponse.json({ success: true, data: { theme } });
  } catch (error) {
    console.error('[API] PUT /api/setup/theme error:', error);
    return NextResponse.json({ success: false, error: 'Failed to save theme' }, { status: 500 });
  }
}
