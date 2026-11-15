'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { DataWarning } from '@/domain/engine';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { Notice } from '@/components/ui/primitives';

/**
 * Standard loading / error / empty handling for every page.
 * Renders children only when data is available; otherwise a skeleton, an error notice with retry,
 * or a first-run prompt pointing at /user-setup.
 */
export function PageState({ children, skeleton }: { children: ReactNode; skeleton?: ReactNode }) {
  const { isLoading, error, isEmpty, reload, isRefreshing } = usePortfolio();

  if (isLoading) {
    return (
      <div aria-busy="true" aria-live="polite">
        {skeleton ?? <DefaultSkeleton />}
      </div>
    );
  }
  if (error) {
    return (
      <div className="panel page-state" role="alert">
        <h2>Portfolio data could not be loaded</h2>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={() => reload()} disabled={isRefreshing}>
          {isRefreshing ? 'Retrying…' : 'Retry'}
        </button>
      </div>
    );
  }
  if (isEmpty) {
    return (
      <div className="panel page-state">
        <h2>No reference data yet</h2>
        <p>Upload your Reference_Data_Master.xlsx to populate every module. Nothing is shown until real data exists — there are no placeholder figures.</p>
        <Link href="/user-setup" className="btn btn-primary">
          Go to User Setup
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}

function DefaultSkeleton() {
  return (
    <div className="stack">
      <div className="panel" style={{ padding: 24 }}>
        <div className="skeleton" style={{ width: '30%', height: 10, marginBottom: 14 }} />
        <div className="skeleton" style={{ width: '45%', height: 40, marginBottom: 12 }} />
        <div className="skeleton" style={{ width: '60%', height: 10 }} />
      </div>
      <div className="stat-strip stat-strip--4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <div className="skeleton" style={{ width: '55%', height: 10, marginBottom: 12 }} />
            <div className="skeleton" style={{ width: '70%', height: 24, marginBottom: 10 }} />
            <div className="skeleton" style={{ width: '40%', height: 10 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Compact strip listing engine data-quality warnings (limited per page via `max`). */
export function WarningStrip({ warnings, max = 3 }: { warnings: DataWarning[]; max?: number }) {
  if (!warnings || warnings.length === 0) return null;
  const errors = warnings.filter((w) => w.severity === 'error');
  const shown = [...errors, ...warnings.filter((w) => w.severity !== 'error')].slice(0, max);
  return (
    <Notice tone={errors.length ? 'negative' : 'warning'} title={`${warnings.length} data-quality note${warnings.length === 1 ? '' : 's'}`} style={{ marginBottom: 16 }}>
      <ul>
        {shown.map((w, i) => (
          <li key={`${w.code}-${i}`}>{w.message}</li>
        ))}
        {warnings.length > shown.length && <li>…and {warnings.length - shown.length} more (see User Setup → Data quality).</li>}
      </ul>
    </Notice>
  );
}
