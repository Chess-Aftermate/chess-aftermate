/**
 * Decoder for TCN, the two-characters-per-move encoding chess.com uses for move lists (FR-1.3).
 *
 * The first 64 characters of the alphabet are squares, a1 to h8 rank by rank. As a destination, the
 * next 12 mean a promotion: three directions (file - 1, same file, file + 1) for each piece. As an
 * origin, anything past the squares is a piece drop, which only exists in variants.
 */
const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?{~}(^)[_]@#$';
const SQUARES = 64;
const FILES = 8;
const PROMOTION_PIECES = 'qnrb';
const PROMOTION_DIRECTIONS = 3;
/** Origins below this index are on ranks 1 and 2, so the promoting pawn is Black's. */
const FIRST_SQUARE_ABOVE_RANK_2 = 16;

export class TcnError extends Error {
  override name = 'TcnError';
}

function squareName(index: number): string {
  return `${'abcdefgh'[index % FILES]}${Math.floor(index / FILES) + 1}`;
}

function decodeMove(pair: string, ply: number): string {
  const from = ALPHABET.indexOf(pair.charAt(0));
  const to = ALPHABET.indexOf(pair.charAt(1));
  if (from < 0 || from >= SQUARES || to < 0) {
    throw new TcnError(`Unsupported TCN move "${pair}" at ply ${ply}`);
  }
  if (to < SQUARES) return squareName(from) + squareName(to);

  const code = to - SQUARES;
  const piece = PROMOTION_PIECES.charAt(Math.floor(code / PROMOTION_DIRECTIONS));
  const fileStep = (code % PROMOTION_DIRECTIONS) - 1;
  const rank = Math.floor(from / FILES);
  const file = (from % FILES) + fileStep;
  if ((rank !== 1 && rank !== 6) || file < 0 || file >= FILES) {
    throw new TcnError(`Impossible TCN promotion "${pair}" at ply ${ply}`);
  }
  const rankStep = from < FIRST_SQUARE_ABOVE_RANK_2 ? -1 : 1;
  return squareName(from) + squareName((rank + rankStep) * FILES + file) + piece;
}

/** Converts a TCN move list to UCI moves, such as `e2e4` or `e7e8q`. */
export function decodeTcn(tcn: string): string[] {
  if (tcn.length % 2 !== 0) throw new TcnError('TCN length must be even');
  const moves: string[] = [];
  for (let i = 0; i < tcn.length; i += 2) moves.push(decodeMove(tcn.slice(i, i + 2), i / 2 + 1));
  return moves;
}
