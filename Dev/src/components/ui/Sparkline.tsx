'use client';

import { useId } from 'react';

/**
 * Tiny inline SVG line (no Chart.js) for trend hints inside cards and table rows.
 * Colours come from CSS tokens so it follows the theme automatically.
 */
export function Sparkline({ values, width = 96, height = 28, stroke = 'var(--accent)', fill = true, baseline, ariaLabel }: {
  values: Array<number | null>;
  width?: number;
  height?: number;
  stroke?: string;
  /** Soft area fill under the line */
  fill?: boolean;
  /** Optional reference level drawn as a dashed hairline (e.g. contract rent) */
  baseline?: number | null;
  ariaLabel: string;
}) {
  const id = useId();
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (nums.length < 2) return <span className="caption" aria-label={ariaLabel}>—</span>;
  const all = baseline !== null && baseline !== undefined ? [...nums, baseline] : nums;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const pad = 2;
  const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
  const y = (v: number) => height - pad - ((v - min) / span) * (height - pad * 2);
  let d = '';
  let open = false;
  values.forEach((v, i) => {
    if (v === null || !Number.isFinite(v)) { open = false; return; }
    d += `${open ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
    open = true;
  });
  const firstIdx = values.findIndex((v) => v !== null);
  const lastIdx = values.length - 1 - [...values].reverse().findIndex((v) => v !== null);
  const area = fill ? `${d}L${x(lastIdx).toFixed(1)},${height - pad} L${x(firstIdx).toFixed(1)},${height - pad} Z` : '';
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} style={{ display: 'inline-block', overflow: 'visible', verticalAlign: 'middle' }}>
      {fill && (
        <>
          <defs>
            <linearGradient id={`${id}-g`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={stroke} stopOpacity="0.28" />
              <stop offset="1" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${id}-g)`} />
        </>
      )}
      {baseline !== null && baseline !== undefined && (
        <line x1={pad} x2={width - pad} y1={y(baseline)} y2={y(baseline)} stroke="var(--text-muted)" strokeWidth={1} strokeDasharray="3 3" />
      )}
      <path d={d.trim()} fill="none" stroke={stroke} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(lastIdx)} cy={y(values[lastIdx] as number)} r={2.2} fill={stroke} />
    </svg>
  );
}
