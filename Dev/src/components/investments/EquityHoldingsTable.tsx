'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Panel, Badge, Empty, DataTable } from '@/components/ui/primitives';
import { formatTHB, formatTHBSigned, formatPct, formatDateSafeOrNull, oneLine } from '@/components/ui/formatters';
import type { HoldingLink } from '@/domain/engine';
import { signTone } from '@/components/ui/tone';

type SortKey = 'symbol' | 'units' | 'price' | 'cost' | 'value' | 'pl' | 'dca' | 'weight';
type SortDir = 'asc' | 'desc';

const DEFAULT_DIR: Record<SortKey, SortDir> = { symbol: 'asc', units: 'desc', price: 'desc', cost: 'desc', value: 'desc', pl: 'desc', dca: 'desc', weight: 'desc' };

function sortValue(l: HoldingLink, key: SortKey): number | string {
  const h = l.holding;
  switch (key) {
    case 'symbol': return h.symbol.toLowerCase();
    case 'units': return h.units;
    case 'price': return h.priceCcy * (h.exchangeRateThb > 0 ? h.exchangeRateThb : 1);
    case 'cost': return h.costAmountThb;
    case 'value': return h.marketValueThb;
    case 'pl': return h.unrealizedPlPct;
    case 'dca': return l.monthlyDca;
    case 'weight': return h.marketValueThb;
  }
}

const fmtNum = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const fmtUnits = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 4 });

/** Signed P/L bar: magnitude is |pct| scaled to the largest |pct| in the table, drawn from a centre line. */
function PlBar({ pct, max }: { pct: number; max: number }) {
  const share = max > 0 ? Math.min(1, Math.abs(pct) / max) : 0;
  const tone = signTone(pct, 'neutral');
  const half = 50 * share;
  return (
    <div className="meter" aria-hidden="true" style={{ position: 'relative', width: 72, marginTop: 4, marginLeft: 'auto' }}>
      <div style={{ position: 'absolute', left: '50%', top: -1, bottom: -1, width: 1, background: 'var(--border-strong)' }} />
      <div
        className="meter-fill"
        data-tone={tone}
        style={{ position: 'absolute', top: 0, bottom: 0, width: `${half}%`, left: pct < 0 ? `${50 - half}%` : '50%', background: tone === 'neutral' ? 'var(--fill-3)' : 'var(--tone)' }}
      />
    </div>
  );
}

function SortHeader({ k, active, dir, onSort, children, num }: { k: SortKey; active: boolean; dir: SortDir; onSort: (k: SortKey) => void; children: ReactNode; num?: boolean }) {
  return (
    <th scope="col" className={num ? 'num sortable' : 'sortable'} aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="th-sort-btn" onClick={() => onSort(k)} style={num ? { justifyContent: 'flex-end' } : undefined}>
        {children}
        <span className="sort-indicator" aria-hidden="true">{active ? (dir === 'asc' ? '▲' : '▼') : '▲▼'}</span>
      </button>
    </th>
  );
}

/**
 * Investment Portfolio funds and stocks (cash wallets excluded), joined with the balance-sheet
 * asset row and the monthly DCA rows that feed each holding. Sortable by any column.
 */
