import { describe, expect, it, vi } from 'vitest';
import { createEmptyWorkspace, MAX_WORKSPACE_BYTES } from '@finance/core/validation';
import { createAccountDeleteHandler, createWorkspaceSaveHandler, type Dependencies, type SaveResult } from '../functions/_shared/handlers';
import { identityFromVerifiedToken } from '../functions/_shared/identity';

const userId = '11111111-1111-4111-8111-111111111111';
const sessionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const identity = { userId, sessionId, token: 'verified.token.signature' };
const origin = 'https://finance.example.test';
function dependencies() {
  return {
    allowedOrigins: [origin],
    verifyToken: vi.fn(async () => identity),
    actorStatus: vi.fn(async () => 'OK'),
    save: vi.fn(async (_identity, _revision, data): Promise<SaveResult> => ({ code: 'OK', workspace: { schema_version: 1 as const, revision: 1, data, updated_at: '2026-12-01T00:00:00Z' } })),
    revokeSessions: vi.fn(async () => {}),
    deleteUser: vi.fn(async () => {}),
  } satisfies Dependencies;
}
function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://api.example.test/functions/v1/workspace-save', { method: 'POST', headers: { Authorization: 'Bearer verified.token.signature', Origin: origin, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
}
function saveBody() { return { schema_version: 1, expected_revision: 0, data: createEmptyWorkspace() }; }

describe('workspace Edge boundary', () => {
  it('saves only validated data with the server-verified owner', async () => {
    const deps = dependencies();
    const body = saveBody();
    const response = await createWorkspaceSaveHandler(deps)(request(body));
    expect(response.status).toBe(200);
    expect(deps.save).toHaveBeenCalledWith(identity, 0, body.data);
    expect(await response.json()).toMatchObject({ success: true, data: { revision: 1 } });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
  it('rejects a client-supplied owner instead of trusting or forwarding it', async () => {
    const deps = dependencies();
    const response = await createWorkspaceSaveHandler(deps)(request({ ...saveBody(), user_id: 'someone-else' }));
    expect(response.status).toBe(422);
    expect(deps.save).not.toHaveBeenCalled();
  });
  it('does not save after authentication or active-session verification fails', async () => {
    const deps = dependencies();
    deps.actorStatus.mockResolvedValue('UNAUTHORIZED');
    const response = await createWorkspaceSaveHandler(deps)(request(saveBody()));
    expect(response.status).toBe(401);
    expect(deps.save).not.toHaveBeenCalled();
  });
  it('denies a revoked beta member', async () => {
    const deps = dependencies();
    deps.actorStatus.mockResolvedValue('FORBIDDEN');
    expect((await createWorkspaceSaveHandler(deps)(request(saveBody()))).status).toBe(403);
    expect(deps.save).not.toHaveBeenCalled();
  });
  it('rejects malformed financial records before any database call', async () => {
    const deps = dependencies();
    const body = saveBody();
    const response = await createWorkspaceSaveHandler(deps)(request({ ...body, data: { ...body.data, assets: [{ id: 'bad', value: -1 }] } }));
    expect(response.status).toBe(422);
    expect(deps.save).not.toHaveBeenCalled();
  });
  it('strips desktop secrets and filesystem settings using the shared whitelist', async () => {
    const deps = dependencies();
    const body = saveBody();
    const response = await createWorkspaceSaveHandler(deps)(request({ ...body, data: { ...body.data, localDbPath: 'private', userSettings: { ...body.data.userSettings, pinHash: 'secret' } } }));
    expect(response.status).toBe(200);
    expect(JSON.stringify(deps.save.mock.calls)).not.toContain('secret');
    expect(JSON.stringify(deps.save.mock.calls)).not.toContain('localDbPath');
  });
  it('enforces actual received bytes, including multibyte input and fake Content-Length', async () => {
    const deps = dependencies();
    const response = await createWorkspaceSaveHandler(deps)(request({ ...saveBody(), data: { note: 'ก'.repeat(MAX_WORKSPACE_BYTES / 2) } }, { 'Content-Length': '20' }));
    expect(response.status).toBe(413);
    expect(deps.save).not.toHaveBeenCalled();
  });
  it.each([-1, 0.5, Number.MAX_SAFE_INTEGER, '0', null])('rejects invalid revision %s', async expected_revision => {
    const deps = dependencies();
    expect((await createWorkspaceSaveHandler(deps)(request({ ...saveBody(), expected_revision }))).status).toBe(422);
  });
  it('returns a conflict without leaking or overwriting the current document', async () => {
    const deps = dependencies();
    deps.save.mockImplementation(async () => ({ code: 'CONFLICT', current_revision: 5 }));
    const response = await createWorkspaceSaveHandler(deps)(request(saveBody()));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ success: false, error: { code: 'CONFLICT' }, data: { current_revision: 5 } });
  });
  it('returns a rate-limit response with a bounded retry instruction', async () => {
    const deps = dependencies();
    deps.save.mockImplementation(async () => ({ code: 'RATE_LIMITED' }));
    const response = await createWorkspaceSaveHandler(deps)(request(saveBody()));
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('60');
  });
  it('never reflects upstream SQL details or financial values in failures', async () => {
    const deps = dependencies();
    deps.save.mockRejectedValue(new Error('private balance = 999999, token = secret'));
    const response = await createWorkspaceSaveHandler(deps)(request(saveBody()));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toMatch(/999999|secret|private balance/);
  });
  it('restricts browser origins and handles preflight without authentication', async () => {
    const deps = dependencies();
    const handler = createWorkspaceSaveHandler(deps);
    expect((await handler(request(saveBody(), { Origin: 'https://untrusted.example' }))).status).toBe(403);
    const preflight = await handler(new Request('https://api.example.test', { method: 'OPTIONS', headers: { Origin: origin } }));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(deps.verifyToken).not.toHaveBeenCalled();
  });
});

