import type { MoveReview } from './types.ts';

/** Which moves deserve the deeper search of Pass 2 (FR-3.4). */
export const CRITICAL_CONFIG = {
  /** Losses from here on are checked. Below it a move is at least Excellent. */
  minLoss: 2,
  /** Checked as well, even for the engine's first choice: the searches before and after the move disagree by this much. */
  minDrift: 3,
  /** Where a possible Brilliant or Great stands in the queue, as if it had lost this much. */
  candidatePriority: 10,
} as const;

export function isCritical(move: MoveReview): boolean {
  if (move.deep || move.label === 'forced' || move.label === 'book') return false;
  if (move.candidate || move.label === 'miss') return true;
  return move.loss >= CRITICAL_CONFIG.minLoss || move.drift >= CRITICAL_CONFIG.minDrift;
}

/** Critical moves, largest loss first. Special candidates come right after the serious losses. */
export function criticalMoves(moves: readonly MoveReview[]): MoveReview[] {
  const priority = ({ loss, drift, candidate }: MoveReview): number =>
    Math.max(loss, drift, candidate ? CRITICAL_CONFIG.candidatePriority : 0);
  return moves.filter(isCritical).sort((a, b) => priority(b) - priority(a));
}
