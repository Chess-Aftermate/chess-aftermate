import { createHttpClient, parseGameUrl, ResolveError, resolveChessComGame, type GameRef } from '@ogr/adapters';
import { parsePgn, PgnError, positionsFromUci, unpackOpenings, type GameRecord, type GameReview, type OpeningData } from '@ogr/core';
import {
  EngineKeeper,
  EnginePool,
  measureSpeed,
  median,
  reviewBudget,
  reviewGame,
  ReviewError,
  webTransport,
  withCache,
  workerCount,
  type Mode,
  type ReviewEvent,
} from '@ogr/engine';
import { batch, effect, untracked } from '@preact/signals';
import { OPEN_REVIEW, READ_USERNAMES } from '../../../lib/messages.ts';
import { clearSaved, findReview, positionCache, saveReview } from '../../../lib/saved.ts';
import { loadSettings, settings } from '../../../lib/settings.ts';
import * as store from './store.ts';

const ENGINE_SCRIPT = 'engine/stockfish-19-lite-single.js';
const OPENING_NAMES = 'data/openings.json';
const OPENING_POSITIONS = 'data/openings.bin';
const NPS_KEY = 'nps';

const http = createHttpClient({ fetch: fetch.bind(globalThis) });
const keeper = new EngineKeeper(async () => {
  const started = performance.now();
  const workers = workerCount(navigator.hardwareConcurrency, settings.value.workers);
  const createTransport = (): ReturnType<typeof webTransport> => webTransport(chrome.runtime.getURL(ENGINE_SCRIPT));
  const pool = await EnginePool.start(workers, createTransport, { nps: (await readSpeed()) || undefined });
  Object.assign(store.debug, { workers, engineMs: Math.round(performance.now() - started) });
  return pool;
});

/** Where a review comes from. `key` is `site:gameId`, when it is known before loading. */
interface Source {
  key?: string;
  load: () => Promise<GameRecord> | GameRecord;
}

/** The work in progress: fetching, reviewing, or the speed test that follows a first review. */
let job = new AbortController();
/** The chess.com game on show, and the tab it came from. */
let shown: { ref: GameRef; tabId: number } | null = null;
let source: Source | null = null;

function beginJob(): AbortSignal {
  job.abort();
  job = new AbortController();
  return job.signal;
}

/** Nodes per second of one engine on this machine, or 0 until it has been measured. */
async function readSpeed(): Promise<number> {
  const { [NPS_KEY]: nps } = await chrome.storage.local.get<{ [NPS_KEY]?: number }>(NPS_KEY);
  return nps ?? 0;
}

let openings: Promise<OpeningData> | null = null;
function loadOpenings(): Promise<OpeningData> {
  const load = (file: string): Promise<Response> => fetch(chrome.runtime.getURL(file));
  openings ??= Promise.all([
    load(OPENING_NAMES).then((response) => response.json() as Promise<OpeningData['names']>),
    load(OPENING_POSITIONS).then((response) => response.arrayBuffer()),
  ]).then(([names, positions]) => unpackOpenings(names, positions));
  return openings;
}

/** A saved review is a shortcut. If storage fails, the review runs as if there were none. */
const findSaved = (key: string, mode: Mode): ReturnType<typeof findReview> => findReview(key, mode).catch(() => null);

/** Runs one review from start to finish, unless a saved one will do. */
async function review(next: Source, mode: Mode = settings.value.mode): Promise<void> {
  source = next;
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
    const known = next.key ? await findSaved(next.key, mode) : null;
    signal.throwIfAborted();
    const game = known ? known.review.game : await next.load();
    signal.throwIfAborted();
    const key = `${game.site}:${game.gameId}`;
    const saved = known ?? (next.key ? null : await findSaved(key, mode));
    signal.throwIfAborted();
    Object.assign(store.debug, { source: game.source, plies: game.movesUci.length, gameMs: since() });
    if (saved) {
      showSaved(saved.review, saved.mode);
      Object.assign(store.debug, { saved: true, mode: saved.mode, doneMs: since() });
      return;
    }

    const nps = await readSpeed();
    const budget = reviewBudget(nps, mode);
    Object.assign(store.debug, { mode, nps: nps || null, nodes: [budget.pass1.nodes, budget.pass2?.nodes ?? 0] });
    store.mode.value = mode;
    const result = await reviewGame(game, {
      budget,
      signal,
      openings: await loadOpenings(),
      engine: withCache(keeper, positionCache),
      onEvent: (event) =>
        batch(() => {
          if (event.type === 'summary') store.debug[store.summary.value ? 'finalMs' : 'pass1Ms'] = since();
          show(event);
        }),
    });
    store.debug.doneMs = since();
    await saveReview(key, mode, result).catch((error: unknown) => (store.debug.storage = String(error)));
    if (!nps) await measureOnce(signal);
  } catch (error) {
    if (!signal.aborted) fail(error);
  }
}

