import type { GameRef, ResolveProblem } from '@aftermate/adapters';
import {
  explainReview,
  findLesson,
  formatMove,
  isCritical,
  NO_BOOK,
  positionsFromUci,
  REVIEW_CONFIG,
  reviewMove,
  timeSpent as timeSpentIn,
  type AnalysedPosition,
  type BookResult,
  type EngineLine,
  type Explanation,
  type GamePosition,
  type GameRecord,
  type GameReview,
  type Lesson,
  type MoveLabel,
  type MoveReview,
  type PgnProblem,
  type ReviewSummary,
  type Score,
  type Side,
} from '@aftermate/core';
import { EXPLORE, type Mode, type ReviewProblem, type ReviewProgress, type SearchResult } from '@aftermate/engine';
import { batch, computed, signal } from '@preact/signals';
import { settings } from '../../../lib/settings.ts';

export type Problem = ResolveProblem | ReviewProblem | PgnProblem;

export type Screen =
  | { kind: 'start' }
  | { kind: 'fetching' }
  | { kind: 'problem'; problem: Problem }
  | { kind: 'review'; running: boolean };

export const screen = signal<Screen>({ kind: 'start' });
export type Tab = 'report' | 'moves';
/** What a narrow panel shows. In a wide one the board stays, and this chooses what is beside it. */
export const tab = signal<Tab>('report');
/** A game open in the browser that is not the one on show. */
export const offer = signal<GameRef | null>(null);
/** Somebody may be playing in the tab beside the panel. Trying moves is off until they are done (FR-1.6). */
export const mayBePlaying = signal(false);

export const game = signal<GameRecord | null>(null);
export const positions = signal<readonly GamePosition[]>([]);
/** By ply. Missing until the engine has reached that position. */
export const scores = signal<readonly (Score | undefined)[]>([]);
/** By ply: the engine's lines from that position, best first. */
export const lines = signal<readonly (readonly EngineLine[] | undefined)[]>([]);
/** How the game followed the opening book. Known as soon as the game is. */
export const book = signal<BookResult | null>(null);
/** By ply, so entry 0 is always empty. */
export const moves = signal<readonly (MoveReview | undefined)[]>([]);
/** Filled in after Pass 1, and final once the review stops running. */
export const summary = signal<ReviewSummary | null>(null);
export const progress = signal<ReviewProgress | null>(null);
/** How thorough the review on show is, and whether it came from storage. */
export const mode = signal<Mode>('standard');
export const saved = signal(false);

export const bottom = signal<Side>('w');
/** The ply on show, counted on through a branch. */
export const ply = signal(0);

/** Moves away from the game: a line of the engine's, or moves tried by hand. */
export interface Branch {
  kind: 'engine' | 'own';
  /** The ply where it leaves the game. */
  start: number;
  /** The ply that was on show before, and will be again. */
  home: number;
  positions: readonly GamePosition[];
}
export const branch = signal<Branch | null>(null);
/** The engine's line is playing by itself. */
export const isPlaying = signal(false);
/** What the engine found for positions outside the game, by FEN. */
export const tried = signal<ReadonlyMap<string, SearchResult>>(new Map());

/** The engine could not be started for a move tried by hand. The next move tries again. */
export const searchFailed = signal(false);

/** A mistake being played again (FR-6.6). */
export interface Practice {
  /** The ply of the mistake. */
  ply: number;
  misses: number;
  state: 'asking' | 'checking' | 'wrong' | 'solved' | 'shown' | 'finished';
  hint: boolean;
}
export const practice = signal<Practice | null>(null);

export const lastPly = computed(() => Math.max(0, positions.value.length - 1));
export const isRunning = computed(() => screen.value.kind === 'review' && screen.value.running);

/** Every position that can be stepped through now. */
export const track = computed((): readonly GamePosition[] => {
  const away = branch.value;
  return away ? [...positions.value.slice(0, away.start + 1), ...away.positions] : positions.value;
});
export const end = computed(() => Math.max(0, track.value.length - 1));
export const shown = computed(() => track.value[ply.value] ?? null);
export const isAway = computed(() => branch.value !== null && ply.value > branch.value.start);

