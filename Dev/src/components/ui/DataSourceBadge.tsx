'use client';

import React from 'react';
import Link from 'next/link';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { formatDate, timeAgo } from '@/components/ui/formatters';
import { IconRefresh } from '@/components/ui/icons';

/**
 * Provenance strip: which workbook the figures come from and when it was uploaded.
 * Reads everything from the portfolio context — no extra fetch, no hardcoded filename.
 */
export default function DataSourceBadge() {
  const { summary, isLoading, isRefreshing, error, lastLoadedAt, reload } = usePortfolio();
  const file = summary?.dataSourceFile ?? null;
  const uploadedAt = summary?.dataSourceUploadedAt ?? null;

  const tone = error ? 'negative' : file ? 'positive' : 'neutral';
  const statusText = error ? 'Offline — retry' : isLoading ? 'Loading data…' : file ? 'Source' : 'No workbook uploaded yet';

  return (
    <div className="provenance fade-up" role="status">
      <div className="src">
        <span className={`status-dot${tone === 'positive' ? ' status-dot--live' : ''}`} data-tone={tone} aria-hidden="true" />
        <span>{statusText}</span>
        {file && <span className="file">{file}</span>}
        {uploadedAt && (
          <>
            <span className="sep">·</span>
            <span>uploaded {formatDate(uploadedAt)}</span>
          </>
        )}
        {lastLoadedAt && !error && (
          <>
            <span className="sep">·</span>
            <span>loaded {timeAgo(lastLoadedAt)}</span>
          </>
        )}
      </div>
      <div className="acts">
        <button type="button" onClick={() => reload()} disabled={isRefreshing} aria-label="Reload portfolio data" className="btn btn-ghost btn-sm">
          <IconRefresh size={13} />
          {isRefreshing ? 'Reloading…' : 'Reload'}
        </button>
        <Link href="/user-setup" className="btn btn-sm">
          Manage data <span className="arrow" aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
}
