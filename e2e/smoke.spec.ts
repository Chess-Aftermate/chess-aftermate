import type { Worker } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const panels = (worker: Worker) => () =>
  worker.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] })).length);

test('the button on a game page opens the real side panel', async ({ context, worker, site: _mocked }) => {
  const tab = await context.newPage();
  await tab.goto('https://www.chess.com/play/online');
  const button = tab.getByRole('button', { name: 'Open review' });
  await expect(button).toHaveCount(0);
  // chess.com changes address without loading a page.
  await tab.evaluate(() => history.pushState(null, '', '/game/live/1000000001'));
  await button.click();
  await expect.poll(panels(worker)).toBe(1);
  await tab.getByRole('button', { name: 'Hide this button' }).click();
  await expect(button).toHaveCount(0);
});

test('the extension opens as a real side panel', async ({ context, worker, site }) => {
  // sidePanel.open needs a user gesture. Playwright supplies one when it runs code in an extension page.
  const launcher = await context.newPage();
  await launcher.goto(`chrome-extension://${new URL(worker.url()).host}/manifest.json`);
  const tab = await context.newPage();
  await tab.goto('https://www.chess.com/play/online');
  const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ active: true }))[0]!.id!);
  await launcher.evaluate((id) => chrome.sidePanel.open({ tabId: id }), tabId);
  await expect.poll(panels(worker)).toBe(1);
  expect(site.requests.filter((url) => !url.includes('/play/') && !url.endsWith('favicon.ico'))).toEqual([]);
});