/** What the engine knows about the positions of the game, in the form the review's rules work with. */
const reviewed = computed(() =>
  positions.value.map((position, at): AnalysedPosition => ({ position, lines: lines.value[at] ?? [], score: scores.value[at] ?? null, deep: true })),
);
/** The same for the positions on show, with the moves away from the game. */
export const analysed = computed((): readonly AnalysedPosition[] => {
  const away = branch.value;
  if (!away) return reviewed.value;
  const beyond = away.positions.map((position): AnalysedPosition => {
    const found = tried.value.get(position.fen);
    const score = position.terminalScore ?? found?.lines[0]?.score ?? null;
    return { position, lines: found?.lines ?? [], score, deep: position.terminalScore !== null || (found?.request.nodes ?? 0) >= EXPLORE.sureNodes };
  });
  return [...reviewed.value.slice(0, away.start + 1), ...beyond];
});

/** The move that led to the position on show, once it has been judged. Moves tried by hand are judged by the same rules. */
export const currentMove = computed((): MoveReview | null => {
  if (!isAway.value) return moves.value[ply.value] ?? null;
  return branch.value?.kind === 'own' ? reviewMove(analysed.value, ply.value, NO_BOOK.bookPlies) : null;
});

type Lines = readonly EngineLine[] | undefined;
const explained = new WeakMap<MoveReview, { book: BookResult; before: Lines; after: Lines; explanation: Explanation | null }>();

/**
 * Why a move of the game got its label. Texts are written when somebody looks at the move, and never stored.
 * They are kept for as long as nothing changes around the move: the report asks for several of them with every result.
 */
export function explanationOf(target: number): Explanation | null {
  const move = moves.value[target];
  if (!move || !book.value) return null;
  const [before, after] = [lines.value[target - 1], lines.value[target]];
  const known = explained.get(move);
  if (known && known.book === book.value && known.before === before && known.after === after) return known.explanation;
  const explanation = explainReview(reviewed.value, move, book.value);
  explained.set(move, { book: book.value, before, after, explanation });
  return explanation;
}
/** What the player at the bottom can learn from the game. Only once the review is final. */
export const lesson = computed((): Lesson | null => {
  if (isRunning.value || !summary.value || !game.value) return null;
  return findLesson({ game: game.value, moves: moves.value.slice(1) as MoveReview[], side: bottom.value, book: book.value, explain: explanationOf });
});
export const explanation = computed((): Explanation | null => {
  if (!isAway.value) return explanationOf(ply.value);
  return currentMove.value && explainReview(analysed.value, currentMove.value, NO_BOOK);
});

/** The value of the position on show. An engine line keeps the value it was given. */
export const score = computed((): Score | null => {
  const away = branch.value;
  if (away?.kind === 'engine' && isAway.value) return lines.value[away.start]?.[0]?.score ?? null;
  return analysed.value[ply.value]?.score ?? null;
});

/** Labels that stand out: they get a colour on the board, a mark in the graph and a stop on the way through the game. */
export const NOTABLE: readonly MoveLabel[] = ['brilliant', 'great', 'mistake', 'miss', 'blunder'];
export const WEAK: readonly MoveLabel[] = ['inaccuracy', 'mistake', 'miss', 'blunder'];
/** Reasons that are about the opponent's answer. */
const ABOUT_REPLY = /^(?:allows-|hangs-piece|loses-material)/;

export interface Arrow {
  kind: 'better' | 'reply';
  from: string;
  to: string;
}

const arrow = (kind: Arrow['kind'], uci: string): Arrow => ({ kind, from: uci.slice(0, 2), to: uci.slice(2, 4) });

