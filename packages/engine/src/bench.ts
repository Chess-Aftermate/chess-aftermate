import { BENCH_NODES, nodeBudget, PASS_1, PASS_2 } from './config.ts';
import { EnginePool } from './pool.ts';
import type { EngineTransport } from './uci.ts';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const SPEED_TEST = { fen: START_FEN, nodes: BENCH_NODES, multipv: 1 };

export interface BenchReport {
  workers: number;
  startupMs: number;
  /** Nodes per second of one engine running alone, one value per run. Early runs include WASM tier-up. */
  soloRuns: number[];
  /** Median of `soloRuns`. */
  soloNps: number;
  /** Nodes per second of each engine while all of them run. */
  pooledNps: number;
  /** One time per run. The first is what a user gets: freshly started workers. */
  pass1: { positions: number; nodes: number; ms: number[] };
  pass2: { positions: number; nodes: number; ms: number };
}

export interface BenchOptions {
  workers: number;
  createTransport: () => EngineTransport;
  /** Non-terminal positions of one real game. */
  fens: readonly string[];
  /** Evenly spaced positions re-searched with the Pass 2 budget. */
  pass2Sample: number;
  onStep?: (step: string) => void;
}

async function timed<T>(work: () => Promise<T>): Promise<[T, number]> {
  const start = performance.now();
  const value = await work();
  return [value, Math.round(performance.now() - start)];
}

const REPEATS = 3;

async function repeat<T>(work: () => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < REPEATS; i++) results.push(await work());
  return results;
}

export const median = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1]!;
const perSecond = (nodes: number, ms: number): number => Math.round((nodes / ms) * 1000);

/** FR-2.7: nodes per second of one engine on the start position, one value per run. */
export async function measureSpeed(createTransport: () => EngineTransport, signal?: AbortSignal): Promise<number[]> {
  const pool = await EnginePool.start(1, createTransport);
  const stop = (): void => pool.dispose();
  signal?.addEventListener('abort', stop);
  try {
    signal?.throwIfAborted();
    return await repeat(async () => {
      const [[result], ms] = await timed(() => pool.run([SPEED_TEST]));
      return perSecond(result!.nodes, ms);
    });
  } finally {
    signal?.removeEventListener('abort', stop);
    pool.dispose();
  }
}

/** Measures what Gate 0 needs: engine speed alone and in a pool, then the time of both passes. */
export async function runBench(options: BenchOptions): Promise<BenchReport> {
  const { workers, createTransport, fens, pass2Sample, onStep } = options;

  onStep?.('Speed, 1 worker');
  const soloRuns = await measureSpeed(createTransport);
  const soloNps = median(soloRuns);

  onStep?.(`Starting ${workers} workers`);
  const [pool, startupMs] = await timed(() => EnginePool.start(workers, createTransport));
  try {
    onStep?.(`Pass 1, ${fens.length} positions`);
    const n1 = nodeBudget(soloNps, PASS_1);
    const pass1Requests = fens.map((fen) => ({ fen, nodes: n1, multipv: PASS_1.multipv }));
    const pass1Ms = await repeat(async () => (await timed(() => pool.run(pass1Requests)))[1]);

    onStep?.(`Speed, ${workers} workers`);
    const [pooled, pooledMs] = await timed(() => pool.run(Array.from({ length: workers }, () => SPEED_TEST)));
    const pooledNps = perSecond(pooled.reduce((sum, r) => sum + r.nodes, 0) / workers, pooledMs);

    onStep?.(`Pass 2, ${pass2Sample} positions`);
    const n2 = nodeBudget(soloNps, PASS_2);
    const sample = Array.from({ length: pass2Sample }, (_, i) => fens[Math.floor((i * fens.length) / pass2Sample)]!);
    const [, pass2Ms] = await timed(() => pool.run(sample.map((fen) => ({ fen, nodes: n2, multipv: PASS_2.multipv }))));

    return {
      workers,
      startupMs,
      soloRuns,
      soloNps,
      pooledNps,
      pass1: { positions: fens.length, nodes: n1, ms: pass1Ms },
      pass2: { positions: pass2Sample, nodes: n2, ms: pass2Ms },
    };
  } finally {
    pool.dispose();
  }
}
