// Turns a raw capture into fixtures that are safe to commit. Works from an allowlist: only fields in the
// schemas survive, then names, ids, dates and exact ratings are replaced. The sample games keep moves only.
// Usage: node scripts/anonymise-capture.mjs <capture.json> <fixture name>
import { readFileSync, writeFileSync } from 'node:fs';
import { callbackSchema, publicGameSchema } from '../packages/adapters/src/index.ts';
import { uciFromPgn } from '../packages/core/src/index.ts';

const [input, name] = process.argv.slice(2);
const raw = JSON.parse(readFileSync(input, 'utf8'));
const ID = 1000000001;
const DATE = '2026.01.02';
const END_TIME = Date.UTC(2026, 0, 2, 12) / 1000;
const NAMES = { white: 'player-white', black: 'player-black' };
const rating = (value) => (value === undefined ? undefined : Math.round(value / 100) * 100);
const rawGames = raw.pubapi ? [raw.pubapi.game, ...raw.pubapi.sampleGames] : [];
const people = [...Object.values(raw.callback?.players ?? {}), ...rawGames.flatMap((game) => [game.white, game.black])];
const secrets = [
  raw.gameId,
  ...people.flatMap((person) => [person.username, person.uuid]),
  ...rawGames.flatMap((game) => [game.uuid, game.url.split('/').pop()]),
].filter(Boolean);

/** Refuses to write a fixture that still contains any real name or id. */
function save(path, value) {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  const visible = text.toLowerCase();
  const leaks = secrets.filter((secret) => visible.includes(String(secret).toLowerCase()));
  if (leaks.length) throw new Error(`${path}: ${leaks.length} real identifiers would leak`);
  writeFileSync(new URL(`../packages/${path}`, import.meta.url), text);
  console.log(`${path}: clean, checked against ${new Set(secrets).size} identifiers`);
}

let callback = null;
if (raw.callback) {
  callback = callbackSchema.parse(raw.callback);
  callback.game.id = ID;
  Object.assign(callback.game.pgnHeaders, {
    White: NAMES.white,
    Black: NAMES.black,
    Date: DATE,
    WhiteElo: rating(callback.game.pgnHeaders.WhiteElo),
    BlackElo: rating(callback.game.pgnHeaders.BlackElo),
  });
  for (const player of Object.values(callback.players)) {
    player.username = NAMES[player.color];
    player.rating = rating(player.rating);
  }
}

let publicGame = null;
if (raw.pubapi) {
  publicGame = publicGameSchema.parse(raw.pubapi.game);
  publicGame.url = `https://www.chess.com/game/${raw.type ?? 'live'}/${ID}`;
  publicGame.end_time = END_TIME;
  const headers = { White: NAMES.white, Black: NAMES.black, Result: /\[Result "(.+?)"\]/.exec(publicGame.pgn)[1] };
  const movetext = publicGame.pgn.slice(publicGame.pgn.indexOf('\n\n'));
  publicGame.pgn = Object.entries(headers).map(([k, v]) => `[${k} "${v}"]`).join('\n') + movetext;
  for (const side of ['white', 'black']) {
    publicGame[side].username = NAMES[side];
    publicGame[side].rating = rating(publicGame[side].rating);
  }
  save(`core/test/fixtures/tcn-${name}.json`, rawGames.map((game) => ({ tcn: game.tcn, uci: uciFromPgn(game.pgn).join(' ') })));
}
save(`adapters/test/fixtures/${name}.json`, { callback, publicGame });
