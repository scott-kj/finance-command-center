'use client';

import { Sparkline } from '@/components/ui/Sparkline';
import { Panel, Badge, KV, Meter, type Tone } from '@/components/ui/primitives';
import { formatTHB, formatTHBSigned, formatPct, formatMultiple } from '@/components/ui/formatters';
import type { UnitMetrics } from '@/domain/engine';
import { dscrBand, signTone } from '@/components/ui/tone';

/** Months of collection history drawn in the card sparkline. */
const TREND_MONTHS = 12;

type FeeStatus = UnitMetrics['collections']['latestStatus'];

function propertyStatusTone(status: UnitMetrics['property']['status']): Tone {
  return status === 'Rented' ? 'positive' : status === 'Vacant' ? 'negative' : 'info';
}
function feeStatusTone(status: FeeStatus): Tone {
  switch (status) {
    case 'Paid': return 'positive';
    case 'Partial': return 'warning';
    case 'Pending': return 'info';
    case 'Vacant': return 'negative';
    default: return 'neutral';
  }
}
function dscrTone(d: number | null): Tone | undefined {
  return d === null ? undefined : dscrBand(d).tone;
}

/** "YYYY-MM" → months since year 0, so gaps between periods can be counted. */
const periodKey = (period: string) => {
  const [y, m] = period.split('-').map(Number);
  return y * 12 + (m - 1);
};

/**
 * Collected amount per calendar month for the last `TREND_MONTHS` months ending at the latest record.
 * Months without a record are null so the sparkline breaks rather than interpolating.
 */
function collectionTrend(records: UnitMetrics['collections']['records']): Array<number | null> {
  if (records.length === 0) return [];
  const byKey = new Map<number, number>();
  for (const r of records) byKey.set(periodKey(r.period), (byKey.get(periodKey(r.period)) ?? 0) + r.amount);
  const end = Math.max(...byKey.keys());
  return Array.from({ length: TREND_MONTHS }, (_, i) => byKey.get(end - (TREND_MONTHS - 1) + i) ?? null);
}

/** Compact unit card for the Command Center — same header/KV/spec structure as the Real-estate page's UnitCard. */
export function PropertyCard({ unit: u }: { unit: UnitMetrics }) {
  const p = u.property;
  const c = u.collections;
  const equityPct = (u.equityPercent ?? 0) * 100;
  const trend = collectionTrend(c.records);
  const trendPoints = trend.filter((v): v is number => v !== null).length;
  const cfTone: Tone = signTone(u.netCashFlow);
  const dscr = dscrTone(u.dscr);

  return (
    <Panel className="panel--fill" tight>
      <div className="entity-head" style={{ marginBottom: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div className="entity-name">{p.name}</div>
          <div className="entity-id">UNIT {p.unitNumber}{p.roomNumber ? ` · ROOM ${p.roomNumber}` : ''}</div>
        </div>
        <Badge tone={propertyStatusTone(p.status)} dot>{p.status}</Badge>
      </div>

      <KV k="Market value" v={formatTHB(p.marketValue)} />
      <KV k="Loan" v={formatTHB(p.outstandingLoan)} tone="negative" />
      <KV k="Equity" v={<>{formatTHB(u.equity)} <span className="dim">{formatPct(u.equityPercent, 0)}</span></>} />
      <KV k="Net cash flow" v={`${formatTHBSigned(u.netCashFlow)}/mo`} tone={cfTone} />

      <div className="spec-grid" style={{ marginTop: 12 }}>
        <div className="spec" data-tone={dscr}><div className="k">DSCR</div><div className="v">{formatMultiple(u.dscr)}</div><div className="s">NOI ÷ debt</div></div>
        <div className="spec"><div className="k">Cap rate</div><div className="v">{formatPct(u.capRate)}</div><div className="s">NOI ÷ value</div></div>
        <div className="spec"><div className="k">LTV</div><div className="v">{formatPct(u.ltv, 0)}</div><div className="s">loan ÷ value</div></div>
        <div className="spec"><div className="k">Rent</div><div className="v">{formatTHB(p.monthlyRent)}</div><div className="s">contract / mo</div></div>
      </div>

      <div style={{ marginTop: 'auto', paddingTop: 12 }}>
        <div className="flex-between" style={{ marginBottom: 6 }}>
          <span className="label">Collections · {TREND_MONTHS} mo</span>
          {c.latestStatus ? (
            <Badge tone={feeStatusTone(c.latestStatus)} dot>{c.latestStatus}{c.latestPeriod ? ` · ${c.latestPeriod}` : ''}</Badge>
          ) : (
            <Badge tone="neutral">No history</Badge>
          )}
        </div>
        <div className="flex items-center gap-3" style={{ flexWrap: 'wrap' }}>
          <Sparkline
            values={trend}
            baseline={p.monthlyRent}
            width={120}
            height={32}
            stroke="var(--cat-1)"
            ariaLabel={trendPoints >= 2 ? `Collections over the last ${TREND_MONTHS} months for ${p.name}, ${trendPoints} months recorded, against contract rent ${formatTHB(p.monthlyRent)}.` : `Not enough collection history for ${p.name}.`}
          />
          <div className="caption" style={{ flex: 1, minWidth: 140 }}>
            {c.latestStatus
              ? <>Latest {formatTHB(c.latestAmount ?? 0)}{c.latestVsContract !== null && Math.abs(c.latestVsContract) > 0 ? <> · <span style={{ color: c.latestVsContract < 0 ? 'var(--negative)' : 'var(--positive)' }}>{formatTHBSigned(c.latestVsContract)}</span> vs contract</> : ''} · {formatTHB(c.trailing12Collected)} last 12 mo</>
              : 'No collection history'}
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <Meter percent={equityPct} label={`Equity ${formatPct(u.equityPercent, 0)}`} tone="info" />
        </div>
      </div>
    </Panel>
  );
}
