import type { Move } from 'chess.js';
import { Board, other, PIECE_NAME, PIECE_VALUE, squareIndex, type PieceType } from './board.ts';
import type { Side } from './types.ts';

/** Moves of a line that are still put down to its first move. */
const MAX_PLIES = 6;

export interface Haul {
  /** Material won minus material lost, for the side asked about. */
  net: number;
  won: PieceType[];
  lost: PieceType[];
  /** The side queens a pawn along the way. */
  promotes: boolean;
}

const NOTHING: Haul = { net: 0, won: [], lost: [], promotes: false };

/** Whether nothing is about to be taken after move `i` of a line, so material can be counted. */
function isCalm(line: readonly Move[], i: number): boolean {
  const next = line[i + 1];
  if (next) return !next.captured && !next.promotion;
  const last = line[i]!;
  return Board.fromFen(last.after).exchangeGain(squareIndex(last.to), other(last.color)) === 0;
}

/** What `side` wins and loses along a line, counted at its last calm moment. */
export function haulOf(line: readonly Move[], side: Side): Haul {
  const moves = line.slice(0, MAX_PLIES);
  const end = moves.findLastIndex((_move, i) => isCalm(moves, i));
  if (end < 0) return NOTHING;
  const counted = moves.slice(0, end + 1);
  const taken = (by: Side): PieceType[] => counted.flatMap((m) => (m.color === by && m.captured ? [m.captured] : []));
  return {
    net: Board.fromFen(moves[end]!.after).balance(side) - Board.fromFen(moves[0]!.before).balance(side),
    won: taken(side),
    lost: taken(other(side)),
    promotes: counted.some((m) => m.color === side && m.promotion),
  };
}

/** How many of each piece a side has, without the king. */
function countPieces(fen: string, side: Side): Map<PieceType, number> {
  const counts = new Map<PieceType, number>();
  for (const piece of Board.fromFen(fen).squares) {
    if (piece?.side === side && piece.type !== 'k') counts.set(piece.type, (counts.get(piece.type) ?? 0) + 1);
  }
  return counts;
}

/** The pieces `side` has taken since `startFen`, pawns first. A promoted pawn was not taken. */
export function takenBy(side: Side, startFen: string, fen: string): PieceType[] {
  const had = countPieces(startFen, other(side));
  const has = countPieces(fen, other(side));
  const missing = (type: PieceType): number => (had.get(type) ?? 0) - (has.get(type) ?? 0);
  const promoted = (['n', 'b', 'r', 'q'] as const).reduce((sum, type) => sum + Math.max(0, -missing(type)), 0);
  return (['p', 'n', 'b', 'r', 'q'] as const).flatMap((type) =>
    new Array<PieceType>(Math.max(0, missing(type) - (type === 'p' ? promoted : 0))).fill(type),
  );
}

const article = (type: PieceType): string => (type === 'q' ? `the ${PIECE_NAME[type]}` : `a ${PIECE_NAME[type]}`);

/** Takes equal trades out of both lists. A bishop and a knight count as equal. */
function withoutTrades(won: readonly PieceType[], lost: readonly PieceType[]): [PieceType[], PieceType[]] {
  const left = [...lost].sort((a, b) => PIECE_VALUE[b] - PIECE_VALUE[a]);
  const kept = won.filter((type) => {
    const i = left.findIndex((each) => PIECE_VALUE[each] === PIECE_VALUE[type]);
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
  return [kept.sort((a, b) => PIECE_VALUE[b] - PIECE_VALUE[a]), left];
}

/** "a knight", "two pawns", "the exchange", "the queen for a rook". */
export function describeHaul({ won, lost, promotes }: Haul): string {
  if (promotes) return 'a new queen';
  const [gained, given] = withoutTrades(won, lost);
  const [first, second] = gained;
  if (!first || gained.length > 2) return gained.every((type) => type === 'p') && first ? 'several pawns' : 'material';
  const prize = !second ? article(first) : first === second ? `two ${PIECE_NAME[first]}s` : `${article(first)} and ${article(second)}`;
  if (!given.length) return prize;
  const [price] = given;
  if (given.length > 1 || second) return 'material';
  if (first === 'r' && PIECE_VALUE[price!] === PIECE_VALUE.n) return 'the exchange';
  return `${prize} for ${article(price!)}`;
}
