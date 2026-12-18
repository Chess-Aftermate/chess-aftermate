import { createHttpClient, parseGameUrl, ResolveError, resolveChessComGame, type GameRef } from '@ogr/adapters';
import { parsePgn, PgnError, type GameRecord } from '@ogr/core';
import {
  EnginePool,
  measureSpeed,
  median,
  nodeBudget,
  PASS_1,
  reviewGame,
  ReviewError,
  webTransport,
  workerCount,
  type ReviewEvent,
} from '@ogr/engine';
import { batch } from '@preact/signals';
import { READ_USERNAMES } from '../../../lib/messages.ts';
import * as store from './store.ts';

const ENGINE_SCRIPT = 'engine/stockfish-19-lite-single.js';
const NPS_KEY = 'nps';

const http = createHttpClient({ fetch: fetch.bind(globalThis) });
const createTransport = (): ReturnType<typeof webTransport> => webTransport(chrome.runtime.getURL(ENGINE_SCRIPT));

/** The work in progress: fetching, reviewing, or the speed test that follows a first review. */
let job = new AbortController();
/** The chess.com game on show, and the tab it came from. */
let shown: { ref: GameRef; tabId: number } | null = null;
let retry: () => void = () => {};

function beginJob(): AbortSignal {
  job.abort();
  job = new AbortController();
  return job.signal;
}

/** Runs one review from start to finish. `load` supplies the game. */
async function review(load: () => Promise<GameRecord> | GameRecord): Promise<void> {
  const signal = beginJob();
  const started = performance.now();
  const since = (): number => Math.round(performance.now() - started);
  for (const key of Object.keys(store.debug)) delete store.debug[key];
  batch(() => {
    store.clearGame();
    store.offer.value = null;
    store.screen.value = { kind: 'fetching' };
  });
  try {
    const game = await load();
    signal.throwIfAborted();
    Object.assign(store.debug, { source: game.source, plies: game.movesUci.length, gameMs: since() });
    const { [NPS_KEY]: nps } = await chrome.storage.local.get<{ [NPS_KEY]?: number }>(NPS_KEY);
    // Until this machine has been measured, the smallest budget gives the first result soonest.
    const nodes = nps ? nodeBudget(nps, PASS_1) : PASS_1.minNodes;
    const workers = workerCount(navigator.hardwareConcurrency);
    Object.assign(store.debug, { nps: nps ?? null, nodes, workers });
    await reviewGame(game, {
      nodes,
      signal,
      onEvent: (event) => batch(() => show(event)),
      startEngine: async () => {
        const engineStart = performance.now();
        const pool = await EnginePool.start(workers, createTransport, { nps });
        store.debug.engineMs = Math.round(performance.now() - engineStart);
        return pool;
      },
    });
    store.debug.doneMs = since();
    if (!nps) await measureOnce(signal);
  } catch (error) {
    if (!signal.aborted) fail(error);
  }
}

/** FR-2.7. Runs after the first review, so nobody waits for it. A failure only means trying again next time. */
async function measureOnce(signal: AbortSignal): Promise<void> {
  try {
    const nps = median(await measureSpeed(createTransport, signal));
    await chrome.storage.local.set({ [NPS_KEY]: nps });
    store.debug.measuredNps = nps;
  } catch (error) {
    if (!signal.aborted) store.debug.speedTest = String(error);
  }
}

function show(event: ReviewEvent): void {
  switch (event.type) {
    case 'game':
      store.game.value = event.game;
      store.positions.value = event.positions;
      store.scores.value = event.positions.map((position) => position.terminalScore ?? undefined);
      store.bottom.value = event.game.bottom ?? 'w';
      store.screen.value = { kind: 'review', running: true };
      break;
    case 'positionResult':
      store.scores.value = store.scores.value.with(event.ply, event.score);
      break;
    case 'moveLabel': {
      const moves = store.moves.value.slice();
      moves[event.move.ply] = event.move;
      store.moves.value = moves;
      break;
    }
    case 'progress':
      store.progress.value = event;
      break;
    case 'summary':
      store.summary.value = event.summary;
      break;
    case 'done':
      store.progress.value = null;
      store.screen.value = { kind: 'review', running: false };
      break;
  }
}

function fail(error: unknown): void {
  const known = error instanceof ResolveError || error instanceof ReviewError || error instanceof PgnError;
  const problem: store.Problem = known ? error.problem : 'failed';
  const cause = error instanceof Error && error.cause ? error.cause : error;
  Object.assign(store.debug, { problem, error: String(cause) });
  if (error instanceof ResolveError) store.debug.attempts = error.attempts;
  store.screen.value = { kind: 'problem', problem };
}

async function readUsernames(tabId: number): Promise<string[]> {
  const names: unknown = await chrome.tabs.sendMessage(tabId, READ_USERNAMES);
  return Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [];
}

export function reviewTab(ref: GameRef, tabId: number): void {
  shown = { ref, tabId };
  retry = () => reviewTab(ref, tabId);
  void review(async () => {
    const { game, attempts } = await resolveChessComGame(ref, { http, readUsernames: () => readUsernames(tabId) });
    store.debug.attempts = attempts;
    return game;
  });
}

export function reviewPgn(text: string): void {
  shown = null;
  retry = () => reviewPgn(text);
  void review(() => parsePgn(text));
}

export function retryLast(): void {
  retry();
}

async function activeTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

export async function reviewOffered(): Promise<void> {
  const tab = await activeTab();
  const ref = parseGameUrl(tab?.url ?? '');
  if (ref && tab?.id) reviewTab(ref, tab.id);
  else store.offer.value = null;
}

/** Offers the game at `url`. If the tab on show has moved to another game, its review stops (AC-7). */
function consider(url: string | undefined, tabId: number, navigated: boolean): void {
  const ref = parseGameUrl(url ?? '');
  const isNew = ref !== null && ref.id !== shown?.ref.id;
  store.offer.value = isNew ? ref : null;
  const { kind } = store.screen.value;
  const running = kind === 'fetching' || (kind === 'review' && store.screen.value.running);
  if (isNew && navigated && shown?.tabId === tabId && running) {
    job.abort();
    shown = null;
    batch(() => {
      store.clearGame();
      store.screen.value = { kind: 'idle' };
    });
  }
}

/** Reviews the game in the active tab, then watches for others. */
export async function start(): Promise<void> {
  const { id: windowId } = await chrome.windows.getCurrent();
  chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (change.url && tab.active && tab.windowId === windowId) consider(change.url, tabId, true);
  });
  chrome.tabs.onActivated.addListener((info) => {
    if (info.windowId !== windowId) return;
    void chrome.tabs.get(info.tabId).then((tab) => consider(tab.url, info.tabId, false), () => {});
  });
  const tab = await activeTab();
  const ref = parseGameUrl(tab?.url ?? '');
  if (ref && tab?.id) reviewTab(ref, tab.id);
}
