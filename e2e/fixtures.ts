import { join } from 'node:path';
import { test as base, chromium, type BrowserContext, type Page } from '@playwright/test';

export type BuildMode = 'production' | 'capture' | 'capture-no-coep';

interface Extension {
  context: BrowserContext;
  panel: Page;
  /** Console errors and page errors seen so far. */
  errors: string[];
  /** Requests that tried to leave the machine and were stopped. */
  blocked: string[];
}

/**
 * Loads a built extension and opens the side panel page in a tab. Playwright cannot open the real
 * side panel, so that part is on the manual checklist. No request ever reaches chess.com.
 */
export const test = base.extend<{ mode: BuildMode; extension: Extension }>({
  mode: ['capture', { option: true }],
  extension: async ({ mode }, use) => {
    const suffix = mode === 'production' ? '' : `-${mode}`;
    const path = join(import.meta.dirname, '..', 'extension', '.output', `chrome-mv3${suffix}`);
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`],
    });
    const errors: string[] = [];
    const blocked: string[] = [];
    await context.route(/^https?:/, (route) => {
      blocked.push(route.request().url());
      return route.abort();
    });
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const panel = await context.newPage();
    panel.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    panel.on('pageerror', (error) => errors.push(error.message));
    await panel.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html`);
    await use({ context, panel, errors, blocked });
    await context.close();
  },
});

export { expect } from '@playwright/test';
