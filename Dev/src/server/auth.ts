// ─────────────────────────────────────────────────────────────
// server/auth.ts — optional local PIN lock.
//
// Single-user desktop model:
//   • The PIN (if enabled) is stored as a salted scrypt hash in
//     user_settings.pin_hash. No secret lives in env files.
//   • Unlocking creates a random session token kept in process memory and
//     sent to the browser as an HttpOnly, SameSite=Strict cookie. Restarting
//     the app therefore always shows the unlock screen again.
//   • Every mutating API route calls `requireUnlocked(request)`; when no PIN
//     is enabled the check is a no-op so the app works out of the box.
//   • 5 wrong attempts → 5-minute lockout (per process).
// ─────────────────────────────────────────────────────────────

import { randomBytes } from 'crypto';
import { eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { hashPin, verifyPin, validatePinFormat } from '@/domain/pin';
import { log } from './logger';
import { singleton } from './singleton';

export const SESSION_COOKIE = 'fcc_unlock';
const MAX_FAILURES = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

const a = singleton<{ sessions: Set<string>; failures: number; lockedUntil: number }>('authState', () => ({ sessions: new Set(), failures: 0, lockedUntil: 0 }));
const sessions = a.sessions;

async function settingsRow() {
  await ensureDatabaseSchema();
  const [row] = await db.select().from(schema.userSettings).where(eq(schema.userSettings.id, 'current_user'));
  if (row) return row;
  const now = new Date().toISOString();
  await db.insert(schema.userSettings).values({ id: 'current_user', updatedAt: now }).onConflictDoNothing();
  return (await db.select().from(schema.userSettings).where(eq(schema.userSettings.id, 'current_user')))[0];
}

/** Is a PIN configured AND enabled? */
async function pinEnabled(): Promise<boolean> {
  const row = await settingsRow();
  return Boolean(row.pinEnabled && row.pinHash);
}

function tokenFrom(request: NextRequest | Request): string | null {
  const cookie = request.headers.get('cookie') ?? '';
  const m = cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([A-Za-z0-9_-]+)`));
  return m?.[1] ?? null;
}

/** Whether this request carries a live unlock session. */
function isUnlocked(request: NextRequest | Request): boolean {
  const t = tokenFrom(request);
  return !!t && sessions.has(t);
}

export interface AuthStatus {
  pinEnabled: boolean;
  unlocked: boolean;
  lockedOut: boolean;
  lockoutEndsAt: string | null;
}

/** Status for the unlock screen and the settings page. */
export async function authStatus(request: NextRequest | Request): Promise<AuthStatus> {
  const enabled = await pinEnabled();
  const lockedOut = Date.now() < a.lockedUntil;
  return { pinEnabled: enabled, unlocked: !enabled || isUnlocked(request), lockedOut, lockoutEndsAt: lockedOut ? new Date(a.lockedUntil).toISOString() : null };
}

/**
 * Verify a PIN. On success returns a fresh session token; on failure null.
 * Throws an Error with `code = 'LOCKED_OUT'` while the lockout is active.
 */
export async function unlock(pin: string): Promise<string | null> {
  if (Date.now() < a.lockedUntil) {
    const e = new Error('Too many attempts'); (e as Error & { code?: string }).code = 'LOCKED_OUT'; throw e;
  }
  const row = await settingsRow();
  if (!row.pinEnabled || !row.pinHash) return newSession();
  if (verifyPin(pin, row.pinHash)) {
    a.failures = 0;
    log('auth').info('unlocked');
    return newSession();
  }
  a.failures += 1;
  log('auth').warn('wrong PIN', { failures: a.failures });
  if (a.failures >= MAX_FAILURES) { a.lockedUntil = Date.now() + LOCKOUT_MS; a.failures = 0; log('auth').warn('locked out for 5 minutes'); }
  return null;
}

function newSession(): string {
  const token = randomBytes(24).toString('base64url');
  sessions.add(token);
  return token;
}

/** Drop the session behind `request` (Lock now). */
export function lock(request: NextRequest | Request): void {
  const t = tokenFrom(request);
  if (t) sessions.delete(t);
}

/** Set / change / remove the PIN. `currentPin` is required when one is enabled. */
export async function setPin(opts: { newPin: string | null; currentPin?: string }, request: NextRequest | Request): Promise<{ ok: true } | { ok: false; error: string }> {
  const row = await settingsRow();
  const enabled = Boolean(row.pinEnabled && row.pinHash);
  if (enabled && !isUnlocked(request)) return { ok: false, error: 'Unlock first' };
  if (enabled && !(opts.currentPin && row.pinHash && verifyPin(opts.currentPin, row.pinHash))) return { ok: false, error: 'Current PIN is incorrect' };
  const now = new Date().toISOString();
  if (opts.newPin === null) {
    await db.update(schema.userSettings).set({ pinHash: null, pinEnabled: false, updatedAt: now }).where(eq(schema.userSettings.id, 'current_user'));
    log('auth').info('PIN removed');
    return { ok: true };
  }
  const bad = validatePinFormat(opts.newPin);
  if (bad) return { ok: false, error: bad };
  await db.update(schema.userSettings).set({ pinHash: hashPin(opts.newPin), pinEnabled: true, updatedAt: now }).where(eq(schema.userSettings.id, 'current_user'));
  log('auth').info('PIN set');
  return { ok: true };
}

/** Cookie attributes for the unlock session. */
export function sessionCookie(token: string) {
  return { name: SESSION_COOKIE, value: token, httpOnly: true, sameSite: 'strict' as const, path: '/', maxAge: 60 * 60 * 24 };
}

/**
 * Guard for mutating routes. Returns a 401 response when a PIN is enabled and
 * the request is not unlocked; otherwise null (continue).
 */
export async function requireUnlocked(request: NextRequest | Request): Promise<NextResponse | null> {
  if (!(await pinEnabled())) return null;
  if (isUnlocked(request)) return null;
  return NextResponse.json({ success: false, error: 'Locked. Enter your PIN to make changes.', timestamp: new Date().toISOString() }, { status: 401 });
}
