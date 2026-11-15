'use client';

import type { CSSProperties } from 'react';
import { formatPct } from '@/components/ui/formatters';

export interface StackSegment {
  label: string;
  /** Share of the bar, decimal 0–1. Segments whose share is ≤ 0 are skipped. */
  share: number;
  color: string;
  /** Formatted value shown in the legend (and the segment tooltip). */
  value: string;
  /** Prefix drawn before the value in the legend, e.g. "−" for an outflow. */
  sign?: string;
  /** Show in the legend but not as a bar segment (e.g. an overlay the caller draws itself). */
  legendOnly?: boolean;
}

/**
 * Thin div-based stacked bar (`.meter--stack`) with a `chart-legend` beneath it.
 * Purely presentational: the caller computes shares so no figure is derived here.
 */
export function StackBar({ segments, ariaLabel, legend = true, height = 8, style, children }: {
  segments: StackSegment[];
  ariaLabel: string;
  legend?: boolean;
  height?: number;
  style?: CSSProperties;
  /** Optional overlay rendered inside the bar (absolutely positioned by the caller). */
  children?: React.ReactNode;
}) {
  const visible = segments.filter((s) => s.share > 0 && !s.legendOnly);
  return (
    <div style={style}>
      <div className="meter meter--stack" role="img" aria-label={ariaLabel} style={{ height, position: 'relative' }}>
        {visible.map((s) => (
          <div key={s.label} style={{ width: `${Math.min(100, s.share * 100)}%`, background: s.color }} title={`${s.label}: ${s.value} (${formatPct(s.share, 0)})`} />
        ))}
        {children}
      </div>
      {legend && (
        <div className="chart-legend" style={{ marginTop: 8 }}>
          {segments.map((s) => (
            <span key={s.label} className="item">
              <span className="swatch" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
              <span className="v">{s.sign}{s.value}</span>
              {s.share > 0 && <span className="text-tertiary">{formatPct(s.share, 0)}</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
