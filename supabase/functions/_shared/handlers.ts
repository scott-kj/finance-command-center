import { MAX_WORKSPACE_BYTES, validateWorkspace, type WorkspaceData } from '@finance/core/validation';

export type Identity = { userId: string; sessionId: string; token: string };
export type SavedWorkspace = { schema_version: 1; revision: number; data: WorkspaceData; updated_at: string };
export type SaveResult = { code: string; workspace?: SavedWorkspace; current_revision?: number };
export interface Dependencies {
  allowedOrigins: string[];
  verifyToken(token: string): Promise<Identity | null>;
  actorStatus(identity: Identity, requireBeta: boolean): Promise<string>;
  save(identity: Identity, expectedRevision: number, data: WorkspaceData): Promise<SaveResult>;
  revokeSessions(identity: Identity): Promise<void>;
  deleteUser(identity: Identity): Promise<void>;
}

const statuses: Record<string, number> = {
  UNAUTHORIZED: 401, FORBIDDEN: 403, VALIDATION_ERROR: 422,
  PAYLOAD_TOO_LARGE: 413, CONFLICT: 409, RATE_LIMITED: 429,
  UNAVAILABLE: 503, METHOD_NOT_ALLOWED: 405,
};
const messages: Record<string, string> = {
  UNAUTHORIZED: 'Please sign in again.',
  FORBIDDEN: 'An active beta invitation is required.',
  VALIDATION_ERROR: 'The request could not be validated. Review the form and try again.',
  PAYLOAD_TOO_LARGE: 'This workspace exceeds the beta size limit.',
  CONFLICT: 'Your data changed on another device. Review the latest version before saving.',
  RATE_LIMITED: 'Too many saves. Please wait a minute and try again.',
  UNAVAILABLE: 'The service is temporarily unavailable. Your changes have not been saved.',
  METHOD_NOT_ALLOWED: 'This endpoint accepts POST requests.',
};
class RequestFailure extends Error { constructor(readonly code: string) { super(code); } }

function response(body: unknown, status: number, origin: string | null) {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Vary': 'Origin' });
  if (origin) headers.set('Access-Control-Allow-Origin', origin);
  if (status === 429) headers.set('Retry-After', '60');
  return new Response(JSON.stringify(body), { status, headers });
}
function failure(code: string, origin: string | null, data?: unknown) {
  const safeCode = Object.hasOwn(statuses, code) ? code : 'UNAVAILABLE';
  return response({ success: false, error: { code: safeCode, message: messages[safeCode] }, ...(data ? { data } : {}) }, statuses[safeCode], origin);
}
function requestOrigin(request: Request, allowed: string[]) {
  const origin = request.headers.get('Origin');
  if (origin && !allowed.includes(origin)) throw new RequestFailure('FORBIDDEN');
  return origin;
}
async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  if (!(request.headers.get('Content-Type') ?? '').toLowerCase().startsWith('application/json')) throw new RequestFailure('VALIDATION_ERROR');
  if (!request.body) throw new RequestFailure('VALIDATION_ERROR');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new RequestFailure('PAYLOAD_TOO_LARGE');
      }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)); }
  catch { throw new RequestFailure('VALIDATION_ERROR'); }
}
function record(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === 'object' && !Array.isArray(input);
}
async function authenticated(request: Request, deps: Dependencies, requireBeta: boolean) {
  const header = request.headers.get('Authorization') ?? '';
  if (!/^Bearer [A-Za-z0-9._~-]+$/i.test(header) || header.length > 16384) throw new RequestFailure('UNAUTHORIZED');
  const identity = await deps.verifyToken(header.slice(7));
  if (!identity) throw new RequestFailure('UNAUTHORIZED');
  const status = await deps.actorStatus(identity, requireBeta);
  if (status !== 'OK') throw new RequestFailure(status === 'FORBIDDEN' ? status : 'UNAUTHORIZED');
  return identity;
}
function createHandler(deps: Dependencies, action: (request: Request, origin: string | null) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    let origin: string | null = null;
    try {
      origin = requestOrigin(request, deps.allowedOrigins);
      if (request.method === 'OPTIONS') {
        const headers = new Headers({ 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Max-Age': '600', 'Vary': 'Origin' });
        if (origin) headers.set('Access-Control-Allow-Origin', origin);
        return new Response(null, { status: 204, headers });
      }
      if (request.method !== 'POST') return failure('METHOD_NOT_ALLOWED', origin);
      return await action(request, origin);
    } catch (error) {
      // Never return or log upstream messages, row details, tokens, or inputs.
      return failure(error instanceof RequestFailure ? error.code : 'UNAVAILABLE', origin);
    }
  };
}

export function createWorkspaceSaveHandler(deps: Dependencies) {
  return createHandler(deps, async (request, origin) => {
    const identity = await authenticated(request, deps, true);
    const body = await readJson(request, MAX_WORKSPACE_BYTES + 8192);
    if (!record(body) || Object.keys(body).some(key => !['schema_version', 'expected_revision', 'data'].includes(key))
      || body.schema_version !== 1 || !Number.isSafeInteger(body.expected_revision)
      || (body.expected_revision as number) < 0 || (body.expected_revision as number) >= Number.MAX_SAFE_INTEGER)
      throw new RequestFailure('VALIDATION_ERROR');
    if (new TextEncoder().encode(JSON.stringify(body.data)).byteLength > MAX_WORKSPACE_BYTES)
      throw new RequestFailure('PAYLOAD_TOO_LARGE');
    let data: WorkspaceData;
    try { data = validateWorkspace(body.data); }
    catch { throw new RequestFailure('VALIDATION_ERROR'); }
    const result = await deps.save(identity, body.expected_revision as number, data);
    if (result.code === 'OK' && result.workspace) return response({ success: true, data: result.workspace }, 200, origin);
    return failure(result.code, origin, result.code === 'CONFLICT' ? { current_revision: result.current_revision } : undefined);
  });
}

export function createAccountDeleteHandler(deps: Dependencies) {
  return createHandler(deps, async (request, origin) => {
    // A revoked beta member can still remove their own account with a valid session.
    const identity = await authenticated(request, deps, false);
    const body = await readJson(request, 256);
    if (!record(body) || Object.keys(body).length !== 1 || body.confirmation !== 'DELETE')
      throw new RequestFailure('VALIDATION_ERROR');
    await deps.revokeSessions(identity);
    await deps.deleteUser(identity);
    return response({ success: true, data: { deleted: true } }, 200, origin);
  });
}
