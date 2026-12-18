import { readFile } from 'node:fs/promises';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// Invented data. Real response shapes are recorded in docs/SPIKE.md.
const GAME_URL = 'https://www.chess.com/game/live/7';
const DAILY_URL = 'https://www.chess.com/game/daily/7';
const MONTH = 'https://api.chess.com/pub/player/ann/games/2026/12';

async function mockSite(context: BrowserContext, callbackResult: string | null): Promise<string[]> {
  const requests: string[] = [];
  await context.route(/^https:\/\/(www|api)\.chess\.com\//, (route) => {
    const url = route.request().url();
    requests.push(url);
    if (url === GAME_URL || url === DAILY_URL) {
      return route.fulfill({ contentType: 'text/html', body: '<a href="/member/ann">a</a><a href="/member/bob">b</a>' });
    }
    if (url.includes('/callback/')) {
      if (!callbackResult) return route.fulfill({ status: 404 });
      return route.fulfill({ json: { game: { isFinished: callbackResult !== '*', pgnHeaders: { Result: callbackResult, White: 'ann', Black: 'bob' } } } });
    }
    if (url.endsWith('/archives')) return route.fulfill({ json: { archives: [MONTH] } });
    if (url === MONTH) return route.fulfill({ json: { games: [{ url: GAME_URL, pgn: '[Result "1-0"]' }] } });
    return route.fulfill({ status: 404 });
  });
  return requests;
}

/** Clicks Capture while the game is the active tab, as it is when the real side panel is open. */
async function captureFrom(context: BrowserContext, panel: Page, url = GAME_URL): Promise<void> {
  const game = await context.newPage();
  await game.goto(url);
  await game.bringToFront();
  await panel.evaluate(() => document.getElementById('capture')!.click());
}

test('saves both responses for a finished game', async ({ extension: { context, panel } }) => {
  await mockSite(context, '1-0');
  const download = panel.waitForEvent('download');
  await captureFrom(context, panel);
  const saved = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(saved).toMatchObject({ gameId: '7', type: 'live', pubapi: { game: { url: GAME_URL } } });
});

test('finds the game through the page usernames when the callback fails', async ({ extension: { context, panel } }) => {
  await mockSite(context, null);
  const download = panel.waitForEvent('download');
  await captureFrom(context, panel);
  const saved = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(saved).toMatchObject({ callback: null, pubapi: { game: { url: GAME_URL } } });
});

test('saves nothing for a game in progress (FR-1.6)', async ({ extension: { context, panel } }) => {
  const requests = await mockSite(context, '*');
  let downloads = 0;
  panel.on('download', () => downloads++);
  await captureFrom(context, panel);
  await expect(panel.getByRole('status')).toHaveText('This game is not finished. Nothing was saved.');
  expect(requests.filter((url) => url.includes('api.chess.com'))).toEqual([]);
  expect(downloads).toBe(0);
});

test('requests nothing for a daily game (FR-1.7)', async ({ extension: { context, panel } }) => {
  const requests = await mockSite(context, '1-0');
  await captureFrom(context, panel, DAILY_URL);
  await expect(panel.getByRole('status')).toHaveText('Daily games are not supported yet.');
  expect(requests.filter((url) => url !== DAILY_URL && !url.endsWith('/favicon.ico'))).toEqual([]);
});
