'use client';

import { useState, useMemo } from 'react';
import { splitInvoice, type UnitMetrics } from '@/domain/engine';
import { useTheme } from '@/components/contexts/ThemeContext';
import { formatTHB, formatTHBCompact } from '@/components/ui/formatters';
import { seriesColor, baseScaleOptions, baseTooltipOptions, baseLegendOptions, cssVar } from '@/components/ui/chart-theme';
import { Panel, Badge, Segmented, Empty } from '@/components/ui/primitives';
import {
  Chart as ChartJS, CategoryScale, LinearScale, LineElement, PointElement, LineController, Filler, Tooltip, Legend,
  type ChartOptions, type ChartData, type ChartDataset,
} from 'chart.js';
import { Chart } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, LineController, Filler, Tooltip, Legend);

interface RentalRevenueChartProps {
  units: UnitMetrics[];
}

type Measure = 'total' | 'rent';
type RangePreset = 'all' | '12m' | '24m' | 'ytd' | `y:${string}`;
type LineData = (number | null)[];

function unitLabel(u: UnitMetrics): string {
  const p = u.property;
  const key = p.roomNumber ? `Room ${p.roomNumber}` : `Unit ${p.unitNumber}`;
  // Property names often already carry the room number ("… / Room 901"): avoid "Room 901 · Room 901".
  return new RegExp(`(^|[^0-9])${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^0-9]|$)`, 'i').test(p.name) ? p.name : `${p.name} · ${key}`;
}
/** Short chip label: just the room / unit key. */
function unitShort(u: UnitMetrics): string {
  const p = u.property;
  return p.roomNumber ? `Room ${p.roomNumber}` : `Unit ${p.unitNumber}`;
}

