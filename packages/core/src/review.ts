import { gameAccuracy, moveAccuracy } from './accuracy.ts';
import { classifyMove } from './classify.ts';
import { sanLine, type GamePosition } from './positions.ts';
import { MOVE_LABELS, type EngineLine, type MoveLabel, type MoveReview, type ReviewSummary, type Score, type Side } from './types.ts';
import { winPercent } from './winprob.ts';

export const REVIEW_CONFIG = {
  /** Length of the engine line kept with each move. */
  linePlies: 8,
  /** Moves of the line quoted in the text. */
  quotedPlies: 3,
  maxKeyMoments: 5,
  /** Smaller losses are never a key moment. */
  minKeyMomentLoss: 5,
} as const;

/** FR-5.2's generic fallback. The motif explanations arrive in Phase 2. */
function explain(label: MoveLabel, bestLine: readonly string[]): string | null {
  if (label === 'best' || label === 'forced' || !bestLine.length) return null;
  return `Better was ${bestLine[0]}. The engine line: ${bestLine.slice(0, REVIEW_CONFIG.quotedPlies).join(' ')}.`;
}

export interface MoveInput {
  before: GamePosition;
  after: GamePosition;
  uci: string;
  /** Engine lines for `before`, best first. */
  lines: readonly EngineLine[];
  /** Score of `after`. */
  scoreAfter: Score;
}

export function reviewMove({ before, after, uci, lines, scoreAfter }: MoveInput): MoveReview {
  const judged = classifyMove({ mover: before.turn, legalMoves: before.legalMoves, played: uci, before: lines, after: scoreAfter });
  const pv = lines[0]!.pv;
  const bestLine = sanLine(before.fen, pv, REVIEW_CONFIG.linePlies);
  return {
    ply: after.ply,
    side: before.turn,
    san: after.san!,
    uci,
    bestUci: pv[0]!,
    bestSan: bestLine[0] ?? pv[0]!,
    bestLine,
    winBefore: judged.bestWin,
    winAfter: judged.playedWin,
    loss: judged.loss,
    accuracy: moveAccuracy(judged.loss),
    label: judged.label,
    explanation: explain(judged.label, bestLine),
  };
}

export function summarise(moves: readonly MoveReview[], scores: readonly Score[]): ReviewSummary {
  const noCounts = (): Record<MoveLabel, number> =>
    Object.fromEntries(MOVE_LABELS.map((label) => [label, 0])) as Record<MoveLabel, number>;
  const counts: Record<Side, Record<MoveLabel, number>> = { w: noCounts(), b: noCounts() };
  for (const move of moves) counts[move.side][move.label]++;
  return {
    accuracy: gameAccuracy(
      scores.map(winPercent),
      moves.map(({ side, accuracy, label }) => ({ side, accuracy, counts: label !== 'forced' })),
    ),
    counts,
    keyMoments: moves
      .filter((move) => move.label !== 'forced' && move.loss > REVIEW_CONFIG.minKeyMomentLoss)
      .sort((a, b) => b.loss - a.loss)
      .slice(0, REVIEW_CONFIG.maxKeyMoments)
      .map((move) => move.ply),
  };
}
