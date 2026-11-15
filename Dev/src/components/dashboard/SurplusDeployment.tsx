'use client';

import { Panel, Badge, MeterRow } from '@/components/ui/primitives';
import { formatTHB, formatPct } from '@/components/ui/formatters';
import type { PortfolioSnapshot } from '@/domain/snapshot';
import type { AllocationRecommendation } from '@/domain/quant-allocator';

const MODE_LABEL: Record<AllocationRecommendation['actionType'], string> = {
  EMERGENCY_RESERVE_BUILD: 'Reserve build',
  DELEVERAGE_PRIORITY: 'Deleverage',
  TAX_SHIELD_MAXIMIZATION: 'Tax shield',
  BALANCED_GROWTH: 'Balanced growth',
};

/** Rule-based split of the monthly liquid surplus, drawn as share bars. All figures come from the recommendation. */
export function SurplusDeployment({ snapshot, recommendation }: { snapshot: PortfolioSnapshot; recommendation: AllocationRecommendation | null }) {
  const rows = recommendation
    ? [
        { name: 'Liquid market DCA', color: 'var(--cat-1)', slice: recommendation.allocations.liquidMarketDCA, note: `exp. ${formatPct(recommendation.allocations.liquidMarketDCA.expectedAnnualReturn)} p.a.` },
        { name: 'Extra mortgage principal', color: 'var(--cat-6)', slice: recommendation.allocations.mortgageExtraPrepayment, note: `guaranteed ${formatPct(recommendation.allocations.mortgageExtraPrepayment.guaranteedReturn)} p.a.` },
        { name: 'Tax-deductible top-up', color: 'var(--cat-4)', slice: recommendation.allocations.gpfOrTaxShieldTopUp, note: `rebate ${formatTHB(recommendation.allocations.gpfOrTaxShieldTopUp.immediateTaxRebate)}` },
        { name: 'Cash reserve', color: 'var(--cat-2)', slice: recommendation.allocations.cashReserveTopUp, note: 'liquidity buffer' },
      ].filter((row) => row.slice.amount > 0)
    : [];

  return (
    <Panel
      className="panel--fill"
      title="Suggested surplus deployment"
      titleSub={<span lang="th">การจัดสรรเงินเหลือ</span>}
      subtitle={
        recommendation
          ? `${formatTHB(snapshot.cashflow.liquidSurplus)}/mo split by rule · est. ${formatTHB(recommendation.projectedAnnualNetBenefit)} net benefit p.a.`
          : 'Needs a positive monthly surplus and at least one asset or property.'
      }
      actions={recommendation ? <Badge tone="info" dot>{MODE_LABEL[recommendation.actionType]}</Badge> : undefined}
      footer={
        recommendation ? (
          <>Rule-based suggestion using your assumed market return ({formatPct(snapshot.profile.assumedMarketReturn, 0)}) and estimated marginal tax rate ({formatPct(snapshot.tax.marginalRate, 0)}). Not financial advice.</>
        ) : undefined
      }
    >
      {recommendation ? (
        <>
          {rows.map((row) => (
            <MeterRow
              key={row.name}
              swatch
              color={row.color}
              label={<>{row.name} <span className="caption">· {row.note}</span></>}
              value={<>{formatTHB(row.slice.amount)} <span className="text-tertiary" style={{ fontWeight: 400 }}>{Math.round(row.slice.percentage)}%</span></>}
              percent={row.slice.percentage}
            />
          ))}
          <p className="body-secondary" style={{ marginTop: 14, fontSize: 'var(--fs-xs)' }}>{recommendation.summaryDescription}</p>
        </>
      ) : (
        <div className="caption">No recommendation available.</div>
      )}
    </Panel>
  );
}
