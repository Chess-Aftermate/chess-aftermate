import type { GameRef, ResolveProblem } from '@ogr/adapters';
import type { GamePosition, GameRecord, MoveReview, PgnProblem, ReviewSummary, Score, Side } from '@ogr/core';
import type { ReviewProblem } from '@ogr/engine';
import { computed, signal } from '@preact/signals';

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
/** By ply, so entry 0 is always empty. */
export const moves = signal<readonly (MoveReview | undefined)[]>([]);
export const summary = signal<ReviewSummary | null>(null);
export const progress = signal<{ done: number; total: number; etaMs: number } | null>(null);

export const ply = signal(0);
export const bottom = signal<Side>('w');

export const lastPly = computed(() => Math.max(0, positions.value.length - 1));
export const currentMove = computed(() => moves.value[ply.value]);

export function goTo(target: number): void {
  ply.value = Math.min(lastPly.value, Math.max(0, target));
}

/** Facts for bug reports (FR-9.2). Never holds player names or addresses. */
export const debug: Record<string, unknown> = {};

export function clearGame(): void {
  game.value = null;
  positions.value = [];
  scores.value = [];
  moves.value = [];
  summary.value = null;
  progress.value = null;
  ply.value = 0;
}
