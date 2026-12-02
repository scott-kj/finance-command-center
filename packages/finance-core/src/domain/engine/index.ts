// ─────────────────────────────────────────────────────────────
// domain/engine/index.ts — The single financial engine (barrel).
//
// Pure, deterministic, side-effect free. Every displayed metric in
// the application is produced by one of these sections and
// documented in docs/FORMULAS.md.
//
// Rules:
//  • Inputs are normalized domain objects (see ../normalize.ts).
//  • All money is THB, stored as plain numbers; rounding happens
//    ONLY at the presentation boundary (formatters) except where a
//    metric is defined as an integer (e.g. counts).
//  • Division by zero yields `null`, never Infinity/NaN, so the UI
//    can render "—".
//  • Assumptions are explicit parameters with documented defaults.
// ─────────────────────────────────────────────────────────────

export * from './shared';
export * from './balance-sheet';
export * from './cashflow';
export * from './real-estate';
export * from './freedom';
export * from './tax';
export * from './insurance';
export * from './projections';
export * from './investments';
