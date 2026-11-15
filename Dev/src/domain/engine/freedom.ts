// ─────────────────────────────────────────────────────────────
// domain/engine/freedom.ts — 4. Freedom / milestones
//
// Progress toward the long-term net-worth target, required CAGR and next milestone.
// Pure, deterministic, side-effect free; see docs/FORMULAS.md.
// ─────────────────────────────────────────────────────────────

import type { Milestone } from '@/domain/types';
import type { Ratio } from './shared';

export interface FreedomProgress {
  target: number;
  targetYear: number | null;
  targetSource: 'milestone' | 'settings' | 'none';
  /** netWorth / target, decimal, clamped ≥ 0 (can exceed 1) */
  progress: number;
  remaining: number;
  /** Compound annual growth rate required to reach target by targetYear from current net worth (decimal); null when not computable */
  requiredCAGR: Ratio;
  /** Years to reach target at `assumedReturn` with no further contributions; null when net worth ≤ 0 */
  yearsAtAssumedReturn: Ratio;
  nextMilestone: Milestone | null;
  milestones: Array<Milestone & { progress: number; reached: boolean }>;
}

/** Progress toward the long-term net-worth target (largest milestone unless settings override), required CAGR and next milestone. */
export function computeFreedom(netWorth: number, milestones: Milestone[], settingsTarget: number | null, assumedReturn: number, asOf: Date): FreedomProgress {
  const sorted = [...milestones].sort((a, b) => a.targetNetWorth - b.targetNetWorth);
  const ultimate = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const target = ultimate?.targetNetWorth ?? settingsTarget ?? 0;
  const targetYear = ultimate?.targetYear ?? null;
  const yearsLeft = targetYear !== null ? targetYear - asOf.getFullYear() - (asOf.getMonth() / 12) : null;
  const requiredCAGR = netWorth > 0 && target > 0 && yearsLeft !== null && yearsLeft > 0 ? Math.pow(target / netWorth, 1 / yearsLeft) - 1 : null;
  const yearsAtAssumedReturn = netWorth > 0 && target > netWorth && assumedReturn > 0 ? Math.log(target / netWorth) / Math.log(1 + assumedReturn) : netWorth >= target && target > 0 ? 0 : null;
  const decorated = sorted.map((m) => ({ ...m, progress: m.targetNetWorth > 0 ? Math.max(0, netWorth / m.targetNetWorth) : 0, reached: netWorth >= m.targetNetWorth }));
  return {
    target,
    targetYear,
    targetSource: ultimate ? 'milestone' : settingsTarget ? 'settings' : 'none',
    progress: target > 0 ? Math.max(0, netWorth / target) : 0,
    remaining: Math.max(0, target - netWorth),
    requiredCAGR,
    yearsAtAssumedReturn,
    nextMilestone: decorated.find((m) => !m.reached) ?? null,
    milestones: decorated,
  };
}
