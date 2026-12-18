import type { Score, Side } from './types.ts';

/** The curve lichess publishes (PRD section 5). */
const CP_FACTOR = -0.00368208;

/** White's winning chances, 0 to 100. */
export function winPercent(score: Score): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(CP_FACTOR * score.cp)) - 1);
}

export function winFor(side: Side, score: Score): number {
  return side === 'w' ? winPercent(score) : 100 - winPercent(score);
}
