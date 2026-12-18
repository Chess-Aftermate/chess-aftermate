import { describe, expect, it, vi } from 'vitest';
import { captureGame, FetchError, type HttpClient } from '../src/index.ts';

// Invented data: these check the capture rules, not the real response shape.
const MONTH = 'https://api.chess.com/pub/player/ann/games/2026/12';
const finished = { url: 'https://www.chess.com/game/live/7', rules: 'chess', tcn: 'mC', pgn: '[Result "1-0"]' };
const routes = (callback: unknown, games: unknown[] = [finished]): HttpClient => ({
  getJson: vi.fn(async (url: string) => {
    if (url.includes('/callback/')) {
      if (!callback) throw new FetchError('http', 'HTTP 404', 404);
      return callback;
    }
    return url.endsWith('/archives') ? { archives: [MONTH] } : { games };
  }),
});
const callbackWith = (Result: string, isFinished = Result !== '*') => ({
  game: { isFinished, pgnHeaders: { Result, White: 'ann', Black: 'bob' } },
});
const ref = { id: '7', types: ['live' as const] };

describe('captureGame', () => {
  it('records both sources for a finished game', async () => {
    const readUsernames = vi.fn();
    const outcome = await captureGame(ref, routes(callbackWith('1-0')), readUsernames);
    expect(outcome).toMatchObject({ status: 'captured', capture: { type: 'live', pubapi: { game: finished } } });
    expect(readUsernames).not.toHaveBeenCalled();
  });

  it.each([
    ['result is *', callbackWith('*')],
    ['flag says unfinished', callbackWith('1-0', false)],
  ])('keeps nothing and makes no further request for an unfinished game: %s (FR-1.6)', async (_name, callback) => {
    const http = routes(callback);
    expect(await captureGame(ref, http, async () => [])).toEqual({ status: 'unfinished' });
    expect(http.getJson).toHaveBeenCalledTimes(1);
  });

  it('falls back to usernames from the page when the callback fails', async () => {
    const outcome = await captureGame(ref, routes(null), async () => ['ann', 'bob']);
    expect(outcome).toMatchObject({ status: 'captured', capture: { callback: null, pubapi: { game: finished } } });
  });

  it('returns only the shape, never values, when no final result can be confirmed', async () => {
    const outcome = await captureGame(ref, routes({ secret: 'value', list: [1] }, []), async () => []);
    expect(outcome).toMatchObject({ status: 'unconfirmed', shape: { secret: 'string', list: ['number'] } });
    expect(JSON.stringify(outcome)).not.toContain('value');
  });
});
