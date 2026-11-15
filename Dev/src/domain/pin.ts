// ─────────────────────────────────────────────────────────────
// domain/pin.ts — PIN hashing (pure; Node crypto only, no IO).
//
// Format: `scrypt$<saltB64>$<hashB64>` with N=2^14, r=8, p=1, 32-byte key.
// ─────────────────────────────────────────────────────────────

import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

const SCRYPT = { N: 1 << 14, r: 8, p: 1, keylen: 32, maxmem: 64 * 1024 * 1024 } as const;

/** Salted scrypt hash of a PIN, self-describing so parameters can change later. */
export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(pin.normalize('NFKC'), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: SCRYPT.maxmem });
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

/** Constant-time comparison of `pin` against a stored hash. Malformed hashes never verify. */
export function verifyPin(pin: string, stored: string): boolean {
  const [algo, saltB64, hashB64] = stored.split('$');
  if (algo !== 'scrypt' || !saltB64 || !hashB64) return false;
  try {
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    const key = scryptSync(pin.normalize('NFKC'), salt, expected.length, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: SCRYPT.maxmem });
    return key.length === expected.length && timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

/** Returns an error message when the PIN is unacceptable, else null. 4–12 digits. */
export function validatePinFormat(pin: string): string | null {
  if (!/^\d{4,12}$/.test(pin)) return 'PIN must be 4 to 12 digits';
  if (/^(\d)\1+$/.test(pin)) return 'PIN cannot be a single repeated digit';
  return null;
}
