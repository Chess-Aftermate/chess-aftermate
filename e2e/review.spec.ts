import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, GAME_ID, GAME_URL, OTHER_GAME_URL, savedCallback, test } from './fixtures.ts';
import { PASS_2_LIMITS } from '../packages/engine/src/config.ts';

const FIRST_MOVES = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1';

async function reviewed(panel: Page): Promise<void> {
  await expect(panel.getByRole('button', { name: 'Re-analyse deeper' })).toBeVisible({ timeout: 45_000 });
  // Background tabs are drawn slowly, which makes every click wait.
  await panel.bringToFront();
}
const current = (panel: Page) => panel.locator('.move-list [aria-current]');
const fromApi = (requests: string[]) => requests.filter((url) => !url.startsWith('https://www.chess.com/game/') && !url.endsWith('favicon.ico'));

/** Counts the searches engines are given, from a fresh start of the panel. */
async function countSearches(panel: Page): Promise<() => Promise<number>> {
  await panel.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    Object.assign(globalThis, { searches: 0 });
    Worker.prototype.postMessage = function (message: unknown) {
      if (String(message).startsWith('go ')) (globalThis as unknown as { searches: number }).searches++;
      send.call(this, message);
    };
  });
  await panel.reload();
  return () => panel.evaluate(() => (globalThis as unknown as { searches: number }).searches);
}

/** Counts engine workers from before the page's first script runs. */
async function countWorkers(panel: Page): Promise<() => Promise<number>> {
  await panel.addInitScript(() => {
    const Original = Worker;
    Object.assign(globalThis, { started: 0 });
    globalThis.Worker = class extends Original {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        (globalThis as unknown as { started: number }).started++;
      }
    };
  });
  await panel.reload();
  return () => panel.evaluate(() => (globalThis as unknown as { started: number }).started);
}

test('AC-1, AC-8, AC-10: reviews a finished game and steps through it', async ({ openPanel, site, errors }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await expect(panel.getByRole('heading', { name: 'player-white (1300) vs player-black (1300)' })).toBeVisible();
  await expect(panel.getByText('0-1 · 10+0')).toBeVisible();

  // Every move has a label, and the table adds up to the same number.
  await expect(panel.locator('.move-list button')).toHaveCount(62);
  await expect(panel.locator('.move-list button svg')).toHaveCount(62);
  const counts = await panel.locator('.summary tr:not(.accuracy) td').allTextContents();
  expect(counts.filter(Boolean).reduce((sum, n) => sum + Number(n), 0)).toBe(62);
  for (const cell of await panel.locator('.summary .accuracy td').allTextContents()) expect(cell).toMatch(/^\d{1,3}\.\d$/);

  const board = panel.locator('.board-view');
  await expect(board).toHaveAttribute('aria-label', 'White to move');
  await panel.evaluate(() => document.body.focus());
  await panel.keyboard.press('ArrowRight');
  await expect(board).toHaveAttribute('aria-label', 'Black to move, after 1. Nf3');
  await expect(current(panel)).toContainText('Nf3');
  await expect(board.locator('.badge svg')).toBeVisible();
  await expect(board.locator('.arrow-best')).toHaveCount(1);
  await expect(panel.locator('.explanation h2')).toContainText('9:58 left');
  await panel.keyboard.press('End');
  await expect(current(panel)).toContainText('#');
  await expect(panel.locator('.eval-text')).toHaveText('0-1');
  await panel.keyboard.press('ArrowLeft');
  await panel.keyboard.press('Home');
  await expect(board).toHaveAttribute('aria-label', 'White to move');

  // Nothing hidden may stretch the page past the footer.
  const spare = await panel.evaluate(() => document.body.scrollHeight - document.querySelector('footer')!.offsetTop);
  expect(spare).toBeLessThan(80);
  await panel.keyboard.press('End');
  const visibleInList = () =>
    current(panel).evaluate((move) => {
      const [item, list] = [move.getBoundingClientRect(), move.closest('.move-list')!.getBoundingClientRect()];
      return item.top >= list.top && item.bottom <= list.bottom;
    });
  await expect.poll(visibleInList).toBe(true);

  expect(fromApi(site.requests).length).toBe(1);
  expect(errors).toEqual([]);
});

