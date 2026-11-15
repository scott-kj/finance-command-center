'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { Panel, Badge, Notice, Empty, type Tone, DataTable } from '@/components/ui/primitives';
import { formatTHB, formatTHBSigned, formatTHBOrDash } from '@/components/ui/formatters';
import { IconLock } from '@/components/ui/icons';
import { apiFetch } from '@/lib/api';

/* ───── Types mirrored from server/investment-reconcile.ts (client never imports server code) ───── */

interface ReconcileChange { assetId: string; assetName: string; symbol: string; before: number; after: number }
interface ReconcileResult { updated: ReconcileChange[]; unchanged: number; unlinkedHoldings: string[]; unlinkedAssets: string[]; ranAt: string }

interface InvestmentLinksPanelProps {
  /** False while the app is PIN-locked — the sync button is disabled */
  canEdit: boolean;
}

/** Tone for a Δ between the balance sheet and the portfolio: aligned → positive, small drift → warning, large → negative. */
function diffTone(diff: number | null): Tone {
  if (diff === null) return 'neutral';
  const abs = Math.abs(diff);
  if (abs <= 1) return 'positive';
  return abs > 10_000 ? 'negative' : 'warning';
}

const cellStyle = (tone: Tone): React.CSSProperties | undefined => (tone === 'neutral' || tone === 'default' ? undefined : { color: `var(--${tone})` });

/**
 * Shows how each Investment Portfolio holding is reflected on the balance sheet
 * (Assets & Liabilities) and fed by the monthly ledger (DCA), with a one-click
 * sync that pushes portfolio market values into the linked asset rows.
 */
