import type { Move } from 'chess.js';
import { gameAccuracy, moveAccuracy } from './accuracy.ts';
import { classifyMove, measureMove } from './classify.ts';
import { explainMove } from './explain.ts';
import type { BookResult } from './openings.ts';
import { playLine, type GamePosition } from './positions.ts';
import { findSacrifice, isRecapture, type Offer } from './sacrifice.ts';
import { MOVE_LABELS, type EngineLine, type LineMove, type MoveLabel, type MoveReview, type ReviewSummary, type Score, type Side } from './types.ts';
import { winFor, winPercent } from './winprob.ts';

export const REVIEW_CONFIG = {
  /** Length of the engine line kept with each move (FR-5.3). */
  linePlies: 8,
  maxKeyMoments: 5,
  /** Smaller losses are never a key moment. */
  minKeyMomentLoss: 5,
  bookAccuracy: 100,
} as const;

/** A position with whatever the engine has found so far. */
export interface AnalysedPosition {
  position: GamePosition;
  /** Best first. Empty until searched, and always empty for a finished position. */
  lines: readonly EngineLine[];
  score: Score | null;
  deep: boolean;
}

const playedLines = new WeakMap<readonly EngineLine[], Move[]>();

/** The engine's main line from a position. Two moves ask for each one, and again whenever a label changes. */
function mainLine({ position, lines }: AnalysedPosition): Move[] {
  let line = playedLines.get(lines);
  if (!line) {
    line = playLine(position.fen, lines[0]?.pv ?? [], REVIEW_CONFIG.linePlies);
    playedLines.set(lines, line);
  }
  return line;
}

export const toLineMove = (move: Move): LineMove => ({ san: move.san, uci: move.lan, fen: move.after });

/** Judges and explains the move that led to `ply`, or returns null while a score is missing. */
export function reviewMove(game: readonly AnalysedPosition[], ply: number, bookPlies: number): MoveReview | null {
  const before = game[ply - 1];
  const after = game[ply];
  const move = after?.position.move;
  if (!before?.lines.length || !after?.score || !move) return null;

  const mover = move.color;
  const uci = move.lan;
  const reply = after.lines[0]?.pv ?? [];
  let sacrifice: Offer | null | undefined;
  const deep = before.deep && after.deep;
  const judged = classifyMove({
    mover,
    legalMoves: before.position.legalMoves,
    played: uci,
    before: before.lines,
    after: after.score,
    isBook: ply <= bookPlies,
    deep,
    previous: previousMove(game, ply),
    isRecapture: isRecapture(before.position.move, move),
    isSacrifice: () => (sacrifice ??= findSacrifice(before.position.fen, uci, reply)) !== null,
  });
  const { bestWin, playedWin, loss, label, candidate } = judged;
  const best = mainLine(before);
  const explanation = explainMove({
    label,
    move,
    best,
    reply: mainLine(after),
    scoreBefore: before.lines[0]!.score,
    scoreAfter: after.score,
    loss,
    playedWin,
    sacrifice: sacrifice ?? null,
  });
  return {
    ply,
    side: mover,
    san: move.san,
    uci,
    bestUci: before.lines[0]!.pv[0]!,
    bestSan: best[0]?.san ?? before.lines[0]!.pv[0]!,
    bestLine: best.map(toLineMove),
    winBefore: bestWin,
    winAfter: playedWin,
    loss,
    drift: bestWin - winFor(mover, after.score),
    accuracy: label === 'book' ? REVIEW_CONFIG.bookAccuracy : moveAccuracy(loss),
    label,
    candidate,
    deep,
    explanation,
  };
}

/** What the opponent's last move gave away, for the Miss rule. */
function previousMove(game: readonly AnalysedPosition[], ply: number): { loss: number; winBefore: number } | null {
  const before = game[ply - 2];
  const after = game[ply - 1];
  const move = after?.position.move;
  if (!before?.lines.length || !after?.score || !move) return null;
  const { loss, bestWin } = measureMove({ mover: move.color, played: move.lan, before: before.lines, after: after.score });
  return { loss, winBefore: 100 - bestWin };
}

const UNCOUNTED: readonly MoveLabel[] = ['forced', 'book'];

export function summarise(
  moves: readonly MoveReview[],
  scores: readonly Score[],
  { opening, leftBook }: Pick<BookResult, 'opening' | 'leftBook'>,
): ReviewSummary {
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
      .filter((move) => !UNCOUNTED.includes(move.label) && move.loss > REVIEW_CONFIG.minKeyMomentLoss)
      .sort((a, b) => b.loss - a.loss)
      .slice(0, REVIEW_CONFIG.maxKeyMoments)
      .map((move) => move.ply),
    opening,
    leftBook,
  };
}
