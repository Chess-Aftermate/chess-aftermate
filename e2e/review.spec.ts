import { existsSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, GAME_ID, GAME_URL, OTHER_GAME_URL, savedCallback, test } from './fixtures.ts';
import { PASS_2_LIMITS } from '../packages/engine/src/config.ts';

const FIRST_MOVES = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1';

async function reviewed(panel: Page): Promise<void> {
  await expect(panel.getByRole('button', { name: 'Re-analyse deeper' })).toBeVisible({ timeout: 45_000 });
  // Background tabs are drawn slowly, which makes every click wait.
  await panel.bringToFront();
}
const show = (panel: Page, page: 'Report' | 'Moves') => panel.getByRole('button', { name: page, exact: true }).click();
/** Opens something from the menu in the header. */
async function choose(panel: Page, name: string): Promise<void> {
  await panel.getByRole('button', { name: 'More', exact: true }).click();
  await panel.locator('#more').getByRole('button', { name }).click();
}
const current = (panel: Page) => panel.locator('.move-list [aria-current]');
const label = (panel: Page) => panel.locator('.board').getAttribute('aria-label');
const weakMoves = (panel: Page) => panel.locator('.move-list button:has(.inaccuracy, .mistake, .miss, .blunder)');
const fromApi = (requests: string[]) => requests.filter((url) => !url.startsWith('https://www.chess.com/game/') && !url.endsWith('favicon.ico'));

/** Drags a piece on the board, which must have White at the bottom. */
async function drag(panel: Page, from: string, to: string): Promise<void> {
  const { x, y, width } = (await panel.locator('.board').boundingBox())!;
  const centre = (square: string): [number, number] => [
    x + ((square.charCodeAt(0) - 96.5) * width) / 8,
    y + ((8.5 - Number(square[1])) * width) / 8,
  ];
  await panel.mouse.move(...centre(from));
  await panel.mouse.down();
  await panel.mouse.move(...centre(to), { steps: 4 });
  await panel.mouse.up();
}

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
  await expect(panel.locator('.result')).toHaveText('0–110+0');

  // Every move has a label, and the table adds up to the same number.
  await expect(panel.locator('.move-list button')).toHaveCount(62);
  await expect(panel.locator('.move-list button svg')).toHaveCount(62);
  const counts = await panel.locator('.counts td').allTextContents();
  expect(counts.reduce((sum, n) => sum + Number(n), 0)).toBe(62);
  const accuracies = await panel.locator('.accuracy b').allTextContents();
  expect(accuracies).toHaveLength(2);
  for (const value of accuracies) expect(value).toMatch(/^\d{1,3}\.\d$/);
  await expect(panel.locator('.story')).toContainText('Black');

  const board = panel.locator('.board');
  await expect(board).toHaveAttribute('aria-label', 'White to move');
  await expect(board).toBeHidden();
  await panel.evaluate(() => (document.activeElement as HTMLElement).blur());
  await panel.keyboard.press('ArrowRight');
  await expect(board).toBeVisible();
  await expect(board).toHaveAttribute('aria-label', 'Black to move, after 1. Nf3');
  await expect(current(panel)).toContainText('Nf3');
  await expect(board.locator('.badge svg')).toBeVisible();
  await expect(panel.locator('.player.bottom .clock')).toHaveText('9:58');
  await expect(panel.locator('.coach')).toContainText(/took \d/);
  await panel.keyboard.press('End');
  await expect(current(panel)).toContainText('#');
  await expect(panel.locator('.eval-text')).toHaveText('0–1');
  await panel.keyboard.press('ArrowLeft');
  await panel.keyboard.press('Home');
  await expect(board).toHaveAttribute('aria-label', 'White to move');

  const isInList = () =>
    current(panel).evaluate((move) => {
      const [item, list] = [move.getBoundingClientRect(), move.closest('.move-list')!.getBoundingClientRect()];
      return item.top >= list.top && item.bottom <= list.bottom && item.left >= list.left && item.right <= list.right;
    });
  await panel.keyboard.press('End');
  await expect.poll(isInList).toBe(true);
  // A short panel lays the moves out in one line instead.
  await panel.setViewportSize({ width: 360, height: 640 });
  await expect.poll(isInList).toBe(true);

  expect(fromApi(site.requests).length).toBe(1);
  expect(errors).toEqual([]);
});

const SIZES = [[320, 560], [360, 570], [360, 690], [360, 950], [480, 700], [699, 800], [700, 600], [1200, 800]] as const;

