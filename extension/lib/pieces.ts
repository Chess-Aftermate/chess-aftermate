/** Squares are numbered as a FEN lists them: 0 is a8 and 63 is h1. */
export const squareOf = (name: string): number => (8 - Number(name[1])) * 8 + name.charCodeAt(0) - 97;
export const nameOf = (square: number): string => `${'abcdefgh'[square % 8]}${8 - Math.floor(square / 8)}`;

/** Column and row as drawn, with the chosen side at the bottom. Works both ways. */
export const turned = (square: number, flipped: boolean): number => (flipped ? 63 - square : square);

/** One piece on the board. It keeps its id from one position to the next, so that it can slide. */
export interface Placed {
  id: number;
  /** Such as `wN`. */
  kind: string;
  square: number;
  /** Just captured: it fades out where it stood. */
  gone: boolean;
}

function readBoard(fen: string): Map<number, string> {
  const found = new Map<number, string>();
  let square = 0;
  for (const char of fen.split(' ')[0]!) {
    if (char === '/') continue;
    if (/\d/.test(char)) square += Number(char);
    else found.set(square++, (char === char.toUpperCase() ? 'w' : 'b') + char.toUpperCase());
  }
  return found;
}

const distance = (a: number, b: number): number =>
  Math.max(Math.abs((a % 8) - (b % 8)), Math.abs(Math.floor(a / 8) - Math.floor(b / 8)));

let lastId = 0;

/**
 * Sets up a position, keeping the pieces of the one before. A piece that is needed somewhere else
 * moves there from the nearest square that has one to spare.
 */
export function placePieces(before: readonly Placed[], fen: string): Placed[] {
  const wanted = readBoard(fen);
  const placed: Placed[] = [];
  const spare: Placed[] = [];
  for (const piece of before) {
    if (piece.gone) continue;
    if (wanted.get(piece.square) === piece.kind) {
      placed.push(piece);
      wanted.delete(piece.square);
    } else spare.push(piece);
  }
  for (const [square, kind] of wanted) {
    const near = spare
      .filter((piece) => piece.kind === kind)
      .sort((a, b) => distance(a.square, square) - distance(b.square, square))[0];
    if (near) spare.splice(spare.indexOf(near), 1);
    placed.push(near ? { ...near, square } : { id: ++lastId, kind, square, gone: false });
  }
  // In a fixed order, so that the page never takes a piece out and puts it back.
  return [...placed, ...spare.map((piece) => ({ ...piece, gone: true }))].sort((a, b) => a.id - b.id);
}

/** Pieces that stand elsewhere than before. A move has one or two; a jump through the game has more. */
export function countMoved(before: readonly Placed[], after: readonly Placed[]): number {
  const squares = new Map(before.map(({ id, square }) => [id, square]));
  return after.filter(({ id, square, gone }) => !gone && squares.get(id) !== square).length;
}
