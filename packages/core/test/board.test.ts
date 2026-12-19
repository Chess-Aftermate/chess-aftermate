import { describe, expect, it } from 'vitest';
import { Board, findSacrifice, hangingPiece, isRecapture, piecesInLine, positionsFromUci, squareIndex, squareName } from '../src/index.ts';

const gain = (fen: string, square: string, by: 'w' | 'b') => Board.fromFen(fen).exchangeGain(squareIndex(square), by);

describe('exchangeGain', () => {
  it.each([
    ['takes an undefended pawn', '4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1', 'd5', 1],
    ['leaves a defended pawn to a rook alone', '4k3/8/4p3/3p4/8/8/8/3RK3 w - - 0 1', 'd5', 0],
    ['counts an attacker lined up behind another', '3rk3/8/8/3p4/8/8/3R4/3RK3 w - - 0 1', 'd5', 1],
    ['takes with the cheapest piece first', '3rk3/8/8/3n4/4P3/8/3Q4/4K3 w - - 0 1', 'd5', 3],
    ['does not let a king take a defended piece', '4k3/8/8/8/8/5b2/4r3/4K3 w - - 0 1', 'e2', 0],
    ['is zero for an empty square', '4k3/8/8/8/8/8/8/3RK3 w - - 0 1', 'd5', 0],
  ])('%s', (_name, fen, square, expected) => {
    expect(gain(fen, square, 'w')).toBe(expected);
  });
});

describe('Board', () => {
  it('names squares, and balances material without kings', () => {
    expect(squareName(squareIndex('c6'))).toBe('c6');
    expect(Board.fromFen('4k3/8/8/3q4/8/8/8/R3K3 w - - 0 1').balance('w')).toBe(-4);
  });

  it('finds the two pieces on a line of attack', () => {
    const pinned = Board.fromFen('4k3/3n4/8/1B6/8/8/8/4K3 b - - 0 1');
    expect(piecesInLine(pinned, 'b5').map((pair) => pair.map(squareName))).toEqual([['d7', 'e8']]);
    expect(piecesInLine(pinned, 'd7')).toEqual([]);
  });
});

describe('hangingPiece', () => {
  it('finds the most expensive loss and ignores an attacker that is pinned', () => {
    expect(hangingPiece('3rk3/8/8/3N4/8/8/8/4K3 b - - 0 1', 'w')).toEqual({ piece: 'n', square: 'd5', cost: 3 });
    expect(hangingPiece('4k3/4r3/8/4R3/8/8/8/4KN2 b - - 0 1', 'w')).toMatchObject({ piece: 'r', square: 'e5' });
    // The rook on e7 is pinned to its king along the rank, so it cannot take on e5.
    expect(hangingPiece('8/k3r2R/8/4N3/8/8/8/4K3 b - - 0 1', 'w')?.square).not.toBe('e5');
  });
});

describe('findSacrifice', () => {
  // 1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6, when 5. Nxe5 leaves the queen on d1 to be taken.
  const legal = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';

  it('sees a queen left to be taken', () => {
    expect(findSacrifice(legal, 'f3e5', ['g4d1', 'c4f7', 'e8e7', 'c3d5'])).toMatchObject({ piece: 'q', square: 'd1' });
  });

  it('does not count an ordinary move or an even trade', () => {
    expect(findSacrifice(legal, 'd2d3', ['g8f6'])).toBeNull();
    const trade = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4';
    expect(findSacrifice(trade, 'b5c6', ['d7c6'])).toBeNull();
  });

  it('does not count a piece that no move could save', () => {
    // The knight on a8 has no safe square and nothing can protect it.
    expect(findSacrifice('N6k/1r6/2b5/8/8/8/7P/7K w - - 0 1', 'h1g1', [])).toBeNull();
  });

  it('finds material given up along the engine line', () => {
    // 1. Rxe6 fxe6 2. Bxe6+: a rook for a bishop and a pawn is no longer two points once counted out.
    const fen = '6k1/5ppp/4b3/8/2B5/8/5PPP/4R1K1 w - - 0 1';
    expect(findSacrifice(fen, 'e1e6', ['f7e6', 'c4e6'])).toBeNull();
    expect(findSacrifice(fen, 'e1e6', ['f7e6'])).toMatchObject({ piece: 'r' });
  });
});

describe('isRecapture', () => {
  it('needs the same square and at least the same value', () => {
    const positions = positionsFromUci(['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3']);
    const move = (ply: number) => positions[ply]!.move!;
    expect(isRecapture(move(3), move(4))).toBe(true);
    expect(isRecapture(move(4), move(5))).toBe(false);
    expect(isRecapture(null, move(3))).toBe(false);
  });
});
