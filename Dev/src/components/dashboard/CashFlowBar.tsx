'use client';

import { Panel, Badge, KV, Stat, StatStrip } from '@/components/ui/primitives';
import { formatTHB, formatPct, formatTHBSigned } from '@/components/ui/formatters';
import { seriesColor } from '@/components/ui/chart-theme';
import type { MonthlyCashflow } from '@/domain/engine';
import { StackBar } from './StackBar';

/** Monthly inflow composition and where it goes — every figure from cashflow. */
export function CashFlowBar({ cashflow: cf }: { cashflow: MonthlyCashflow }) {
  const month = cf.referenceMonth ? new Date(`${cf.referenceMonth}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : null;
  const items = cf.incomeLines.map((line, i) => ({ ...line, color: seriesColor(i) }));

  // Waterfall shares of gross inflow: outflow, then DCA, then whatever is left. A deficit is shown as an empty surplus segment.
  const ofInflow = (v: number) => (cf.grossInflow > 0 ? Math.max(0, v) / cf.grossInflow : 0);
  const deficit = cf.liquidSurplus < 0;

  return (
    <Panel
      className="panel--fill"
      title="Monthly inflow composition"
      titleSub={<span lang="th">โครงสร้างรายรับ</span>}
      subtitle={<>{month ? `Schedule for ${month}` : 'No ledger month'} · {formatTHB(cf.grossInflow)}/month</>}
      actions={<Badge tone={cf.liquidSurplus >= 0 ? 'positive' : 'negative'} mono>{formatTHBSigned(cf.liquidSurplus)} surplus</Badge>}
    >
      {items.length === 0 ? (
        <div className="caption" style={{ padding: '12px 0' }}>No income rows in the ledger for this month.</div>
      ) : (
        <>
          <div className="meter meter--stack" role="img" aria-label={`Inflow composition: ${items.map((it) => `${it.category} ${formatPct(it.share, 0)}`).join(', ')}`} style={{ marginBottom: 14 }}>
            {items.map((it) => (
              <div key={it.category} style={{ width: `${it.share * 100}%`, background: it.color }} title={`${it.category}: ${formatTHB(it.amount)}`} />
            ))}
          </div>
          {items.map((it) => (
            <KV key={it.category} k={it.category} swatch={it.color} v={<>{formatTHB(it.amount)} <span className="dim">{formatPct(it.share, 0)}</span></>} />
          ))}
        </>
      )}

      {cf.grossInflow > 0 && (
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
          <div className="flex-between" style={{ marginBottom: 8 }}>
            <span className="label">Where it goes</span>
            <span className="caption-mono">inflow → outflow → DCA → surplus</span>
          </div>
          <StackBar
            height={6}
            segments={[
              { label: 'Living, insurance & mortgages', share: ofInflow(cf.grossOutflow), color: 'var(--negative)', value: formatTHB(cf.grossOutflow), sign: '−' },
              { label: 'Scheduled investing (DCA)', share: ofInflow(cf.dcaInvestments), color: 'var(--accent)', value: formatTHB(cf.dcaInvestments), sign: '−' },
              { label: deficit ? 'Deficit' : 'Liquid surplus', share: ofInflow(cf.liquidSurplus), color: 'var(--positive)', value: formatTHBSigned(cf.liquidSurplus) },
            ]}
            ariaLabel={`Of ${formatTHB(cf.grossInflow)} inflow, ${formatPct(ofInflow(cf.grossOutflow), 0)} goes to living, insurance and mortgages, ${formatPct(ofInflow(cf.dcaInvestments), 0)} to scheduled investing, leaving ${formatTHBSigned(cf.liquidSurplus)}.`}
          />
        </div>
      )}

      <StatStrip columns={3} flush style={{ marginTop: 'auto', paddingTop: 6 }}>
        <Stat size="sm" label="Outflow" value={`−${formatTHB(cf.grossOutflow)}`} tone="negative" meta="living · insurance · mortgages" />
        <Stat size="sm" label="DCA" value={`−${formatTHB(cf.dcaInvestments)}`} tone="info" meta="capital retained" />
        <Stat size="sm" label="Savings rate" value={formatPct(cf.savingsRate, 0)} meta="(surplus + DCA) ÷ inflow" />
      </StatStrip>
    </Panel>
  );
}
