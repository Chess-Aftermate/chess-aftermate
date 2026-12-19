import { describe, expect, it } from 'vitest';
import { parsePgn, PgnError } from '../src/index.ts';

const GAME = `[Event "Live Chess"]
[White "ann"]
[Black "bob"]
[Result "1-0"]
[WhiteElo "1432"]
[TimeControl "600"]

1. e4 $1 {[%clk 0:09:58.7] good} 1... e5 {[%clk 1:00:00]} (1... c5 2. Nf3 (2. c3)) 2. Nf3 {[%clk 0:09:50]} 1-0`;
const problem = (pgn: string): string => {
  try {
    parsePgn(pgn);
  } catch (error) {
    if (error instanceof PgnError) return error.problem;
  }
  return 'accepted';
};

describe('parsePgn', () => {
  it('reads players, result, moves and clocks, skipping comments, NAGs and variations', () => {
    expect(parsePgn(GAME)).toMatchObject({
      white: { name: 'ann', rating: 1432 },
      black: { name: 'bob' },
      result: '1-0',
      timeControl: '600',
      movesUci: ['e2e4', 'e7e5', 'g1f3'],
      clocks: [598.7, 3600, 590],
      source: 'manual',
    });
  });

  it('accepts bare moves with a result, and Windows line endings', () => {
    expect(parsePgn('1. e4 e5 2. Nf3 0-1')).toMatchObject({ white: { name: 'White' }, result: '0-1' });
    expect(parsePgn(GAME.replaceAll('\n', '\r\n')).movesUci).toHaveLength(3);
  });

  it("gives the same id to the same text only, so two players' identical games stay apart", () => {
    expect(parsePgn('1. e4 e5 1-0').gameId).toBe(parsePgn(' 1. e4 e5 1-0\n').gameId);
    expect(parsePgn('1. e4 e5 1-0').gameId).not.toBe(parsePgn('1. e4 e5 0-1').gameId);
    expect(parsePgn('1. e4 e5 1-0').gameId).not.toBe(parsePgn('1. e4 c5 1-0').gameId);
  });

  it.each([
    ['tag and end say *', GAME.replace('"1-0"', '"*"').replace(/1-0$/, '*')],
    ['only the end says *', GAME.replace(/1-0$/, '*')],
    ['only the tag says *', GAME.replace('"1-0"', '"*"')],
    ['no result at all', '1. e4 e5 2. Nf3'],
  ])('refuses an unfinished game: %s (FR-1.6)', (_name, pgn) => {
    expect(problem(pgn)).toBe('unfinished');
  });

  it('refuses variants and text that is not a game', () => {
    expect(problem(`[Variant "Chess960"]\n${GAME}`)).toBe('variant');
    expect(problem('hello')).toBe('invalid');
    expect(problem('1. e4 e5 2. Ke5 1-0')).toBe('invalid');
    expect(problem('')).toBe('invalid');
  });
});
