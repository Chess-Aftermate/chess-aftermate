import { describe, expect, it } from 'vitest';
import { isFinalResult, phasesOf, positionsFromUci } from '../src/index.ts';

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

describe('phasesOf', () => {
  const start = (fen: string, ...uci: string[]) => phasesOf(positionsFromUci(uci, fen));

  it('gives each move the phase it was played in, and never goes back', () => {
    // Seven pieces, then six after the rook takes, then seven again once the pawn promotes.
    expect(start('r1b1k1n1/7P/8/8/8/8/8/RNBQK3 w - - 0 1', 'a1a8', 'e8e7', 'h7h8q')).toEqual(['middlegame', 'middlegame', 'endgame', 'endgame']);
  });

  it('calls it a middlegame once the pieces are out, even with all of them left', () => {
    const home = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const out = 'r2q1rk1/pppbbppp/2np1n2/4p3/4P3/2NPBN2/PPP1BPPP/R2Q1RK1 w - - 0 9';
    expect(start(home, 'e2e4')).toEqual(['opening', 'opening']);
    expect(start(out, 'h2h3')).toEqual(['middlegame', 'middlegame']);
  });
});

describe('isFinalResult', () => {
  it('accepts only finished results', () => {
    expect(['1-0', '0-1', '1/2-1/2'].every(isFinalResult)).toBe(true);
    expect(['*', '', undefined, null, 'win'].some(isFinalResult)).toBe(false);
  });
});
