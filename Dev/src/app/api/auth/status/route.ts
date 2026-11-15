import { NextRequest, NextResponse } from 'next/server';
import { authStatus } from '@/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/auth/status — is a PIN enabled, and is this browser session unlocked? */
export async function GET(request: NextRequest) {
  try {
    return NextResponse.json({ success: true, data: await authStatus(request), timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[API] GET /api/auth/status error:', error);
    return NextResponse.json({ success: false, error: 'Could not read lock status' }, { status: 500 });
  }
}
