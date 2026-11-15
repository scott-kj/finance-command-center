'use client';

import type { ReactNode } from 'react';

/**
 * Labelled range input used by every simulator (Command Center, Investments, Simulation Studio).
 * `display` is the formatted current value shown on the right of the label.
 */
export function Slider({ id, label, value, display, min, max, step, onChange, hint, disabled }: {
  id: string;
  label: ReactNode;
  value: number;
  display: ReactNode;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className="slider">
      <label htmlFor={id} className="slider-head">
        <span>{label}</span>
        <span className="v">{display}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} style={{ width: '100%' }} />
      {hint && <div className="caption" style={{ marginTop: 2 }}>{hint}</div>}
    </div>
  );
}
