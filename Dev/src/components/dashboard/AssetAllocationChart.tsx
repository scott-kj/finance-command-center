'use client';

import { useState, useEffect, useMemo } from 'react';
import { Chart as ChartJS, ArcElement, DoughnutController, Tooltip, Legend, type ChartOptions, type ChartData, type TooltipItem } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { useTheme } from '@/components/contexts/ThemeContext';
import { formatTHB, formatPct } from '@/components/ui/formatters';
import { categoryColor, cssVar, baseTooltipOptions } from '@/components/ui/chart-theme';
import { Panel, Notice, Badge, KV, Empty } from '@/components/ui/primitives';
import { StackBar } from './StackBar';

ChartJS.register(ArcElement, DoughnutController, Tooltip, Legend);

/** Concentration above this share of total assets is flagged. */
const CONCENTRATION_WARN_WEIGHT = 0.6;

/** Props are accepted for backwards compatibility with the dashboard; all data comes from the snapshot. */
export default function AssetAllocationChart(_props?: { summary?: unknown; isLoading?: boolean }) {
  const [mounted, setMounted] = useState(false);
  const { snapshot } = usePortfolio();
  useEffect(() => setMounted(true), []);
  const { theme } = useTheme(); // charts read CSS tokens from the canvas, so rebuild on theme change

  const allocation = useMemo(() => snapshot?.balanceSheet.allocation ?? [], [snapshot]);
  const exRealEstate = snapshot?.balanceSheet.allocationExRealEstate ?? [];
  const totalAssets = snapshot?.balanceSheet.totalAssets ?? 0;
  const totalExRealEstate = snapshot?.balanceSheet.totalAssetsExRealEstate ?? 0;
  const overallYield = snapshot?.balanceSheet.overallYield ?? null;
  const holdingsYield = snapshot?.balanceSheet.holdingsYield ?? null;
  const concentration = snapshot?.balanceSheet.concentration ?? null;

  const { data, options, ariaLabel } = useMemo(() => {
    const chartData: ChartData<'doughnut', number[], string> = {
      labels: allocation.map((s) => s.category),
      datasets: [
        {
          data: allocation.map((s) => s.value),
          backgroundColor: allocation.map((s) => categoryColor(s.category)),
          borderColor: cssVar('--surface'),
          borderWidth: 2,
          hoverBorderColor: cssVar('--text'),
          hoverBorderWidth: 1,
        },
      ],
    };
    const chartOptions: ChartOptions<'doughnut'> = {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '74%',
      plugins: {
        legend: { display: false },
        tooltip: {
          ...baseTooltipOptions(),
          callbacks: {
            label: (ctx: TooltipItem<'doughnut'>) => {
              const slice = allocation[ctx.dataIndex];
              return slice ? ` ${formatTHB(slice.value)} · ${formatPct(slice.weight)}` : '';
            },
          },
        },
      },
      animation: { animateRotate: true, animateScale: false, duration: 500 },
    };
    const label = allocation.length
      ? `Doughnut chart of asset allocation across ${allocation.length} categories totalling ${formatTHB(totalAssets)}: ${allocation.map((s) => `${s.category} ${formatPct(s.weight)}`).join(', ')}.`
      : 'Asset allocation chart with no data.';
    return { data: chartData, options: chartOptions, ariaLabel: label };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `theme` forces a rebuild with the new token values
  }, [allocation, totalAssets, theme]);

  const concentrated = !!concentration && concentration.category !== null && concentration.weight > CONCENTRATION_WARN_WEIGHT;

  return (
    <Panel
      className="panel--fill"
      title="Asset allocation"
      titleSub={<span lang="th">การจัดสรรสินทรัพย์</span>}
      subtitle={<>Total assets {formatTHB(totalAssets)} across {allocation.length} categor{allocation.length === 1 ? 'y' : 'ies'}</>}
      actions={concentration?.category ? <Badge tone={concentrated ? 'warning' : 'info'} mono>{formatPct(concentration.weight, 0)} {concentration.category}</Badge> : undefined}
    >
      {allocation.length === 0 ? (
        <Empty>No assets recorded yet. Upload the Assets_Liabilities sheet to see the allocation.</Empty>
      ) : (
        <div style={{ display: 'flex', gap: 28, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: 168, height: 168, flexShrink: 0 }} role="img" aria-label={ariaLabel}>
            {mounted && <Doughnut data={data} options={options} />}
            <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none' }} aria-hidden="true">
              <div className="num-md">{allocation.length}</div>
              <div className="label" style={{ marginTop: 2 }}>Categories</div>
            </div>
          </div>

          <div style={{ flex: 1, minWidth: 220 }}>
            <table className="data-table data-table--auto data-table--compact" style={{ background: 'transparent' }}>
              <caption className="visually-hidden">Asset allocation by category</caption>
              <thead>
                <tr>
                  <th scope="col" style={{ position: 'static', background: 'transparent', paddingLeft: 0 }}>Category</th>
                  <th scope="col" className="num" style={{ position: 'static', background: 'transparent' }}>Weight</th>
                  <th scope="col" className="num" style={{ position: 'static', background: 'transparent', paddingRight: 0 }}>Value</th>
                </tr>
              </thead>
              <tbody>
                {allocation.map((s) => {
                  const color = categoryColor(s.category);
                  return (
                    <tr key={s.category}>
                      <td style={{ paddingLeft: 0 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span className="swatch" style={{ background: color }} aria-hidden="true" />
                          <span className="cell-secondary">{s.category} <span className="cell-muted">({s.count})</span></span>
                        </span>
                      </td>
                      <td className="num cell-primary">{formatPct(s.weight)}</td>
                      <td className="num cell-muted" style={{ paddingRight: 0 }}>{formatTHB(s.value)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {exRealEstate.length > 0 && totalExRealEstate > 0 && (
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
          <div className="flex-between" style={{ marginBottom: 8 }}>
            <span className="label">Ex-real-estate mix</span>
            <span className="caption-mono">{formatTHB(totalExRealEstate)} investable</span>
          </div>
          <StackBar
            height={6}
            segments={exRealEstate.map((s) => ({ label: s.category, share: s.weight, color: categoryColor(s.category), value: formatTHB(s.value) }))}
            ariaLabel={`Allocation excluding real estate: ${exRealEstate.map((s) => `${s.category} ${formatPct(s.weight, 0)}`).join(', ')}.`}
          />
          <div style={{ marginTop: 10 }}>
            <KV k="Overall yield p.a." sub="value-weighted, properties at gross rental yield" v={overallYield === null ? '—' : formatPct(overallYield, 2)} />
            <KV k="Investable holdings yield p.a." sub="excluding real estate" v={holdingsYield === null ? '—' : formatPct(holdingsYield, 2)} />
          </div>
        </div>
      )}

      {concentrated && concentration && (
        <Notice tone="warning" compact style={{ marginTop: 16 }} role="note">
          Concentration: {concentration.category} is {formatPct(concentration.weight)} of total assets (above {formatPct(CONCENTRATION_WARN_WEIGHT, 0)}).
          {snapshot ? ` Category HHI ${snapshot.balanceSheet.hhi.toFixed(2)}.` : ''}
        </Notice>
      )}
    </Panel>
  );
}
