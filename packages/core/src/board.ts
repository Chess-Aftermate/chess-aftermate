import type { Side } from './types.ts';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export interface Piece {
  type: PieceType;
  side: Side;
}

/** PRD section 5. The king's value only has to be larger than everything else together. */
export const PIECE_VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PIECE_NAME: Record<PieceType, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export const SIDE_NAME: Record<Side, string> = { w: 'White', b: 'Black' };

type Step = readonly [file: number, rank: number];
const DIAGONAL: readonly Step[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHT: readonly Step[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const KNIGHT: readonly Step[] = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const STEPS: Record<Exclude<PieceType, 'p'>, readonly Step[]> = {
  n: KNIGHT,
  b: DIAGONAL,
  r: STRAIGHT,
  q: [...DIAGONAL, ...STRAIGHT],
  k: [...DIAGONAL, ...STRAIGHT],
};
const SLIDERS: readonly PieceType[] = ['b', 'r', 'q'];

export const other = (side: Side): Side => (side === 'w' ? 'b' : 'w');
export const squareIndex = (name: string): number => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8;
export const squareName = (index: number): string => `${'abcdefgh'[index % 8]}${Math.floor(index / 8) + 1}`;

/** Pieces on 64 squares, a1 to h8. Enough for exchanges and lines of attack; chess.js keeps the rules. */
export class Board {
  readonly squares: (Piece | null)[];

  constructor(squares: (Piece | null)[]) {
    this.squares = squares;
  }

  static fromFen(fen: string): Board {
    const squares: (Piece | null)[] = new Array(64).fill(null);
    fen.split(' ')[0]!.split('/').forEach((row, i) => {
      let file = 0;
      for (const char of row) {
        if (/\d/.test(char)) file += Number(char);
        else {
          const type = char.toLowerCase() as PieceType;
          squares[(7 - i) * 8 + file++] = { type, side: char === type ? 'b' : 'w' };
        }
      }
    });
    return new Board(squares);
  }

  at(square: number): Piece | null {
    return this.squares[square] ?? null;
  }

  /** Squares from `square` outwards in one direction, up to and including the first piece. */
  ray(square: number, [df, dr]: Step, limit = 7): number[] {
    const found: number[] = [];
    let file = (square % 8) + df;
    let rank = Math.floor(square / 8) + dr;
    while (found.length < limit && file >= 0 && file < 8 && rank >= 0 && rank < 8) {
      found.push(rank * 8 + file);
      if (this.at(rank * 8 + file)) break;
      file += df;
      rank += dr;
    }
    return found;
  }

  /** Squares the piece on `square` attacks, including defended ones. */
  attacks(square: number): number[] {
    const piece = this.at(square);
    if (!piece) return [];
    if (piece.type === 'p') {
      const forward = piece.side === 'w' ? 1 : -1;
      return ([[1, forward], [-1, forward]] as const).flatMap((step) => this.ray(square, step, 1));
    }
    const limit = SLIDERS.includes(piece.type) ? 7 : 1;
    return STEPS[piece.type].flatMap((step) => this.ray(square, step, limit));
  }

  attackers(target: number, side: Side): number[] {
    return this.pieces(side).filter((square) => this.attacks(square).includes(target));
  }

  pieces(side: Side): number[] {
    return this.squares.flatMap((piece, square) => (piece?.side === side ? [square] : []));
  }

  /** Material of `side` minus the other side's, without kings. */
  balance(side: Side): number {
    return this.squares.reduce((sum, piece) => {
      if (!piece || piece.type === 'k') return sum;
      return sum + (piece.side === side ? 1 : -1) * PIECE_VALUE[piece.type];
    }, 0);
  }

  /**
   * Static exchange evaluation: what `by` gains by starting to capture on `target`, if both sides
   * always take with their cheapest piece and may stop at any time. Pins are ignored.
   */
  exchangeGain(target: number, by: Side): number {
    const victim = this.at(target);
    if (!victim) return 0;
    const attackers = this.attackers(target, by);
    if (!attackers.length) return 0;
    const value = (square: number): number => PIECE_VALUE[this.at(square)!.type];
    const from = attackers.reduce((best, square) => (value(square) < value(best) ? square : best));
    const next = this.squares.slice();
    next[target] = next[from]!;
    next[from] = null;
    return Math.max(0, PIECE_VALUE[victim.type] - new Board(next).exchangeGain(target, other(by)));
  }
}
