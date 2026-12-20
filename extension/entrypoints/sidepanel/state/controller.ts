import { createHttpClient, mayBePlaying, parseGameUrl, ResolveError, resolveChessComGame, type GameRef } from '@ogr/adapters';
import { parsePgn, PgnError, positionsFromUci, unpackOpenings, type GameRecord, type GameReview, type OpeningData } from '@ogr/core';
import { measureSpeed, median, reviewBudget, reviewGame, ReviewError, type Mode, type ReviewEvent } from '@ogr/engine';
import { batch, effect, signal, untracked } from '@preact/signals';
import { OPEN_REVIEW, READ_USERNAMES } from '../../../lib/messages.ts';
import { clearSaved, findReview, saveReview, type SavedReview } from '../../../lib/saved.ts';
import { loadSettings, settings } from '../../../lib/settings.ts';
import { engine, keeper, readSpeed, saveSpeed } from './engine.ts';
import { watchTries } from './explore.ts';
import { judgeAnswers } from './practice.ts';
import * as store from './store.ts';

const OPENING_NAMES = 'data/openings.json';
const OPENING_POSITIONS = 'data/openings.bin';

/** A page of its own shows one saved review, named in its address. The panel beside a tab has none. */
const OWN_REVIEW = decodeURIComponent(location.hash.slice(1));

const http = createHttpClient({ fetch: fetch.bind(globalThis) });

/** Where a review comes from. `key` is `site:gameId`, when it is known before loading. */
interface Source {
  key?: string;
  load: () => Promise<GameRecord> | GameRecord;
}

/** The work in progress: fetching, reviewing, or the speed test that follows a first review. */
let job = new AbortController();
/** The chess.com game on show, and the tab it came from, if it is still known. */
const shown = signal<{ id: string; tabId: number | null } | null>(null);
/** The addresses of the pages in front, one for each window. Only those on chess.com can be read. */
const pagesInFront = signal<readonly string[]>([]);
let source: Source | null = null;

function beginJob(): AbortSignal {
  job.abort();
  job = new AbortController();
  return job.signal;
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
    // They are needed as soon as the game is here. A failure shows up where they are used.
    if (!known) loadOpenings().catch(() => {});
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
      engine,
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
    await saveSpeed(nps);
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
  shown.value = { id: ref.id, tabId };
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
  shown.value = null;
  void review({ load: () => parsePgn(text) });
}

/** Opens a review made before, without asking the site again. */
export function openSaved({ mode, review: { game } }: SavedReview): void {
  shown.value = game.site === 'chess.com' ? { id: game.gameId, tabId: null } : null;
  void review({ key: `${game.site}:${game.gameId}`, load: () => game }, mode);
}

/** Shows the review in a tab of its own, where there is more room. Null in such a tab. */
export const openInTab = OWN_REVIEW
  ? null
  : (): void => {
      const { site, gameId } = store.game.value!;
      void chrome.tabs.create({ url: chrome.runtime.getURL(`sidepanel.html#${encodeURIComponent(`${site}:${gameId}`)}`) });
    };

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
  const isNew = ref !== null && ref.id !== shown.value?.id;
  store.offer.value = isNew ? ref : null;
  const running = store.screen.value.kind === 'fetching' || store.isRunning.value;
  if (isNew && navigated && shown.value?.tabId === tabId && running) {
    job.abort();
    shown.value = null;
    batch(() => {
      store.clearGame();
      store.screen.value = { kind: 'start' };
    });
  }
}

/**
 * FR-1.6: no moves are tried while somebody may be playing. That is any play or game page in front, in any window,
 * except the game on show once the site has said that it is over.
 */
function watchPlay(): void {
  const look = (): void =>
    void chrome.tabs.query({ active: true }).then((tabs) => (pagesInFront.value = tabs.map(({ url }) => url ?? '')), () => {});
  effect(() => {
    const isOver = store.screen.value.kind === 'review' ? shown.value?.id : undefined;
    store.mayBePlaying.value = pagesInFront.value.some((url) => mayBePlaying(url) && (!isOver || parseGameUrl(url)?.id !== isOver));
  });
  chrome.tabs.onUpdated.addListener((_id, { url }) => url && look());
  chrome.tabs.onActivated.addListener(look);
  chrome.tabs.onRemoved.addListener(look);
  look();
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

/** Shows the review that this page was opened for, or reviews the game in the active tab and then watches for others. */
export async function start(): Promise<void> {
  const [{ id: windowId }, tab] = await Promise.all([chrome.windows.getCurrent(), activeTab(), loadSettings()]);
  followSettings();
  watchPlay();
  watchTries();
  judgeAnswers();
  if (OWN_REVIEW) {
    const saved = await findSaved(OWN_REVIEW, 'fast');
    if (saved) openSaved(saved);
    return;
  }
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
    const isShown = clicked.id === shown.value?.id && store.screen.value.kind !== 'problem';
    if (!isShown) reviewTab(clicked, from.id);
  });
  const ref = parseGameUrl(tab?.url ?? '');
  if (ref && tab?.id) reviewTab(ref, tab.id);
}