test('fits every size of panel without cutting anything off', async ({ openPanel }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  for (const page of ['Report', 'Moves'] as const) {
    await show(panel, page);
    for (const [width, height] of SIZES) {
      await panel.setViewportSize({ width, height });
      const problems = await panel.evaluate(() => {
        const found: string[] = [];
        const { innerWidth: right, innerHeight: bottom } = window;
        const parts = ['.bar', '.board', '.player.top', '.player.bottom', '.coach', '.move-list', '.report', '.dock', '.dock button'];
        for (const part of parts) {
          for (const element of document.querySelectorAll(part)) {
            if (!element.checkVisibility()) continue;
            const box = element.getBoundingClientRect();
            if (box.left < 0 || box.top < 0 || box.right > right + 0.5 || box.bottom > bottom + 0.5) found.push(`${part} is cut off`);
            if (box.width < 20 || box.height < 20) found.push(`${part} is too small`);
          }
        }
        if (document.documentElement.scrollWidth > right) found.push('the page scrolls sideways');
        return found;
      });
      expect(problems, `${page} at ${width} by ${height}`).toEqual([]);
      const board = await panel.locator('.board').boundingBox();
      if (board) expect(board.width, `the board at ${width} by ${height}`).toBeGreaterThanOrEqual(220);
    }
  }
});

