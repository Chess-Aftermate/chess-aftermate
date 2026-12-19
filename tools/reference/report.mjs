// Compares our labels with the ones marked by hand. Usage: pnpm reference
// Uses the smallest budgets, so the result does not depend on the machine.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { unpackOpenings } from '../../packages/core/src/index.ts';
import { covers, EngineKeeper, EnginePool, reviewBudget, reviewGame, withCache, workerCount } from '../../packages/engine/src/index.ts';
import { nodeTransport } from '../../packages/engine/test/node-transport.ts';
import { compare, describe, toVerdict } from './compare.ts';

const at = (path) => new URL(path, import.meta.url);
const readJson = (path, fallback) => (existsSync(at(path)) ? JSON.parse(readFileSync(at(path), 'utf8')) : fallback);

const games = readJson('games.json');
const marks = readJson('marks.json', {});
const data = '../../extension/public/data/openings';
const openings = unpackOpenings(readJson(`${data}.json`), Uint8Array.from(readFileSync(at(`${data}.bin`))).buffer);
const results = readJson('.cache.json', {});
const cache = {
  read: async (requests) => requests.map((asked) => (results[asked.fen] && covers(results[asked.fen].request, asked) ? results[asked.fen] : undefined)),
  write: (result) => (results[result.request.fen] = result),
};
const keeper = new EngineKeeper(() => EnginePool.start(workerCount(availableParallelism()), () => nodeTransport()));

const finished = games.filter(({ id }) => marks[id]?.done);
console.log(`${finished.length} of ${games.length} games are marked as finished.\n`);
const pairs = { tune: [], report: [] };
for (const { id, use, moves } of finished) {
  console.error(`Reviewing ${id}...`);
  // Every game in the set ended long ago. Only the moves are stored, so the result itself is a stand-in.
  const game = { site: 'pgn', gameId: id, white: { name: 'White' }, black: { name: 'Black' }, result: '1-0', source: 'manual', movesUci: moves.split(' ') };
  const review = await reviewGame(game, {
    engine: withCache(keeper, cache),
    budget: reviewBudget(0, 'standard'),
    openings,
    signal: new AbortController().signal,
    onEvent: () => {},
  });
  writeFileSync(at('.cache.json'), JSON.stringify(results));
  for (const move of review.moves) {
    const pair = { human: marks[id].plies[move.ply] ?? 'fine', ours: toVerdict(move.label) };
    pairs[use].push(pair);
    if (process.argv.includes('--list') && pair.human !== pair.ours) {
      const number = `${Math.ceil(move.ply / 2)}${move.ply % 2 ? '.' : '...'}`;
      console.log(`${id} ${number} ${move.san}: you ${pair.human}, ours ${pair.ours} (lost ${move.loss.toFixed(1)} points)`);
    }
  }
}
await keeper.retire();
if (pairs.tune.length) console.log(describe('Games used for tuning', compare(pairs.tune)));
if (pairs.report.length) console.log(describe('Games kept apart: the result that counts', compare(pairs.report)));