export default function InvestmentLinksPanel({ canEdit }: InvestmentLinksPanelProps) {
  const { snapshot, isLoading, reload } = usePortfolio();
  const [isSyncing, setIsSyncing] = useState(false);
  const [locked, setLocked] = useState(false);
  const [result, setResult] = useState<{ kind: 'ok' | 'error'; text: string; changes?: ReconcileChange[] } | null>(null);

  const inv = snapshot?.investments ?? null;

  const syncAssets = async () => {
    setIsSyncing(true);
    setResult(null);
    setLocked(false);
    try {
      const r = await apiFetch<ReconcileResult | undefined>('/api/setup/investments/reconcile', { method: 'POST' }, { fallback: 'Sync failed' });
      if (!r.ok && r.locked) { setLocked(true); return; }
      if (r.ok && r.data) {
        const d = r.data;
        const parts = [r.message ?? `${d.updated.length} asset row(s) updated`, `${d.unchanged} already matched.`];
        if (d.unlinkedHoldings.length) parts.push(`No asset row for: ${d.unlinkedHoldings.join(', ')}.`);
        if (d.unlinkedAssets.length) parts.push(`Left untouched (no holding): ${d.unlinkedAssets.join(', ')}.`);
        setResult({ kind: 'ok', text: parts.join(' '), changes: d.updated });
        await reload();
      } else {
        setResult({ kind: 'error', text: r.ok ? `Sync failed (HTTP ${r.status})` : r.error });
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const title = 'Investment links — Portfolio ⇄ Assets & Liabilities ⇄ Ledger';
  const subtitle = 'Every fund or stock should appear once in the Investment Portfolio (source of truth for value), once as an Investment asset row (net worth) and, when you DCA, as an Investment row in the monthly ledger. Rows are matched by symbol.';

  if (isLoading && !inv) {
    return (
      <Panel title={title} subtitle={subtitle} style={{ marginBottom: 20 }}>
        <p className="caption" aria-busy="true" style={{ margin: 0 }}>Loading…</p>
      </Panel>
    );
  }

  if (!inv || inv.holdings.length === 0) {
    return (
      <Panel title={title} subtitle={subtitle} style={{ marginBottom: 20 }}>
        <Empty>No holdings in the Investment Portfolio yet. Add them under Edit records → Investment portfolio, or sync the broker summary.</Empty>
      </Panel>
    );
  }

  const { links, cash, reconciliation, assetsWithoutHolding, ledgerRowsWithoutHolding } = inv;
  const linkedAssetsValue = links.reduce((s, l) => s + (l.asset?.currentValue ?? 0), 0);
  const unlinkedCount = links.filter((l) => !l.asset).length;
  const totalDca = links.reduce((s, l) => s + l.monthlyDca, 0);
  const overallTone = diffTone(reconciliation.difference);

  const syncButton = (
    <button
      type="button"
      className="btn btn-primary btn-sm"
      onClick={syncAssets}
      disabled={!canEdit || isSyncing}
      aria-label="Sync Assets & Liabilities values from the Investment Portfolio"
      title={canEdit ? 'Write portfolio market values into the linked asset rows' : 'Unlock the app to sync'}
    >
      {isSyncing ? 'Syncing…' : 'Sync assets from portfolio'}
    </button>
  );

  return (
    <Panel title={title} subtitle={subtitle} actions={syncButton} style={{ marginBottom: 20 }}>
      <div className="stack-sm" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Summary strip */}
        <div className="stat-strip stat-strip--4" style={{ margin: 0 }}>
          <div>
            <div className="label">Σ Portfolio (funds + stocks)</div>
            <div className="stat-value stat-value--sm">{formatTHB(reconciliation.holdingsValue)}</div>
            <div className="stat-meta">{reconciliation.holdingCount} holding{reconciliation.holdingCount === 1 ? '' : 's'}</div>
          </div>
          <div>
            <div className="label">Σ Linked asset rows</div>
            <div className="stat-value stat-value--sm">{formatTHB(linkedAssetsValue)}</div>
            <div className="stat-meta">{reconciliation.linkedCount} of {reconciliation.holdingCount} linked{unlinkedCount > 0 ? ` · ${unlinkedCount} missing` : ''}</div>
          </div>
          <div>
            <div className="label">Difference (assets − portfolio)</div>
            <div className="stat-value stat-value--sm" data-tone={overallTone === 'neutral' ? undefined : overallTone} style={cellStyle(overallTone)}>{formatTHBSigned(reconciliation.difference)}</div>
            <div className="stat-meta">{Math.abs(reconciliation.difference) <= 1 ? 'Aligned' : 'Press Sync to align the balance sheet'}</div>
          </div>
          <div>
            <div className="label">Monthly DCA (ledger)</div>
            <div className="stat-value stat-value--sm">{formatTHB(totalDca)}</div>
            <div className="stat-meta">{links.filter((l) => l.ledgerRows.length > 0).length} holding{links.filter((l) => l.ledgerRows.length > 0).length === 1 ? '' : 's'} funded by the ledger</div>
          </div>
        </div>

        {locked && (
          <Notice tone="warning" role="alert" icon={<IconLock size={14} />} actions={<Link href="/user-setup" className="btn btn-primary btn-sm">Unlock</Link>}>
            The app is locked — reload and enter your PIN to sync assets.
          </Notice>
        )}
        {result && (
          <Notice tone={result.kind === 'ok' ? 'positive' : 'negative'} role={result.kind === 'ok' ? 'status' : 'alert'} compact>
            {result.text}
            {result.changes && result.changes.length > 0 && (
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {result.changes.map((c) => (
                  <li key={c.assetId}>
                    <span className="mono">{c.symbol}</span> · {c.assetName}: {formatTHB(c.before)} → {formatTHB(c.after)}
                  </li>
                ))}
              </ul>
            )}
          </Notice>
        )}

        {/* Per-holding links */}
        <DataTable>
          <caption className="sr-only">Investment holdings and their balance-sheet and ledger counterparts</caption>
          <thead>
            <tr>
              <th scope="col">Holding</th>
              <th scope="col" className="num">Portfolio value</th>
              <th scope="col">Asset row</th>
              <th scope="col" className="num">Δ value</th>
              <th scope="col" className="num">Monthly DCA</th>
            </tr>
          </thead>
          <tbody>
            {links.map((l) => {
              const tone = diffTone(l.valueDifference);
              return (
                <tr key={l.holding.id}>
                  <td>
                    <span className="mono text-primary">{l.holding.symbol}</span>
                    <span className="cell-sub" style={{ display: 'block' }}>
                      {l.holding.section}
                      {l.holding.industry ? ` · ${l.holding.industry}` : ''}
                      {l.holding.name ? ` · ${l.holding.name}` : ''}
                    </span>
                  </td>
                  <td className="num">{formatTHB(l.holding.marketValueThb)}</td>
                  <td>
                    {l.asset ? (
                      <>
                        {l.asset.name}
                        <span className="cell-sub" style={{ display: 'block' }}>{formatTHB(l.asset.currentValue)}</span>
                      </>
                    ) : (
                      <Badge tone="negative" dot>No asset row</Badge>
                    )}
                  </td>
                  <td className="num" style={cellStyle(tone)}>
                    {l.valueDifference === null ? '—' : formatTHBSigned(l.valueDifference)}
                  </td>
                  <td className="num" title={l.ledgerRows.length ? l.ledgerRows.map((t) => t.description).join('; ') : undefined}>
                    {l.ledgerRows.length ? formatTHB(l.monthlyDca) : '—'}
                  </td>
                </tr>
              );
            })}
            {(cash.holdingsCash > 0 || cash.asset) && (() => {
              const tone = diffTone(cash.valueDifference);
              return (
                <tr>
                  <td>
                    <span className="mono text-primary">Brokerage cash</span>
                    <span className="cell-sub" style={{ display: 'block' }}>Cash wallets in the portfolio</span>
                  </td>
                  <td className="num">{formatTHB(cash.holdingsCash)}</td>
                  <td>
                    {cash.asset ? (
                      <>
                        {cash.asset.name}
                        <span className="cell-sub" style={{ display: 'block' }}>{formatTHB(cash.asset.currentValue)}</span>
                      </>
                    ) : (
                      <Badge tone="warning" dot>No cash asset row</Badge>
                    )}
                  </td>
                  <td className="num" style={cellStyle(tone)}>{cash.valueDifference === null ? '—' : formatTHBSigned(cash.valueDifference)}</td>
                  <td className="num">—</td>
                </tr>
              );
            })()}
          </tbody>
          <tfoot>
            <tr>
              <td>{unlinkedCount > 0 ? `Total · ${unlinkedCount} holding${unlinkedCount === 1 ? '' : 's'} missing from net worth` : 'Total'}</td>
              <td className="num">{formatTHB(reconciliation.holdingsValue + cash.holdingsCash)}</td>
              <td>{formatTHBOrDash(linkedAssetsValue + (cash.asset?.currentValue ?? 0))}</td>
              <td className="num" style={cellStyle(overallTone)}>{formatTHBSigned(reconciliation.difference + (cash.valueDifference ?? 0))}</td>
              <td className="num">{totalDca > 0 ? formatTHB(totalDca) : '—'}</td>
            </tr>
          </tfoot>
        </DataTable>

        {/* Orphans */}
        {(assetsWithoutHolding.length > 0 || ledgerRowsWithoutHolding.length > 0) && (
          <div className="grid-2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            {assetsWithoutHolding.length > 0 && (
              <section aria-labelledby="inv-orphan-assets">
                <h4 id="inv-orphan-assets" className="label" style={{ marginBottom: 6 }}>
                  Asset rows without a holding <Badge tone="neutral">{assetsWithoutHolding.length}</Badge>
                </h4>
                <p className="caption" style={{ margin: '0 0 6px' }}>Investment-category rows whose value is maintained by hand. Add the symbol to the row name to link it.</p>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                  {assetsWithoutHolding.map((a) => (
                    <li key={a.id} className="kv-row">
                      <span className="kv-key">{a.name}</span>
                      <span className="kv-val">{formatTHB(a.currentValue)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {ledgerRowsWithoutHolding.length > 0 && (
              <section aria-labelledby="inv-orphan-ledger">
                <h4 id="inv-orphan-ledger" className="label" style={{ marginBottom: 6 }}>
                  Ledger DCA rows without a holding <Badge tone="neutral">{ledgerRowsWithoutHolding.length}</Badge>
                </h4>
                <p className="caption" style={{ margin: '0 0 6px' }}>Investment rows in the monthly ledger that name no portfolio symbol, so the DCA cannot be attributed.</p>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                  {ledgerRowsWithoutHolding.map((t) => (
                    <li key={t.id} className="kv-row">
                      <span className="kv-key">{t.description}</span>
                      <span className="kv-val">{formatTHB(Math.abs(t.amount))}/mo</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
