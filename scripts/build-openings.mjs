// Turns the CC0 lichess chess-openings tables in data/openings into the file the extension ships.
// Usage: node scripts/build-openings.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { openingKey, parsePgn, positionsFromUci } from '../packages/core/src/index.ts';

const root = new URL('../', import.meta.url);
const names = [];
const positions = {};
const seen = new Map();
for (const volume of 'abcde') {
  const rows = readFileSync(new URL(`data/openings/${volume}.tsv`, root), 'utf8').trim().split('\n').slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t');
    const fens = positionsFromUci(parsePgn(`${pgn} 1-0`).movesUci).map((position) => position.fen);
    fens.forEach((fen, i) => {
      const key = openingKey(fen);
      const position = fen.split(' ').slice(0, 4).join(' ');
      if ((seen.get(key) ?? position) !== position) throw new Error('Two positions share a key');
      seen.set(key, position);
      if (i === fens.length - 1) positions[key] = names.push([eco, name]) - 1;
      else positions[key] ??= -1;
    });
  }
}
writeFileSync(new URL('extension/public/data/openings.json', root), JSON.stringify({ names, positions }));
console.log(`${names.length} names, ${seen.size} positions`);
