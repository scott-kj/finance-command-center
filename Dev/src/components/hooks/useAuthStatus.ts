'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

export interface AuthStatus {
  loading: boolean;
  /** A PIN is configured and enabled. */
  pinEnabled: boolean;
  /** This browser session may make changes (always true when no PIN is enabled). */
  unlocked: boolean;
  /** Alias kept for existing call sites. */
  authenticated: boolean;
  lockedOut: boolean;
  refresh: () => void;
  /** End the unlock session now. */
  lockNow: () => Promise<void>;
}

/** Lock state of the optional local PIN (see server/auth.ts). */
export function useAuthStatus(): AuthStatus {
  const [state, setState] = useState({ loading: true, pinEnabled: false, unlocked: true, lockedOut: false });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    apiFetch('/api/auth/status', { signal: c.signal, cache: 'no-store' }).then((r) => {
      if (!r.ok && (r.network || r.raw === null)) { setState((s) => ({ ...s, loading: false })); return; }
      const d = (r.raw?.data as { pinEnabled?: boolean; unlocked?: boolean; lockedOut?: boolean } | undefined) ?? {};
      setState({ loading: false, pinEnabled: !!d.pinEnabled, unlocked: d.unlocked !== false, lockedOut: !!d.lockedOut });
    });
    return () => c.abort();
  }, [tick]);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const lockNow = useCallback(async () => {
    await apiFetch('/api/auth/lock', { method: 'POST' });
    setTick((t) => t + 1);
  }, []);
  return { ...state, authenticated: state.unlocked, refresh, lockNow };
}
