import { Chess, type Move } from 'chess.js';
import { Board, other, PIECE_VALUE, squareIndex, squareName, type PieceType } from './board.ts';
import { playLine } from './positions.ts';
import type { Side } from './types.ts';

const SACRIFICE = {
  /** Only a piece worth this much counts as offered. */
  minPiece: 3,
  /** Material given up, net of what the move itself took. */
  minCost: 2,
  linePlies: 6,
} as const;

export interface Offer {
  piece: PieceType;
  /** Where the piece stands after the move. */
  square: string;
  cost: number;
}

/** The mover's most expensive piece that the opponent can win outright in `fen`, where the opponent is to move. */
export function hangingPiece(fen: string, mover: Side, minPiece = 1): Offer | null {
  const board = Board.fromFen(fen);
  let worst: Offer | null = null;
  for (const square of board.pieces(mover)) {
    const piece = board.at(square)!.type;
    if (PIECE_VALUE[piece] < minPiece) continue;
    const cost = board.exchangeGain(square, other(mover));
    if (cost > (worst?.cost ?? 0) && canCapture(fen, board, square, other(mover))) worst = { piece, square: squareName(square), cost };
  }
  return worst;
}

/** Whether any capture on `square` is legal. A pinned piece cannot take, nor one that must answer a check. */
function canCapture(fen: string, board: Board, square: number, by: Side): boolean {
  return board.attackers(square, by).some((from) => {
    const promotes = board.at(from)!.type === 'p' && (square < 8 || square >= 56);
    return playLine(fen, [squareName(from) + squareName(square) + (promotes ? 'q' : '')], 1).length > 0;
  });
}

const taken = (move: Move): number => (move.captured ? PIECE_VALUE[move.captured] : 0);
const isQuiet = (move: Move): boolean => !move.captured && !move.promotion && !/[+#]/.test(move.san);

/**
 * The piece a move gives up, or null (PRD section 5, Brilliant condition 2).
 * @param line the engine's main line after the move
 */
export function findSacrifice(fenBefore: string, uci: string, line: readonly string[]): Offer | null {
  const [move] = playLine(fenBefore, [uci], 1);
  if (!move) return null;
  const { color: mover } = move;
  const offer = (candidate: Move): Offer | null => {
    const found = hangingPiece(candidate.after, mover, SACRIFICE.minPiece);
    return found && found.cost - taken(candidate) >= SACRIFICE.minCost ? found : null;
  };
  const offered = offer(move);
  if (offered) {
    // When every move loses a piece, leaving one to be taken is no choice.
    const hadChoice = new Chess(fenBefore).moves({ verbose: true }).some((m) => m.lan !== move.lan && !offer(m));
    if (hadChoice) return offered;
  }
  return sacrificeInLine(fenBefore, move, line);
}

/** Material the mover is still missing when the engine's line first calms down. */
function sacrificeInLine(fenBefore: string, move: Move, line: readonly string[]): Offer | null {
  const played: Move[] = [];
  for (const next of playLine(move.after, line, SACRIFICE.linePlies)) {
    if (isQuiet(next)) break;
    played.push(next);
  }
  const end = played.at(-1);
  if (!end) return null;
  const cost = Board.fromFen(fenBefore).balance(move.color) - Board.fromFen(end.after).balance(move.color);
  if (cost < SACRIFICE.minCost) return null;
  const lost = played.filter((m) => m.color !== move.color && m.captured).sort((a, b) => taken(b) - taken(a))[0];
  return lost ? { piece: lost.captured!, square: lost.to, cost } : null;
}

/** Takes back, for at least the same value, on the square where the opponent just captured. */
export function isRecapture(previous: Move | null, move: Move): boolean {
  return !!previous?.captured && previous.to === move.to && taken(move) >= taken(previous);
}

/** Squares between and behind: the first two enemy pieces on each line of attack from `square`. */
export function piecesInLine(board: Board, square: string): [front: number, back: number][] {
  const from = squareIndex(square);
  const slider = board.at(from);
  if (!slider || !['b', 'r', 'q'].includes(slider.type)) return [];
  return board.attacks(from).flatMap((front): [number, number][] => {
    if (board.at(front)?.side !== other(slider.side)) return [];
    const step = [Math.sign((front % 8) - (from % 8)), Math.sign(Math.floor(front / 8) - Math.floor(from / 8))] as const;
    const back = board.ray(front, step).at(-1);
    return back !== undefined && board.at(back)?.side === other(slider.side) ? [[front, back]] : [];
  });
}
