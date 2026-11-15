import { NextRequest, NextResponse } from 'next/server';
import { setPin, sessionCookie, unlock } from '@/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/pin { newPin, currentPin? }   — set or change the PIN (enables the lock)
 * DELETE /api/auth/pin { currentPin }           — remove the PIN (disables the lock)
 * Setting a PIN also unlocks the current browser session so the user is not locked out mid-setup.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const newPin = typeof body?.newPin === 'string' ? body.newPin : '';
    const currentPin = typeof body?.currentPin === 'string' ? body.currentPin : undefined;
    const r = await setPin({ newPin, currentPin }, request);
    if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
    const token = await unlock(newPin);
    const res = NextResponse.json({ success: true, message: 'PIN saved', timestamp: new Date().toISOString() });
    if (token) res.cookies.set(sessionCookie(token));
    return res;
  } catch (error) {
    console.error('[API] POST /api/auth/pin error:', error);
    return NextResponse.json({ success: false, error: 'Could not save PIN' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const currentPin = typeof body?.currentPin === 'string' ? body.currentPin : undefined;
    const r = await setPin({ newPin: null, currentPin }, request);
    if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
    return NextResponse.json({ success: true, message: 'PIN removed', timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[API] DELETE /api/auth/pin error:', error);
    return NextResponse.json({ success: false, error: 'Could not remove PIN' }, { status: 500 });
  }
}
