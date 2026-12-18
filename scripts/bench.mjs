// Command-line version of the panel benchmark. Takes well under a minute; run it on an idle machine.
// Usage: pnpm bench [engine script] [workers]
import { availableParallelism } from 'node:os';
import { positionsFromUci, parsePgn } from '../packages/core/src/index.ts';
import { BENCH_GAME_PGN, runBench, workerCount } from '../packages/engine/src/index.ts';
import { nodeTransport } from '../packages/engine/test/node-transport.ts';

const script = process.argv[2] ?? 'stockfish-19-lite-single.js';
const workers = Number(process.argv[3] ?? workerCount(availableParallelism()));
const fens = positionsFromUci(parsePgn(BENCH_GAME_PGN).movesUci).filter((p) => !p.terminalScore).map((p) => p.fen);
const report = await runBench({
  workers,
  fens,
  pass2Sample: 12,
  createTransport: () => nodeTransport(script),
  onStep: (step) => console.error(step),
});
console.log(JSON.stringify({ script, ...report }, null, 2));
