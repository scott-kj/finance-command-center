'use client';

import { Panel, Stat, StatStrip, KV, Badge } from '@/components/ui/primitives';
import { Sparkline } from '@/components/ui/Sparkline';
import { formatTHB, formatPct } from '@/components/ui/formatters';
import type { Projections } from '@/domain/engine';

const GPF_SOURCE_SHORT: Record<Projections['assumptions']['gpfReturnSource'], string> = {
  asset_growth_rate: 'Assets & Liabilities · growth rate',
  asset_interest_rate: 'Assets & Liabilities · interest rate',
  override: 'User Setup override',
  default: 'Engine default',
};

/** The data-driven estimate: a stat strip with the headline figures, then the GPF and DCA breakdowns. */
export function RetirementEstimate({ projections, retirementAssetName }: { projections: Projections; retirementAssetName: string | null }) {
  const { gpf, dca, assumptions: asm, horizonYears } = projections;
  const nominal = (gpf?.futureValue ?? 0) + (dca?.futureValue ?? 0);
  const real = nominal / Math.pow(1 + asm.inflation, horizonYears);
  const endYear = projections.params.startYear + horizonYears;
  const gpfTrend = gpf ? [asm.gpfBalance, ...gpf.yearlyBreakdown.map((r) => r.balance)] : [];
  const dcaTrend = dca ? [0, ...dca.yearlyBreakdown.map((r) => r.portfolioValue)] : [];

  return (
    <>
      <StatStrip columns={5} style={{ marginBottom: 'var(--sp-4)' }}>
        <Stat
          label="GPF balance today"
          value={formatTHB(asm.gpfBalance)}
          meta={gpf ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Sparkline values={gpfTrend} stroke="var(--cat-4)" ariaLabel={`GPF balance projected from ${formatTHB(asm.gpfBalance)} to ${formatTHB(gpf.futureValue)} over ${horizonYears} years`} />
              <span>→ {formatTHB(gpf.futureValue)}</span>
            </span>
          ) : 'No Retirement asset'}
        />
        <Stat label="GPF monthly" value={formatTHB(asm.gpfMonthly)} meta={`${formatPct(asm.gpfReturn, 2)} p.a. · ${GPF_SOURCE_SHORT[asm.gpfReturnSource]}`} />
        <Stat
          label="DCA monthly (non-GPF)"
          value={formatTHB(asm.dcaMonthly)}
          tone="info"
          meta={dca ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Sparkline values={dcaTrend} stroke="var(--cat-3)" ariaLabel={`DCA portfolio projected to ${formatTHB(dca.futureValue)} over ${horizonYears} years`} />
              <span>→ {formatTHB(dca.futureValue)}</span>
            </span>
          ) : 'No non-GPF DCA'}
        />
        <Stat label={`Projected in ${horizonYears} yrs`} value={formatTHB(nominal)} tone="info" meta={`Nominal · ${endYear} · GPF + DCA`} />
        <Stat label="In today's money" value={formatTHB(real)} meta={`Real · at ${formatPct(asm.inflation, 2)} inflation`} />
      </StatStrip>

      <div className="grid-2 fade-up">
        <Panel
          title="Retirement fund (GPF)"
          titleSub={<span lang="th">กบข.</span>}
          subtitle={retirementAssetName ? `Balance-sheet row: ${retirementAssetName}` : 'Balance compounds monthly at the fund rate'}
          actions={gpf ? <Badge tone={asm.gpfReturnSource === 'default' ? 'warning' : 'info'} mono title={GPF_SOURCE_SHORT[asm.gpfReturnSource]}>{formatPct(asm.gpfReturn, 2)} p.a.</Badge> : undefined}
          footer={asm.gpfReturnSource === 'default' ? 'The Retirement asset carries no growth or interest rate, so the engine default is used. Set an interest rate on the row in Assets & Liabilities to use the fund’s own rate.' : undefined}
        >
          {!gpf ? (
            <div className="caption">No Retirement asset recorded, so no GPF projection.</div>
          ) : (
            <>
              <KV k="Current balance" v={formatTHB(asm.gpfBalance)} />
              <KV k="Monthly contribution" v={formatTHB(asm.gpfMonthly)} />
              <KV k="Fund return p.a." v={formatPct(asm.gpfReturn, 2)} sub={` ${GPF_SOURCE_SHORT[asm.gpfReturnSource]}`} />
              <KV k="Total contributions (incl. opening)" v={formatTHB(gpf.totalContributions)} />
              <KV k="Projected returns" v={formatTHB(gpf.totalReturns)} tone="positive" />
              <KV k={`Projected value in ${horizonYears} years`} v={formatTHB(gpf.futureValue)} total />
            </>
          )}
        </Panel>

        <Panel
          title="DCA portfolio (non-GPF)"
          subtitle="Monthly DCA compounding at the assumed market return"
          actions={dca ? <Badge tone="info" mono>{formatPct(asm.assumedMarketReturn, 2)} p.a.</Badge> : undefined}
          footer="Return and inflation assumptions come from User Setup → Profile & Assumptions; the horizon is target retirement age minus current age."
        >
          {!dca ? (
            <div className="caption" style={{ marginBottom: 16 }}>No non-GPF DCA in the reference month, so no DCA projection.</div>
          ) : (
            <>
              <KV k="Monthly DCA" v={formatTHB(asm.dcaMonthly)} />
              <KV k="Total invested" v={formatTHB(dca.totalInvested)} />
              <KV k="Projected returns" v={formatTHB(dca.totalReturns)} tone="positive" />
              <KV k={`Projected value in ${horizonYears} years`} v={formatTHB(dca.futureValue)} tone="info" total />
            </>
          )}
          <div className="divider" />
          <div className="label" style={{ marginBottom: 6 }}>Assumptions used</div>
          <KV k="Market return (DCA)" v={formatPct(asm.assumedMarketReturn, 2)} />
          <KV k="Inflation" v={formatPct(asm.inflation, 2)} />
          <KV k="Horizon" v={`${horizonYears} years · to ${endYear}`} />
        </Panel>
      </div>
    </>
  );
}
