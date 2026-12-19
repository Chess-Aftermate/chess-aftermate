import { describe, expect, it } from 'vitest';
import { isFinalResult, positionsFromUci } from '../src/index.ts';

describe('positionsFromUci', () => {
  it('returns P0..Pn, and scores only the mate', () => {
    const positions = positionsFromUci(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(positions.map((p) => p.move?.san ?? null)).toEqual([null, 'f3', 'e5', 'g4', 'Qh4#']);
    expect(positions.map((p) => p.terminalScore)).toEqual([null, null, null, null, { mate: -1 }]);
    expect(positions[0]).toMatchObject({ ply: 0, turn: 'w', legalMoves: 20 });
  });

  it('scores stalemate and insufficient material as a draw, and mate of Black for White', () => {
    expect(positionsFromUci([], '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')[0]?.terminalScore).toEqual({ cp: 0 });
    expect(positionsFromUci([], '7k/8/6K1/8/8/8/8/8 b - - 0 1')[0]?.terminalScore).toEqual({ cp: 0 });
    expect(positionsFromUci([], '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')[0]?.terminalScore).toEqual({ mate: 1 });
  });

  it('rejects an illegal move', () => {
    expect(() => positionsFromUci(['e2e5'])).toThrow();
  });
});

describe('isFinalResult', () => {
  it('accepts only finished results', () => {
    expect(['1-0', '0-1', '1/2-1/2'].every(isFinalResult)).toBe(true);
    expect(['*', '', undefined, null, 'win'].some(isFinalResult)).toBe(false);
  });
});
