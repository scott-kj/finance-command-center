'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';

interface Health {
  status: 'pending' | 'running' | 'ready' | 'degraded';
  issues: Array<{ step: string; message: string; at: string }>;
  firstRun: boolean;
  logFile: string | null;
}

/**
 * Surfaces startup problems (migration failure, unreadable workbook, …) as a
 * banner instead of a crash, and routes a fresh installation to the first-run
 * wizard. Polls /api/health until bootstrap has finished.
 */
export function SystemBanner() {
  const [health, setHealth] = useState<Health | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    const poll = async () => {
      const r = await apiFetch<Health>('/api/health', { cache: 'no-store' });
      if (cancelled) return;
      if (!r.ok && (r.network || r.raw === null)) { timer = setTimeout(poll, 3000); return; }
      const d = r.raw?.data as Health;
      setHealth(d);
      if (d && (d.status === 'pending' || d.status === 'running')) timer = setTimeout(poll, 1500);
    };
    poll();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, []);

  // First launch: nothing configured → guided setup.
  useEffect(() => {
    if (health?.firstRun && pathname !== '/user-setup') router.replace('/user-setup?firstRun=1');
  }, [health?.firstRun, pathname, router]);

  if (!health || dismissed) return null;
  if (health.status !== 'degraded' || health.issues.length === 0) return null;

  return (
    <div role="alert" className="system-banner" data-tone="warning">
      <div className="system-banner-body">
        <strong>Startup problem.</strong>{' '}
        {health.issues.map((i) => `${i.step}: ${i.message}`).join(' · ')}
        {health.logFile && <span className="caption"> — details in {health.logFile}</span>}
      </div>
      <div className="system-banner-actions">
        <Link href="/user-setup?tab=quality" className="btn btn-sm">Data quality</Link>
        <button type="button" className="btn btn-sm" onClick={() => setDismissed(true)} aria-label="Dismiss">Dismiss</button>
      </div>
    </div>
  );
}
