'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, LineController, Tooltip, Legend, Filler,
  type ChartOptions, type ChartData, type TooltipItem,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { Panel, KV, Badge, Notice } from '@/components/ui/primitives';
import { Slider } from '@/components/ui/Slider';
import { useTheme } from '@/components/contexts/ThemeContext';
import { formatTHB, formatTHBCompact, formatPct } from '@/components/ui/formatters';
import { cssVar, baseScaleOptions, baseTooltipOptions, baseLegendOptions } from '@/components/ui/chart-theme';
import { calculateGPFProjection, calculateDCAProjection } from '@/domain/engine';
import type { Projections } from '@/domain/engine';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, LineController, Tooltip, Legend, Filler);

/* ───── Scenario maths (pure, client-side) ───── */

export interface SimParams {
  horizonYears: number;
  gpfMonthly: number;
  gpfReturn: number;
  dcaMonthly: number;
  marketReturn: number;
  inflation: number;
  /** Annual growth applied to both monthly contributions (salary progression), decimal */
  contributionGrowth: number;
}

interface YearPoint {
  year: number;
  gpf: number;
  dca: number;
  total: number;
  totalReal: number;
  gpfContributions: number;
  dcaInvested: number;
}

interface Scenario {
  points: YearPoint[];
  gpf: { futureValue: number; totalContributions: number; totalReturns: number };
  dca: { futureValue: number; totalInvested: number; totalReturns: number };
  totalNominal: number;
  totalReal: number;
  totalContributions: number;
  totalReturns: number;
}

/** GPF / DCA with a growing monthly contribution — identical to the domain functions when growth is 0. */
function growingSeries(opening: number, monthly: number, rate: number, years: number, growth: number): Array<{ balance: number; contributions: number }> {
  let balance = opening;
  let contributed = opening;
  let m = monthly;
  const out: Array<{ balance: number; contributions: number }> = [];
  for (let y = 1; y <= years; y++) {
    for (let i = 0; i < 12; i++) {
      balance += m;
      contributed += m;
      balance *= 1 + rate / 12;
    }
    m *= 1 + growth;
    out.push({ balance: Math.round(balance), contributions: Math.round(contributed) });
  }
  return out;
}

function runScenario(p: SimParams, gpfBalance: number): Scenario {
  const years = Math.max(1, Math.round(p.horizonYears));
  let gpfRows: Array<{ balance: number; contributions: number }>;
  let dcaRows: Array<{ balance: number; contributions: number }>;
  if (p.contributionGrowth === 0) {
    gpfRows = calculateGPFProjection(gpfBalance, p.gpfMonthly, p.gpfReturn, years).yearlyBreakdown.map((r) => ({ balance: r.balance, contributions: r.contributions }));
    dcaRows = calculateDCAProjection(p.dcaMonthly, p.marketReturn, years).yearlyBreakdown.map((r) => ({ balance: r.portfolioValue, contributions: r.totalInvested }));
  } else {
    gpfRows = growingSeries(gpfBalance, p.gpfMonthly, p.gpfReturn, years, p.contributionGrowth);
    dcaRows = growingSeries(0, p.dcaMonthly, p.marketReturn, years, p.contributionGrowth);
  }
  const points: YearPoint[] = [{ year: 0, gpf: Math.round(gpfBalance), dca: 0, total: Math.round(gpfBalance), totalReal: Math.round(gpfBalance), gpfContributions: Math.round(gpfBalance), dcaInvested: 0 }];
  for (let y = 1; y <= years; y++) {
    const g = gpfRows[y - 1];
    const d = dcaRows[y - 1];
    const total = g.balance + d.balance;
    points.push({ year: y, gpf: g.balance, dca: d.balance, total, totalReal: Math.round(total / Math.pow(1 + p.inflation, y)), gpfContributions: g.contributions, dcaInvested: d.contributions });
  }
  const last = points[points.length - 1];
  const gpf = { futureValue: last.gpf, totalContributions: last.gpfContributions, totalReturns: last.gpf - last.gpfContributions };
  const dca = { futureValue: last.dca, totalInvested: last.dcaInvested, totalReturns: last.dca - last.dcaInvested };
  return {
    points,
    gpf,
    dca,
    totalNominal: last.total,
    totalReal: last.totalReal,
    totalContributions: gpf.totalContributions + dca.totalInvested,
    totalReturns: gpf.totalReturns + dca.totalReturns,
  };
}

