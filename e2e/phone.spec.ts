import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { packReview, type GameReview } from '../packages/core/src/index.ts';
import { chromium, webkit, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { expect, GAME_URL, test } from './fixtures.ts';

/** Made with `pnpm build:web`. */
const PAGE = join(import.meta.dirname, '..', 'web', 'dist');
const ADDRESS = 'https://phone.example/review/';
const PHONE = { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };

/** A phone that knows one address. Everything else is refused, and every request is kept. */
async function phone(browser: Browser, address = ADDRESS): Promise<{ context: BrowserContext; page: Page; requests: string[]; errors: string[] }> {
  const context = await browser.newContext(PHONE);
  context.setDefaultTimeout(15_000);
  const requests: string[] = [];
  const errors: string[] = [];
  await context.route(/^https?:/, (route) => {
    const request = route.request();
    requests.push([request.method(), request.url(), request.postData()].filter(Boolean).join(' '));
    if (!request.url().startsWith(address)) return route.abort();
    const path = new URL(request.url().slice(address.length) || 'index.html', 'https://files/').pathname;
    try {
      return route.fulfill({ body: readFileSync(join(PAGE, path)), contentType: TYPES[extname(path)] ?? 'application/octet-stream' });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });
  const page = await context.newPage();
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  return { context, page, requests, errors };
}

/** Reads a code the way a camera does: from its picture. */
async function scan(panel: Page, reader: Page): Promise<string | undefined> {
  // Not while it is still opening: for a moment its squares are uneven.
  await panel.evaluate(() => Promise.all(document.getAnimations().map((each) => each.finished)));
  const picture = await panel.locator('.phone .code').screenshot();
  await reader.addScriptTag({ path: createRequire(import.meta.url).resolve('jsqr') });
  return reader.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const pen = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    pen.drawImage(image, 0, 0);
    const { data: pixels, width, height } = pen.getImageData(0, 0, image.width, image.height);
    const { jsQR } = globalThis as unknown as { jsQR: (pixels: Uint8ClampedArray, width: number, height: number) => { data: string } | null };
    return jsQR(pixels, width, height)?.data;
  }, picture.toString('base64'));
}

/** What is said about every move, from the first to the last. */
const readMoves = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const press = (name: string): void => document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!.click();
    const said: string[] = [];
    press('First position');
    while (!document.querySelector('button[aria-label="Next move"]:disabled')) {
      press('Next move');
      // Not a frame: a page behind another one hardly draws any.
      await new Promise((done) => setTimeout(done));
      said.push(document.querySelector('.coach')!.textContent!);
    }
    return said;
  });
/** The report, up to what only the panel offers. */
const readReport = (page: Page): Promise<string> =>
  page.evaluate(() => [...document.querySelectorAll('.report > :not(.send, .finished)')].map((part) => part.textContent).join('\n'));

const saved = JSON.parse(readFileSync(join(import.meta.dirname, '../packages/core/test/reviews/live-1.json'), 'utf8')) as GameReview;
const linkAt = (ply: number): string => `${ADDRESS}#${packReview(saved, { ply, bottom: 'w', mode: 'standard' })}`;