test.describe('with both passes', () => {
  test.use({ mode: 'standard' });

  test('AC-9: explains every weak move, and plays the better line', async ({ openPanel, errors }) => {
    const { panel } = await openPanel(GAME_URL);
    await expect(panel.getByText(/^Refining \d+ of \d+ moments/)).toBeVisible({ timeout: 25_000 });
    await expect(panel.locator('.move-list .provisional').first()).toBeAttached();
    await reviewed(panel);
    await expect(panel.locator('.provisional')).toHaveCount(0);

    await show(panel, 'Moves');
    const weak = weakMoves(panel);
    expect(await weak.count()).toBeGreaterThan(0);
    for (const move of await weak.all()) {
      await move.click();
      await expect(panel.locator('.coach .better')).toHaveText(/^Better was \S+/);
      await expect(panel.locator('.arrow-better')).toHaveCount(1);
    }

    const board = panel.locator('.board');
    const before = await label(panel);
    await panel.getByRole('button', { name: 'Show line' }).click();
    await expect(board).toHaveAttribute('aria-label', /in the engine line$/);
    await expect(panel.locator('.line [aria-current]')).toHaveCount(1);
    // It plays by itself to the end, and the arrow keys step through it.
    const last = panel.locator('.line button').last();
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
    const accuracy = await panel.locator('.accuracy b').allTextContents();
    await tab.bringToFront();
    const workers = await countWorkers(panel);
    const before = fromApi(site.requests).length;
    await panel.reload();
    await expect(panel.getByText('Saved review', { exact: true })).toBeVisible();
    expect(await panel.locator('.accuracy b').allTextContents()).toEqual(accuracy);
    expect(fromApi(site.requests).length).toBe(before);
    expect(await workers()).toBe(0);

    await panel.bringToFront();
    await choose(panel, 'Settings');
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

  test('FR-6.6: mistakes can be played again', async ({ openPanel }) => {
    const { panel } = await openPanel(GAME_URL);
    await reviewed(panel);
    await panel.getByRole('button', { name: /^Retry (a mistake|\d+ mistakes)$/ }).click();
    await expect(panel.locator('.coach h2')).toContainText('Find a better move');
    await expect(panel.locator('.arrow-better')).toHaveCount(0);
    // The arrow keys would give the answer away.
    const before = await label(panel);
    await panel.keyboard.press('ArrowRight');
    expect(await label(panel)).toBe(before);
    await panel.getByRole('button', { name: 'Hint' }).click();
    await expect(panel.locator('.mark')).toHaveCount(1);
    // Turning the board does not go on with the other side's mistakes.
    const place = await panel.locator('.coach h2 .aside').innerText();
    await panel.keyboard.press('f');
    await expect(panel.locator('.eval-bar.flipped')).toHaveCount(1);
    await expect(panel.locator('.coach h2 .aside')).toHaveText(place);

    await panel.getByRole('button', { name: 'Show the answer' }).click();
    const answer = await panel.locator('.coach h2 .title').innerText();
    await expect(panel.locator('.coach .words')).toContainText(/^Keeps White’s winning chances at \d+%\. After \S+ \S+ they were \d+%\./);
    await expect(panel.locator('.coach .words')).toContainText(`Engine: ${answer} `);
    await expect(panel.locator('.arrow-better')).toHaveCount(1);
    while (await panel.getByRole('button', { name: 'Next mistake' }).isVisible()) {
      await panel.getByRole('button', { name: 'Next mistake' }).click();
      await panel.getByRole('button', { name: 'Show the answer' }).click();
    }
    await panel.getByRole('button', { name: 'Finish' }).click();
    await expect(panel.locator('.coach h2')).toContainText(/^0 of \d+ solved$/);
    await panel.getByRole('button', { name: 'Back to the report' }).click();
    await expect(panel.locator('.report')).toBeVisible();
  });
});

test('shows the game as a graph, with key moments and the opening', async ({ openPanel }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await expect(panel.locator('.opening')).toContainText(/[A-E]\d\d \S+/);
  const moments = panel.locator('.moments button');
  expect(await moments.count()).toBeGreaterThanOrEqual(3);
  const name = (await moments.first().locator('b').innerText()).split(' ')[1]!;
  await moments.first().click();
  await expect(current(panel)).toContainText(name);

  await show(panel, 'Report');
  const graph = panel.getByRole('slider', { name: /winning chances/ });
  const { width } = (await graph.boundingBox())!;
  await graph.hover({ position: { x: width / 2, y: 20 } });
  await expect(panel.locator('.tooltip')).toContainText(/^[+-]?[\dM.]+\d+\.(\.\.)? /);
  await graph.click({ position: { x: width - 2, y: 20 } });
  await expect(current(panel)).toContainText('#');
  await expect(graph).toHaveAttribute('aria-valuenow', '62');

  // Under the board, the graph can be dragged through the game.
  const box = (await graph.boundingBox())!;
  await panel.mouse.move(box.x + box.width * 0.8, box.y + 10);
  await panel.mouse.down();
  await panel.mouse.move(box.x + box.width * 0.25, box.y + 10, { steps: 6 });
  await expect.poll(async () => Number(await graph.getAttribute('aria-valuenow'))).toBeLessThan(20);
  await panel.mouse.up();
});

test('settings work at once (FR-8)', async ({ openPanel }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await show(panel, 'Moves');
  await weakMoves(panel).first().click();
  await expect(panel.locator('.arrow-better')).toHaveCount(1);
  await choose(panel, 'Settings');
  await panel.getByLabel('Show move arrows').uncheck();
  await expect(panel.locator('.arrow-better')).toHaveCount(0);
  await panel.getByLabel('Show the label on the board').uncheck();
  await expect(panel.locator('.badge')).toHaveCount(0);
  await panel.getByLabel('Side at the bottom').selectOption('Black');
  await expect(panel.locator('.eval-bar.flipped')).toBeVisible();
  await panel.getByLabel('Board colours').selectOption('Sand');
  await expect(panel.locator('.board-sand')).toBeVisible();
  await panel.getByLabel('Pieces').selectOption('Flat');
  await expect(panel.locator('.piece').first()).toHaveAttribute('src', /\/flat\//);
  const background = () => panel.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await panel.getByLabel('Theme').selectOption('Light');
  const light = await background();
  await panel.getByLabel('Theme').selectOption('Dark');
  expect(await background()).not.toBe(light);
  // A deeper mode reviews the game on show again.
  await panel.getByLabel('Review mode').selectOption('standard');
  await expect(panel.getByText(/^Analysing: |^Refining /)).toBeVisible();
});

test('AC-12: every control can be reached with Tab, and shows it', async ({ openPanel }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  const CONTROLS = 'button:enabled, select, input, textarea, [role=slider]';
  /** Tabs once around the page. Returns how many of the controls in view were never reached. */
  const missed = async (): Promise<number> => {
    await panel.evaluate(() => (document.activeElement as HTMLElement).blur());
    const visible = await panel.evaluate(
      (selector) => [...document.querySelectorAll(selector)].flatMap((element, i) => (element.checkVisibility() ? [i] : [])),
      CONTROLS,
    );
    const left = new Set(visible);
    // A few stops more than there are controls: the browser also stops at parts that scroll.
    for (let i = 0; i < visible.length + 4 && left.size; i++) {
      await panel.keyboard.press('Tab');
      const { index, name, outline } = await panel.evaluate((selector) => {
        const element = document.activeElement!;
        const index = [...document.querySelectorAll(selector)].indexOf(element);
        return { index, name: element.outerHTML.slice(0, 80), outline: getComputedStyle(element).outlineStyle };
      }, CONTROLS);
      if (index < 0) continue;
      expect(outline, name).not.toBe('none');
      left.delete(index);
    }
    return left.size;
  };
  expect(await missed()).toBe(0);
  await show(panel, 'Moves');
  expect(await missed()).toBe(0);
  await choose(panel, 'Settings');
  await panel.getByLabel('Review mode').focus();
  for (const name of ['Side at the bottom', 'Theme', 'Board colours']) {
    await panel.keyboard.press('Tab');
    await expect(panel.getByLabel(name)).toBeFocused();
  }
  await panel.keyboard.press('Escape');
  await expect(panel.getByLabel('Review mode')).toHaveCount(0);
});

test('AC-12: a piece can be moved with the keyboard alone', async ({ openPanel, errors }) => {
  const { panel } = await openPanel('https://www.chess.com/home');
  await panel.bringToFront();
  await panel.getByLabel('Paste a PGN').fill('1. h4 g5 2. hxg5 h6 3. gxh6 Bg7 4. hxg7 Nf6 5. gxh8=Q+ Ng8 6. Qxg8# 1-0');
  await panel.getByRole('button', { name: 'Review PGN' }).click();
  await reviewed(panel);
  await show(panel, 'Moves');
  const press = async (...keys: string[]): Promise<void> => {
    for (const key of keys) await panel.keyboard.press(key);
  };
  const board = panel.locator('.board');
  const toBoard = async (): Promise<void> => {
    for (let i = 0; i < 40 && !(await panel.locator('.steered').count()); i++) await press('Tab');
    await expect(panel.locator('.steered')).toHaveCount(1);
  };

  // From the square that the last move went to: here the start, so e2.
  await toBoard();
  await press('Enter');
  await expect(panel.locator('.target')).toHaveCount(2);
  await press('Enter');
  await expect(panel.locator('.target')).toHaveCount(0);
  await press('Enter', 'ArrowUp', 'ArrowUp');
  await expect(board.getByRole('status')).toHaveText('e4, empty, can go here');
  await press('Enter');
  await expect(panel.locator('.coach h2')).toContainText('1. e4');
  await press('Escape');
  await expect(board).toHaveAttribute('aria-label', 'White to move');

  // After a click on the board, the arrow keys go through the game.
  const { x, y } = (await board.boundingBox())!;
  await panel.mouse.click(x + 150, y + 150);
  await expect(panel.locator('.steered')).toHaveCount(0);
  await press(...Array<string>(8).fill('ArrowRight'));
  await expect(board).toHaveAttribute('aria-label', 'White to move, after 4... Nf6');

  // The choice of a piece for a pawn takes the focus, and gives it back.
  await toBoard();
  await press('ArrowRight', 'ArrowUp', 'Enter', 'ArrowRight', 'ArrowUp', 'Enter');
  await expect(panel.getByRole('button', { name: 'Promote to a queen' })).toBeFocused();
  await press('Tab', 'Enter');
  await expect(panel.locator('.coach h2')).toContainText('5. gxh8=N');
  await expect(board).toBeFocused();
  await expect(panel.locator('.steered')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('FR-6.7: judges moves tried on the board, and finds the way back', async ({ openPanel, errors }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await show(panel, 'Moves');
  // The move of the game goes on with the game.
  await drag(panel, 'g1', 'f3');
  await expect(current(panel)).toContainText('Nf3');
  await panel.keyboard.press('Home');

  await drag(panel, 'f2', 'f3');
  await expect(panel.locator('.coach h2')).toContainText('1. f3');
  await expect(panel.locator('.coach h2 .label-icon')).toBeVisible();
  await expect(current(panel)).toHaveCount(0);
  await panel.getByRole('button', { name: 'Best reply' }).click();
  await expect(panel.locator('.line button')).toHaveCount(2);
  // A move that is not allowed changes nothing.
  await drag(panel, 'g2', 'g5');
  await expect(panel.locator('.line button')).toHaveCount(2);
  // A piece can also be clicked, and then its square. It stays picked up while the engine goes on looking.
  await drag(panel, 'b2', 'b2');
  await expect(panel.locator('.target')).toHaveCount(2);
  const depth = panel.getByText(/^Searched \d+ half-moves deep$/);
  const first = await depth.innerText();
  await expect(depth).not.toHaveText(first);
  await expect(panel.locator('.target')).toHaveCount(2);
  await drag(panel, 'b3', 'b3');
  await expect(panel.locator('.line button')).toHaveCount(3);
  await panel.getByRole('button', { name: 'Back to the game' }).click();
  await expect(panel.locator('.board')).toHaveAttribute('aria-label', 'White to move');
  expect(errors).toEqual([]);
});

test('FR-1.6: no moves are tried while a game may be in progress', async ({ openPanel, worker }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await show(panel, 'Moves');
  const open = (url: string) =>
    worker.evaluate(async (address) => (await chrome.windows.create({ url: address, focused: false }))!.id!, url);
  const id = await open('https://www.chess.com/play/online');
  await expect(panel.locator('.board.playable')).toHaveCount(0);
  await drag(panel, 'f2', 'f3');
  await expect(panel.getByText('Trying moves is off while you may be playing.')).toBeVisible();
  await expect(panel.locator('.board')).toHaveAttribute('aria-label', 'White to move');
  await worker.evaluate((each) => chrome.windows.remove(each), id);
  await expect(panel.locator('.board.playable')).toHaveCount(1);

  // Another game page may hold a game in progress. The one on show is known to be over.
  await open(OTHER_GAME_URL);
  await expect(panel.locator('.board.playable')).toHaveCount(0);
});

test('FR-6.8: shares the review as a picture and as a PGN', async ({ openPanel, context, site }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  const before = site.requests.length;
  await choose(panel, 'Share or save');
  await panel.getByRole('button', { name: 'Copy PGN' }).click();
  await expect(panel.getByText('PGN copied')).toBeVisible();
  const pgn = await panel.evaluate(() => navigator.clipboard.readText());
  expect(pgn).toContain('[White "player-white"]');
  expect(pgn).toMatch(/1\. Nf3 \{ \[%eval -?[\d.]+\] \[%clk 0:09:58\]/);
  await panel.getByRole('button', { name: 'Copy picture' }).click();
  await expect(panel.getByText('Picture copied')).toBeVisible();
  const types = await panel.evaluate(async () => (await navigator.clipboard.read()).flatMap((item) => item.types));
  expect(types).toEqual(['image/png']);
  for (const [i, ending] of ['.png', '.pgn'].entries()) {
    const download = panel.waitForEvent('download');
    await panel.getByRole('button', { name: 'Save', exact: true }).nth(i).click();
    expect((await download).suggestedFilename()).toBe(`player-white vs player-black${ending}`);
  }
  // Everything is made here.
  expect(site.requests.length).toBe(before);
});

test('FR-6.9: opens the review in a tab of its own, and again from the recent ones', async ({ openPanel, context, site }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  const before = fromApi(site.requests).length;
  const opened = context.waitForEvent('page');
  await choose(panel, 'Open in a tab');
  const page = await opened;
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByText('Saved review', { exact: true })).toBeVisible();
  // There is room for the board beside the report.
  await expect(page.locator('.board')).toBeVisible();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.locator('#more').getByRole('button')).toHaveText(['Review another game', 'Share or save', 'Settings']);

  await panel.bringToFront();
  await choose(panel, 'Review another game');
  await panel.getByLabel('Paste a PGN').fill('1. f3 e5 2. g4 Qh4# 0-1');
  await panel.getByRole('button', { name: 'Review PGN' }).click();
  await expect(panel.locator('.move-list button')).toHaveCount(4);
  await reviewed(panel);
  await choose(panel, 'Review another game');
  await panel.getByRole('button', { name: /player-white vs player-black/ }).click();
  await expect(panel.locator('.move-list button')).toHaveCount(62);
  await expect(panel.getByText('Saved review', { exact: true })).toBeVisible();
  expect(fromApi(site.requests).length).toBe(before);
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

test('FR-6.5, FR-6.11: a type of move and the lesson lead to those moves on the board', async ({ openPanel }) => {
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  // Under the accuracy, and before everything else.
  expect(await panel.locator('.report > *').evaluateAll((all) => all.map((each) => each.getAttribute('aria-label') ?? each.getAttribute('aria-labelledby'))).then((names) => names.filter(Boolean))).toEqual([
    'Accuracy and moves',
    'improvement',
    'How the game went',
    'moments',
    'phases',
    'More to do',
  ]);
  const count = panel.locator('.counts tr.mistake td').first().getByRole('button');
  const mistakes = Number(await count.textContent());
  expect(mistakes).toBeGreaterThan(1);
  await count.click();
  const chips = panel.locator('.tour li button');
  await expect(panel.locator('.tour h2')).toHaveText('White’s mistakes');
  await expect(chips).toHaveCount(mistakes);
  await expect(chips.first()).toHaveAttribute('aria-current', 'true');
  await expect(panel.locator('.coach h2')).toContainText('Mistake');
  await expect(panel.locator('.board .badge .mistake')).toBeVisible();
  // The keys and the flag stop at these moves only.
  await panel.keyboard.press('ArrowDown');
  await expect(chips.nth(1)).toHaveAttribute('aria-current', 'true');
  await panel.keyboard.press('ArrowUp');
  await panel.getByRole('button', { name: 'Next of these moves' }).click();
  await expect(chips.nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(panel.locator('.coach h2')).toContainText('Mistake');
  await panel.getByRole('button', { name: 'Show all moves' }).click();
  await expect(panel.locator('.move-list button')).toHaveCount(62);
  await expect(current(panel)).toHaveCount(1);

  // The name of a type stands for both players.
  await show(panel, 'Report');
  await panel.locator('.counts tr.best th button').click();
  await expect(panel.locator('.tour h2')).toHaveText('Best moves');
  const both = (await panel.locator('.counts tr.best td').allTextContents()).reduce((sum, each) => sum + Number(each), 0);
  await expect(chips).toHaveCount(both);

  // Going back to the report ends it, and the lesson has moves of its own.
  await show(panel, 'Report');
  const lesson = panel.locator('.improvement');
  await expect(lesson.locator('h2')).not.toBeEmpty();
  const whites = await lesson.textContent();
  await lesson.getByRole('button', { name: 'player-white' }).click();
  await expect(lesson).not.toHaveText(whites!);
  await expect(lesson).toContainText('player-black');
  const move = lesson.locator('.link').first();
  const name = (await move.textContent())!;
  await move.click();
  await expect(panel.locator('.tour h2')).toHaveText('To work on');
  await expect(panel.locator('.coach h2')).toContainText(name);
  // Retrying a mistake brings the whole list back.
  await show(panel, 'Report');
  await panel.getByRole('button', { name: /^Retry / }).click();
  await expect(panel.locator('.tour')).toHaveCount(0);
});

test('AC-4: uses the public API when the callback fails', async ({ openPanel, site, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  site.callback = 404;
  const { panel } = await openPanel(GAME_URL);
  await reviewed(panel);
  await choose(panel, 'Settings');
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
  await choose(panel, 'Review another game');
  await panel.getByLabel('Paste a PGN').fill('1. f3 e5 2. g4 Qh4# 0-1');
  await panel.getByRole('button', { name: 'Review PGN' }).click();
  await expect(panel.locator('.move-list button')).toHaveCount(4);
  await expect(panel.getByLabel('Paste a PGN')).toHaveCount(0);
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
  await expect(panel.locator('.eval-bar.flipped')).toHaveCount(1);
  await expect(panel.locator('.player.bottom .name')).toHaveText('Black: player-black');
  await panel.bringToFront();
  await show(panel, 'Moves');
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

test('explains itself on any other page, and has a game to try', async ({ openPanel, site }) => {
  const { panel } = await openPanel('https://www.chess.com/play/online');
  await expect(panel.getByText('Open a finished chess.com game, or paste a PGN.')).toBeVisible();
  expect(site.requests.filter((url) => url.includes('/callback/'))).toEqual([]);
  await panel.bringToFront();
  await panel.getByRole('button', { name: /Opera Game/ }).click();
  await expect(panel.locator('.move-list button')).toHaveCount(33);
});

test('the bundled engine and piece licences allow a GPL release', () => {
  const output = new URL('../extension/.output/chrome-mv3/', import.meta.url);
  const licences = readFileSync(new URL('THIRD_PARTY_LICENSES.md', output), 'utf8');
  expect(licences).not.toMatch(/by-nc/i);
  for (const set of ['staunton', 'flat', 'classic']) {
    expect(licences).toContain(`\`pieces/${set}\``);
    for (const piece of ['K', 'Q', 'R', 'B', 'N', 'P']) {
      for (const side of ['w', 'b']) expect(existsSync(new URL(`pieces/${set}/${side}${piece}.svg`, output))).toBe(true);
    }
  }
});
