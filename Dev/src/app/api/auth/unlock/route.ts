import { NextRequest, NextResponse } from 'next/server';
import { unlock, sessionCookie } from '@/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST /api/auth/unlock { pin } — verify the PIN and start an unlock session (HttpOnly cookie). */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const pin = typeof body?.pin === 'string' ? body.pin : '';
    let token: string | null;
    try {
      token = await unlock(pin);
    } catch (e) {
      if ((e as { code?: string }).code === 'LOCKED_OUT') return NextResponse.json({ success: false, error: 'Too many attempts. Try again in 5 minutes.' }, { status: 429 });
      throw e;
    }
    if (!token) return NextResponse.json({ success: false, error: 'Incorrect PIN' }, { status: 401 });
    const res = NextResponse.json({ success: true, timestamp: new Date().toISOString() });
    res.cookies.set(sessionCookie(token));
    return res;
  } catch (error) {
    console.error('[API] POST /api/auth/unlock error:', error);
    return NextResponse.json({ success: false, error: 'Unlock failed' }, { status: 500 });
  }
}
