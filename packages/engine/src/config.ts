export const ENGINE_CONFIG = {
  /** Labels are as good as with 16, for a little less memory (docs/PHASE-3.md). */
  hashMb: 8,
  minWorkers: 1,
  /** Keeps peak memory under the 400 MB budget (NFR-P8); see docs/SPIKE.md. */
  maxWorkers: 4,
  startupTimeoutMs: 15_000,
  /** FR-2.6: a search may take this many times longer than expected. */
  watchdogFactor: 3,
  /** Never stop a search sooner than this, however fast the machine looked in the benchmark. */
  watchdogMinMs: 10_000,
  /** Engines wait this long for another review before they stop and free their memory. */
  idleMs: 180_000,
  /** Assumed until the benchmark has run. Low on purpose. */
  fallbackNps: 50_000,
} as const;

/** FR-2.7: the first-run benchmark. */
export const BENCH_NODES = 1_000_000;
/** Benchmark speed is rounded down to this step so node budgets, and cache keys, stay stable. */
const NPS_STEP = 50_000;

/**
 * FR-3.3 and FR-3.4. `seconds` is the share of one benchmark second each search gets.
 * Two lines are enough for every label. A third takes work away from them (docs/PHASE-3.md).
 */
export const PASS_1 = { seconds: 0.15, minNodes: 50_000, maxNodes: 300_000, multipv: 2 } as const;
export const PASS_2 = { seconds: 0.7, minNodes: 250_000, maxNodes: 1_500_000, multipv: 2 } as const;

/**
 * Moves tried by hand are searched in growing steps: an answer in a fraction of a second, which then gets better.
 * From `sureNodes` on, a label is as reliable as one of the review.
 */
export const EXPLORE = { steps: [40_000, 300_000, 1_500_000], sureNodes: 300_000, multipv: 2 } as const;

/** FR-3.4: limits that keep Pass 2 within its time budget, whatever the game looks like. */
export const PASS_2_LIMITS = { rounds: 2, maxPositions: 40 } as const;

/** FR-3.6: what each mode multiplies the node budgets by. Zero skips the pass. */
export const MODES = {
  fast: { pass1: 0.5, pass2: 0 },
  standard: { pass1: 1, pass2: 1 },
  deep: { pass1: 2, pass2: 4 },
} as const;
export type Mode = keyof typeof MODES;

/** One search per position, with these limits. */
export interface PassBudget {
  nodes: number;
  multipv: number;
}
export interface ReviewBudget {
  pass1: PassBudget;
  pass2: PassBudget | null;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export function nodeBudget(nps: number, pass: typeof PASS_1 | typeof PASS_2): number {
  const stable = Math.floor(nps / NPS_STEP) * NPS_STEP;
  return Math.round(clamp(stable * pass.seconds, pass.minNodes, pass.maxNodes));
}

/** Budgets for a review. Until this machine has been measured (`nps` 0), the smallest give the first result soonest. */
export function reviewBudget(nps: number, mode: Mode): ReviewBudget {
  const factor = MODES[mode];
  return {
    pass1: { nodes: nodeBudget(nps, PASS_1) * factor.pass1, multipv: PASS_1.multipv },
    pass2: factor.pass2 ? { nodes: nodeBudget(nps, PASS_2) * factor.pass2, multipv: PASS_2.multipv } : null,
  };
}

/** FR-2.3. `limit` is the user's own maximum, if any. */
export function workerCount(hardwareConcurrency: number, limit: number = ENGINE_CONFIG.maxWorkers): number {
  return clamp(hardwareConcurrency - 1, ENGINE_CONFIG.minWorkers, Math.min(limit, ENGINE_CONFIG.maxWorkers));
}
