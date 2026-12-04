import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { ACCOUNTING_TYPES, type AccountingFilters } from '@/domain/accounting';
import { requireUnlocked } from '@/server/auth';
import { AccountingError } from '@/server/accounting';

/** Next may reconstruct request.url with localhost even when the browser used 127.0.0.1. */
function allowedMutationOrigin(request: Request, origin: string): boolean {
  try {
    const requestUrl = new URL(request.url);
    const originUrl = new URL(origin);
    const hostUrl = new URL(`${requestUrl.protocol}//${request.headers.get('host') ?? requestUrl.host}`);
    const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
    return loopback.has(hostUrl.hostname) && loopback.has(originUrl.hostname)
      && originUrl.origin === origin && originUrl.protocol === hostUrl.protocol && originUrl.host === hostUrl.host;
  } catch { return false; }
}

export async function accountingRoute(request: Request, action: () => Promise<unknown>): Promise<Response> {
  try {
    const origin = request.headers.get('origin');
    if (request.method !== 'GET' && origin && !allowedMutationOrigin(request, origin)) throw new AccountingError('Cross-origin changes are not allowed', 403);
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    const data = await action();
    if (data instanceof Response) return data;
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ success: false, error: error.flatten() }, { status: 400 });
    if (error instanceof AccountingError) return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    if (error instanceof SyntaxError) return NextResponse.json({ success: false, error: 'Invalid request data' }, { status: 400 });
    return NextResponse.json({ success: false, error: 'Accounting operation failed. Please try again.' }, { status: 500 });
  }
}

export async function accountingJson(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new AccountingError('Send JSON request data');
  const text = await request.text();
  if (text.length > 100_000) throw new AccountingError('Request is too large', 413);
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AccountingError('Expected an object');
  return value as Record<string, unknown>;
}

export function accountingFilters(request: Request): AccountingFilters {
  const search = new URL(request.url).searchParams;
  const value = (key: string) => search.get(key)?.trim() || undefined;
  const filters: AccountingFilters = { month: value('month'), walletId: value('walletId'), currency: value('currency'), type: value('type'), category: value('category'), q: value('q') };
  if (filters.month && filters.month !== 'all' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(filters.month)) throw new AccountingError('Invalid month filter');
  if (filters.currency && !/^[A-Z]{3}$/.test(filters.currency)) throw new AccountingError('Invalid currency filter');
  if (filters.type === 'all') delete filters.type;
  if (filters.type && !ACCOUNTING_TYPES.some((type) => type === filters.type)) throw new AccountingError('Invalid transaction type filter');
  return filters;
}
