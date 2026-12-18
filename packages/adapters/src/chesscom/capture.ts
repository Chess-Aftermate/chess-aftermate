import { isFinalResult } from '@ogr/core';
import { FetchError, type HttpClient } from '../http.ts';
import { CHESSCOM } from './config.ts';
import type { GameRef, GameType } from './url.ts';

/**
 * Phase 0 only: records what both chess.com sources really return for one finished game, so the Zod
 * schemas can be written from evidence. Nothing is kept unless a final result is confirmed (FR-1.6).
 */
export interface Attempt {
  source: 'callback' | 'pubapi';
  url: string;
  ms: number;
  ok: boolean;
  error?: string;
}

export interface Capture {
  capturedAt: string;
  gameId: string;
  type: GameType | null;
  attempts: Attempt[];
  callback: unknown;
  pubapi: { game: unknown; sampleGames: unknown[] } | null;
}

export type CaptureOutcome =
  | { status: 'captured'; capture: Capture }
  | { status: 'unfinished' }
  /** `shape` holds key names and value types only, never values. */
  | { status: 'unconfirmed'; attempts: Attempt[]; shape?: unknown };

/** Games kept from the same month, to give the TCN decoder wider coverage (FR-1.3). */
const SAMPLE_GAMES = 20;
/** The newest archive, plus the previous month for games near a month boundary (FR-1.2). */
const ARCHIVE_MONTHS = 2;
const MAX_PLAYERS = 2;

type Json = Record<string, unknown>;
const asObject = (value: unknown): Json => (value && typeof value === 'object' ? (value as Json) : {});
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export function describeShape(value: unknown, depth = 4): unknown {
  if (Array.isArray(value)) return value.length && depth ? [describeShape(value[0], depth - 1)] : 'array';
  if (value && typeof value === 'object') {
    if (!depth) return 'object';
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, describeShape(v, depth - 1)]));
  }
  return value === null ? 'null' : typeof value;
}

/** The result in the callback's PGN headers, wherever the response nests them. */
function callbackHeaders(response: unknown): Json {
  return asObject(asObject(asObject(response).game).pgnHeaders);
}

export async function captureGame(
  ref: GameRef,
  http: HttpClient,
  readUsernames: () => Promise<string[]>,
): Promise<CaptureOutcome> {
  const attempts: Attempt[] = [];
  const attempt = async (source: Attempt['source'], url: string): Promise<unknown> => {
    const start = performance.now();
    const done = (ok: boolean, error?: string): void => {
      attempts.push({ source, url, ms: Math.round(performance.now() - start), ok, ...(error ? { error } : {}) });
    };
    try {
      const json = await http.getJson(url);
      done(true);
      return json;
    } catch (error) {
      done(false, error instanceof FetchError ? `${error.code}: ${error.message}` : String(error));
      return null;
    }
  };

  let callback: unknown = null;
  let type: GameType | null = null;
  for (const candidate of ref.types) {
    callback = await attempt('callback', CHESSCOM.callbackUrl(candidate, ref.id));
    if (callback) {
      type = candidate;
      break;
    }
  }
  const headers = callbackHeaders(callback);
  if (headers.Result === '*') return { status: 'unfinished' };
  const callbackFinal = isFinalResult(headers.Result);

  const fromCallback = [headers.White, headers.Black].filter((name) => typeof name === 'string');
  const usernames = fromCallback.length ? fromCallback : await readUsernames();
  const pubapi = await findInArchives(ref.id, usernames.slice(0, MAX_PLAYERS), (url) => attempt('pubapi', url));

  // The public API lists finished games only, but its PGN result is checked all the same.
  const pubapiFinal = isFinalResult(/\[Result "([^"]+)"\]/.exec(String(asObject(pubapi?.game).pgn))?.[1]);
  if (!callbackFinal && !pubapiFinal) {
    return { status: 'unconfirmed', attempts, ...(callback ? { shape: describeShape(callback) } : {}) };
  }
  return {
    status: 'captured',
    capture: { capturedAt: new Date().toISOString(), gameId: ref.id, type, attempts, callback, pubapi },
  };
}

async function findInArchives(
  id: string,
  usernames: string[],
  get: (url: string) => Promise<unknown>,
): Promise<Capture['pubapi']> {
  for (const username of usernames) {
    const archives = asArray(asObject(await get(CHESSCOM.archivesUrl(username))).archives);
    for (const month of archives.slice(-ARCHIVE_MONTHS).reverse()) {
      if (typeof month !== 'string' || !month.startsWith('https://api.chess.com/')) continue;
      const games = asArray(asObject(await get(month)).games);
      const game = games.find((g) => String(asObject(g).url).endsWith(`/${id}`));
      if (!game) continue;
      const sampleGames = games.filter((g) => g !== game && asObject(g).rules === 'chess' && asObject(g).tcn);
      return { game, sampleGames: sampleGames.slice(-SAMPLE_GAMES) };
    }
  }
  return null;
}