function arrowsFor(move: MoveReview | null): Arrow[] {
  const trial = practice.value;
  if (!settings.value.bestArrow) return [];
  if (trial) {
    const best = moves.value[trial.ply]?.bestUci;
    return trial.state === 'shown' && best ? [arrow('better', best)] : [];
  }
  if (!move || move.bestUci === move.uci || move.label === 'book' || move.label === 'forced') return [];
  const reply = analysed.value[ply.value]?.lines[0]?.pv[0];
  const isAboutReply = reply && WEAK.includes(move.label) && ABOUT_REPLY.test(explanation.value?.motif ?? '');
  return [arrow('better', move.bestUci), ...(isAboutReply ? [arrow('reply', reply)] : [])];
}

/** What the board shows. */
export const view = computed(() => {
  const position = shown.value;
  if (!position) return null;
  const move = currentMove.value;
  // While a mistake is being replayed, only the answer gets a label, and only once it has been judged.
  const isAsking = practice.value && (!isAway.value || practice.value.state === 'checking');
  const label = isAsking ? null : (move?.label ?? null);
  // A hint shows which piece to move, not where to.
  const mark = practice.value?.hint && practice.value.state === 'asking' ? (moves.value[practice.value.ply]?.bestUci.slice(0, 2) ?? null) : null;
  const san = position.move && formatMove(position.ply, position.move.san);
  const line = isAway.value && branch.value?.kind === 'engine' ? ' in the engine line' : '';
  return { fen: position.fen, last: position.move?.lan ?? null, label, mark, arrows: arrowsFor(move), after: san ? san + line : '' };
});

/** A label that a later search may still change. */
export function isProvisional(move: MoveReview): boolean {
  return isRunning.value && (progress.value?.pass !== 2 || isCritical(move));
}

/** Shows a position of the game. */
export function goTo(target: number): void {
  batch(() => {
    practice.value = null;
    branch.value = null;
    ply.value = Math.min(lastPly.value, Math.max(0, target));
    tab.value = 'moves';
  });
}

/** Steps through the game, or through the moves away from it while they are on show. A step by hand stops a line from playing. */
export function step(by: number, isByHand = true): void {
  const target = ply.value + by;
  if (isByHand) isPlaying.value = false;
  if (!branch.value || target < branch.value.start) return goTo(target);
  batch(() => {
    ply.value = Math.min(end.value, target);
    tab.value = 'moves';
  });
}

/** Some moves of the game to go through one by one: all with the same label, or those behind the lesson (FR-6.5, FR-6.11). */
export type Tour = { label: MoveLabel; /** Null for both. */ side: Side | null } | { plies: readonly number[] };
/** Takes the place of the list of moves while it is on. */
export const tour = signal<Tour | null>(null);

/** The moves to stop at on the way through the game: those of the tour, or else all that stand out. */
export const stops = computed((): readonly number[] => {
  const on = tour.value;
  if (on && 'plies' in on) return on.plies;
  const isStop = ({ label, side }: MoveReview): boolean => (on ? label === on.label && (!on.side || side === on.side) : NOTABLE.includes(label));
  return moves.value.flatMap((move) => (move && isStop(move) ? [move.ply] : []));
});

/** Starts going through some moves, at the first or at one of them. */
export function startTour(next: Tour, at?: number): void {
  batch(() => {
    tour.value = next;
    const target = at ?? stops.value[0];
    if (target !== undefined) goTo(target);
  });
}

/** Back to the overview. Whatever was being gone through has been left. */
export function showReport(): void {
  batch(() => {
    tour.value = null;
    tab.value = 'report';
  });
}

/** Goes to the next stop, in either direction. */
export function nextMoment(direction: 1 | -1): void {
  const from = branch.value?.home ?? ply.value;
  const target = direction > 0 ? stops.value.find((each) => each > from) : stops.value.findLast((each) => each < from);
  if (target !== undefined) goTo(target);
}

/** Positions after each of some moves, numbered on from the one on show at `start`. */
function follow(start: GamePosition, uci: readonly string[]): GamePosition[] {
  return positionsFromUci(uci, start.fen)
    .slice(1)
    .map((position) => ({ ...position, ply: start.ply + position.ply }));
}