/** 'YYYY-MM' shifted back by n months (inclusive window start). */
function monthsAgo(period: string, n: number): string {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * Monthly rental collections per room as lines, plus a total line across the selected rooms.
 * Values come from the engine's already-joined `units[i].collections.records`.
 */
export default function RentalRevenueChart({ units }: RentalRevenueChartProps) {
  const { theme } = useTheme(); // charts read CSS tokens from the canvas, so rebuild on theme change
  const [measure, setMeasure] = useState<Measure>('total');
  const [range, setRange] = useState<RangePreset>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState<string[] | null>(null); // null = all rooms

  const rooms = useMemo(() => units.filter((u) => u.collections.records.length > 0), [units]);
  const allPeriods = useMemo(() => {
    const set = new Set<string>();
    for (const u of rooms) for (const r of u.collections.records) set.add(r.period);
    return Array.from(set).sort();
  }, [rooms]);
  const years = useMemo(() => Array.from(new Set(allPeriods.map((p) => p.slice(0, 4)))).sort(), [allPeriods]);

  const activeRooms = useMemo(() => (selected === null ? rooms : rooms.filter((u) => selected.includes(u.property.id))), [rooms, selected]);
  const toggleRoom = (id: string) => {
    setSelected((prev) => {
      const base = prev ?? rooms.map((u) => u.property.id);
      const next = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
      return next.length === rooms.length ? null : next;
    });
  };

  const { labels, series, total, contract, roomCount } = useMemo(() => {
    const latest = allPeriods[allPeriods.length - 1];
    let lo = from, hi = to;
    if (latest) {
      if (range === '12m') lo = lo || monthsAgo(latest, 11);
      else if (range === '24m') lo = lo || monthsAgo(latest, 23);
      else if (range === 'ytd') lo = lo || `${new Date().getFullYear()}-01`;
      else if (range.startsWith('y:')) { const y = range.slice(2); lo = lo || `${y}-01`; hi = hi || `${y}-12`; }
    }
    const periods = allPeriods.filter((p) => (!lo || p >= lo) && (!hi || p <= hi));
    const idx = new Map(periods.map((p, i) => [p, i] as const));
    const sum: LineData = periods.map(() => null);
    const count = periods.map(() => 0);
    const s = activeRooms.map((u) => {
      const data: LineData = periods.map(() => null);
      for (const r of u.collections.records) {
        const i = idx.get(r.period);
        if (i === undefined) continue;
        const v = measure === 'rent' ? splitInvoice(r, u.property.monthlyRent).rent : r.amount;
        data[i] = (data[i] ?? 0) + v;
        sum[i] = (sum[i] ?? 0) + v;
        count[i] += 1;
      }
      return { label: unitLabel(u), data };
    });
    const contractRent = activeRooms.reduce((a, u) => a + u.property.monthlyRent, 0);
    return { labels: periods, series: s, total: sum, contract: periods.map(() => contractRent), roomCount: count };
  }, [allPeriods, activeRooms, measure, range, from, to]);

  const chartData = useMemo<ChartData<'line', LineData, string>>(() => {
    const accent = cssVar('--accent');
    const roomSets: ChartDataset<'line', LineData>[] = series.map((s, i) => ({
      label: s.label, data: s.data, borderColor: seriesColor(i), backgroundColor: seriesColor(i),
      borderWidth: 1.5, tension: 0.25, pointRadius: 2.5, pointHoverRadius: 4, spanGaps: false,
    }));
    const totalSet: ChartDataset<'line', LineData> = {
      label: 'All rooms (total)', data: total, borderColor: accent, backgroundColor: withAlpha(accent, 0.12),
      borderWidth: 2.5, tension: 0.25, pointRadius: 3, pointHoverRadius: 5, spanGaps: false, fill: 'origin', order: -1,
    };
    const contractSet: ChartDataset<'line', LineData> = {
      label: 'Contract rent', data: contract, borderColor: cssVar('--text-muted'), backgroundColor: cssVar('--text-muted'),
      borderWidth: 1, borderDash: [4, 4], pointRadius: 0, pointHoverRadius: 0, tension: 0, hidden: measure === 'total',
    };
    return { labels, datasets: [totalSet, ...roomSets, contractSet] };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `theme` forces a rebuild with the new token values
  }, [labels, series, total, contract, measure, theme]);

  const chartOptions = useMemo<ChartOptions<'line'>>(() => {
    const scale = baseScaleOptions();
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top', align: 'end', ...baseLegendOptions() },
        tooltip: {
          ...baseTooltipOptions(),
          callbacks: {
            label: (ctx) => {
              const v = ctx.raw;
              if (typeof v !== 'number') return ` ${ctx.dataset.label}: no record`;
              const suffix = ctx.datasetIndex === 0 ? ` · ${roomCount[ctx.dataIndex]} room${roomCount[ctx.dataIndex] === 1 ? '' : 's'} with records` : '';
              return ` ${ctx.dataset.label}: ${formatTHB(v)}${suffix}`;
            },
          },
        },
      },
      scales: {
        x: { ...scale, grid: { ...scale.grid, display: false }, ticks: { ...scale.ticks, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } },
        y: { ...scale, beginAtZero: true, ticks: { ...scale.ticks, maxTicksLimit: 6, callback: (value) => formatTHBCompact(Number(value)) } },
      },
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `theme` forces a rebuild with the new token values
  }, [roomCount, theme]);

  const summary = useMemo(() => {
    const vals = total.filter((v): v is number => v !== null);
    const collected = vals.reduce((a, b) => a + b, 0);
    let best: { period: string; value: number } | null = null;
    total.forEach((v, i) => { if (v !== null && (best === null || v > best.value)) best = { period: labels[i], value: v }; });
    return { collected, avg: vals.length ? collected / vals.length : 0, months: vals.length, best: best as { period: string; value: number } | null };
  }, [total, labels]);

  const rangeText = labels.length > 0 ? `${labels[0]} → ${labels[labels.length - 1]}` : '';
  const ariaLabel = labels.length > 0
    ? `Line chart of monthly rent collected per room and in total, ${labels.length} periods from ${labels[0]} to ${labels[labels.length - 1]}, ${series.length} room${series.length === 1 ? '' : 's'} selected, total ${formatTHB(summary.collected)}.`
    : 'Rent collection chart with no data.';
  const fieldStyle = { minHeight: 32, fontSize: 'var(--fs-xs)' } as const;

  return (
    <Panel
      className="fade-up"
      title={<>Rent collection history {labels.length > 0 && <Badge tone="neutral" mono style={{ marginLeft: 8, verticalAlign: 'middle' }}>{rangeText} · {labels.length} period{labels.length === 1 ? '' : 's'}</Badge>}</>}
      subtitle="One line per room plus the total across selected rooms. Months without a record are left as gaps."
      actions={rooms.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'flex-end' }}>
          <Segmented ariaLabel="Measure" value={measure} onChange={setMeasure} options={[{ id: 'total', label: 'Invoice total' }, { id: 'rent', label: 'Rent only' }]} />
          <div className="field field--inline">
            <label htmlFor="rent-chart-range" className="field-label">Period</label>
            <select id="rent-chart-range" value={range} onChange={(e) => setRange(e.target.value as RangePreset)} style={fieldStyle}>
              <option value="all">All time</option>
              <option value="12m">Last 12 months</option>
              <option value="24m">Last 24 months</option>
              <option value="ytd">This year</option>
              {years.map((y) => <option key={y} value={`y:${y}`}>{y}</option>)}
            </select>
          </div>
          <div className="field field--inline">
            <label htmlFor="rent-chart-from" className="field-label">From</label>
            <input id="rent-chart-from" type="month" value={from} onChange={(e) => setFrom(e.target.value)} style={fieldStyle} />
          </div>
          <div className="field field--inline">
            <label htmlFor="rent-chart-to" className="field-label">To</label>
            <input id="rent-chart-to" type="month" value={to} onChange={(e) => setTo(e.target.value)} style={fieldStyle} />
          </div>
        </div>
      )}
    >
      {rooms.length > 0 && (
        <div role="group" aria-label="Rooms" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          <button type="button" className="btn btn-sm btn-ghost" aria-pressed={selected === null} onClick={() => setSelected(null)}
            style={selected === null ? { borderColor: cssVar('--accent'), color: cssVar('--text') } : undefined}>
            All
          </button>
          {rooms.map((u) => {
            const on = selected === null || selected.includes(u.property.id);
            const i = activeRooms.indexOf(u);
            return (
              <button key={u.property.id} type="button" className="btn btn-sm btn-ghost" aria-pressed={on} onClick={() => toggleRoom(u.property.id)} title={u.property.name}
                style={on ? { borderColor: seriesColor(i), color: cssVar('--text') } : { opacity: 0.55 }}>
                <span className="swatch" aria-hidden="true" style={{ background: on ? seriesColor(i) : 'transparent', border: on ? undefined : '1px solid currentColor' }} />
                {unitShort(u)}
              </button>
            );
          })}
        </div>
      )}
      <div role="img" aria-label={ariaLabel} className="chart-frame" style={{ height: 300 }}>
        {labels.length === 0 || series.length === 0 ? (
          <Empty style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
            {rooms.length === 0
              ? 'No rental-fee records yet. Add collections in User Setup → Reference Data to see the history here.'
              : 'No records match the selected rooms and period.'}
          </Empty>
        ) : (
          <Chart type="line" data={chartData} options={chartOptions} />
        )}
      </div>
      {labels.length > 0 && series.length > 0 && (
        <p className="cell-muted" style={{ marginTop: 10, fontSize: 'var(--fs-xs)', display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
          <span>{labels.length} period{labels.length === 1 ? '' : 's'} shown</span>
          <span>Σ collected <strong className="cell-primary">{formatTHB(summary.collected)}</strong></span>
          <span>Avg / month <strong className="cell-primary">{formatTHB(summary.avg)}</strong></span>
          {summary.best && <span>Best month <strong className="cell-primary">{summary.best.period}</strong> · {formatTHB(summary.best.value)}</span>}
        </p>
      )}
    </Panel>
  );
}
