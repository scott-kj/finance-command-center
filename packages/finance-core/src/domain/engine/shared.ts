// ─────────────────────────────────────────────────────────────
// domain/engine/shared.ts — Shared engine primitives
//
// `Ratio` / `safeDiv` (division by zero yields null, never Infinity/NaN, so the UI can
// render "—") and the `DataWarning` shape every section emits.
// Pure, deterministic, side-effect free; see docs/FORMULAS.md.
// ─────────────────────────────────────────────────────────────


export type Ratio = number | null;

/** numerator ÷ denominator, or null when the denominator is zero / not finite (renders as "—"). */
export function safeDiv(numerator: number, denominator: number): Ratio {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  return numerator / denominator;
}

export interface DataWarning {
  code: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  context?: Record<string, unknown>;
}
