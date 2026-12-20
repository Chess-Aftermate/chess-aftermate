import { positionsFromUci } from '@aftermate/core';
import { describe, expect, it } from 'vitest';
import { countMoved, nameOf, placePieces, squareOf, turned, type Placed } from '../lib/pieces.ts';

/** The pieces after each move of a game, stepping through it one move at a time. */
function play(moves: string, startFen?: string): Placed[][] {
  const steps: Placed[][] = [];
  for (const { fen } of positionsFromUci(moves.split(' '), startFen)) steps.push(placePieces(steps.at(-1) ?? [], fen));
  return steps;
}
const on = (pieces: Placed[], square: string) => pieces.find((piece) => !piece.gone && nameOf(piece.square) === square);

describe('squares', () => {
  it('number the board as a FEN does, and turn it around', () => {
    expect(['a8', 'h8', 'a1', 'h1'].map(squareOf)).toEqual([0, 7, 56, 63]);
    expect(nameOf(squareOf('e4'))).toBe('e4');
    expect(nameOf(turned(squareOf('a1'), true))).toBe('h8');
    expect(turned(12, false)).toBe(12);
  });
});

describe('placePieces', () => {
  it('moves the same piece, and nothing else', () => {
    const [start, first] = play('g1f3');
    expect(start).toHaveLength(32);
    expect(on(first!, 'f3')!.id).toBe(on(start!, 'g1')!.id);
    expect(countMoved(start!, first!)).toBe(1);
  });

  it('keeps a captured piece for one step, to fade out', () => {
    const steps = play('e2e4 d7d5 e4d5 g8f6');
    const [captured] = steps[3]!.filter((piece) => piece.gone);
    expect(captured).toMatchObject({ kind: 'bP' });
    expect(nameOf(captured!.square)).toBe('d5');
    expect(on(steps[3]!, 'd5')!.kind).toBe('wP');
    expect(steps[4]!.some((piece) => piece.gone)).toBe(false);
    expect(steps[4]).toHaveLength(31);
  });

  it('moves both pieces when castling, and takes the right pawn en passant', () => {
    const steps = play('e1g1', '4k3/8/8/8/8/8/8/4K2R w K - 0 1');
    expect(countMoved(steps[0]!, steps[1]!)).toBe(2);
    expect(on(steps[1]!, 'f1')!.id).toBe(on(steps[0]!, 'h1')!.id);
    const passing = play('e5d6', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    expect(nameOf(passing[1]!.find((piece) => piece.gone)!.square)).toBe('d5');
  });

  it('brings a piece back when stepping back, and makes a new one for a promotion', () => {
    const steps = play('a7a8q', '4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(on(steps[1]!, 'a8')!.kind).toBe('wQ');
    const back = placePieces(steps[1]!, '4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(on(back, 'a7')!.kind).toBe('wP');
    expect(back.filter((piece) => piece.gone).map((piece) => piece.kind)).toEqual(['wQ']);
  });

  it('takes the nearest of two equal pieces', () => {
    const start = placePieces([], '4k3/8/8/8/8/8/8/R3K2R w - - 0 1');
    const after = placePieces(start, '4k3/8/8/8/8/8/8/R2K1R2 w - - 0 1');
    expect(on(after, 'f1')!.id).toBe(on(start, 'h1')!.id);
    expect(on(after, 'a1')!.id).toBe(on(start, 'a1')!.id);
  });
});
