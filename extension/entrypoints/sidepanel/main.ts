import { captureGame, createHttpClient, parseGameUrl } from '@ogr/adapters';
import { positionsFromUci, uciFromPgn } from '@ogr/core';
import { BENCH_GAME_PGN, runBench, webTransport, workerCount } from '@ogr/engine';
import { READ_USERNAMES } from '../../lib/messages.ts';

const PASS_2_SAMPLE = 12;
const ENGINES = { single: 'stockfish-19-lite-single.js', threaded: 'stockfish-19-lite.js' };

const element = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const status = element('status');
const buttons = { bench: element<HTMLButtonElement>('bench'), capture: element<HTMLButtonElement>('capture') };

const report: Record<string, unknown> = {
  version: chrome.runtime.getManifest().version,
  mode: import.meta.env.MODE,
  userAgent: navigator.userAgent,
  crossOriginIsolated: self.crossOriginIsolated,
  hardwareConcurrency: navigator.hardwareConcurrency,
};
const render = (): void => {
  element('report').textContent = JSON.stringify(report, null, 2);
};

/** Runs one action at a time, so a capture never skews the engine timings. */
async function exclusive(action: () => Promise<string>): Promise<void> {
  Object.values(buttons).forEach((button) => (button.disabled = true));
  try {
    status.textContent = await action();
  } catch (error) {
    status.textContent = `Failed: ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    Object.values(buttons).forEach((button) => (button.disabled = false));
    render();
  }
}

/** Uses the start position and a 1999 game bundled with the extension, never the open tab. */
async function bench(): Promise<string> {
  const fens = positionsFromUci(uciFromPgn(BENCH_GAME_PGN)).filter((p) => !p.terminal).map((p) => p.fen);
  const run = (script: string): ReturnType<typeof runBench> =>
    runBench({
      fens,
      workers: workerCount(navigator.hardwareConcurrency),
      pass2Sample: PASS_2_SAMPLE,
      createTransport: () => webTransport(chrome.runtime.getURL(`engine/${script}`)),
      onStep: (step) => (status.textContent = `${step}...`),
    });
  report.single = await run(ENGINES.single);
  render();
  if (self.crossOriginIsolated) report.threaded = await run(ENGINES.threaded);
  return 'Engine test done.';
}

async function capture(): Promise<string> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const ref = parseGameUrl(tab?.url ?? '');
  if (!tab?.id || !ref) return 'Open a finished chess.com game first.';
  const tabId = tab.id;
  status.textContent = 'Fetching...';
  const outcome = await captureGame(ref, createHttpClient({ fetch: fetch.bind(globalThis) }), () =>
    chrome.tabs.sendMessage<string, string[]>(tabId, READ_USERNAMES),
  );
  if (outcome.status === 'unfinished') return 'This game is not finished. Nothing was saved.';
  if (outcome.status === 'unconfirmed') {
    report.capture = outcome;
    return 'Could not confirm a final result, so nothing was saved. Please copy the report.';
  }
  const { capture: data } = outcome;
  report.capture = { gameId: data.gameId, type: data.type, attempts: data.attempts, callback: !!data.callback, pubapi: !!data.pubapi };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = `ogr-capture-${data.gameId}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return `Saved ${link.download} to your downloads.`;
}

buttons.bench.addEventListener('click', () => void exclusive(bench));
if (__CAPTURE__) {
  buttons.capture.hidden = false;
  buttons.capture.addEventListener('click', () => void exclusive(capture));
}
element('copy').addEventListener('click', () => {
  navigator.clipboard.writeText(JSON.stringify(report, null, 2)).then(
    () => (status.textContent = 'Report copied.'),
    () => (status.textContent = 'Could not copy. Select the text below instead.'),
  );
});
render();
