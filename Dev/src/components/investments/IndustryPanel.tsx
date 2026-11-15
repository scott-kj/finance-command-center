'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { Panel, Empty, Notice, Badge } from '@/components/ui/primitives';
import { formatTHB, formatPct } from '@/components/ui/formatters';
import { seriesColor, cssVar } from '@/components/ui/chart-theme';
import { UNCLASSIFIED_INDUSTRY, type InvestmentIntegrity } from '@/domain/engine';
import { AllocationPie, type PieSlice } from './AllocationPie';

/** A single industry above this share of invested holdings is flagged as concentrated. */
const CONCENTRATION_WARN_WEIGHT = 0.4;

/** Investment Portfolio exposure by industry (funds + stocks, cash excluded). */
export function IndustryPanel({ investments }: { investments: InvestmentIntegrity }) {
  const { byIndustry, industryConcentration, unclassifiedWeight } = investments;

  const slices = useMemo<PieSlice[]>(() => {
    let i = 0;
    return byIndustry.map((s) => ({
      label: s.industry,
      value: s.value,
      color: s.industry === UNCLASSIFIED_INDUSTRY ? cssVar('--text-muted') : seriesColor(i++),
    }));
  }, [byIndustry]);

  const investedValue = byIndustry.reduce((s, x) => s + x.value, 0);
  const concentrated = industryConcentration.industry !== null && industryConcentration.industry !== UNCLASSIFIED_INDUSTRY && industryConcentration.weight > CONCENTRATION_WARN_WEIGHT;

  return (
    <Panel
      title="Sector exposure"
      subtitle={<>Investment Portfolio funds and stocks ({formatTHB(investedValue)}) · does the portfolio lean on one sector?</>}
      actions={byIndustry.length > 0 ? (
        <Badge tone={concentrated ? 'warning' : 'neutral'} mono title="Herfindahl–Hirschman index over industries (1 = a single industry)">
          HHI {industryConcentration.hhi.toFixed(2)}
        </Badge>
      ) : undefined}
      footer={byIndustry.length > 0 ? (
        <span>
          Top industry: <strong>{industryConcentration.industry ?? '—'}</strong> at <strong className="mono">{formatPct(industryConcentration.weight)}</strong> of invested holdings · HHI <span className="mono">{industryConcentration.hhi.toFixed(2)}</span>
          {concentrated ? ` (above ${formatPct(CONCENTRATION_WARN_WEIGHT, 0)} — consider diversifying)` : ''}.
        </span>
      ) : undefined}
    >
      {byIndustry.length === 0 ? (
        <Empty>No Investment Portfolio holdings yet. Add funds or stocks in User Setup → Edit records → Investment portfolio.</Empty>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 28, alignItems: 'center', flexWrap: 'wrap' }}>
            <AllocationPie
              slices={slices}
              title="holdings by industry"
              size={180}
              center={
                <>
                  <div className="num-md">{byIndustry.length}</div>
                  <div className="label" style={{ marginTop: 2 }}>Industries</div>
                </>
              }
            />
            <div style={{ flex: 1, minWidth: 220 }}>
              <table className="data-table data-table--auto data-table--compact" style={{ background: 'transparent' }}>
                <caption className="visually-hidden">Holdings by industry</caption>
                <thead>
                  <tr>
                    <th scope="col" style={{ position: 'static', background: 'transparent', paddingLeft: 0 }}>Industry</th>
                    <th scope="col" className="num" style={{ position: 'static', background: 'transparent' }}>Weight</th>
                    <th scope="col" className="num" style={{ position: 'static', background: 'transparent', paddingRight: 0 }}>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {byIndustry.map((s, i) => (
                    <tr key={s.industry}>
                      <td style={{ paddingLeft: 0 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span className="swatch" style={{ background: slices[i]?.color }} aria-hidden="true" />
                          <span className={s.industry === UNCLASSIFIED_INDUSTRY ? 'cell-muted' : 'cell-secondary'} title={s.symbols.join(', ')}>
                            {s.industry} <span className="cell-muted">({s.count})</span>
                          </span>
                        </span>
                      </td>
                      <td className="num cell-primary">{formatPct(s.weight)}</td>
                      <td className="num cell-muted" style={{ paddingRight: 0 }}>{formatTHB(s.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {unclassifiedWeight > 0 && (
            <Notice
              tone="info"
              compact
              style={{ marginTop: 16 }}
              role="note"
              actions={<Link href="/user-setup?tab=records&table=investments" className="btn btn-sm">Set industries</Link>}
            >
              {formatPct(unclassifiedWeight, 0)} of invested holdings have no industry set, so sector concentration is understated.
            </Notice>
          )}
        </>
      )}
    </Panel>
  );
}
