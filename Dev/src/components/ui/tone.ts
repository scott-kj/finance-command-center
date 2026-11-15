// ─────────────────────────────────────────────────────────────
// tone.ts — Threshold → { label, tone } bands shared by KPI cards
// ─────────────────────────────────────────────────────────────
// Pure helpers. Thresholds are the ones the dashboard and property
// views have always used; label text is configurable per call site
// so each renders exactly the wording it did before.
// ─────────────────────────────────────────────────────────────

import type { Tone } from '@/components/ui/primitives';

export interface Band { label: string; tone: Tone }

interface BandOptions { nullLabel?: string }

/** DSCR: ≥1.3 Comfortable · ≥1.1 Adequate · else Tight. Null (no debt service) → `nullLabel`. */
export function dscrBand(dscr: number | null, opts: BandOptions = {}): Band {
  if (dscr === null) return { label: opts.nullLabel ?? '—', tone: 'neutral' };
  if (dscr >= 1.3) return { label: 'Comfortable', tone: 'positive' };
  if (dscr >= 1.1) return { label: 'Adequate', tone: 'warning' };
  return { label: 'Tight', tone: 'negative' };
}

/** LTV: ≤0.7 Conservative · ≤0.85 Moderate · else High. */
export function ltvBand(ltv: number | null, opts: BandOptions = {}): Band {
  if (ltv === null) return { label: opts.nullLabel ?? '—', tone: 'neutral' };
  if (ltv <= 0.7) return { label: 'Conservative', tone: 'positive' };
  if (ltv <= 0.85) return { label: 'Moderate', tone: 'warning' };
  return { label: 'High', tone: 'negative' };
}

/** Savings rate: ≥0.4 Strong saver · ≥0.2 Healthy · ≥0 Thin margin · else Deficit. */
export function surplusBand(rate: number | null, opts: BandOptions = {}): Band {
  if (rate === null) return { label: opts.nullLabel ?? 'No income data', tone: 'neutral' };
  if (rate >= 0.4) return { label: 'Strong saver', tone: 'positive' };
  if (rate >= 0.2) return { label: 'Healthy', tone: 'warning' };
  if (rate >= 0) return { label: 'Thin margin', tone: 'warning' };
  return { label: 'Deficit', tone: 'negative' };
}

/** Liquidity runway in months: ≥6 Comfortable · ≥3 Adequate · else Thin buffer. */
export function runwayBand(months: number | null, opts: BandOptions = {}): Band {
  if (months === null) return { label: opts.nullLabel ?? 'No outflow data', tone: 'neutral' };
  if (months >= 6) return { label: 'Comfortable', tone: 'positive' };
  if (months >= 3) return { label: 'Adequate', tone: 'warning' };
  return { label: 'Thin buffer', tone: 'negative' };
}

/** Debt-to-asset ratio: ≤0.5 Low · ≤0.7 Moderate · else High leverage. */
export function leverageBand(ratio: number | null, opts: BandOptions = {}): Band {
  if (ratio === null) return { label: opts.nullLabel ?? '—', tone: 'neutral' };
  if (ratio <= 0.5) return { label: 'Low leverage', tone: 'positive' };
  if (ratio <= 0.7) return { label: 'Moderate leverage', tone: 'warning' };
  return { label: 'High leverage', tone: 'negative' };
}

/** Sign of a number → positive / negative; zero (or NaN) → `zeroTone` (default 'default'). */
export function signTone<Z extends Tone = 'default'>(n: number, zeroTone?: Z): 'positive' | 'negative' | Z {
  if (n > 0) return 'positive';
  if (n < 0) return 'negative';
  return (zeroTone ?? 'default') as Z;
}
