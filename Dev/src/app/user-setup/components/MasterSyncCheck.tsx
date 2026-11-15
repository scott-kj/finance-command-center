'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { timeAgo } from '@/components/ui/formatters';
import { Badge } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';

interface FieldDiff { id: string; field: string; database: unknown; workbook: unknown }
interface TableDiff { table: string; dbCount: number; workbookCount: number; onlyInDatabase: string[]; onlyInWorkbook: string[]; changed: FieldDiff[]; inSync: boolean }
interface MasterDiff { workbookExists: boolean; workbookModifiedAt: string | null; lastWrittenAt: string | null; tables: TableDiff[]; inSync: boolean; checkedAt: string }

const TABLE_LABEL: Record<string, string> = {
  properties: 'Properties', rentalFees: 'Invoice_Fees', assets: 'Assets_Liabilities', transactions: 'Transactions',
  insurancePolicies: 'Insurance_Policies', taxDeductions: 'Tax_Deductions', milestones: 'Milestones',
};

function fmt(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') return v.toLocaleString('en-US');
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(v);
}

/** Workbook ↔ database integrity check, table by table. */
export default function MasterSyncCheck({ canEdit }: { canEdit: boolean }) {
  const [diff, setDiff] = useState<MasterDiff | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);

  const check = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch<MasterDiff>('/api/setup/diff-master', { cache: 'no-store' }, { fallback: 'Check failed' });
      if (r.ok) setDiff(r.data);
      else setError(r.error);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { check(); }, [check]);

  const writeMaster = async () => {
    setWriting(true);
    try {
      const r = await apiFetch('/api/setup/write-master', { method: 'POST' }, { fallback: 'Save failed' });
      if (!r.ok) setError(r.error);
      await check();
    } finally {
      setWriting(false);
    }
  };

  const outOfSync = diff?.tables.filter((t) => !t.inSync) ?? [];

  return (
    <section aria-labelledby="sync-title" className="panel panel--sunken" style={{ padding: 16, marginBottom: 20 }}>
      <div className="flex-between flex-wrap" style={{ marginBottom: 10, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0, maxWidth: '64ch' }}>
          <h3 id="sync-title" className="panel-title">Workbook ↔ website database</h3>
          <div className="panel-subtitle">
            Compares every row of Reference_Data_Master.xlsx on disk with what the website is using.
            {diff?.workbookModifiedAt && <> Workbook file modified {timeAgo(diff.workbookModifiedAt)}.</>}
            {diff?.lastWrittenAt && <> Last written by the app {timeAgo(diff.lastWrittenAt)}.</>}
          </div>
        </div>
        <div className="panel-actions">
          {diff && (
            <Badge tone={diff.inSync ? 'positive' : 'negative'} dot role="status">
              {diff.inSync ? 'In sync' : `${outOfSync.length} table${outOfSync.length === 1 ? '' : 's'} differ`}
            </Badge>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={check} disabled={busy}>
            {busy ? 'Checking…' : 'Re-check'}
          </button>
          {diff && !diff.inSync && (
            <button type="button" className="btn btn-primary btn-sm" onClick={writeMaster} disabled={!canEdit || writing} title={canEdit ? 'Overwrite the workbook with the website data' : 'Unlock to write'}>
              {writing ? 'Writing…' : 'Write website → workbook'}
            </button>
          )}
        </div>
      </div>

      {error && <p role="alert" className="text-negative" style={{ fontSize: 'var(--fs-sm)', margin: '6px 0' }}>{error}</p>}
      {diff && !diff.workbookExists && <p className="text-warning" style={{ fontSize: 'var(--fs-sm)' }}>No Reference_Data_Master.xlsx found at the configured location (see the Workbook & security tab). Use &ldquo;Save to Master Data&rdquo; to create it.</p>}

      {diff && diff.workbookExists && (
        <div className="data-table-wrap" style={{ marginTop: 8 }}>
          <table className="data-table data-table--compact" style={{ minWidth: 520 }}>
            <thead>
              <tr><th scope="col">Sheet</th><th scope="col" className="num">Website rows</th><th scope="col" className="num">Workbook rows</th><th scope="col">Status</th></tr>
            </thead>
            <tbody>
              {diff.tables.map((t) => (
                <tr key={t.table}>
                  <td className="cell-primary">{TABLE_LABEL[t.table] ?? t.table}</td>
                  <td className="num">{t.dbCount}</td>
                  <td className="num">{t.workbookCount}</td>
                  <td>
                    {t.inSync ? (
                      <Badge tone="positive">Identical</Badge>
                    ) : (
                      <span className="text-warning" style={{ fontSize: 'var(--fs-xs)' }}>
                        {t.onlyInDatabase.length > 0 && <div>Only on website: {t.onlyInDatabase.join(', ')}</div>}
                        {t.onlyInWorkbook.length > 0 && <div>Only in workbook: {t.onlyInWorkbook.join(', ')}</div>}
                        {t.changed.slice(0, 8).map((c, i) => (
                          <div key={`${c.id}-${c.field}-${i}`}>
                            <span className="mono">{c.id}</span> · {c.field}: website {fmt(c.database)} vs workbook {fmt(c.workbook)}
                          </div>
                        ))}
                        {t.changed.length > 8 && <div>…and {t.changed.length - 8} more field differences</div>}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {diff && !diff.inSync && (
        <p className="caption" style={{ marginTop: 10 }}>
          To make the workbook match the website, press <strong>Write website → workbook</strong>. To make the website match the workbook, <Link href="/user-setup?tab=upload">upload the workbook</Link>.
        </p>
      )}
    </section>
  );
}
