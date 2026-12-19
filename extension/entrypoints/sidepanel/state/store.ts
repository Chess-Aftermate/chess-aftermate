import type { GameRef, ResolveProblem } from '@ogr/adapters';
import {
  explainReview,
  isCritical,
  playLine,
  REVIEW_CONFIG,
  toLineMove,
  type AnalysedPosition,
  type BookResult,
  type EngineLine,
  type Explanation,
  type GamePosition,
  type GameRecord,
  type LineMove,
  type MoveReview,
  type PgnProblem,
  type ReviewSummary,
  type Score,
  type Side,
} from '@ogr/core';
import type { Mode, ReviewProblem, ReviewProgress } from '@ogr/engine';
import { computed, signal } from '@preact/signals';
import { formatMove } from '../../../lib/format.ts';

export type Problem = ResolveProblem | ReviewProblem | PgnProblem;

export type Screen =
  | { kind: 'idle' }
  | { kind: 'fetching' }
  | { kind: 'problem'; problem: Problem }
  | { kind: 'review'; running: boolean };

export const screen = signal<Screen>({ kind: 'idle' });
/** A game open in the browser that is not the one on show. */
export const offer = signal<GameRef | null>(null);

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

export const ply = signal(0);
export const bottom = signal<Side>('w');
/** The engine's line on the board: `at` moves after the position before move `ply`. */
export const line = signal<{ ply: number; moves: readonly LineMove[]; at: number } | null>(null);

export const lastPly = computed(() => Math.max(0, positions.value.length - 1));
export const currentMove = computed(() => moves.value[ply.value]);

/** What the engine has found so far, in the form the explanations are worked out from. */
const analysed = computed(() =>
  positions.value.map(
    (position, at): AnalysedPosition => ({ position, lines: lines.value[at] ?? [], score: scores.value[at] ?? null, deep: false }),
  ),
);

/** Why a move got its label. Texts are written when somebody looks at the move, and never stored. */
export function explanationOf(target: number): Explanation | null {
  const move = moves.value[target];
  return move && book.value ? explainReview(analysed.value, move, book.value) : null;
}
export const explanation = computed(() => explanationOf(ply.value));

/** The line the engine prefers to the current move. */
export const bestLine = computed((): LineMove[] => {
  const from = positions.value[ply.value - 1];
  const [best] = lines.value[ply.value - 1] ?? [];
  return from && best ? playLine(from.fen, best.pv, REVIEW_CONFIG.linePlies).map(toLineMove) : [];
});
export const isRunning = computed(() => screen.value.kind === 'review' && screen.value.running);

/** What the board shows: the game, or the engine's line. */
export const view = computed(() => {
  const shownLine = line.value;
  if (shownLine) {
    const start = positions.value[shownLine.ply - 1]!;
    const move = shownLine.moves[shownLine.at - 1];
    const fen = move?.fen ?? start.fen;
    const after = move ? `${formatMove(start.ply + shownLine.at, move.san)} in the engine line` : '';
    return { fen, after, lastUci: move?.uci ?? null, review: undefined };
  }
  const position = positions.value[ply.value];
  if (!position) return null;
  const { fen, move } = position;
  return { fen, after: move ? formatMove(position.ply, move.san) : '', lastUci: move?.lan ?? null, review: currentMove.value };
});

/** A label that a later search may still change. */
export function isProvisional(move: MoveReview): boolean {
  return isRunning.value && (progress.value?.pass !== 2 || isCritical(move));
}

export function goTo(target: number): void {
  line.value = null;
  ply.value = Math.min(lastPly.value, Math.max(0, target));
}

/** Steps through the game, or through the engine's line while one is on show. */
export function step(by: number): void {
  const shownLine = line.value;
  if (!shownLine) return goTo(ply.value + by);
  line.value = { ...shownLine, at: Math.min(shownLine.moves.length, Math.max(0, shownLine.at + by)) };
}

/** Facts for bug reports (FR-9.2). Never holds player names or addresses. */
export const debug: Record<string, unknown> = {};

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
  line.value = null;
  ply.value = 0;
}