function seedFromProjections(projections: Projections): SimParams {
  const a = projections.assumptions;
  return {
    horizonYears: projections.horizonYears,
    gpfMonthly: a.gpfMonthly,
    gpfReturn: a.gpfReturn,
    dcaMonthly: a.dcaMonthly,
    marketReturn: a.assumedMarketReturn,
    inflation: a.inflation,
    contributionGrowth: projections.params.contributionGrowth,
  };
}

const GPF_SOURCE_LABEL: Record<Projections['assumptions']['gpfReturnSource'], string> = {
  asset_growth_rate: 'from Assets & Liabilities growth rate',
  asset_interest_rate: 'from Assets & Liabilities interest rate',
  override: 'from User Setup override',
  default: 'engine default (no rate on the Retirement asset)',
};

const pct = (v: number) => Math.round(v * 1000) / 10;
const fromPct = (v: number) => v / 100;
const isDirty = (a: SimParams, b: SimParams) => (Object.keys(a) as Array<keyof SimParams>).some((k) => Math.abs(a[k] - b[k]) > 1e-9);

/* ───── Component ───── */

export function RetirementSimulator({ projections, retirementAssetName }: { projections: Projections; retirementAssetName: string | null }) {
  const uid = useId();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { theme } = useTheme(); // charts read CSS tokens from the canvas, so rebuild on theme change

  const seed = useMemo(() => seedFromProjections(projections), [projections]);
  const [params, setParams] = useState<SimParams>(seed);
  useEffect(() => setParams(seed), [seed]); // re-seed when the data reloads

  const dirty = isDirty(params, seed);
  const asm = projections.assumptions;
  const hasGpf = projections.gpf !== null;
  const gpfBalance = hasGpf ? asm.gpfBalance : 0;
  const startYear = projections.params.startYear;
  const currentAge = projections.params.currentAge;

  const scenario = useMemo(() => runScenario(params, gpfBalance), [params, gpfBalance]);
  const baseline = useMemo(() => runScenario(seed, gpfBalance), [seed, gpfBalance]);

  const set = <K extends keyof SimParams>(k: K, v: number) => setParams((p) => ({ ...p, [k]: v }));
  const hintFor = (k: keyof SimParams, fmt: (v: number) => string) => (Math.abs(params[k] - seed[k]) > 1e-9 ? `Data: ${fmt(seed[k])}` : undefined);
  const pctFmt = (v: number) => formatPct(v);

  const milestones = useMemo(
    () => scenario.points.filter((r, i) => r.year > 0 && (r.year % 5 === 0 || i === scenario.points.length - 1)),
    [scenario],
  );

  const { data, options, ariaLabel } = useMemo(() => {
    const pts = scenario.points;
    const labels = pts.map((p) => String(startYear + p.year));
    const gpfColor = cssVar('--cat-4');
    const dcaColor = cssVar('--cat-3');
    const accent = cssVar('--accent');
    const secondary = cssVar('--text-secondary');
    const muted = cssVar('--text-muted');
    const line = { tension: 0.25, pointRadius: 0, pointHoverRadius: 4, borderWidth: 1.5 } as const;

    const datasets: ChartData<'line', (number | null)[], string>['datasets'] = [
      { label: 'Total (GPF + DCA)', data: pts.map((p) => p.total), borderColor: accent, backgroundColor: 'rgba(91, 156, 255, 0.08)', fill: true, ...line, borderWidth: 2 },
      { label: 'Total (real, inflation-adjusted)', data: pts.map((p) => p.totalReal), borderColor: secondary, backgroundColor: 'transparent', borderDash: [4, 4], ...line, borderWidth: 1.25 },
      { label: 'GPF balance', data: pts.map((p) => p.gpf), borderColor: gpfColor, backgroundColor: 'transparent', ...line, hidden: !hasGpf },
      { label: 'DCA portfolio', data: pts.map((p) => p.dca), borderColor: dcaColor, backgroundColor: 'transparent', ...line },
    ];
    if (dirty) {
      const base = baseline.points;
      datasets.push({
        label: 'Baseline total (data)',
        data: labels.map((_, i) => base[i]?.total ?? null),
        borderColor: muted,
        backgroundColor: 'transparent',
        borderDash: [2, 3],
        ...line,
        borderWidth: 1,
        spanGaps: false,
      });
    }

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
            title: (items: TooltipItem<'line'>[]) => {
              const i = items[0]?.dataIndex ?? 0;
              const p = pts[i];
              return p ? `${startYear + p.year} · +${p.year} yr${currentAge !== null ? ` · age ${currentAge + p.year}` : ''}` : '';
            },
            label: (ctx: TooltipItem<'line'>) => (ctx.raw === null || ctx.raw === undefined ? '' : ` ${ctx.dataset.label}: ${formatTHB(Number(ctx.raw))}`),
          },
        },
      },
      scales: {
        x: { ...scale, grid: { ...scale.grid, display: false }, ticks: { ...scale.ticks, maxTicksLimit: 8 } },
        y: { ...scale, beginAtZero: true, ticks: { ...scale.ticks, maxTicksLimit: 6, callback: (v) => formatTHBCompact(Number(v)) } },
      },
    };
    const last = pts[pts.length - 1];
    const label = `Line chart of the retirement projection from ${startYear} to ${startYear + last.year}: GPF ${formatTHBCompact(last.gpf)}, DCA ${formatTHBCompact(last.dca)}, total ${formatTHBCompact(last.total)} nominal and ${formatTHBCompact(last.totalReal)} inflation-adjusted${dirty ? `, versus a baseline of ${formatTHBCompact(baseline.totalNominal)}` : ''}.`;
    return { data: { labels, datasets }, options: chartOptions, ariaLabel: label };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `theme` forces a rebuild with the new token values
  }, [scenario, baseline, dirty, hasGpf, startYear, currentAge, theme]);

  const gpfSourceLabel = GPF_SOURCE_LABEL[asm.gpfReturnSource];
  const gpfRateDirty = Math.abs(params.gpfReturn - seed.gpfReturn) > 1e-9;
  const horizonEnd = startYear + params.horizonYears;

  return (
    <Panel
      className="fade-up"
      title="Retirement simulator"
      titleSub={<span lang="th">จำลองเงินเกษียณ</span>}
      subtitle={<>GPF{retirementAssetName ? ` (${retirementAssetName})` : ''} and the non-GPF DCA portfolio, compounding monthly to {horizonEnd}{currentAge !== null ? ` (age ${currentAge + params.horizonYears})` : ''}.</>}
      actions={
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          {dirty ? <Badge tone="warning" dot>Simulation</Badge> : <Badge tone="neutral" dot>From data</Badge>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setParams(seed)} disabled={!dirty}>Reset to data</button>
        </span>
      }
      footer="Estimates only. Seeded from User Setup → Profile & Assumptions and the reference month; the horizon defaults to target retirement age minus current age. Sliders change this view only and are not saved."
    >
      {!hasGpf && (
        <Notice tone="info" compact style={{ marginBottom: 14 }} role="note">
          No Retirement asset recorded, so the GPF series starts from ฿0 — add a Retirement row in Assets &amp; Liabilities to seed it.
        </Notice>
      )}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="control-group" role="group" aria-label="Simulation assumptions">
          <div className="label" style={{ marginBottom: 8 }}>What-if assumptions</div>
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <Slider id={`${uid}-hz`} label="Horizon" value={params.horizonYears} display={`${params.horizonYears} yrs`} min={5} max={50} step={1} onChange={(v) => set('horizonYears', v)} hint={hintFor('horizonYears', (v) => `${v} yrs`)} />
            <Slider id={`${uid}-gpfm`} label="Monthly GPF contribution" value={params.gpfMonthly} display={formatTHB(params.gpfMonthly)} min={0} max={50_000} step={500} onChange={(v) => set('gpfMonthly', v)} hint={hintFor('gpfMonthly', formatTHB)} />
            <Slider
              id={`${uid}-gpfr`}
              label="GPF return p.a."
              value={pct(params.gpfReturn)}
              display={pctFmt(params.gpfReturn)}
              min={0}
              max={15}
              step={0.1}
              onChange={(v) => set('gpfReturn', fromPct(v))}
              hint={gpfRateDirty ? `Overriding · data: ${formatPct(seed.gpfReturn, 2)} ${gpfSourceLabel}` : `${gpfSourceLabel} ${formatPct(seed.gpfReturn, 2)}`}
            />
            <Slider id={`${uid}-dca`} label="Monthly DCA (non-GPF)" value={params.dcaMonthly} display={formatTHB(params.dcaMonthly)} min={0} max={200_000} step={1_000} onChange={(v) => set('dcaMonthly', v)} hint={hintFor('dcaMonthly', formatTHB)} />
            <Slider id={`${uid}-mkt`} label="Market return p.a. (DCA)" value={pct(params.marketReturn)} display={pctFmt(params.marketReturn)} min={0} max={20} step={0.1} onChange={(v) => set('marketReturn', fromPct(v))} hint={hintFor('marketReturn', pctFmt)} />
            <Slider id={`${uid}-inf`} label="Inflation p.a." value={pct(params.inflation)} display={pctFmt(params.inflation)} min={0} max={10} step={0.1} onChange={(v) => set('inflation', fromPct(v))} hint={hintFor('inflation', pctFmt)} />
            <Slider id={`${uid}-cg`} label="Annual contribution growth" value={pct(params.contributionGrowth)} display={pctFmt(params.contributionGrowth)} min={0} max={15} step={0.1} onChange={(v) => set('contributionGrowth', fromPct(v))} hint={hintFor('contributionGrowth', pctFmt)} />
          </div>
        </div>

        <div>
          <div className="label" style={{ marginBottom: 6 }}>Value in {params.horizonYears} years</div>
          <KV k="GPF balance" v={formatTHB(scenario.gpf.futureValue)} sub={hasGpf ? ` opening ${formatTHB(gpfBalance)} · ${formatPct(params.gpfReturn, 2)} p.a.` : undefined} swatch={cssVar('--cat-4')} />
          <KV k="DCA portfolio" v={formatTHB(scenario.dca.futureValue)} sub={` ${formatPct(params.marketReturn, 2)} p.a.`} swatch={cssVar('--cat-3')} />
          <KV k="Total (nominal)" v={formatTHB(scenario.totalNominal)} total tone="info" />
          <KV k="Total (real, today's money)" v={formatTHB(scenario.totalReal)} sub={` at ${formatPct(params.inflation, 2)} inflation`} />
          {dirty && (
            <KV
              k="vs baseline (data)"
              v={`${scenario.totalNominal - baseline.totalNominal >= 0 ? '+' : '−'}${formatTHB(Math.abs(scenario.totalNominal - baseline.totalNominal))}`}
              tone={scenario.totalNominal >= baseline.totalNominal ? 'positive' : 'negative'}
              sub={` baseline ${formatTHB(baseline.totalNominal)}`}
            />
          )}
          <div className="divider" />
          <KV k="Total contributions (incl. opening GPF)" v={formatTHB(scenario.totalContributions)} />
          <KV k="Total returns" v={formatTHB(scenario.totalReturns)} tone="positive" />
          <KV k="Returns share of final value" v={formatPct(scenario.totalNominal > 0 ? scenario.totalReturns / scenario.totalNominal : null)} />
        </div>
      </div>

      <div className="chart-frame" style={{ height: 260, marginTop: 18 }} role="img" aria-label={ariaLabel}>
        {mounted && <Line data={data} options={options} />}
      </div>

      {milestones.length > 0 && (
        <div className="data-table-wrap" style={{ marginTop: 16 }}>
          <table className="data-table data-table--compact" style={{ minWidth: 560 }}>
            <caption className="visually-hidden">Retirement projection milestones every five years</caption>
            <thead>
              <tr>
                <th scope="col">Year</th>
                <th scope="col" className="num">GPF balance</th>
                <th scope="col" className="num">DCA portfolio</th>
                <th scope="col" className="num">Total</th>
                <th scope="col" className="num">Total (real)</th>
                <th scope="col" className="num">Contributions</th>
                <th scope="col" className="num">Returns</th>
              </tr>
            </thead>
            <tbody>
              {milestones.map((r) => (
                <tr key={r.year}>
                  <td className="mono cell-secondary">+{r.year} <span className="cell-muted">({startYear + r.year}{currentAge !== null ? `, age ${currentAge + r.year}` : ''})</span></td>
                  <td className="num cell-secondary">{formatTHB(r.gpf)}</td>
                  <td className="num cell-secondary">{formatTHB(r.dca)}</td>
                  <td className="num" style={{ fontWeight: 500 }}>{formatTHB(r.total)}</td>
                  <td className="num cell-secondary">{formatTHB(r.totalReal)}</td>
                  <td className="num cell-secondary">{formatTHB(r.gpfContributions + r.dcaInvested)}</td>
                  <td className="num" style={{ color: 'var(--positive)' }}>{formatTHB(r.total - r.gpfContributions - r.dcaInvested)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
