import type { Identity } from './handlers.ts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Call only AFTER Auth.getUser(token) verifies the token. Decoding is not verification. */
export function identityFromVerifiedToken(token: string, verifiedUserId: string): Identity | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !uuid.test(verifiedUserId)) return null;
    const encoded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
    if (claims.sub !== verifiedUserId || claims.role !== 'authenticated' || typeof claims.session_id !== 'string'
      || !uuid.test(claims.session_id)) return null;
    return { userId: verifiedUserId, sessionId: claims.session_id, token };
  } catch { return null; }
}
