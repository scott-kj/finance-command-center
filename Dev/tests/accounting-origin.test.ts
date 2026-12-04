import { expect, it, vi } from 'vitest';
vi.mock('@/server/auth', () => ({ requireUnlocked: vi.fn(async () => null) }));
import { accountingRoute } from '@/server/accounting-http';

it('accepts the real loopback Host when Next reconstructs localhost in the URL', async () => {
  const request = new Request('http://localhost:3115/api/accounting/wallets', {
    method: 'POST', headers: { host: '127.0.0.1:3115', origin: 'http://127.0.0.1:3115' },
  });
  expect((await accountingRoute(request, async () => ({ saved: true }))).status).toBe(200);
});

it.each([
  ['127.0.0.1:3115', 'https://external.example'],
  ['127.0.0.1:3115', 'http://127.0.0.1:3000'],
  ['127.0.0.1:3115', 'null'],
  ['external.example', 'http://external.example'],
  ['localhost:3115', 'http://127.0.0.1:3115'],
])('rejects a foreign or mismatched origin (%s, %s)', async (host, origin) => {
  const request = new Request('http://localhost:3115/api/accounting/wallets', { method: 'POST', headers: { host, origin } });
  const action = vi.fn();
  expect((await accountingRoute(request, action)).status).toBe(403);
  expect(action).not.toHaveBeenCalled();
});
