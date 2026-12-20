import { decodeTcn, isFinalResult, parsePgn, PgnError, type GameRecord, type GameSource } from '@aftermate/core';
import { FetchError, type HttpClient } from '../http.ts';
import { CHESSCOM, SEARCH } from './config.ts';
import { callbackSchema, publicGameSchema, type CallbackResponse } from './schemas.ts';
import type { GameRef } from './url.ts';

export type ResolveProblem =
  /** The game is still being played. Nothing may be analysed (FR-1.6). */
  | 'unfinished'
  | 'variant'
  | 'daily'
  /** No source has the game. It may be new, or still in progress. */
  | 'not-published'
  /** chess.com wants a browser check that only the user can pass. */
  | 'blocked'
  | 'failed';

/** What happened at each source, for the debug panel. Holds no names or addresses. */
export interface Attempt {
  source: GameSource;
  ms: number;
  error?: string;
}

export class ResolveError extends Error {
  override name = 'ResolveError';
  readonly problem: ResolveProblem;
  readonly attempts: readonly Attempt[];

  constructor(problem: ResolveProblem, attempts: readonly Attempt[] = []) {
    super(`Could not load the game: ${problem}`);
    this.problem = problem;
    this.attempts = attempts;
  }
}

export interface ResolveContext {
  http: HttpClient;
  /** Player names linked on the game page. Used only when the callback gives none. */
  readUsernames: () => Promise<string[]>;
}

const STANDARD_RULES = 'chess';
const TENTHS = 10;
const HOUR_MS = 3_600_000;

type Json = Record<string, unknown>;
const asObject = (value: unknown): Json => (value && typeof value === 'object' ? (value as Json) : {});
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Tries each source in turn and returns the first valid game (FR-1.2). */
export async function resolveChessComGame(
  ref: GameRef,
  { http, readUsernames }: ResolveContext,
): Promise<{ game: GameRecord; attempts: Attempt[] }> {
  const attempts: Attempt[] = [];
  if (ref.type === 'daily') throw new ResolveError('daily');

  const track = async <T>(source: GameSource, work: () => Promise<T>): Promise<T | null> => {
    const start = performance.now();
    const ms = (): number => Math.round(performance.now() - start);
    try {
      const value = await work();
      attempts.push({ source, ms: ms() });
      return value;
    } catch (error) {
      if (error instanceof ResolveError) throw error;
      attempts.push({ source, ms: ms(), error: error instanceof FetchError ? error.code : 'unexpected response' });
      return null;
    }
  };

  let raw: unknown = null;
  const fromCallback = await track('callback', async () => {
    raw = await http.getJson(CHESSCOM.callbackUrl(ref.type, ref.id));
    const game = asObject(asObject(raw).game);
    // Checked before the full schema, so a change elsewhere in the response cannot hide a live game.
    if (game.isFinished === false || asObject(game.pgnHeaders).Result === '*') throw new ResolveError('unfinished');
    return callbackToRecord(callbackSchema.parse(raw), ref);
  });
  if (fromCallback) return { game: fromCallback, attempts };

  // Whatever the callback did return still narrows the search.
  const headers = asObject(asObject(asObject(raw).game).pgnHeaders);
  const named = [headers.White, headers.Black].filter((name) => typeof name === 'string');
  const players = named.length ? named : await readUsernames().catch(() => []);
  const search = await track('pubapi', () => searchArchives(ref, players.slice(0, SEARCH.maxPlayers), headers.Date, http));
  if (search) return { game: search, attempts };

  const errors = attempts.map((attempt) => attempt.error);
  if (errors.includes('blocked')) throw new ResolveError('blocked', attempts);
  // The search ran and found nothing.
  if (players.length && !attempts.at(-1)?.error) throw new ResolveError('not-published', attempts);
  throw new ResolveError('failed', attempts);
}

function callbackToRecord({ game, players }: CallbackResponse, ref: GameRef): GameRecord {
  if (game.type !== STANDARD_RULES) throw new ResolveError('variant');
  const { pgnHeaders: headers } = game;
  if (!game.isFinished || !isFinalResult(headers.Result)) throw new ResolveError('unfinished');
  const clocks = game.moveTimestamps?.split(',').slice(0, game.plyCount).map((tenths) => Number(tenths) / TENTHS);
  return {
    site: 'chess.com',
    gameId: ref.id,
    white: { name: headers.White, ...(headers.WhiteElo ? { rating: headers.WhiteElo } : {}) },
    black: { name: headers.Black, ...(headers.BlackElo ? { rating: headers.BlackElo } : {}) },
    result: headers.Result,
    ...(headers.TimeControl ? { timeControl: headers.TimeControl } : {}),
    ...(headers.FEN ? { startFen: headers.FEN } : {}),
    movesUci: decodeTcn(game.moveList),
    ...(clocks?.length === game.plyCount && clocks.every(Number.isFinite) ? { clocks } : {}),
    bottom: players.bottom.color === 'black' ? 'b' : 'w',
    source: 'callback',
  };
}

/** Month addresses to search, newest first. `date` is a PGN date such as `2026.12.18`. */
export function monthUrls(username: string, date: unknown): string[] | null {
  const match = typeof date === 'string' ? /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(date) : null;
  if (!match) return null;
  const day = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const margin = SEARCH.boundaryHours * HOUR_MS;
  const months = [day + margin, day, day - margin].map((time) => new Date(time).toISOString().slice(0, 7));
  return [...new Set(months)].map((month) => `${CHESSCOM.playerUrl(username)}/${month.replace('-', '/')}`);
}

async function searchArchives(ref: GameRef, players: string[], date: unknown, http: HttpClient): Promise<GameRecord | null> {
  for (const username of players) {
    let months = monthUrls(username, date);
    if (!months) {
      const { archives } = asObject(await http.getJson(`${CHESSCOM.playerUrl(username)}/archives`));
      const urls = asArray(archives).filter((url) => typeof url === 'string').filter((url) => url.startsWith(CHESSCOM.apiOrigin));
      months = urls.slice(-SEARCH.newestMonths).reverse();
    }
    for (const month of months) {
      const games = asArray(asObject(await getOrNull(http, month)).games);
      const found = games.find((game) => String(asObject(game).url).endsWith(`/${ref.id}`));
      if (found) return publicGameToRecord(found, ref);
    }
  }
  return null;
}

/** A month without games answers 404, which is not a failure. */
async function getOrNull(http: HttpClient, url: string): Promise<unknown> {
  try {
    return await http.getJson(url);
  } catch (error) {
    if (error instanceof FetchError && error.status === 404) return null;
    throw error;
  }
}

function publicGameToRecord(raw: unknown, ref: GameRef): GameRecord {
  const game = publicGameSchema.parse(raw);
  if (game.rules !== STANDARD_RULES) throw new ResolveError('variant');
  try {
    return {
      ...parsePgn(game.pgn),
      site: 'chess.com',
      gameId: ref.id,
      white: { name: game.white.username, rating: game.white.rating },
      black: { name: game.black.username, rating: game.black.rating },
      timeControl: game.time_control,
      source: 'pubapi',
    };
  } catch (error) {
    if (error instanceof PgnError && error.problem !== 'invalid') throw new ResolveError(error.problem);
    throw error;
  }
}
