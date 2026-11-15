import { NextRequest, NextResponse } from 'next/server';
import { lock, SESSION_COOKIE } from '@/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST /api/auth/lock — end the unlock session immediately. */
export async function POST(request: NextRequest) {
  lock(request);
  const res = NextResponse.json({ success: true, timestamp: new Date().toISOString() });
  res.cookies.set({ name: SESSION_COOKIE, value: '', path: '/', maxAge: 0 });
  return res;
}
