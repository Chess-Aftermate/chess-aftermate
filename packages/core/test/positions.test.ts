import { describe, expect, it } from 'vitest';
import { isFinalResult, positionsFromUci, uciFromPgn } from '../src/index.ts';

describe('positionsFromUci', () => {
  it('returns P0..Pn and marks only the mate as terminal', () => {
    const positions = positionsFromUci(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(positions.map((p) => p.ply)).toEqual([0, 1, 2, 3, 4]);
    expect(positions.map((p) => p.terminal)).toEqual([false, false, false, false, true]);
  });

  it('marks stalemate and insufficient material as terminal', () => {
    expect(positionsFromUci([], '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')[0]?.terminal).toBe(true);
    expect(positionsFromUci([], '7k/8/6K1/8/8/8/8/8 b - - 0 1')[0]?.terminal).toBe(true);
  });

  it('rejects an illegal move', () => {
    expect(() => positionsFromUci(['e2e5'])).toThrow();
  });
});

describe('uciFromPgn', () => {
  it('ignores clocks and variations', () => {
    const pgn = '[Result "1-0"]\n\n1. e4 {[%clk 0:09:58]} e5 (1... c5 2. Nf3) 2. Nf3 1-0';
    expect(uciFromPgn(pgn)).toEqual(['e2e4', 'e7e5', 'g1f3']);
  });
});

describe('isFinalResult', () => {
  it('accepts only finished results', () => {
    expect(['1-0', '0-1', '1/2-1/2'].every(isFinalResult)).toBe(true);
    expect(['*', '', undefined, null, 'win'].some(isFinalResult)).toBe(false);
  });
});
