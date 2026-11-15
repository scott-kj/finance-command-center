// ─────────────────────────────────────────────────────────────
// domain/monte-carlo.ts — stochastic cash-flow simulation (pure).
//
// Used by the nightly quant job (10,000 paths, persisted to cashflow_forecasts).
// The random source is injectable so tests can run it deterministically.
// ─────────────────────────────────────────────────────────────

export interface MonteCarloUnit {
  /** Contract rent per month (THB). */
  rent: number;
  /** Probability the unit is vacant in a given month, decimal 0–1. */
  vacancy: number;
}

export interface MonteCarloInput {
  units: MonteCarloUnit[];
  /** Earned (non-rental) monthly income. */
  earnedIncome: number;
  /** Monthly outflow excluding mortgage debt service. */
  nonMortgageOutflow: number;
  /** Baseline monthly mortgage debt service. */
  mortgage: number;
  simulations?: number;
  horizonMonths?: number;
  /** Std-dev of the monthly mortgage-rate shock as a share of the payment (0 disables). */
  rateShockSigma?: number;
  rateShockFloor?: number;
  rateShockCap?: number;
  /** Monthly probability of an emergency repair on any unit (0 disables). */
  repairProbability?: number;
  /** Emergency repair cost in months of that unit's rent. */
  repairCostInRentMonths?: number;
  /** Cash-buffer rule: CVaR99 × months + mortgage × months. */
  bufferCvarMonths?: number;
  bufferMortgageMonths?: number;
  /** Uniform random source in [0,1). Defaults to Math.random. */
  random?: () => number;
}

export interface MonteCarloResult {
  p10: number;
  p50: number;
  p90: number;
  var99: number;
  cvar99: number;
  recommendedCashBuffer: number;
  simulations: number;
  horizonMonths: number;
}

/** Documented defaults of the persisted 10k-path forecast. */
export const MC_DEFAULTS = {
  simulations: 10_000,
  horizonMonths: 36,
  rateShockSigma: 0.005,
  rateShockFloor: -0.015,
  rateShockCap: 0.03,
  repairProbability: 0.03,
  repairCostInRentMonths: 1,
  bufferCvarMonths: 6,
  bufferMortgageMonths: 3,
} as const;

/** Box–Muller standard normal draw from a uniform source. Exported for tests. @devonly */
export function gaussian(random: () => number): number {
  const u1 = random() || 1e-12;
  const u2 = random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Deterministic mulberry32 PRNG — for tests and reproducible runs. Exported for tests. @devonly */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Simulate monthly net cash flow paths and summarise the distribution of the
 * average monthly surplus (P10/P50/P90) and the worst monthly deficit tail
 * (VaR99 / CVaR99), plus the cash-buffer recommendation.
 */
export function runMonteCarlo(input: MonteCarloInput): MonteCarloResult {
  const cfg = { ...MC_DEFAULTS, ...input };
  const random = input.random ?? Math.random;
  const sims = Math.max(1, Math.floor(cfg.simulations));
  const horizon = Math.max(1, Math.floor(cfg.horizonMonths));

  const surplusPaths: number[] = new Array(sims);
  const deficitSeverity: number[] = [];

  for (let s = 0; s < sims; s++) {
    let cumulative = 0;
    let maxDeficit = 0;
    for (let m = 0; m < horizon; m++) {
      let rentCollected = 0;
      let repairs = 0;
      for (const u of cfg.units) {
        if (random() >= u.vacancy) rentCollected += u.rent;
        if (cfg.repairProbability > 0 && random() < cfg.repairProbability) repairs += u.rent * cfg.repairCostInRentMonths;
      }
      const shock = cfg.rateShockSigma > 0 ? Math.max(cfg.rateShockFloor, Math.min(cfg.rateShockCap, gaussian(random) * cfg.rateShockSigma)) : 0;
      const mortgage = cfg.mortgage * (1 + shock);
      const net = cfg.earnedIncome + rentCollected - cfg.nonMortgageOutflow - mortgage - repairs;
      cumulative += net;
      if (net < 0 && -net > maxDeficit) maxDeficit = -net;
    }
    surplusPaths[s] = cumulative / horizon;
    if (maxDeficit > 0) deficitSeverity.push(maxDeficit);
  }

  surplusPaths.sort((a, b) => a - b);
  deficitSeverity.sort((a, b) => b - a);
  const pct = (p: number) => Math.round(surplusPaths[Math.min(sims - 1, Math.floor(sims * p))] ?? 0);
  const tailCount = Math.max(1, Math.floor(sims * 0.01));
  const var99 = Math.round(deficitSeverity[tailCount - 1] ?? 0);
  const tail = deficitSeverity.slice(0, tailCount);
  const cvar99 = tail.length > 0 ? Math.round(tail.reduce((a, v) => a + v, 0) / tail.length) : 0;
  const recommendedCashBuffer = Math.round(cvar99 * cfg.bufferCvarMonths + cfg.mortgage * cfg.bufferMortgageMonths);

  return { p10: pct(0.1), p50: pct(0.5), p90: pct(0.9), var99, cvar99, recommendedCashBuffer, simulations: sims, horizonMonths: horizon };
}