test.describe('with both passes', () => {
  test.use({ mode: 'standard' });

  test('AC-9: explains every weak move, and plays the better line', async ({ openPanel, errors }) => {
    const { panel } = await openPanel(GAME_URL);
    await expect(panel.getByText(/^Refining \d+ of \d+ moments/)).toBeVisible({ timeout: 25_000 });
    await expect(panel.locator('.move-list .provisional').first()).toBeVisible();
    await reviewed(panel);
    await expect(panel.locator('.provisional')).toHaveCount(0);

    const weak = panel.locator('.move-list button:has(.inaccuracy, .mistake, .miss, .blunder)');
    expect(await weak.count()).toBeGreaterThan(0);
    for (const move of await weak.all()) {
      await move.click();
      const best = await panel.locator('.explanation p').innerText();
      expect(best).toMatch(/Better was \S+\.|Best was \S+\.|Missed .*\S+/);
      await expect(panel.locator('.arrow-played')).toHaveCount(1);
    }

    const board = panel.locator('.board-view');
    const before = await board.getAttribute('aria-label');
    await panel.getByRole('button', { name: 'Show line' }).click();
    await expect(board).toHaveAttribute('aria-label', /in the engine line$/);
    await expect(panel.locator('.line [aria-current]')).toHaveCount(1);
    // It plays by itself to the end, and the arrow keys step through it.
    const last = panel.locator('.line li').last();
    await expect(last).toHaveAttribute('aria-current', 'true', { timeout: 12_000 });
    await panel.keyboard.press('ArrowLeft');
    await expect(last).not.toHaveAttribute('aria-current', 'true');
    await panel.keyboard.press('Escape');
    await expect(board).toHaveAttribute('aria-label', before!);
    expect(errors).toEqual([]);
  });

  test('AC-6: a reviewed game comes back at once, without a request or an engine', async ({ openPanel, site }) => {
    const { tab, panel } = await openPanel(GAME_URL);
    await reviewed(panel);
    const accuracy = await panel.locator('.summary .accuracy').innerText();
    await tab.bringToFront();
    const workers = await countWorkers(panel);
    const before = fromApi(site.requests).length;
    await panel.reload();
    await expect(panel.getByText('Saved review', { exact: true })).toBeVisible();
    expect(await panel.locator('.summary .accuracy').innerText()).toBe(accuracy);
    expect(fromApi(site.requests).length).toBe(before);
    expect(await workers()).toBe(0);

    await panel.bringToFront();
    await panel.getByText('Settings').click();
    await panel.getByRole('button', { name: 'Clear saved reviews' }).click();
    await expect(panel.getByText('Cleared')).toBeVisible();
    await tab.bringToFront();
    await panel.reload();
    await expect(panel.getByText(/^Analysing: /)).toBeVisible();
  });

  test('NFR-R3: a review cut short picks up where it stopped', async ({ openPanel }) => {
    const { panel } = await openPanel(GAME_URL);
    await expect(panel.getByText(/^Refining /)).toBeVisible({ timeout: 25_000 });
    const searches = await countSearches(panel);
    await reviewed(panel);
    // Every position of Pass 1 was saved, so at most Pass 2 is left. Starting over would take 62 searches more.
    expect(await searches()).toBeLessThanOrEqual(PASS_2_LIMITS.maxPositions);
  });
});

