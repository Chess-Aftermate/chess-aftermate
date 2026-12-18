export const ENGINE_CONFIG = {
  hashMb: 16,
  minWorkers: 1,
  /** Keeps peak memory under the 400 MB budget (NFR-P8); see docs/SPIKE.md. */
  maxWorkers: 4,
  startupTimeoutMs: 15_000,
  /** FR-2.6: a search may take this many times longer than expected. */
  watchdogFactor: 3,
  /** Never stop a search sooner than this, however fast the machine looked in the benchmark. */
  watchdogMinMs: 10_000,
  /** Assumed until the benchmark has run. Low on purpose. */
  fallbackNps: 50_000,
} as const;

/** FR-2.7: the first-run benchmark. */
export const BENCH_NODES = 1_000_000;
/** Benchmark speed is rounded down to this step so node budgets, and cache keys, stay stable. */
const NPS_STEP = 50_000;

/** FR-3.3 and FR-3.4. `seconds` is the share of one benchmark second each search gets. */
export const PASS_1 = { seconds: 0.15, minNodes: 50_000, maxNodes: 300_000, multipv: 2 } as const;
export const PASS_2 = { seconds: 1.5, minNodes: 500_000, maxNodes: 3_000_000, multipv: 3 } as const;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export function nodeBudget(nps: number, pass: typeof PASS_1 | typeof PASS_2): number {
  const stable = Math.floor(nps / NPS_STEP) * NPS_STEP;
  return Math.round(clamp(stable * pass.seconds, pass.minNodes, pass.maxNodes));
}

/** FR-2.3 */
export function workerCount(hardwareConcurrency: number): number {
  return clamp(hardwareConcurrency - 1, ENGINE_CONFIG.minWorkers, ENGINE_CONFIG.maxWorkers);
}
