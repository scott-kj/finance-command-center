// ─────────────────────────────────────────────────────────────
// api.ts — Typed fetch wrapper for the app's JSON API
// ─────────────────────────────────────────────────────────────
// Every route answers `{ success, data?, message?, error? }`. apiFetch folds the
// response, JSON parsing and network failures into one discriminated result so
// components never touch `Response` directly. Call sites keep their own wording
// via `fallback`, which becomes the error text when the server sent none.
// ─────────────────────────────────────────────────────────────

/** Zod `.flatten()` shape returned by validation failures. */
export interface ZodFlatten {
  formErrors?: string[];
  fieldErrors?: Record<string, string[]>;
}

export type ApiResult<T> =
  | {
      ok: true;
      status: number;
      data: T;
      /** Human-readable note from the server (e.g. "3 asset row(s) updated"). */
      message?: string;
      /** The full parsed body, for routes that put extra keys beside `data`. */
      raw: ApiBody;
    }
  | {
      ok: false;
      /** 0 when the request never reached the server. */
      status: number;
      /** Server error string, else `fallback` rendered for this status. */
      error: string;
      /** Set when the server answered with a Zod flatten instead of a string. */
      fieldErrors?: Record<string, string[]>;
      formErrors?: string[];
      /** HTTP 401 — the PIN lock is engaged. */
      locked?: boolean;
      /** The fetch itself threw (offline, server down, aborted). */
      network?: boolean;
      /** Parsed body when there was one (may be `success: false`), else null. */
      raw: ApiBody | null;
    };

export interface ApiBody {
  success?: boolean;
  data?: unknown;
  message?: string;
  error?: string | ZodFlatten;
  [key: string]: unknown;
}

export interface ApiOptions {
  /**
   * Error text when the server did not send one. A string is rendered as
   * `"<string> (HTTP <status>)"`; a function receives the status.
   */
  fallback?: string | ((status: number) => string);
}

const NETWORK_ERROR = 'Could not reach the server';

function renderFallback(fallback: ApiOptions['fallback'], status: number): string {
  if (typeof fallback === 'function') return fallback(status);
  return `${fallback ?? 'Request failed'} (HTTP ${status})`;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** POST/PUT/PATCH helper: JSON body with the right content type. */
export function jsonInit(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

/**
 * Fetch a JSON API route. Resolves (never rejects) with a discriminated result:
 * success requires a 2xx status and `success: true` in the body.
 * An aborted request surfaces as `{ ok: false, network: true }` — check
 * `signal.aborted` if that case must be silent.
 */
export async function apiFetch<T = unknown>(path: string, init?: RequestInit, opts: ApiOptions = {}): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    return { ok: false, status: 0, error: NETWORK_ERROR, network: true, raw: null };
  }
  const status = res.status;
  const parsed: unknown = await res.json().catch(() => null);
  const raw = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as ApiBody : null;
  if (res.ok && raw?.success === true) {
    return { ok: true, status, data: raw.data as T, message: typeof raw.message === 'string' ? raw.message : undefined, raw };
  }
  if (status === 401) {
    return { ok: false, status, error: typeof raw?.error === 'string' ? raw.error : renderFallback(opts.fallback, status), locked: true, raw };
  }
  const err = raw?.error;
  if (err && typeof err === 'object') {
    const formErrors = isStringArray(err.formErrors) ? err.formErrors : undefined;
    const fieldErrors = err.fieldErrors && typeof err.fieldErrors === 'object' && !Array.isArray(err.fieldErrors)
      ? Object.fromEntries(Object.entries(err.fieldErrors).filter(([, messages]) => isStringArray(messages)))
      : {};
    return {
      ok: false,
      status,
      error: formErrors?.length ? formErrors.join(' ') : renderFallback(opts.fallback, status),
      fieldErrors,
      formErrors,
      raw,
    };
  }
  return { ok: false, status, error: typeof err === 'string' ? err : renderFallback(opts.fallback, status), raw };
}
