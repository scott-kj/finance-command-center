'use client';

import { useId } from 'react';
import type { NetWorthSimulationParams } from '@/domain/engine';
import { Slider } from '@/components/ui/Slider';
import { formatTHB, formatPct } from '@/components/ui/formatters';

/** The subset of simulation inputs the Command Center lets the user vary, plus the net-worth target. */
export type SimulatorOverrides = Pick<
  NetWorthSimulationParams,
  'marketReturn' | 'realEstateGrowth' | 'inflation' | 'dcaMonthly' | 'gpfMonthly' | 'gpfReturn' | 'extraDebtPaymentMonthly' | 'contributionGrowth' | 'horizonYears'
> & { target: number };

const DEFAULT_TARGET = 100_000_000;

/** Seed the override state from the engine's baseline params and the freedom target. */
export function seedOverrides(params: NetWorthSimulationParams, target: number): SimulatorOverrides {
  return {
    marketReturn: params.marketReturn,
    realEstateGrowth: params.realEstateGrowth,
    inflation: params.inflation,
    dcaMonthly: params.dcaMonthly,
    gpfMonthly: params.gpfMonthly,
    gpfReturn: params.gpfReturn,
    extraDebtPaymentMonthly: params.extraDebtPaymentMonthly,
    contributionGrowth: params.contributionGrowth,
    horizonYears: params.horizonYears,
    target: target > 0 ? target : DEFAULT_TARGET,
  };
}

export function overridesEqual(a: SimulatorOverrides, b: SimulatorOverrides): boolean {
  return (Object.keys(a) as Array<keyof SimulatorOverrides>).every((k) => Math.abs(a[k] - b[k]) < 1e-9);
}

/** Sliders are integer-stepped in basis points / THB so the range input never drifts from the decimal rate. */
const pct = (v: number) => Math.round(v * 1000) / 10;
const fromPct = (v: number) => v / 100;

export function NetWorthSimulator({ value, baseline, onChange, onReset, dirty }: {
  value: SimulatorOverrides;
  baseline: SimulatorOverrides;
  onChange: (next: SimulatorOverrides) => void;
  onReset: () => void;
  dirty: boolean;
}) {
  const uid = useId();
  const set = <K extends keyof SimulatorOverrides>(k: K, v: number) => onChange({ ...value, [k]: v });
  const hintFor = (k: keyof SimulatorOverrides, fmt: (v: number) => string) =>
    Math.abs(value[k] - baseline[k]) > 1e-9 ? `Data: ${fmt(baseline[k])}` : undefined;
  const pctFmt = (v: number) => formatPct(v);

  return (
    <div className="control-group" role="group" aria-label="Simulation assumptions" style={{ marginTop: 16 }}>
      <div className="flex-between flex-wrap" style={{ gap: 8 }}>
        <span className="label">What-if assumptions</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onReset} disabled={!dirty}>Reset to data</button>
      </div>
      <div className="form-grid">
        <Slider id={`${uid}-mkt`} label="Market return p.a." value={pct(value.marketReturn)} display={pctFmt(value.marketReturn)} min={0} max={20} step={0.1} onChange={(v) => set('marketReturn', fromPct(v))} hint={hintFor('marketReturn', pctFmt)} />
        <Slider id={`${uid}-re`} label="Real-estate growth p.a." value={pct(value.realEstateGrowth)} display={pctFmt(value.realEstateGrowth)} min={-5} max={15} step={0.1} onChange={(v) => set('realEstateGrowth', fromPct(v))} hint={hintFor('realEstateGrowth', pctFmt)} />
        <Slider id={`${uid}-inf`} label="Inflation p.a." value={pct(value.inflation)} display={pctFmt(value.inflation)} min={0} max={10} step={0.1} onChange={(v) => set('inflation', fromPct(v))} hint={hintFor('inflation', pctFmt)} />
        <Slider id={`${uid}-dca`} label="Monthly DCA" value={value.dcaMonthly} display={formatTHB(value.dcaMonthly)} min={0} max={200_000} step={1_000} onChange={(v) => set('dcaMonthly', v)} hint={hintFor('dcaMonthly', formatTHB)} />
        <Slider id={`${uid}-gpfm`} label="Monthly GPF contribution" value={value.gpfMonthly} display={formatTHB(value.gpfMonthly)} min={0} max={50_000} step={500} onChange={(v) => set('gpfMonthly', v)} hint={hintFor('gpfMonthly', formatTHB)} />
        <Slider id={`${uid}-gpfr`} label="GPF return p.a." value={pct(value.gpfReturn)} display={pctFmt(value.gpfReturn)} min={0} max={15} step={0.1} onChange={(v) => set('gpfReturn', fromPct(v))} hint={hintFor('gpfReturn', pctFmt)} />
        <Slider id={`${uid}-debt`} label="Extra monthly debt repayment" value={value.extraDebtPaymentMonthly} display={formatTHB(value.extraDebtPaymentMonthly)} min={0} max={200_000} step={1_000} onChange={(v) => set('extraDebtPaymentMonthly', v)} hint={hintFor('extraDebtPaymentMonthly', formatTHB)} />
        <Slider id={`${uid}-cg`} label="Annual contribution growth" value={pct(value.contributionGrowth)} display={pctFmt(value.contributionGrowth)} min={0} max={15} step={0.1} onChange={(v) => set('contributionGrowth', fromPct(v))} hint={hintFor('contributionGrowth', pctFmt)} />
        <Slider id={`${uid}-hz`} label="Horizon" value={value.horizonYears} display={`${value.horizonYears} yrs`} min={5} max={50} step={1} onChange={(v) => set('horizonYears', v)} hint={hintFor('horizonYears', (v) => `${v} yrs`)} />
        <div className="field">
          <label htmlFor={`${uid}-target`} className="field-label">Net-worth target (THB)</label>
          <input
            id={`${uid}-target`}
            type="number"
            inputMode="numeric"
            min={0}
            step={1_000_000}
            value={value.target}
            onChange={(e) => set('target', Math.max(0, Number(e.target.value) || 0))}
          />
          {hintFor('target', formatTHB) && <div className="field-hint">{hintFor('target', formatTHB)}</div>}
        </div>
      </div>
    </div>
  );
}
