'use client';

import { useState, useEffect, useMemo, type ReactNode } from 'react';
import { Chart as ChartJS, ArcElement, DoughnutController, Tooltip, Legend, type ChartOptions, type ChartData, type TooltipItem } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { useTheme } from '@/components/contexts/ThemeContext';
import { formatTHB, formatPct } from '@/components/ui/formatters';
import { cssVar, baseTooltipOptions } from '@/components/ui/chart-theme';

ChartJS.register(ArcElement, DoughnutController, Tooltip, Legend);

export interface PieSlice {
  label: string;
  value: number;
  color: string;
}

/**
 * Generic doughnut for share-of-total breakdowns. Weights are derived from `slices`
 * (value ÷ Σ value) so the chart always sums to 100 % of what it is given.
 */
export function AllocationPie({ slices, title, size = 168, center, cutout = '72%' }: {
  slices: PieSlice[];
  /** Used in the accessible description ("Doughnut chart of {title} …") */
  title: string;
  size?: number;
  /** Optional content overlaid in the middle of the ring */
  center?: ReactNode;
  cutout?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { theme } = useTheme(); // charts read CSS tokens from the canvas, so rebuild on theme change

  const { data, options, ariaLabel } = useMemo(() => {
    const total = slices.reduce((s, x) => s + x.value, 0);
    const weight = (v: number) => (total > 0 ? v / total : 0);
    const chartData: ChartData<'doughnut', number[], string> = {
      labels: slices.map((s) => s.label),
      datasets: [
        {
          data: slices.map((s) => s.value),
          backgroundColor: slices.map((s) => s.color),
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
      cutout,
      plugins: {
        legend: { display: false },
        tooltip: {
          ...baseTooltipOptions(),
          callbacks: {
            label: (ctx: TooltipItem<'doughnut'>) => {
              const slice = slices[ctx.dataIndex];
              return slice ? ` ${formatTHB(slice.value)} · ${formatPct(weight(slice.value))}` : '';
            },
          },
        },
      },
      animation: { animateRotate: true, animateScale: false, duration: 500 },
    };
    const label = slices.length
      ? `Doughnut chart of ${title} across ${slices.length} slice${slices.length === 1 ? '' : 's'} totalling ${formatTHB(total)}: ${slices.map((s) => `${s.label} ${formatPct(weight(s.value))}`).join(', ')}.`
      : `${title} chart with no data.`;
    return { data: chartData, options: chartOptions, ariaLabel: label };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `theme` forces a rebuild with the new token values
  }, [slices, title, cutout, theme]);

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }} role="img" aria-label={ariaLabel}>
      {mounted && <Doughnut data={data} options={options} />}
      {center && (
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none' }} aria-hidden="true">
          {center}
        </div>
      )}
    </div>
  );
}