/** FR-2.7. Runs after the first review, so nobody waits for it. A failure only means trying again next time. */
async function measureOnce(signal: AbortSignal): Promise<void> {
  try {
    const nps = median(await measureSpeed(keeper, signal));
    await chrome.storage.local.set({ [NPS_KEY]: nps });
    store.debug.measuredNps = nps;
  } catch (error) {
    if (!signal.aborted) store.debug.speedTest = String(error);
  }
}

function showGame(game: GameRecord, positions: typeof store.positions.value): void {
  store.game.value = game;
  store.positions.value = positions;
  store.scores.value = positions.map((position) => position.terminalScore ?? undefined);
  store.lines.value = positions.map(() => undefined);
  turnBoard();
}

function showSaved({ game, moves, scores, lines, book, summary }: GameReview, mode: Mode): void {
  const positions = positionsFromUci(game.movesUci, game.startFen);
  batch(() => {
    showGame(game, positions);
    store.scores.value = scores;
    store.lines.value = lines;
    store.book.value = book;
    store.moves.value = [undefined, ...moves];
    store.summary.value = summary;
    store.mode.value = mode;
    store.saved.value = true;
    store.screen.value = { kind: 'review', running: false };
  });
}

function show(event: ReviewEvent): void {
  switch (event.type) {
    case 'game':
      showGame(event.game, event.positions);
      store.book.value = event.book;
      store.screen.value = { kind: 'review', running: true };
      break;
    case 'positionResult':
      store.scores.value = store.scores.value.with(event.ply, event.score);
      store.lines.value = store.lines.value.with(event.ply, event.lines);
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

function reviewTab(ref: GameRef, tabId: number): void {
  shown = { ref, tabId };
  void review({
    key: `chess.com:${ref.id}`,
    load: async () => {
      const { game, attempts } = await resolveChessComGame(ref, { http, readUsernames: () => readUsernames(tabId) });
      store.debug.attempts = attempts;
      return game;
    },
  });
}

export function reviewPgn(text: string): void {
  shown = null;
  void review({ load: () => parsePgn(text) });
}

/** Reviews the same game again, in the chosen mode or a given one. */
export function reviewAgain(mode?: Mode): void {
  if (source) void review(source, mode);
}

export async function forgetSaved(): Promise<void> {
  await clearSaved();
  store.saved.value = false;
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
  const running = store.screen.value.kind === 'fetching' || store.isRunning.value;
  if (isNew && navigated && shown?.tabId === tabId && running) {
    job.abort();
    shown = null;
    batch(() => {
      store.clearGame();
      store.screen.value = { kind: 'idle' };
    });
  }
}

/** Puts the chosen side at the bottom, or the side shown there on the site. */
function turnBoard(): void {
  const { orientation } = settings.value;
  store.bottom.value = orientation === 'auto' ? (store.game.value?.bottom ?? 'w') : orientation;
}

/** Makes a changed setting take effect at once (FR-8). */
function followSettings(): void {
  let { mode, orientation, workers } = settings.value;
  effect(() => {
    const next = settings.value;
    untracked(() => {
      if (next.orientation !== orientation) turnBoard();
      if (next.workers !== workers) keeper.retire();
      if (next.mode !== mode && store.screen.value.kind === 'review') reviewAgain();
      ({ mode, orientation, workers } = next);
    });
  });
}

/** Reviews the game in the active tab, then watches for others. */
export async function start(): Promise<void> {
  const [{ id: windowId }, tab] = await Promise.all([chrome.windows.getCurrent(), activeTab(), loadSettings()]);
  followSettings();
  chrome.tabs.onUpdated.addListener((tabId, change, { active, windowId: changedWindow }) => {
    if (change.url && active && changedWindow === windowId) consider(change.url, tabId, true);
  });
  chrome.tabs.onActivated.addListener((info) => {
    if (info.windowId !== windowId) return;
    void chrome.tabs.get(info.tabId).then(({ url }) => consider(url, info.tabId, false), () => {});
  });
  chrome.runtime.onMessage.addListener((message, { tab: from }) => {
    const clicked = parseGameUrl(from?.url ?? '');
    if (message !== OPEN_REVIEW || !from?.id || from.windowId !== windowId || !clicked) return;
    const isShown = clicked.id === shown?.ref.id && store.screen.value.kind !== 'problem';
    if (!isShown) reviewTab(clicked, from.id);
  });
  const ref = parseGameUrl(tab?.url ?? '');
  if (ref && tab?.id) reviewTab(ref, tab.id);
}