export function EquityHoldingsTable({ links, investedValue }: { links: HoldingLink[]; investedValue: number }) {
  const [sortKey, setSortKey] = useState<SortKey>('value');
  const [dir, setDir] = useState<SortDir>('desc');

  const onSort = (k: SortKey) => {
    if (k === sortKey) setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(k); setDir(DEFAULT_DIR[k]); }
  };

  const rows = useMemo(() => {
    const sign = dir === 'asc' ? 1 : -1;
    return [...links].sort((a, b) => {
      const va = sortValue(a, sortKey);
      const vb = sortValue(b, sortKey);
      if (typeof va === 'string' && typeof vb === 'string') return va.localeCompare(vb) * sign;
      return (Number(va) - Number(vb)) * sign;
    });
  }, [links, sortKey, dir]);

  const maxAbsPl = useMemo(() => links.reduce((m, l) => Math.max(m, Math.abs(l.holding.unrealizedPlPct)), 0), [links]);
  const unlinked = links.filter((l) => !l.asset).length;
  const linkedCount = links.length - unlinked;

  return (
    <Panel
      title={`Equity holdings (${links.length})`}
      subtitle="Investment Portfolio funds and stocks · prices and FX as entered in User Setup"
      actions={links.length > 0 ? (
        <Badge tone={unlinked > 0 ? 'warning' : 'neutral'} mono title="Holdings matched to an Assets & Liabilities row">
          {linkedCount}/{links.length} linked
        </Badge>
      ) : undefined}
      footer={links.length > 0 ? 'Cost and market value are units × price × FX rate; P/L is market value − cost. "DCA/mo" is the sum of ledger Investment rows that mention the symbol. Click a column to sort.' : undefined}
      flush
    >
      {links.length === 0 ? (
        <Empty>No funds or stocks yet. Add them in User Setup → Edit records → Investment portfolio.</Empty>
      ) : (
        <DataTable style={{ maxHeight: 640, border: 'none', borderTop: '1px solid var(--border)', borderRadius: 0, marginTop: 14 }} tableStyle={{ minWidth: 1100 }}>
          <caption className="visually-hidden">Equity holdings sorted by {sortKey}, {dir}</caption>
          <thead>
            <tr>
              <SortHeader k="symbol" active={sortKey === 'symbol'} dir={dir} onSort={onSort}>Symbol</SortHeader>
              <SortHeader k="units" active={sortKey === 'units'} dir={dir} onSort={onSort} num>Units</SortHeader>
              <SortHeader k="price" active={sortKey === 'price'} dir={dir} onSort={onSort} num>Avg cost → Price</SortHeader>
              <SortHeader k="cost" active={sortKey === 'cost'} dir={dir} onSort={onSort} num>Cost (฿)</SortHeader>
              <SortHeader k="value" active={sortKey === 'value'} dir={dir} onSort={onSort} num>Market value (฿)</SortHeader>
              <SortHeader k="weight" active={sortKey === 'weight'} dir={dir} onSort={onSort} num>Weight</SortHeader>
              <SortHeader k="pl" active={sortKey === 'pl'} dir={dir} onSort={onSort} num>Unrealised P/L</SortHeader>
              <SortHeader k="dca" active={sortKey === 'dca'} dir={dir} onSort={onSort} num>DCA/mo</SortHeader>
              <th scope="col">Linked asset</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => {
              const h = l.holding;
              const tone = signTone(h.unrealizedPlThb, 'neutral');
              const asOf = formatDateSafeOrNull(h.asOf);
              const weight = investedValue > 0 ? h.marketValueThb / investedValue : null;
              return (
                <tr key={h.id}>
                  <td style={{ minWidth: 240 }} title={[h.name ? oneLine(h.name) : null, asOf ? `as of ${asOf}` : null].filter(Boolean).join(' · ') || undefined}>
                    <div className="cell-primary" style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
                      <span className="mono">{h.symbol}</span>
                      <Badge tone={h.section === 'Stock' ? 'info' : 'neutral'} outline>{h.section}</Badge>
                    </div>
                    <span className="cell-sub" style={{ whiteSpace: 'nowrap' }}>{h.industry || 'No industry'}{h.accountNo ? ` · ${h.accountNo}` : ''}</span>
                  </td>
                  <td className="num cell-secondary">{fmtUnits(h.units)}</td>
                  <td className="num cell-secondary">
                    <div>avg {fmtNum(h.avgCostCcy)} → {fmtNum(h.priceCcy)} {h.currency}</div>
                    {h.currency !== 'THB' && <span className="cell-sub">FX ฿{h.exchangeRateThb}</span>}
                  </td>
                  <td className="num cell-secondary">{formatTHB(h.costAmountThb)}</td>
                  <td className="num" style={{ fontWeight: 500 }}>{formatTHB(h.marketValueThb)}</td>
                  <td className="num cell-secondary">{formatPct(weight)}</td>
                  <td className="num">
                    <div className="cell-signed" data-tone={tone}>{formatTHBSigned(h.unrealizedPlThb)}</div>
                    <span className="cell-sub cell-signed" data-tone={tone}>{h.unrealizedPlPct > 0 ? '+' : ''}{formatPct(h.unrealizedPlPct)}</span>
                    <PlBar pct={h.unrealizedPlPct} max={maxAbsPl} />
                  </td>
                  <td className="num cell-secondary">{l.monthlyDca > 0 ? <span style={{ color: 'var(--accent)' }}>{formatTHB(l.monthlyDca)}</span> : '—'}</td>
                  <td style={{ minWidth: 220, maxWidth: 260 }}>
                    {l.asset ? (
                      <>
                        <div className="cell-secondary" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={l.asset.name}>{l.asset.name}</div>
                        {l.valueDifference !== null && Math.abs(l.valueDifference) >= 1 && (
                          <span className="cell-sub" style={{ whiteSpace: 'nowrap' }}>Δ {formatTHBSigned(l.valueDifference)} vs balance sheet</span>
                        )}
                      </>
                    ) : (
                      <Badge tone="warning" outline title="No Assets & Liabilities row represents this holding">Not on balance sheet</Badge>
                    )}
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
