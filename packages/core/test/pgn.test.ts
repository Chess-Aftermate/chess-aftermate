import { describe, expect, it } from 'vitest';
import { parsePgn, PgnError, writePgn, type GameReview, type MoveReview } from '../src/index.ts';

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

describe('writePgn', () => {
  const game = parsePgn(GAME);
  const moves = [
    { ply: 1, san: 'e4', label: 'book' },
    { ply: 2, san: 'e5', label: 'blunder' },
    { ply: 3, san: 'Nf3', label: 'miss' },
  ] as MoveReview[];
  const review = {
    game,
    moves,
    scores: [{ cp: 30 }, { cp: 24 }, { cp: 150 }, { mate: -3 }],
    book: { opening: { eco: 'C20', name: "King's Pawn Game" } },
  } as GameReview;

  it('adds evaluations, clocks, signs and comments that other programs can read', () => {
    const text = writePgn(review, (ply) => (ply === 2 ? 'Allows {Qh5}.' : null));
    expect(text).toContain('[White "ann"]');
    expect(text).toContain('[Opening "King\'s Pawn Game"]');
    expect(text).not.toContain('FEN');
    const body = text.split('\n\n')[1]!.replace(/\s+/g, ' ');
    expect(body).toBe(
      '1. e4 { [%eval 0.24] [%clk 0:09:58] } 1... e5 $4 { [%eval 1.50] [%clk 1:00:00] Allows Qh5. } ' +
        '2. Nf3 $2 { [%eval #-3] [%clk 0:09:50] } 1-0 ',
    );
  });

  it('gives back the same game when it is read again', () => {
    const again = parsePgn(writePgn(review, () => 'A comment that goes on for a while. '.repeat(5).trim()));
    // The text is new, and PGN clocks have no parts of a second.
    expect(again).toEqual({ ...game, gameId: again.gameId, clocks: [598, 3600, 590] });
  });

  it('keeps a special start position, and quotes in names cannot break a tag', () => {
    const startFen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
    const text = writePgn({ ...review, game: { ...game, startFen, white: { name: 'a"b' }, movesUci: ['e2e4'] }, moves: [moves[0]!] }, () => null);
    expect(text).toContain(`[SetUp "1"]\n[FEN "${startFen}"]`);
    expect(text).toContain(`[White "a'b"]`);
    expect(parsePgn(text)).toMatchObject({ startFen, movesUci: ['e2e4'] });
  });
});
