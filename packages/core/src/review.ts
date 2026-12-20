import type { Move } from 'chess.js';
import { gameAccuracy, moveAccuracy } from './accuracy.ts';
import { Board, squareIndex } from './board.ts';
import { classifyMove, measureMove } from './classify.ts';
import { explainMove } from './explain.ts';
import type { BookResult, Opening } from './openings.ts';
import { PHASES, type Phase } from './phases.ts';
import { playLine, type GamePosition } from './positions.ts';
import { findSacrifice, isRecapture, type Offer } from './sacrifice.ts';
import {
  MOVE_LABELS,
  type EngineLine,
  type Explanation,
  type MoveLabel,
  type MoveReview,
  type ReviewSummary,
  type Score,
  type Side,
} from './types.ts';
import { winFor, winPercent } from './winprob.ts';

export const REVIEW_CONFIG = {
  /** Length of the engine lines kept with each position (FR-5.3). */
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
export function mainLine({ position, lines }: Pick<AnalysedPosition, 'position' | 'lines'>): Move[] {
  let line = playedLines.get(lines);
  if (!line) {
    line = playLine(position.fen, lines[0]?.pv ?? [], REVIEW_CONFIG.linePlies);
    playedLines.set(lines, line);
  }
  return line;
}

/** Keeps a main line that has been played already, so that nobody plays it again. */
export const rememberLine = (lines: readonly EngineLine[], played: Move[]): void => void playedLines.set(lines, played);

const offers = new WeakMap<readonly EngineLine[], { from: string; uci: string; offer: Offer | null }>();

/** What the move that led to a position gave up. The search is long, and only a new line after the move can change the result. */
function offerOf(before: AnalysedPosition, after: AnalysedPosition, uci: string): Offer | null {
  const from = before.position.fen;
  const known = offers.get(after.lines);
  if (known?.from === from && known.uci === uci) return known.offer;
  const offer = findSacrifice(from, uci, after.lines[0]?.pv ?? []);
  offers.set(after.lines, { from, uci, offer });
  return offer;
}

/** The engine's lines, as short as the review keeps them. */
export const trimLines = (lines: readonly EngineLine[]): EngineLine[] =>
  lines.map((line) => ({ ...line, pv: line.pv.slice(0, REVIEW_CONFIG.linePlies) }));

/** The part of the opening book a game followed. */
export type KnownMoves = Pick<BookResult, 'bookPlies' | 'openings'>;
export const NO_BOOK: KnownMoves = { bookPlies: 0, openings: [] };

/** Judges the move that led to `ply`, or returns null while a score is missing. */
export function reviewMove(game: readonly AnalysedPosition[], ply: number, bookPlies: number): MoveReview | null {
  const before = game[ply - 1];
  const after = game[ply];
  const move = after?.position.move;
  if (!before?.lines.length || !after?.score || !move) return null;

  const mover = move.color;
  const uci = move.lan;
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
    isSacrifice: () => offerOf(before, after, uci) !== null,
    captureGain: () => (move.captured ? Board.fromFen(move.before).exchangeGain(squareIndex(move.to), mover) : 0),
  });
  const { bestWin, playedWin, loss, label, candidate } = judged;
  return {
    ply,
    side: mover,
    san: move.san,
    uci,
    bestUci: before.lines[0]!.pv[0]!,
    bestSan: mainLine(before)[0]?.san ?? before.lines[0]!.pv[0]!,
    winBefore: bestWin,
    winAfter: playedWin,
    loss,
    drift: bestWin - winFor(mover, after.score),
    accuracy: label === 'book' ? REVIEW_CONFIG.bookAccuracy : moveAccuracy(loss),
    label,
    candidate,
    deep,
  };
}

/**
 * Says why a move got its label (FR-5). Worked out when somebody looks at the move, from what the review holds:
 * no text is ever stored.
 */
export function explainReview(game: readonly AnalysedPosition[], { ply, label, winBefore, winAfter }: MoveReview, book: KnownMoves): Explanation | null {
  const before = game[ply - 1];
  const after = game[ply];
  const move = after?.position.move;
  if (!before?.lines.length || !after?.score || !move) return null;
  const openingAt = (at: number): Opening | null => book.openings[at] ?? null;
  return explainMove({
    label,
    move,
    previous: before.position.move,
    best: mainLine(before),
    reply: mainLine(after),
    scoreBefore: before.lines[0]!.score,
    scoreAfter: after.score,
    bestWin: winBefore,
    playedWin: winAfter,
    alternative: () => alternativeTo(move.lan, before),
    sacrifice: label === 'brilliant' ? offerOf(before, after, move.lan) : null,
    opening: openingAt(ply),
    previousOpening: openingAt(ply - 1),
  });
}

/** The engine's best move other than `uci`, and the mover's winning chances with it. */
function alternativeTo(uci: string, { position, lines }: AnalysedPosition): { san: string; win: number } | null {
  const line = lines.find(({ pv }) => pv[0] !== uci);
  const [first] = line ? playLine(position.fen, line.pv, 1) : [];
  return line && first ? { san: first.san, win: winFor(position.turn, line.score) } : null;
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

/** @param phases the phase of every move, by ply */
export function summarise(moves: readonly MoveReview[], scores: readonly Score[], phases: readonly Phase[]): ReviewSummary {
  const noCounts = (): Record<MoveLabel, number> =>
    Object.fromEntries(MOVE_LABELS.map((label) => [label, 0])) as Record<MoveLabel, number>;
  const counts: Record<Side, Record<MoveLabel, number>> = { w: noCounts(), b: noCounts() };
  for (const move of moves) counts[move.side][move.label]++;
  const wins = scores.map(winPercent);
  const accuracyIn = (phase?: Phase): Record<Side, number | null> =>
    gameAccuracy(
      wins,
      moves.map(({ ply, side, accuracy, label }) => ({ side, accuracy, counts: label !== 'forced' && (!phase || phases[ply] === phase) })),
    );
  return {
    accuracy: accuracyIn(),
    phases: Object.fromEntries(PHASES.map((phase) => [phase, accuracyIn(phase)])) as ReviewSummary['phases'],
    counts,
    keyMoments: moves
      .filter((move) => !UNCOUNTED.includes(move.label) && move.loss > REVIEW_CONFIG.minKeyMomentLoss)
      .sort((a, b) => b.loss - a.loss)
      .slice(0, REVIEW_CONFIG.maxKeyMoments)
      .map((move) => move.ply),
  };
}