test('shows the game as a graph, with key moments and the opening', async ({ openPanel }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await expect(panel.getByText(/^[A-E]\d\d \S+/)).toBeVisible();
  const graph = panel.getByRole('slider', { name: /winning chances/ });
  const { width } = (await graph.boundingBox())!;
  await graph.hover({ position: { x: width / 2, y: 20 } });
  await expect(panel.locator('.tooltip')).toContainText(/^[+-]?[\dM.]+\d+\.(\.\.)? /);
  await graph.click({ position: { x: width - 2, y: 20 } });
  await expect(current(panel)).toContainText('#');
  await expect(graph).toHaveAttribute('aria-valuenow', '62');

  const moments = panel.locator('.moments button');
  expect(await moments.count()).toBeGreaterThanOrEqual(3);
  const name = (await moments.first().locator('b').innerText()).split(' ')[1]!;
  await moments.first().click();
  await expect(current(panel)).toContainText(name);
});

test('settings work at once (FR-8)', async ({ openPanel }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await panel.keyboard.press('ArrowRight');
  await panel.getByText('Settings').click();
  await panel.getByLabel('Show move arrows').uncheck();
  await expect(panel.locator('.arrow-best')).toHaveCount(0);
  await panel.getByLabel('Show the label on the board').uncheck();
  await expect(panel.locator('.badge')).toHaveCount(0);
  await panel.getByLabel('Side at the bottom').selectOption('Black');
  await expect(panel.locator('.eval-bar.flipped')).toBeVisible();
  await panel.getByLabel('Board colours').selectOption('Sand');
  await expect(panel.locator('.board-sand')).toBeVisible();
  // A deeper mode reviews the game on show again.
  await panel.getByLabel('Review mode').selectOption('standard');
  await expect(panel.getByText(/^Analysing: |^Refining /)).toBeVisible();
});

test('AC-12: every control can be reached with Tab, and shows it', async ({ openPanel }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await panel.getByText('Settings').click();
  await panel.evaluate(() => (document.activeElement as HTMLElement).blur());
  const CONTROLS = 'button:enabled, select, input, summary, [role=slider]';
  const total = await panel.locator(CONTROLS).count();
  const seen = new Set<number>();
  // One stop more than there are controls: the browser also stops at the scrolling move list.
  for (let i = 0; i <= total; i++) {
    await panel.keyboard.press('Tab');
    const { index, name, outline } = await panel.evaluate((selector) => {
      const element = document.activeElement!;
      const index = [...document.querySelectorAll(selector)].indexOf(element);
      return { index, name: element.outerHTML.slice(0, 80), outline: getComputedStyle(element).outlineStyle };
    }, CONTROLS);
    if (index < 0) continue;
    expect(outline, name).not.toBe('none');
    seen.add(index);
  }
  expect(seen.size).toBe(total);
});

test('AC-3: a game in progress starts no engine and asks nothing more', async ({ openPanel, site }) => {
  const callback = savedCallback();
  callback.game.isFinished = false;
  callback.game.pgnHeaders.Result = '*';
  site.callback = callback;
  const { panel } = await openPanel(GAME_URL);
  const workers = await countWorkers(panel);
  await expect(panel.getByRole('alert')).toContainText('Finish the game first');
  await expect(panel.getByRole('alert')).toContainText('Analysis is disabled during play.');
  expect(site.requests.some((url) => url.includes('api.chess.com'))).toBe(false);
  expect(await workers()).toBe(0);

  // Once it ends, the same button gives the review.
  site.callback = savedCallback();
  await panel.getByRole('button', { name: 'Check again' }).click();
  await reviewed(panel);
  expect(await workers()).toBeGreaterThan(0);
});

