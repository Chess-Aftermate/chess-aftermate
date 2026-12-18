import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { FetchError, monthUrls, resolveChessComGame, type HttpClient, type ResolveError } from '../src/index.ts';

const load = () => JSON.parse(readFileSync(new URL('./fixtures/live-1.json', import.meta.url), 'utf8'));
type Callback = ReturnType<typeof load>;
const ID = '1000000001';
const ref = { id: ID, type: 'live' as const };
const API = 'https://api.chess.com/pub/player/player-white/games';
const missing = new FetchError('http', 'HTTP 404', 404);

/** Answers from a list of [part of the address, response or error]. Anything else is a 404. */
function site(...routes: [string, unknown][]): HttpClient & { urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    getJson: async (url) => {
      urls.push(url);
      const answer = routes.find(([part]) => url.includes(part))?.[1] ?? missing;
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}
const names = async () => ['player-white', 'player-black'];
const resolve = (http: HttpClient, readUsernames = names) => resolveChessComGame(ref, { http, readUsernames });
const problem = (promise: Promise<unknown>): Promise<string> =>
  promise.then(() => 'resolved', (error: ResolveError) => error.problem);

describe('resolveChessComGame (FR-1.2)', () => {
  it('needs only the callback when it works', async () => {
    const http = site(['/callback/live/game/', load().callback]);
    const readUsernames = vi.fn(names);
    const { game, attempts } = await resolve(http, readUsernames);
    expect(game).toMatchObject({ source: 'callback', gameId: ID, result: '0-1', bottom: 'w', timeControl: '600' });
    expect(game.movesUci).toHaveLength(62);
    expect(game.clocks).toHaveLength(62);
    expect(game.clocks?.[0]).toBe(598.7);
    expect(attempts).toEqual([{ source: 'callback', ms: expect.any(Number) }]);
    expect(http.urls).toHaveLength(1);
    expect(readUsernames).not.toHaveBeenCalled();
  });

  it('gets the same game from the public API when the callback fails (AC-4)', async () => {
    const { callback, publicGame } = load();
    const expected = (await resolve(site(['/callback/', callback]))).game;
    const http = site(['/archives', { archives: [`${API}/2025/12`, `${API}/2026/01`] }], ['/2026/01', { games: [publicGame] }]);
    const { game, attempts } = await resolve(http);
    expect({ ...game, bottom: 'w', startFen: expected.startFen }).toEqual({ ...expected, source: 'pubapi' });
    expect(attempts.map((a) => [a.source, a.error])).toEqual([['callback', 'http'], ['pubapi', undefined]]);
  });

  it('uses the names and date from a callback whose shape has changed', async () => {
    const { callback, publicGame } = load();
    delete callback.game.moveList;
    const http = site(['/callback/', callback], ['/2026/01', { games: [publicGame] }]);
    const readUsernames = vi.fn(names);
    expect((await resolve(http, readUsernames)).game.source).toBe('pubapi');
    expect(readUsernames).not.toHaveBeenCalled();
    expect(http.urls.some((url) => url.endsWith('/archives'))).toBe(false);
  });

  it.each([
    ['isFinished is false', (c: Callback) => (c.game.isFinished = false)],
    ['the result is *', (c: Callback) => (c.game.pgnHeaders.Result = '*')],
    ['unfinished, and the shape has changed', (c: Callback) => ((c.game.isFinished = false), delete c.players)],
  ])('stops at once for a game in progress: %s (FR-1.6)', async (_name, change) => {
    const { callback } = load();
    change(callback);
    const http = site(['/callback/', callback], ['/', { games: [load().publicGame] }]);
    expect(await problem(resolve(http))).toBe('unfinished');
    expect(http.urls).toHaveLength(1);
  });

  it('refuses variants and daily games, the latter without any request', async () => {
    const { callback, publicGame } = load();
    callback.game.type = 'chess960';
    expect(await problem(resolve(site(['/callback/', callback])))).toBe('variant');
    publicGame.rules = 'bughouse';
    const archive = site(['/archives', { archives: [`${API}/2026/01`] }], ['/2026/01', { games: [publicGame] }]);
    expect(await problem(resolve(archive))).toBe('variant');
    const http = site();
    expect(await problem(resolveChessComGame({ id: ID, type: 'daily' }, { http, readUsernames: names }))).toBe('daily');
    expect(http.urls).toEqual([]);
  });

  it('says "not published" only when the search ran and found nothing', async () => {
    const empty = site(['/archives', { archives: [`${API}/2026/01`] }], ['/2026/01', { games: [] }]);
    expect(await problem(resolve(empty))).toBe('not-published');
    expect(await problem(resolve(site(['/archives', new FetchError('timeout', 'slow')])))).toBe('failed');
    expect(await problem(resolve(site(), async () => []))).toBe('failed');
    expect(await problem(resolve(site(), async () => Promise.reject(new Error('no content script'))))).toBe('failed');
  });

  it('reports a browser check', async () => {
    expect(await problem(resolve(site(['/', new FetchError('blocked', 'check', 403)])))).toBe('blocked');
  });

  it('only follows archive links on the API host', async () => {
    const http = site(['/archives', { archives: ['https://elsewhere.example/2026/01'] }]);
    await problem(resolve(http));
    expect(http.urls.every((url) => new URL(url).host.endsWith('.chess.com'))).toBe(true);
  });
});

describe('monthUrls', () => {
  const months = (date: unknown) => monthUrls('Ann', date)?.map((url) => url.slice(-7));
  it('adds the neighbouring month near a boundary', () => {
    expect(months('2026.12.18')).toEqual(['2026/12']);
    expect(months('2027.01.01')).toEqual(['2027/01', '2026/12']);
    expect(months('2026.12.31')).toEqual(['2027/01', '2026/12']);
  });
  it('returns nothing without a usable date', () => {
    expect([months('????.??.??'), months(undefined)]).toEqual([undefined, undefined]);
  });
});
