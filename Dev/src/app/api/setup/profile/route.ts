import { NextRequest, NextResponse } from 'next/server';
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { eq } from 'drizzle-orm';
import { recompute } from '@/server/jobs';
import { requireUnlocked } from '@/server/auth';
import { UserSettingsPatch } from '@/domain/record-schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureDatabaseSchema();
    const rows = await db.select().from(schema.userSettings).where(eq(schema.userSettings.id, 'current_user'));
    let profile = rows[0];
    if (!profile) {
      const now = new Date().toISOString();
      await db.insert(schema.userSettings).values({ id: 'current_user', updatedAt: now });
      profile = (await db.select().from(schema.userSettings).where(eq(schema.userSettings.id, 'current_user')))[0];
    }
    return NextResponse.json({ success: true, data: profile, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[API] GET /api/setup/profile error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch user settings profile' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    await ensureDatabaseSchema();
    const body = await request.json().catch(() => null);
    const parsed = UserSettingsPatch.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.flatten() }, { status: 400 });
    }
    const changes = parsed.data;
    const w = [changes.reCapRateWeight, changes.reCompWeight, changes.reBookWeight];
    if (w.every((x) => x !== undefined) && Math.abs((w[0] as number) + (w[1] as number) + (w[2] as number) - 1) > 1e-6) {
      return NextResponse.json({ success: false, error: 'Blended valuation weights must sum to 1.00' }, { status: 400 });
    }
    const now = new Date().toISOString();
    await db
      .insert(schema.userSettings)
      .values({ id: 'current_user', ...changes, updatedAt: now })
      .onConflictDoUpdate({ target: schema.userSettings.id, set: { ...changes, updatedAt: now } });

    recompute('profile-update');
    const [updated] = await db.select().from(schema.userSettings).where(eq(schema.userSettings.id, 'current_user'));
    return NextResponse.json({ success: true, message: 'Profile & assumptions updated', data: updated, timestamp: now });
  } catch (error) {
    console.error('[API] PATCH /api/setup/profile error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update user profile' }, { status: 500 });
  }
}
