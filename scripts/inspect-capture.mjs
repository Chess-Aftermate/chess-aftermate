// Prints the structure of a capture, never its values, and checks the TCN decoder on every game in it.
// Usage: node scripts/inspect-capture.mjs <capture.json>
import { readFileSync } from 'node:fs';
import { describeShape } from '../packages/adapters/src/index.ts';
import { decodeTcn, uciFromPgn } from '../packages/core/src/index.ts';

const { callback, pubapi, type } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
console.log(JSON.stringify({ type, callback: describeShape(callback, 6), pubapi: describeShape(pubapi?.game, 6) }, null, 1));

const games = [pubapi?.game, ...(pubapi?.sampleGames ?? [])].filter(Boolean);
const matching = games.filter((game) => decodeTcn(game.tcn).join() === uciFromPgn(game.pgn).join());
console.log(`TCN matches the PGN in ${matching.length} of ${games.length} games`);
console.log('Callback moveList equals public API tcn:', callback?.game?.moveList === pubapi?.game?.tcn);
