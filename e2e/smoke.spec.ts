import { expect, test } from './fixtures.ts';

test('the extension opens as a real side panel', async ({ context, worker, site }) => {
  // sidePanel.open needs a user gesture. Playwright supplies one when it runs code in an extension page.
  const launcher = await context.newPage();
  await launcher.goto(`chrome-extension://${new URL(worker.url()).host}/manifest.json`);
  const tab = await context.newPage();
  await tab.goto('https://www.chess.com/play/online');
  const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ active: true }))[0]!.id!);
  await launcher.evaluate((id) => chrome.sidePanel.open({ tabId: id }), tabId);
  const open = () => worker.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] })).length);
  await expect.poll(open).toBe(1);
  expect(site.requests.filter((url) => !url.includes('/play/') && !url.endsWith('favicon.ico'))).toEqual([]);
});
