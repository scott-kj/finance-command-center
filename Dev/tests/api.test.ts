import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, jsonInit } from '@/lib/api';

afterEach(() => vi.unstubAllGlobals());

function respond(body: unknown, status = 200) {
  const fetch = vi.fn().mockResolvedValue(Response.json(body, { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('apiFetch', () => {
  it('passes request options and preserves successful data and extra response fields', async () => {
    const body = { success: true, data: { amount: 125 }, message: 'Saved', record: { id: 'one' } };
    const fetch = respond(body);
    const init = jsonInit('PATCH', { amount: 125 });
    expect(await apiFetch('/api/setup/records', init)).toEqual({ ok: true, status: 200, data: body.data, message: 'Saved', raw: body });
    expect(fetch).toHaveBeenCalledWith('/api/setup/records', init);
    expect(init).toEqual({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"amount":125}' });
  });

  it('keeps lock and validation errors available to every form', async () => {
    respond({ success: false, error: 'Enter your PIN' }, 401);
    expect(await apiFetch('/api/setup/records')).toMatchObject({ ok: false, status: 401, locked: true, error: 'Enter your PIN' });
    respond({ success: false, error: { formErrors: ['Check the total'], fieldErrors: { amount: ['Must be positive'] } } }, 400);
    expect(await apiFetch('/api/setup/records')).toMatchObject({ ok: false, error: 'Check the total', formErrors: ['Check the total'], fieldErrors: { amount: ['Must be positive'] } });
  });

  it.each([null, [], 'unavailable', { success: 'false', data: 123 }])('rejects an invalid success envelope: %j', async (body) => {
    respond(body);
    expect(await apiFetch('/api/portfolio/unified', undefined, { fallback: 'Load failed' })).toMatchObject({ ok: false, error: 'Load failed (HTTP 200)' });
  });

  it('falls back safely when validation errors have the wrong shape', async () => {
    respond({ success: false, error: { formErrors: 'Bad request', fieldErrors: { bad: 'Invalid', good: ['Required'] } } }, 400);
    expect(await apiFetch('/api/setup/records', undefined, { fallback: (status) => `Server responded ${status}` })).toMatchObject({ ok: false, error: 'Server responded 400', fieldErrors: { good: ['Required'] } });
    respond({ success: true, data: {} }, 500);
    expect(await apiFetch('/api/portfolio/unified')).toMatchObject({ ok: false, status: 500 });
  });

  it('resolves for non-JSON, offline, and aborted requests', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Unavailable</html>', { status: 502 })));
    expect(await apiFetch('/api/health')).toMatchObject({ ok: false, status: 502, raw: null });
    for (const error of [new TypeError('Offline'), new DOMException('Aborted', 'AbortError')]) {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(error));
      expect(await apiFetch('/api/health')).toMatchObject({ ok: false, status: 0, network: true, raw: null });
    }
  });
});