describe('account deletion', () => {
  it('requires explicit confirmation and never accepts a target user ID', async () => {
    const deps = dependencies();
    const handler = createAccountDeleteHandler(deps);
    expect((await handler(request({ confirmation: 'DELETE', user_id: 'other' }))).status).toBe(422);
    expect(deps.deleteUser).not.toHaveBeenCalled();
  });
  it('allows self-deletion after invite revocation and revokes sessions before deletion', async () => {
    const deps = dependencies();
    const calls: string[] = [];
    deps.revokeSessions.mockImplementation(async () => { calls.push('revoke'); });
    deps.deleteUser.mockImplementation(async () => { calls.push('delete'); });
    const response = await createAccountDeleteHandler(deps)(request({ confirmation: 'DELETE' }));
    expect(response.status).toBe(200);
    expect(deps.actorStatus).toHaveBeenCalledWith(identity, false);
    expect(deps.deleteUser).toHaveBeenCalledWith(identity);
    expect(calls).toEqual(['revoke', 'delete']);
  });
  it('does not delete if session revocation fails', async () => {
    const deps = dependencies();
    deps.revokeSessions.mockRejectedValue(new Error('upstream failure'));
    expect((await createAccountDeleteHandler(deps)(request({ confirmation: 'DELETE' }))).status).toBe(503);
    expect(deps.deleteUser).not.toHaveBeenCalled();
  });
});

describe('session identity extracted after Auth verification', () => {
  const token = (claims: unknown) => `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;
  it('binds the token subject to the already verified user', () => {
    const jwt = token({ sub: userId, session_id: sessionId, role: 'authenticated' });
    expect(identityFromVerifiedToken(jwt, userId)).toEqual({ userId, sessionId, token: jwt });
    expect(identityFromVerifiedToken(jwt, '22222222-2222-4222-8222-222222222222')).toBeNull();
  });
  it('rejects service tokens or tokens without a real session ID', () => {
    expect(identityFromVerifiedToken(token({ sub: userId, role: 'service_role', session_id: sessionId }), userId)).toBeNull();
    expect(identityFromVerifiedToken(token({ sub: userId, role: 'authenticated' }), userId)).toBeNull();
  });
});
