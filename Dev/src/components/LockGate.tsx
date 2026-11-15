'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { IconMark, IconLock } from '@/components/ui/icons';
import { apiFetch, jsonInit } from '@/lib/api';

/**
 * Optional PIN lock. Renders the unlock screen instead of the app while a PIN is
 * enabled and this browser session has not been unlocked. When no PIN is set
 * the children render immediately. The status is re-checked whenever the
 * window regains focus so a server restart re-locks the UI.
 */
export function LockGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<'checking' | 'locked' | 'open'>('checking');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    const r = await apiFetch('/api/auth/status', { cache: 'no-store' });
    if (!r.ok && r.network) { setState('open'); return; } // never brick the UI on a transient error; mutations still 401
    const d = (r.raw?.data as { pinEnabled?: boolean; unlocked?: boolean } | undefined) ?? {};
    setState(d.pinEnabled && !d.unlocked ? 'locked' : 'open');
  };

  useEffect(() => {
    check();
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch('/api/auth/unlock', jsonInit('POST', { pin }), { fallback: () => 'Incorrect PIN' });
      if (r.ok) {
        setPin('');
        setState('open');
      } else {
        setError(r.network ? 'Could not reach the app server' : r.error || 'Incorrect PIN');
      }
    } finally {
      setBusy(false);
    }
  }

  if (state === 'open') return <>{children}</>;
  if (state === 'checking') return <div className="login-shell" aria-busy="true" />;

  return (
    <main className="login-shell">
      <form onSubmit={onSubmit} className="panel panel--accent login-card" aria-labelledby="unlock-title">
        <div className="panel-body" style={{ padding: 28 }}>
          <div className="flex items-center gap-3 mb-6">
            <span className="sidebar-mark" aria-hidden="true"><IconMark size={14} /></span>
            <div>
              <div className="sidebar-brand-text">Finance Command Center</div>
              <div className="sidebar-brand-sub">Locked</div>
            </div>
          </div>
          <h1 id="unlock-title" style={{ fontSize: 'var(--fs-xl)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}><IconLock size={18} /> Enter your PIN</h1>
          <p className="body-secondary" style={{ marginBottom: 20 }}>This app is protected with a local PIN. You can change or remove it later in User Setup → Security.</p>
          <div className="field" style={{ marginBottom: 16 }}>
            <label htmlFor="unlock-pin" className="field-label">PIN</label>
            <input
              id="unlock-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'unlock-error' : undefined}
              style={{ fontFamily: 'var(--font-mono)', fontSize: 16, letterSpacing: '0.2em', minHeight: 44 }}
            />
            {error && <div id="unlock-error" role="alert" className="field-error">{error}</div>}
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy || pin.length === 0} style={{ width: '100%' }}>
            {busy ? 'Checking…' : 'Unlock'}
          </button>
        </div>
      </form>
    </main>
  );
}
