'use client';

import { useEffect, useMemo, useState } from 'react';
import { formatTHB, formatTHBCompact, formatTHBSigned, formatPct } from '@/components/ui/formatters';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { useTheme } from '@/components/contexts/ThemeContext';
import { cssVar, baseScaleOptions, baseTooltipOptions, baseLegendOptions } from '@/components/ui/chart-theme';
import { Panel, Badge, Empty } from '@/components/ui/primitives';
import { simulateNetWorth, yearTargetReached, type ProjectionPoint } from '@/domain/engine';
import { NetWorthSimulator, seedOverrides, overridesEqual, type SimulatorOverrides } from './NetWorthSimulator';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, LineController, Tooltip, Legend, Filler,
  type ChartOptions, type ChartData, type TooltipItem,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, LineController, Tooltip, Legend, Filler);

type Series = ChartData<'line', (number | null)[], string>['datasets'][number];

const whenReached = (pt: ProjectionPoint | null) => (pt ? `${pt.year}${pt.age !== null ? ` (age ${pt.age})` : ''}` : 'not within horizon');

export function WealthProjection() {
  const { snapshot } = usePortfolio();
  const { theme } = useTheme(); // charts read CSS tokens from the canvas, so rebuild on theme change
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [open, setOpen] = useState(false);
  // Edits are keyed to the snapshot they were made against, so a data refresh silently falls back to the engine baseline.
  const [edits, setEdits] = useState<{ key: string; value: SimulatorOverrides } | null>(null);

  const baselinePath = useMemo(() => snapshot?.projections.netWorthPath ?? [], [snapshot]);
  const freedom = snapshot?.freedom ?? null;
  const params = snapshot?.projections.params ?? null;
  const assumptions = snapshot?.projections.assumptions ?? null;
  const baselineKey = snapshot?.asOf ?? '';

  const baseline = useMemo(() => (params ? seedOverrides(params, freedom?.target ?? 0) : null), [params, freedom]);
  const overrides = edits && edits.key === baselineKey && baseline ? edits.value : baseline;
  const dirty = !!baseline && !!overrides && !overridesEqual(baseline, overrides);

  const scenarioPath = useMemo(() => {
    if (!dirty || !params || !overrides) return baselinePath;
    const { target: _target, ...rest } = overrides;
    return simulateNetWorth({ ...params, ...rest });
  }, [dirty, params, overrides, baselinePath]);

  const target = overrides?.target ?? 0;
  const scenarioHit = useMemo(() => yearTargetReached(scenarioPath, target), [scenarioPath, target]);
  const baselineHit = useMemo(() => yearTargetReached(baselinePath, target), [baselinePath, target]);

  const { data, options, ariaLabel, plotted } = useMemo(() => {
    const years = Array.from(new Set([...baselinePath, ...scenarioPath].map((p) => p.year))).sort((a, b) => a - b);
    const labels = years.map(String);
    const byYear = (path: ProjectionPoint[], pick: (p: ProjectionPoint) => number) => {
      const m = new Map(path.map((p) => [p.year, pick(p)]));
      return years.map((y) => m.get(y) ?? null);
    };
    const yearIndex = new Map(years.map((y, i) => [y, i]));
    const milestonePoints: (number | null)[] = years.map(() => null);
    const plottedMilestones: Array<{ year: number; value: number; label: string }> = [];
    for (const m of freedom?.milestones ?? []) {
      const idx = yearIndex.get(m.targetYear);
      if (idx !== undefined) {
        milestonePoints[idx] = m.targetNetWorth;
        plottedMilestones.push({ year: m.targetYear, value: m.targetNetWorth, label: m.milestone });
      }
    }

    const accent = cssVar('--accent');
    const secondary = cssVar('--text-secondary');
    const muted = cssVar('--text-muted');
    const warning = cssVar('--warning');
    const line = (label: string, values: (number | null)[], extra: Partial<Series>): Series => ({
      label, data: values, tension: 0.25, pointRadius: 0, pointHoverRadius: 4, backgroundColor: 'transparent', ...extra,
    });

    const datasets: Series[] = dirty
      ? [
          line('Scenario (nominal)', byYear(scenarioPath, (p) => p.netWorth), { borderColor: accent, backgroundColor: cssVar('--accent-soft'), fill: true, borderWidth: 1.75 }),
          line('Scenario (real)', byYear(scenarioPath, (p) => p.realNetWorth), { borderColor: secondary, borderDash: [4, 4], borderWidth: 1.25 }),
          line('Baseline (nominal)', byYear(baselinePath, (p) => p.netWorth), { borderColor: muted, borderWidth: 1.25 }),
        ]
      : [
          line('Projected net worth (nominal)', byYear(baselinePath, (p) => p.netWorth), { borderColor: accent, backgroundColor: cssVar('--accent-soft'), fill: true, borderWidth: 1.5 }),
          line('Inflation-adjusted (real)', byYear(baselinePath, (p) => p.realNetWorth), { borderColor: secondary, borderDash: [4, 4], borderWidth: 1.25 }),
        ];
    if (dirty && target > 0) {
      datasets.push(line('Target', years.map(() => target), { borderColor: warning, borderDash: [2, 4], borderWidth: 1, pointHoverRadius: 0 }));
    }
    datasets.push({
      label: 'Milestone targets', data: milestonePoints, borderColor: warning, backgroundColor: warning,
      showLine: false, pointRadius: 4, pointHoverRadius: 6, pointStyle: 'rectRot', spanGaps: false,
    });

    const scale = baseScaleOptions();
    const chartOptions: ChartOptions<'line'> = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, position: 'top', align: 'end', ...baseLegendOptions() },
        tooltip: {
          ...baseTooltipOptions(),
          callbacks: {
            label: (ctx: TooltipItem<'line'>) => (ctx.raw === null || ctx.raw === undefined ? '' : ` ${ctx.dataset.label}: ${formatTHB(Number(ctx.raw))}`),
          },
        },
      },
      scales: {
        x: { ...scale, grid: { ...scale.grid, display: false }, ticks: { ...scale.ticks, maxTicksLimit: 8 } },
        y: { ...scale, ticks: { ...scale.ticks, maxTicksLimit: 6, callback: (v) => formatTHBCompact(Number(v)) } },
      },
    };

    const first = scenarioPath[0];
    const last = scenarioPath[scenarioPath.length - 1];
    const label = first && last
      ? `Line chart of ${dirty ? 'simulated' : 'projected'} net worth from ${first.year} to ${last.year}: nominal from ${formatTHBCompact(first.netWorth)} to ${formatTHBCompact(last.netWorth)}, inflation-adjusted to ${formatTHBCompact(last.realNetWorth)}.${dirty ? ` Baseline projection shown for comparison${target > 0 ? ` with a ${formatTHBCompact(target)} target line` : ''}.` : ''}${plottedMilestones.length ? ` ${plottedMilestones.length} milestone target${plottedMilestones.length === 1 ? '' : 's'} shown as reference points.` : ''}`
      : 'Net worth projection chart with no data.';

    return { data: { labels, datasets }, options: chartOptions, ariaLabel: label, plotted: plottedMilestones };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `theme` forces a rebuild with the new token values
  }, [baselinePath, scenarioPath, freedom, dirty, target, theme]);

  const hasTarget = !!freedom && freedom.target > 0;
  const title = dirty
    ? `Simulated net worth${target > 0 ? ` vs ${formatTHBCompact(target)} target` : ''}`
    : hasTarget ? `Projected net worth vs ${formatTHBCompact(freedom.target)} target` : 'Projected net worth';
  const last = scenarioPath[scenarioPath.length - 1];
  const baselineAtHorizon = last ? (baselinePath.find((p) => p.year === last.year) ?? baselinePath[baselinePath.length - 1]) : undefined;
  const delta = last && baselineAtHorizon ? last.netWorth - baselineAtHorizon.netWorth : null;

  return (
    <Panel
      className="panel--fill"
      title={title}
      titleSub={<span lang="th">เส้นทางความมั่งคั่ง</span>}
      subtitle={
        dirty
          ? `Hypothetical ${overrides?.horizonYears ?? 0}-year scenario · baseline from your data shown for comparison`
          : <>{hasTarget && freedom.targetYear !== null ? `Target year ${freedom.targetYear} · ` : ''}{snapshot ? `${snapshot.projections.horizonYears}-year deterministic projection · milestones as ◆` : 'No projection data'}</>
      }
      actions={
        <>
          {dirty && <Badge tone="warning" dot>Simulation</Badge>}
          {!dirty && hasTarget && <Badge tone="info" mono>Progress {formatPct(freedom.progress, 0)}</Badge>}
          {baseline && (
            <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} aria-controls="wealth-projection-simulator" onClick={() => setOpen((o) => !o)}>
              {open ? 'Hide assumptions' : 'Simulate'}
            </button>
          )}
        </>
      }
      footer={
        (last || assumptions || plotted.length > 0) ? (
          <div className="flex-between flex-wrap" style={{ gap: 8 }}>
            {last && (
              <span>
                {last.year}{last.age !== null ? ` (age ${last.age})` : ''}: <strong className="mono" style={{ color: 'var(--accent)' }}>{formatTHBCompact(last.netWorth)}</strong> nominal · <strong className="mono">{formatTHBCompact(last.realNetWorth)}</strong> real
                {dirty && delta !== null && <> · <strong className="mono" style={{ color: delta >= 0 ? 'var(--positive)' : 'var(--negative)' }}>{formatTHBSigned(delta)}</strong> vs baseline</>}
              </span>
            )}
            {dirty && target > 0 && (
              <span>Target {formatTHBCompact(target)} reached <strong>{whenReached(scenarioHit)}</strong> · baseline {whenReached(baselineHit)}</span>
            )}
            {!dirty && assumptions && <span>Assumes {formatPct(assumptions.assumedMarketReturn)} return · {formatPct(assumptions.inflation)} inflation · {formatPct(assumptions.realEstateGrowth)} property growth</span>}
            {dirty && overrides && <span>Assumes {formatPct(overrides.marketReturn)} return · {formatPct(overrides.inflation)} inflation · {formatPct(overrides.realEstateGrowth)} property growth · DCA {formatTHBCompact(overrides.dcaMonthly)}/mo</span>}
            {plotted.length > 0 && (
              <span className="chart-legend">
                {plotted.map((m) => (
                  <span key={`${m.year}-${m.value}`} className="item"><span style={{ color: 'var(--warning)' }} aria-hidden="true">◆</span> {m.year} <span className="v">{formatTHBCompact(m.value)}</span></span>
                ))}
              </span>
            )}
          </div>
        ) : undefined
      }
    >
      {scenarioPath.length < 2 ? (
        <Empty style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>No projection yet. Add assets and a monthly schedule to build a net-worth path.</Empty>
      ) : (
        <div className="chart-frame" style={{ flex: '1 1 auto', minHeight: 240, position: 'relative' }} role="img" aria-label={ariaLabel}>
          {mounted && <div style={{ position: 'absolute', inset: 0 }}><Line data={data} options={options} /></div>}
        </div>
      )}
      {open && baseline && overrides && (
        <div id="wealth-projection-simulator">
          <NetWorthSimulator
            value={overrides}
            baseline={baseline}
            dirty={dirty}
            onChange={(next) => setEdits({ key: baselineKey, value: next })}
            onReset={() => setEdits(null)}
          />
        </div>
      )}
    </Panel>
  );
}
