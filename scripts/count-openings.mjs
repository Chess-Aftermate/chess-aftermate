// Turns the games from extract-games.py into data/openings/played.txt: the moves strong players really choose.
// Usage: node scripts/count-openings.mjs games.txt
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from '../packages/core/node_modules/chess.js/dist/esm/chess.js';

/** A move is in the book when one of these fits: seen this often, in at least this share of the games that got there. */
const BOOK_RULES = [
  { minGames: 10, minShare: 0.03 },
  // Deep in a main line games get few, but the same move keeps being chosen.
  { minGames: 5, minShare: 0.1 },
];
/** Rarer move orders are not followed. */
const MIN_GAMES = 3;

const games = readFileSync(process.argv[2], 'utf8').trimEnd().split('\n').sort();
const chess = new Chess();
const positionKey = () => chess.fen().split(' ').slice(0, 4).join(' ');

/** Position to how often it was reached, over all move orders, and what was played there. */
const positions = new Map();
/** Games `from` to `to` share their first `at` characters, which the board has already played. */
function count(from, to, at) {
  const key = positionKey();
  const entry = positions.get(key) ?? { games: 0, moves: {} };
  positions.set(key, entry);
  entry.games += to - from;
  for (let first = from, next; first < to; first = next) {
    const game = games[first];
    const end = game.indexOf(' ', at) < 0 ? game.length : game.indexOf(' ', at);
    next = first + 1;
    if (end <= at) continue;
    while (next < to && `${games[next]} `.startsWith(`${game.slice(0, end)} `)) next++;
    if (next - first < MIN_GAMES) continue;
    const { san } = chess.move(game.slice(at, end));
    entry.moves[san] = (entry.moves[san] ?? 0) + next - first;
    count(first, next, end + 1);
    chess.undo();
  }
}
count(0, games.length, 0);

/** Every position of the book, with the move most games took to reach it. Found level by level, so a route never loops. */
const start = positionKey();
const book = new Map([[start, { depth: 0, times: 0 }]]);
for (const [from, { depth }] of book) {
  const { games: total, moves } = positions.get(from);
  for (const [san, times] of Object.entries(moves)) {
    if (!BOOK_RULES.some(({ minGames, minShare }) => times >= minGames && times >= total * minShare)) continue;
    const after = new Chess(`${from} 0 1`);
    after.move(san);
    const key = after.fen().split(' ').slice(0, 4).join(' ');
    const known = book.get(key);
    if (!known) book.set(key, { depth: depth + 1, times, from, san });
    else if (known.depth > depth && known.times < times) Object.assign(known, { times, from, san });
  }
}

const children = Map.groupBy([...book].filter(([key]) => key !== start), ([, { from }]) => from);
/** Each position once, as moves from the start. A line first says how many moves it shares with the one before. */
const lines = [];
let line = [];
function list(key, path) {
  const next = (children.get(key) ?? []).sort(([, a], [, b]) => b.times - a.times);
  for (const [child, { san }] of next) list(child, [...path, `${san}:${positions.get(child).games}`]);
  if (next.length) return;
  const different = line.findIndex((move, i) => move !== path[i]);
  const shared = different < 0 ? line.length : different;
  lines.push([shared, ...path.slice(shared)].join(' '));
  line = path;
}
list(start, []);

const header = [
  `# Moves chosen by players rated 1800 or more in ${games.length} games from lichess.org (CC0, database.lichess.org).`,
  '# Made by scripts/count-openings.mjs. Each line: how many moves it shares with the line before, then move:games.',
];
writeFileSync(new URL('../data/openings/played.txt', import.meta.url), [...header, ...lines, ''].join('\n'));
console.log(`${games.length} games, ${positions.size} positions seen, ${book.size} kept`);