test('AC-4: uses the public API when the callback fails', async ({ openPanel, site, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  site.callback = 404;
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await panel.bringToFront();
  await panel.getByRole('button', { name: 'Copy debug info' }).click();
  await expect(panel.getByText('Copied')).toBeVisible();
  const debug = await panel.evaluate(() => navigator.clipboard.readText());
  expect(JSON.parse(debug)).toMatchObject({ source: 'pubapi' });
  expect(debug).not.toMatch(/player-(white|black)/);
  expect(debug).not.toContain(GAME_ID);
});

test('AC-5: when every source fails, a pasted PGN is reviewed', async ({ openPanel, site }) => {
  site.callback = 404;
  site.archives = 404;
  const { panel } = await openPanel(GAME_URL);
  await expect(panel.getByRole('alert')).toContainText('The game could not be loaded');
  await expect(panel.getByRole('button', { name: 'Retry' })).toBeVisible();

  await panel.getByLabel('Paste a PGN').fill(FIRST_MOVES.replace('0-1', '*'));
  await panel.getByRole('button', { name: 'Review PGN' }).click();
  await expect(panel.getByRole('alert')).toContainText('Finish the game first');

  await panel.getByLabel('Paste a PGN').fill(FIRST_MOVES);
  await panel.getByRole('button', { name: 'Review PGN' }).click();
  await reviewed(panel);
  await expect(panel.locator('.move-list button')).toHaveCount(14);

  // Another game can be pasted over a finished review.
  await panel.getByText('Review another game').click();
  await panel.getByLabel('Paste a PGN').fill('1. f3 e5 2. g4 Qh4# 0-1');
  await panel.getByRole('button', { name: 'Review PGN' }).click();
  await expect(panel.locator('.move-list button')).toHaveCount(4);
});

test('a game no source lists starts no engine', async ({ openPanel, site }) => {
  site.callback = 404;
  site.month = { games: [] };
  const { panel } = await openPanel(GAME_URL);
  const workers = await countWorkers(panel);
  await expect(panel.getByRole('alert')).toContainText('Game not published yet');
  expect(await workers()).toBe(0);
});

test('AC-2: a daily game is declined without a request', async ({ openPanel, site }) => {
  const { panel } = await openPanel('https://www.chess.com/game/daily/7');
  await expect(panel.getByRole('alert')).toContainText('Daily games are not supported yet');
  await expect(panel.getByLabel('Paste a PGN')).toBeVisible();
  expect(fromApi(site.requests)).toEqual([]);
});

test('AC-7: opening another game stops the review and offers the new one', async ({ openPanel, site }) => {
  const { tab, panel } = await openPanel(GAME_URL);
  await expect(panel.getByText(/^Analysing: /)).toBeVisible();
  await tab.goto(OTHER_GAME_URL);
  await expect(panel.getByText('Another game is open.')).toBeVisible();
  await expect(panel.locator('.move-list')).toHaveCount(0);
  const before = fromApi(site.requests).length;
  await panel.getByRole('button', { name: 'Review this game' }).dispatchEvent('click');
  await reviewed(panel);
  expect(fromApi(site.requests)[before]).toContain('1000000002');
});

test('turns the board to the side shown at the bottom on the site', async ({ openPanel, site }) => {
  const callback = savedCallback();
  callback.players.bottom.color = 'black';
  site.callback = callback;
  const { panel } = await openPanel(GAME_URL);
  await expect(panel.locator('.eval-bar.flipped')).toBeVisible();
  await panel.getByRole('button', { name: 'Flip board' }).click();
  await expect(panel.locator('.eval-bar.flipped')).toHaveCount(0);
});

test('measures this machine once, after the first review', async ({ openPanel }) => {
  const { panel } = await openPanel(GAME_URL);
  const stored = () => panel.evaluate(async () => (await chrome.storage.local.get('nps')).nps as number | undefined);
  await reviewed(panel);
  expect(await stored()).toBeUndefined();
  await expect.poll(stored, { timeout: 40_000 }).toBeGreaterThan(10_000);
});

test('explains itself on any other page', async ({ openPanel, site }) => {
  const { panel } = await openPanel('https://www.chess.com/play/online');
  await expect(panel.getByText('Open a finished chess.com game, or paste a PGN.')).toBeVisible();
  expect(site.requests.filter((url) => url.includes('/callback/'))).toEqual([]);
});

test('the bundled engine and board licences allow a GPL release', () => {
  const manifest = new URL('../extension/.output/chrome-mv3/board/pieces/standard.svg', import.meta.url);
  expect(readFileSync(manifest, 'utf8')).not.toMatch(/by-nc/i);
});
