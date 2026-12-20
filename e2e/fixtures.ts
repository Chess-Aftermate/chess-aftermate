import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test as base, chromium, type BrowserContext, type Page, type Worker } from '@playwright/test';

const EXTENSION = join(import.meta.dirname, '..', 'extension', '.output', 'chrome-mv3');
const fixture = (): { callback: Record<string, never>; publicGame: Record<string, never> } =>
  JSON.parse(readFileSync(join(import.meta.dirname, '../packages/adapters/test/fixtures/live-1.json'), 'utf8'));

export const GAME_ID = '1000000001';
export const GAME_URL = `https://www.chess.com/game/live/${GAME_ID}`;
export const OTHER_GAME_URL = 'https://www.chess.com/game/live/1000000002';
const API = 'https://api.chess.com/pub/player/player-white/games';

export interface Site {
  /** What each address answers: a JSON body, or a status code for a failure. */
  callback: unknown;
  archives: unknown;
  month: unknown;
  /** Every request the extension or its pages made. */
  requests: string[];
}

interface Fixtures {
  context: BrowserContext;
  worker: Worker;
  site: Site;
  errors: string[];
  /** Sets the review mode before the panel opens. Fast leaves out the second pass, which most tests do not need. */
  mode: 'fast' | 'standard';
  /**
   * Opens a page in a tab, with the panel page behind it in another tab. Playwright cannot control the
   * real side panel or mock its requests; smoke.spec.ts checks that it opens.
   */
  openPanel: (url: string) => Promise<{ tab: Page; panel: Page }>;
}

/** A saved, anonymised response that a test may change. */
export const savedCallback = () => fixture().callback as unknown as {
  game: { isFinished: boolean; pgnHeaders: { Result: string }; id: number };
  players: { bottom: { color: string } };
};

/** Loads the built extension. chess.com is always mocked: no request leaves the machine. */
export const test = base.extend<Fixtures>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      // About the size of a side panel.
      viewport: { width: 360, height: 800 },
      args: [
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
        // A backstop: anything the mocks miss fails instead of reaching the internet.
        '--host-resolver-rules=MAP * ~NOTFOUND',
      ],
    });
    // A wait that is in vain should not take as long as a whole review.
    context.setDefaultTimeout(15_000);
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    await use(context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker')));
  },
  errors: async ({}, use) => use([]),
  mode: ['fast', { option: true }],
  site: async ({ context }, use) => {
    const { callback, publicGame } = fixture();
    const site: Site = {
      callback,
      archives: { archives: [`${API}/2026/01`] },
      month: { games: [publicGame] },
      requests: [],
    };
    await context.route(/^https?:/, (route) => {
      const url = route.request().url();
      site.requests.push(url);
      if (/^https:\/\/www\.chess\.com\/(game\/|play\/|home$)/.test(url)) {
        const body = '<a href="/member/player-white">w</a><a href="/member/player-black">b</a>';
        return route.fulfill({ contentType: 'text/html', body });
      }
      const answer = url.includes('/callback/live/game/')
        ? site.callback
        : url.endsWith('/archives')
          ? site.archives
          : url.startsWith(`${API}/2026/`)
            ? site.month
            : 404;
      return typeof answer === 'number' ? route.fulfill({ status: answer }) : route.fulfill({ json: answer });
    });
    await use(site);
  },
  openPanel: async ({ context, worker, errors, mode, site: _mocked }, use) => {
    await worker.evaluate((value) => chrome.storage.sync.set({ mode: value }), mode);
    await use(async (url) => {
      const panel = await context.newPage();
      panel.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      panel.on('pageerror', (error) => errors.push(error.message));
      await panel.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html`);
      const tab = await context.newPage();
      await tab.goto(url);
      // The game is the active tab now, as it is when the icon is clicked.
      await panel.reload();
      return { tab, panel };
    });
  },
});

export { expect } from '@playwright/test';
