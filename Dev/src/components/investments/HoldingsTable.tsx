'use client';

import { useMemo, useState } from 'react';
import { Panel, Badge, Empty, DataTable } from '@/components/ui/primitives';
import { formatTHB, formatTHBSigned, formatPct, formatDateSafe } from '@/components/ui/formatters';
import { categoryColor } from '@/components/ui/chart-theme';
import { signTone } from '@/components/ui/tone';
import type { CanonicalAssetCategory, NormalizedAsset } from '@/domain/normalize';
import type { InvestmentIntegrity } from '@/domain/engine';

/** Displayed difference only: currentValue − purchaseValue ("vs cost"). */
function vsCost(a: NormalizedAsset): string {
  if (!a.purchaseValue || a.purchaseValue === a.currentValue) return '—';
  return formatTHBSigned(a.currentValue - a.purchaseValue);
}

function growthSourceHint(a: NormalizedAsset): string | null {
  switch (a.growthSource) {
    case 'interest_rate': return 'from interest rate';
    case 'growth_rate': return 'growth rate';
    default: return null;
  }
}

/**
 * Assets & Liabilities holdings (real estate and liabilities excluded). "Growth p.a." is the
 * asset's effective rate (growth rate, else interest rate); rows that the Investment Portfolio
 * explains also show that holding's unrealised P/L.
 */
export function HoldingsTable({ holdings, investments }: { holdings: NormalizedAsset[]; investments: InvestmentIntegrity }) {
  const [category, setCategory] = useState<CanonicalAssetCategory | 'All'>('All');
  const categories = useMemo(() => {
    const counts = new Map<CanonicalAssetCategory, number>();
    for (const h of holdings) counts.set(h.category, (counts.get(h.category) ?? 0) + 1);
    return Array.from(counts.entries());
  }, [holdings]);
  const visible = useMemo(() => (category === 'All' ? holdings : holdings.filter((h) => h.category === category)), [holdings, category]);
  const visibleValue = visible.reduce((s, h) => s + h.currentValue, 0);
  const linkByAssetId = useMemo(() => {
    const m = new Map<string, InvestmentIntegrity['links'][number]>();
    for (const link of investments.links) if (link.asset) m.set(link.asset.id, link);
    return m;
  }, [investments.links]);

  const totals = investments.totals;
  const hasPortfolio = investments.holdings.length > 0;

  return (
    <Panel
      title={`All holdings (${visible.length}${category === 'All' ? '' : ` of ${holdings.length}`})`}
      subtitle={<>Assets &amp; Liabilities rows excluding real estate and liabilities · showing {formatTHB(visibleValue)}</>}
      actions={hasPortfolio ? (
        <Badge tone={signTone(totals.unrealizedPlPct)} mono title="Unrealised P/L of the Investment Portfolio (funds + stocks) vs cost">
          Portfolio P/L {formatTHBSigned(totals.unrealizedPlThb)} · {totals.unrealizedPlPct >= 0 ? '+' : ''}{formatPct(totals.unrealizedPlPct)}
        </Badge>
      ) : undefined}
      footer={hasPortfolio ? (
        <span>
          &ldquo;Linked&rdquo; rows are explained by an Investment Portfolio holding: cost {formatTHB(totals.costThb)} → market {formatTHB(totals.funds + totals.stocks)} · {investments.reconciliation.linkedCount} of {investments.reconciliation.holdingCount} holdings linked. Manage funds and stocks in section 02.
        </span>
      ) : 'Value and growth p.a. come from Assets & Liabilities; “vs cost” is current value minus purchase value.'}
      flush
    >
      {holdings.length > 0 && (
        <div className="chart-filters" role="group" aria-label="Filter holdings by category" style={{ padding: '12px 16px 14px' }}>
          <button type="button" className="btn btn-sm btn-ghost" aria-pressed={category === 'All'} onClick={() => setCategory('All')}>
            All <span className="tab-count">{holdings.length}</span>
          </button>
          {categories.map(([cat, count]) => (
            <button key={cat} type="button" className="btn btn-sm btn-ghost" aria-pressed={category === cat} onClick={() => setCategory(cat)}>
              <span className="swatch" style={{ background: categoryColor(cat) }} aria-hidden="true" /> {cat} <span className="tab-count">{count}</span>
            </button>
          ))}
        </div>
      )}
      {holdings.length === 0 ? (
        <Empty>No holdings yet.</Empty>
      ) : visible.length === 0 ? (
        <Empty>No {category} holdings.</Empty>
      ) : (
        <DataTable style={{ maxHeight: 460, border: 'none', borderTop: '1px solid var(--border)', borderRadius: 0 }} tableStyle={{ minWidth: 860 }}>
          <thead>
            <tr>
              <th scope="col">Holding</th>
              <th scope="col">Category</th>
              <th scope="col" className="num">Value</th>
              <th scope="col" className="num">vs cost</th>
              <th scope="col" className="num">Growth p.a.</th>
              <th scope="col" className="num">Portfolio P/L</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((h) => {
              const link = linkByAssetId.get(h.id) ?? null;
              const hint = growthSourceHint(h);
              return (
                <tr key={h.id}>
                  <td>
                    <div className="cell-primary" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', whiteSpace: 'normal', minWidth: 220 }}>
                      <span>{h.name}</span>
                      {link && <Badge tone="info" outline title={`Linked to Investment Portfolio holding ${link.holding.symbol}`}>Linked</Badge>}
                    </div>
                    <span className="cell-sub">Updated {formatDateSafe(h.lastUpdated)}{h.notes ? ` · ${h.notes}` : ''}</span>
                  </td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} className="cell-secondary">
                      <span className="swatch" style={{ background: categoryColor(h.category) }} aria-hidden="true" />
                      {h.category}
                    </span>
                  </td>
                  <td className="num" style={{ fontWeight: 500 }}>{formatTHB(h.currentValue)}</td>
                  <td className="num cell-secondary">{vsCost(h)}</td>
                  <td className="num cell-secondary">
                    {h.growthSource === 'none' || h.effectiveGrowthRate <= 0 ? '—' : (
                      <>
                        <div>{formatPct(h.effectiveGrowthRate, 2)}</div>
                        {hint && <span className="cell-sub">{hint}</span>}
                      </>
                    )}
                  </td>
                  <td className="num cell-secondary">
                    {link ? (
                      <>
                        <div className="cell-signed" data-tone={signTone(link.holding.unrealizedPlPct)}>
                          {link.holding.unrealizedPlPct > 0 ? '+' : ''}{formatPct(link.holding.unrealizedPlPct)}
                        </div>
                        <span className="cell-sub">{formatTHBSigned(link.holding.unrealizedPlThb)} · {link.holding.symbol}</span>
                      </>
                    ) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      )}
    </Panel>
  );
}
