import type { EngineLine, MoveLabel, Score, Side } from './types.ts';
import { winFor } from './winprob.ts';

/** Largest loss, in win-percentage points, for each label. Tuned against the reference set in Phase 2. */
export const CLASSIFY_CONFIG = {
  best: 0.05,
  excellent: 2,
  good: 5,
  inaccuracy: 10,
  mistake: 20,
} as const;

export interface MoveContext {
  mover: Side;
  /** Legal moves in the position before the move. */
  legalMoves: number;
  played: string;
  /** Engine lines for the position before the move, best first. */
  before: readonly EngineLine[];
  /** Score of the position after the move. */
  after: Score;
}

export interface Judgement {
  label: MoveLabel;
  bestWin: number;
  playedWin: number;
  loss: number;
}

export function classifyMove(ctx: MoveContext, cfg: Record<keyof typeof CLASSIFY_CONFIG, number> = CLASSIFY_CONFIG): Judgement {
  const { mover, legalMoves, played, before, after } = ctx;
  const best = before[0];
  if (!best) throw new Error('No engine line for the position before the move');
  const bestWin = winFor(mover, best.score);
  // A score from the same search is the fairest comparison; otherwise use the position after the move.
  const searched = before.find((line) => line.pv[0] === played);
  const playedWin = winFor(mover, searched?.score ?? after);
  const loss = Math.max(0, bestWin - playedWin);
  return { label: label(), bestWin, playedWin, loss };

  function label(): MoveLabel {
    if (legalMoves === 1) return 'forced';
    if (searched === best || loss < cfg.best) return 'best';
    if (loss <= cfg.excellent) return 'excellent';
    if (loss <= cfg.good) return 'good';
    if (loss <= cfg.inaccuracy) return 'inaccuracy';
    if (loss <= cfg.mistake) return 'mistake';
    return 'blunder';
  }
}
