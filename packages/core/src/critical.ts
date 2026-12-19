import { CLASSIFY_CONFIG } from './classify.ts';
import type { MoveReview } from './types.ts';

/** Which moves deserve the deeper search of Pass 2 (FR-3.4). */
export const CRITICAL_CONFIG = {
  /** Losses from here on are always checked. */
  minLoss: 10,
  /** How close to one of `boundaries` counts as a close call. */
  margin: 1.5,
  boundaries: [CLASSIFY_CONFIG.loss.good, CLASSIFY_CONFIG.loss.inaccuracy, CLASSIFY_CONFIG.loss.mistake],
} as const;

export function isCritical(move: MoveReview): boolean {
  if (move.deep || move.label === 'forced' || move.label === 'book') return false;
  if (move.candidate || move.label === 'miss') return true;
  if (move.uci === move.bestUci) return false;
  const { minLoss, margin, boundaries } = CRITICAL_CONFIG;
  return move.loss >= minLoss || boundaries.some((boundary) => Math.abs(move.loss - boundary) <= margin);
}

/** Critical moves, largest loss first. Special candidates come right after the serious losses. */
export function criticalMoves(moves: readonly MoveReview[]): MoveReview[] {
  const priority = (move: MoveReview): number => (move.candidate ? Math.max(move.loss, CRITICAL_CONFIG.minLoss) : move.loss);
  return moves.filter(isCritical).sort((a, b) => priority(b) - priority(a));
}