/** Puts an engine line on the board: the better move and what follows, or the best answer to the move that was played. */
export function showLine(which: 'better' | 'reply'): void {
  if (isAway.value || !shown.value) return;
  const home = ply.value;
  const start = which === 'better' ? home - 1 : home;
  const [best] = lines.value[start] ?? [];
  if (!best) return;
  batch(() => {
    branch.value = { kind: 'engine', start, home, positions: follow(positions.value[start]!, best.pv.slice(0, REVIEW_CONFIG.linePlies)) };
    ply.value = start + 1;
    isPlaying.value = true;
  });
}

/** Plays a move on the board. The move of the game goes on with the game; any other leaves it. */
export function tryMove(uci: string): void {
  if (track.value[ply.value + 1]?.move?.lan === uci) step(1);
  else leaveWith(uci);
}

/** Leaves the game, or the line on show, with a move of one's own. */
export function leaveWith(uci: string): void {
  const from = shown.value;
  if (!from) return;
  const away = branch.value;
  const start = away?.start ?? ply.value;
  batch(() => {
    branch.value = {
      kind: 'own',
      start,
      home: away?.home ?? ply.value,
      positions: [...(away?.positions.slice(0, ply.value - start) ?? []), ...follow(from, [uci])],
    };
    ply.value += 1;
    tab.value = 'moves';
  });
}

/** Back to the position of the game that was on show before. */
export function leaveBranch(): void {
  if (branch.value) goTo(branch.value.home);
}

/** Seconds a side had left at the ply on show, or null without clocks. */
export function clockOf(side: Side): number | null {
  const { clocks, timeControl } = game.value ?? {};
  if (!clocks) return null;
  const until = Math.min(ply.value, branch.value?.start ?? Infinity);
  const last = positions.value.findLast((position) => position.ply <= until && position.move?.color === side);
  return last ? (clocks[last.ply - 1] ?? null) : Number(/^\d+/.exec(timeControl ?? '')?.[0] ?? NaN) || null;
}

/** Seconds a move of the game took, or null when it cannot be known. */
export const timeSpent = (target: number): number | null => (game.value ? timeSpentIn(game.value, target) : null);

/** Facts for bug reports (FR-9.2). Never holds player names or addresses. */
export const debug: Record<string, unknown> = {};

/** Puts the chosen side at the bottom, or the side shown there on the site. */
export function turnBoard(): void {
  const { orientation } = settings.value;
  bottom.value = orientation === 'auto' ? (game.value?.bottom ?? 'w') : orientation;
}

/** Puts a game on show that the engine has yet to look at. */
export function showGame(next: GameRecord, its: readonly GamePosition[]): void {
  batch(() => {
    game.value = next;
    positions.value = its;
    scores.value = its.map((position) => position.terminalScore ?? undefined);
    lines.value = its.map(() => undefined);
    turnBoard();
  });
}

/** Puts a finished review on show. */
export function showReview(review: GameReview, its: Mode): void {
  batch(() => {
    showGame(review.game, positionsFromUci(review.game.movesUci, review.game.startFen));
    scores.value = review.scores;
    lines.value = review.lines;
    book.value = review.book;
    moves.value = [undefined, ...review.moves];
    summary.value = review.summary;
    mode.value = its;
    screen.value = { kind: 'review', running: false };
  });
}

/** The review on show as it would be saved. Only for one that has finished. */
export const currentReview = (): GameReview => ({
  game: game.value!,
  moves: moves.value.slice(1) as MoveReview[],
  scores: scores.value as Score[],
  lines: lines.value.map((each) => (each ?? []) as EngineLine[]),
  book: book.value!,
  summary: summary.value!,
});

export function clearGame(): void {
  game.value = null;
  positions.value = [];
  scores.value = [];
  lines.value = [];
  book.value = null;
  moves.value = [];
  summary.value = null;
  progress.value = null;
  saved.value = false;
  branch.value = null;
  practice.value = null;
  tried.value = new Map();
  ply.value = 0;
  showReport();
}
