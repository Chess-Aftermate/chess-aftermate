// Turns data/openings into the two files the extension ships: the names, and every position of the book.
// Usage: node scripts/build-openings.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { openingKey, packOpenings, parsePgn, positionsFromUci } from '../packages/core/src/index.ts';
import { Chess } from '../packages/core/node_modules/chess.js/dist/esm/chess.js';

const source = (name) => readFileSync(new URL(`../data/openings/${name}`, import.meta.url), 'utf8').trim().split('\n');
const shipped = (name) => new URL(`../extension/public/data/${name}`, import.meta.url);

/** Key to what is known about the position. */
const positions = new Map();
const fenOf = new Map();
function add(fen, facts) {
  const key = openingKey(fen);
  const position = fen.split(' ').slice(0, 4).join(' ');
  if ((fenOf.get(key) ?? position) !== position) throw new Error('Two positions share a key');
  fenOf.set(key, position);
  positions.set(key, { ...positions.get(key), ...facts });
}

// Named lines: the CC0 tables of lichess-org/chess-openings.
const names = [];
const lines = [];
for (const volume of 'abcde') {
  for (const row of source(`${volume}.tsv`).slice(1)) {
    const [eco, name, pgn] = row.split('\t');
    const fens = positionsFromUci(parsePgn(`${pgn} 1-0`).movesUci).map((position) => position.fen);
    fens.forEach((fen, i) => add(fen, i === fens.length - 1 ? { name: names.push([eco, name]) - 1 } : {}));
    lines.push(fens);
  }
}
const named = positions.size;

// What strong players really play: made by count-openings.mjs.
const fens = [new Chess().fen()];
for (const line of source('played.txt')) {
  if (line.startsWith('#')) continue;
  const [shared, ...moves] = line.split(' ');
  fens.length = Number(shared) + 1;
  for (const move of moves) {
    const [san, games] = move.split(':');
    const chess = new Chess(fens.at(-1));
    chess.move(san);
    fens.push(chess.fen());
    add(chess.fen(), { games: Number(games) });
  }
  lines.unshift([...fens]);
}

// A position without a name of its own takes the one of the line that leads there. Played lines come first.
for (const line of lines) {
  let last;
  for (const fen of line) {
    const position = positions.get(openingKey(fen));
    last = position.name ??= last;
  }
}

writeFileSync(shipped('openings.json'), JSON.stringify(names));
writeFileSync(shipped('openings.bin'), packOpenings(positions));
console.log(`${names.length} names, ${named} positions in named lines, ${positions.size} positions in all`);