test('AC-16: a review goes on on the phone after scanning its code (FR-6.10)', async ({ openPanel, errors, site }) => {
  const { panel } = await openPanel(GAME_URL);
  await expect(panel.locator('.finished')).toBeVisible({ timeout: 60_000 });
  const button = panel.locator('.report').getByRole('button', { name: 'Continue on phone' });
  test.skip(!(await button.count()), 'This build names no page: build it with WXT_PHONE_PAGE=https://phone.example/review/');

  await panel.getByRole('button', { name: 'Moves', exact: true }).click();
  const moves = await readMoves(panel);
  await panel.getByRole('button', { name: 'Previous move' }).click();
  await panel.getByRole('button', { name: 'Flip board' }).click();
  const last = await panel.locator('.coach').textContent();
  const top = await panel.locator('.player.top .name').textContent();
  // What there is to work on is about the player at the bottom, so the report is read after turning the board.
  await panel.getByRole('button', { name: 'Report', exact: true }).click();
  const report = await readReport(panel);
  await panel.getByRole('button', { name: 'Moves', exact: true }).click();

  const browser = await chromium.launch();
  const reader = await browser.newPage();
  await panel.getByRole('button', { name: 'Continue on phone' }).click();
  await expect(panel.locator('.phone .code svg')).toBeVisible();
  const link = await scan(panel, reader);
  expect(link).toMatch(/^https?:\/\/[^#]+\/#\d+$/);

  const { page, errors: phoneErrors } = await phone(browser, link!.split('#')[0]!);
  await page.goto(link!);
  // At the same move, seen from the same side.
  await expect(page.locator('.coach')).toHaveText(last!);
  await expect(page.locator('.player.top .name')).toHaveText(top!);
  await expect.poll(() => readMoves(page)).toEqual(moves);
  await page.getByRole('button', { name: 'Report' }).tap();
  expect(await readReport(page)).toBe(report);

  // Without names, nothing in the code says who played.
  await panel.locator('.phone').getByRole('switch').uncheck();
  await expect.poll(() => scan(panel, reader)).not.toBe(link);
  const second = await phone(browser, link!.split('#')[0]!);
  await second.page.goto((await scan(panel, reader))!);
  await second.page.getByRole('button', { name: 'Report' }).tap();
  expect(await readReport(second.page)).toBe(report.replaceAll('player-white', 'White').replaceAll('player-black', 'Black').replaceAll(/(?<=White|Black) \(1300\)|(?<=White|Black)1300/g, ''));

  // The panel itself asked nobody for anything: the code is drawn here.
  expect(site.requests.filter((url) => !url.startsWith('https://www.chess.com/') && !url.startsWith('https://api.chess.com/'))).toEqual([]);
  expect([...errors, ...phoneErrors, ...second.errors]).toEqual([]);
  await browser.close();
});

for (const type of [chromium, webkit]) {
  test(`AC-17: moves can be tried and mistakes retried on the phone, in ${type.name()}`, async () => {
    const browser = await type.launch();
    const { page, requests, errors } = await phone(browser);
    await page.goto(linkAt(1));
    const coach = page.locator('.coach');
    await expect(coach).toContainText('1. Nf3');
    expect(requests.filter((url) => url.includes('/engine/'))).toEqual([]);

    const tap = async (square: string): Promise<void> => {
      const { x, y, width } = (await page.locator('.board').boundingBox())!;
      const [column, row] = ['abcdefgh'.indexOf(square[0]!), 8 - Number(square[1])];
      await page.touchscreen.tap(x + ((column + 0.5) * width) / 8, y + ((row + 0.5) * width) / 8);
    };
    await tap('e7');
    await tap('e5');
    await expect(coach).toContainText('1... e5');
    await expect(coach).toContainText(/Mistake|Inaccuracy|Blunder/, { timeout: 40_000 });
    await page.getByRole('button', { name: 'Back to the game' }).tap();
    await expect(coach).toContainText('1. Nf3');

    await page.getByRole('button', { name: 'Report' }).tap();
    await page.getByRole('button', { name: /^White: \d+ best moves/ }).tap();
    await expect(page.locator('.coach h2')).toContainText('Best');
    await page.getByRole('button', { name: 'Report' }).tap();
    await page.getByRole('button', { name: /^Retry \d mistakes/ }).tap();
    await expect(coach).toContainText('Find a better move');
    // White's first mistake was 20. Qe2. Any other queen move has to be judged by the engine.
    await tap('b5');
    await tap('a6');
    await expect(coach).toContainText(/Solved|Not the one|One more try/, { timeout: 40_000 });

    // The game stays in the part of the link that browsers keep to themselves.
    expect(requests.length).toBeGreaterThan(5);
    for (const request of requests) expect(request).toMatch(/^GET https:\/\/phone\.example\/review\/[\w./-]*$/);
    const isRefused = await page.evaluate(() => fetch('https://elsewhere.example/').then(() => false, () => true));
    expect(isRefused).toBe(true);
    expect(requests.some((url) => url.includes('elsewhere'))).toBe(false);
    expect(errors.filter((text) => !/elsewhere|Content Security Policy/.test(text))).toEqual([]);
    await browser.close();
  });
}

test('FR-6.10: the phone keeps the place, and says when a link is damaged', async () => {
  const browser = await chromium.launch();
  const { page, errors } = await phone(browser);
  await page.goto(linkAt(0));
  await expect(page.locator('.report')).toBeVisible();
  await page.getByRole('button', { name: 'Moves', exact: true }).tap();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Next move' }).tap();
  await expect(page.locator('.coach')).toContainText('2... Nc6');
  await page.reload();
  await expect(page.locator('.coach')).toContainText('2... Nc6');

  await page.evaluate((hash) => (location.hash = hash), linkAt(0).split('#')[1]!.slice(0, -9));
  await expect(page.getByRole('heading', { name: 'This link is not complete' })).toBeVisible();
  await page.goto('about:blank');
  await page.goto(ADDRESS);
  await expect(page.getByRole('heading', { name: 'A chess review for your phone' })).toBeVisible();
  expect(errors).toEqual([]);
  await browser.close();
});

test('FR-6.10: everything fits on phones of any size, upright and sideways', async () => {
  const browser = await chromium.launch();
  const { page } = await phone(browser);
  for (const [width, height, board] of [[320, 480, 200], [375, 553, 250], [390, 664, 310], [412, 780, 370], [430, 739, 380], [667, 320, 200], [844, 340, 220]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('about:blank');
    await page.goto(linkAt(39));
    await expect(page.locator('.coach')).toBeVisible();
    const found = await page.evaluate(() => {
      const box = (name: string) => document.querySelector(name)!.getBoundingClientRect();
      return {
        isWide: document.documentElement.scrollWidth > innerWidth,
        board: box('.board').width,
        dockEnds: box('.dock').bottom - innerHeight,
        isCovered: box('.coach').top < box('.player.bottom').bottom && box('.coach').left < box('.board').right,
      };
    });
    expect(found, `${width} x ${height}`).toMatchObject({ isWide: false, isCovered: false });
    expect(found.board, `${width} x ${height}`).toBeGreaterThanOrEqual(board);
    expect(Math.abs(found.dockEnds), `${width} x ${height}`).toBeLessThan(1);
  }
  await browser.close();
});
