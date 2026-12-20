// Draws every picture of the Chrome Web Store listing from the built extension.
// Usage: pnpm build, then: node store/images.mjs <Manrope variable font, .woff2>
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(import.meta.dirname, 'images');
const EXTENSION = join(ROOT, 'extension/.output/chrome-mv3');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const { writePgn } = await import(pathToFileURL(join(ROOT, 'packages/core/src/index.ts')).href);
const font = readFileSync(process.argv[2]).toString('base64');

/** The anonymised game of the tests, with names that belong to nobody. */
function pgn() {
  const review = JSON.parse(read('packages/core/test/reviews/live-1.json'));
  const game = { ...review.game, site: 'pgn', white: { name: 'Alex', rating: 1300 }, black: { name: 'Sam', rating: 1300 } };
  return writePgn({ ...review, game }, () => null);
}

/** Lets the extension review the game, and takes pictures of what it shows. */
async function takeViews() {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    deviceScaleFactor: 2,
    viewport: { width: 380, height: 800 },
    permissions: ['clipboard-read', 'clipboard-write'],
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const panel = await context.newPage();
  const views = {};
  const take = async (name, options) => (views[name] = (await panel.screenshot(options)).toString('base64'));
  const button = (name) => panel.getByRole('button', { name });
  const settle = () => panel.waitForTimeout(900);
  await panel.emulateMedia({ colorScheme: 'light' });
  await panel.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html`);
  await panel.getByRole('textbox').fill(pgn());
  await button('Review PGN').click();
  await panel.locator('.finished').waitFor({ timeout: 60_000 });
  await panel.mouse.move(0, 0);
  await settle();
  await take('report');

  await panel.setViewportSize({ width: 380, height: 1100 });
  await panel.locator('.improvement').evaluate((card) => card.scrollIntoView());
  await settle();
  const { y } = await panel.locator('.improvement').boundingBox();
  await take('lesson', { clip: { x: 0, y: y - 2, width: 380, height: 620 } });
  await panel.setViewportSize({ width: 380, height: 800 });

  await button(/^White: 1 blunder/).click();
  await settle();
  await take('moves');

  await button('Continue on phone').click();
  await panel.locator('.phone .code svg').waitFor();
  await settle();
  await take('code');
  await button('Copy link').click();
  const link = await panel.evaluate(() => navigator.clipboard.readText());
  await panel.keyboard.press('Escape');

  await panel.emulateMedia({ colorScheme: 'dark' });
  await button('Report').click();
  await button(/^Retry \d/).click();
  const tap = async (square) => {
    const board = await panel.locator('.board').boundingBox();
    await panel.mouse.click(board.x + (('abcdefgh'.indexOf(square[0]) + 0.5) * board.width) / 8, board.y + ((8 - square[1] + 0.5) * board.width) / 8);
  };
  // 20. Qa6 instead of 20. Qe2, which was a mistake.
  await tap('b5');
  await tap('a6');
  await panel.getByText('Solved').waitFor();
  await panel.mouse.move(0, 0);
  await settle();
  await take('retry');

  await context.close();

  const browser = await chromium.launch();
  const mobile = await browser.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, colorScheme: 'light' });
  await mobile.goto(link);
  await mobile.getByRole('button', { name: 'Moves', exact: true }).tap();
  await mobile.waitForTimeout(900);
  views.phone = (await mobile.screenshot()).toString('base64');
  await browser.close();
  return views;
}

const image = (data) => `<img src="data:image/png;base64,${data}">`;
const inline = (file) => read(`logo/svg/${file}.svg`);
const KINGS = inline('icon').replace(/<rect[^>]*>/, '');
const KING = inline('icon-small').replace(/<rect[^>]*>/, '');

const STYLE = `
  @font-face { font-family: Manrope; src: url(data:font/woff2;base64,${font}); font-weight: 200 800; }
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; overflow: hidden; width: 100vw; height: 100vh; background: #fff4e6; color: #1d1522; font-family: Manrope; }
  body.dark { background: #1d1522; color: #fff4e6; }
  .ghost { position: absolute; left: -210px; bottom: -330px; width: 900px; opacity: 0.045; filter: brightness(0); }
  .dark .ghost { filter: brightness(0) invert(1); }
  .logo { position: absolute; left: 72px; top: 60px; height: 52px; }
  .logo svg { height: 100%; display: block; }
  .words { position: absolute; left: 72px; top: 0; width: 560px; height: 100%; display: grid; align-content: center; gap: 26px; padding-top: 40px; }
  h1 { font-size: 76px; line-height: 1.04; font-weight: 800; letter-spacing: -0.035em; }
  h1 b { color: #e8452c; font-weight: 800; }
  p { font-size: 30px; line-height: 1.36; font-weight: 600; letter-spacing: -0.01em; color: #6c5d68; max-width: 500px; text-wrap: balance; }
  .dark p { color: #b9aab6; }
  .view { position: absolute; overflow: hidden; border-radius: 34px; box-shadow: 0 0 0 1px #1d152214, 0 30px 80px #1d152233; background: #fff4e6; }
  .dark .view { box-shadow: 0 0 0 1px #fff4e61f, 0 30px 90px #0009; }
  .view img { display: block; width: 100%; }
  .phone { border: 12px solid #1d1522; border-radius: 58px; }
`;
const page = (body, name = '') => `<!doctype html><style>${STYLE}</style><body class="${name}">${body}</body>`;

const shot = ({ title, text, view, name = '' }) =>
  page(
    `<div class="ghost">${KING}</div>
     <div class="logo">${inline(name === 'dark' ? 'logo-horizontal-on-dark' : 'logo-horizontal')}</div>
     <div class="words"><h1>${title}</h1><p>${text}</p></div>${view}`,
    name,
  );
/** A view of the panel that runs off the lower edge, or stands free when it is short. */
const panelView = (data, { width = 520, right = 72, top = 64 } = {}) => `<div class="view" style="right:${right}px;top:${top}px;width:${width}px">${image(data)}</div>`;

/** The two kings and the name on red, for the tiles. */
const tile = (kings, words) => {
  const [ink, ivory] = ['#1D1522', '#FFF4E6'];
  const letters = [...inline('logo-stacked-on-dark').matchAll(/<path fill="[^"]+" d="[^"]+"\/>/g)].map(([path], i, all) => path.replace(/fill="[^"]+"/, `fill="${i === all.length - 1 ? ink : ivory}"`));
  return page(
    `<style>body{background:#e8452c}.kings,.name{position:absolute}.kings{${kings}}.name{${words}}.kings svg,.name svg{display:block;width:100%}</style>
     <div class="kings">${KINGS.replace('viewBox="0 0 256 256"', 'viewBox="28 28 200 200"')}</div>
     <div class="name"><svg xmlns="http://www.w3.org/2000/svg" viewBox="292 18 594 218">${letters.join('')}</svg></div>`,
  );
};

const views = await takeViews();
const pictures = {
  'screenshot-1-report': [1280, 800, shot({ title: 'See what <b>decided</b> your game.', text: 'Full, free reviews of your finished games.', view: panelView(views.report) })],
  'screenshot-2-moves': [1280, 800, shot({ title: 'Every move <b>explained.</b>', text: 'What went wrong, what was better, and why.', view: panelView(views.moves, { width: 460, right: 96, top: 36 }) })],
  'screenshot-3-lesson': [1280, 800, shot({ title: 'One thing to <b>work on.</b>', text: 'The habit that would have helped you most, from every game.', view: panelView(views.lesson, { width: 560, top: 84 }).replace('style="', 'style="padding-top:16px;') })],
  'screenshot-4-retry': [1280, 800, shot({ name: 'dark', title: 'Now find the <b>better move.</b>', text: 'Retry your mistakes, or try any move you like.', view: panelView(views.retry, { width: 460, right: 96, top: 36 }) })],
  'screenshot-5-phone': [
    1280,
    800,
    shot({
      title: 'Take it<br><b>with you.</b>',
      text: 'Scan a code and go on with the review on your phone.',
      view: `${panelView(views.code, { width: 380, right: 300, top: 72 })}<div class="view phone" style="right:64px;top:150px;width:330px">${image(views.phone)}</div>`,
    }),
  ],
  'promo-small': [440, 280, tile('left:20px;top:56px;width:168px', 'left:200px;top:98px;width:218px')],
  'promo-marquee': [1400, 560, tile('left:130px;top:70px;width:420px', 'left:610px;top:158px;width:640px')],
};
const browser = await chromium.launch();
for (const [name, [width, height, html]] of Object.entries(pictures)) {
  const canvas = await browser.newPage({ viewport: { width, height } });
  await canvas.setContent(html);
  await canvas.evaluate(() => document.fonts.ready);
  await canvas.screenshot({ path: join(OUT, `${name}.png`) });
  await canvas.close();
}
await browser.close();
