import { describe, expect, it } from 'vitest';
import {
  explainReview,
  NO_BOOK,
  phasesOf,
  playLine,
  positionsFromUci,
  reviewMove,
  summarise,
  toLineMove,
  trimLines,
  type AnalysedPosition,
  type MoveReview,
  type Score,
} from '../src/index.ts';

/** A game with one score per position, and the engine's line for each. */
function analysed(uci: string[], scores: Score[], lines: string[][], deep = false): AnalysedPosition[] {
  return positionsFromUci(uci).map((position, i) => ({
    position,
    score: position.terminalScore ?? scores[i]!,
    lines: position.terminalScore ? [] : [{ multipv: 1, depth: 10, score: scores[i]!, pv: lines[i] ?? ['a2a3'] }],
    deep,
  }));
}

const FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const game = analysed(
  FOOLS_MATE,
  [{ cp: 30 }, { cp: -60 }, { cp: -50 }, { mate: -1 }, { mate: -1 }],
  [['e2e4'], ['e7e5'], ['e2e4'], ['d8h4']],
);
const reviewAll = (bookPlies = 0): MoveReview[] => FOOLS_MATE.map((_, i) => reviewMove(game, i + 1, bookPlies)!);

describe("reviewMove, on fool's mate", () => {
  it('judges each move from its own side', () => {
    expect(reviewAll().map((m) => [m.san, m.side, m.label])).toEqual([
      ['f3', 'w', 'inaccuracy'],
      ['e5', 'b', 'best'],
      ['g4', 'w', 'blunder'],
      ['Qh4#', 'b', 'best'],
    ]);
  });

  it('explains each move from the same results', () => {
    const texts = reviewAll().map((move) => explainReview(game, move, NO_BOOK));
    expect(texts[0]).toEqual({
      motif: 'generic',
      text: 'The game was level, and White is now slightly worse.',
      better: 'Better was e4, taking space in the centre.',
    });
    expect(texts[2]?.text).toBe('Allows Qh4#, checkmate.');
    expect(texts[3]?.text).toBe('Delivers checkmate.');
  });

  it('names the opening of a book move', () => {
    const barnes = { eco: 'A00', name: 'Barnes Opening' };
    const book = { bookPlies: 1, openings: [null, barnes] };
    expect(explainReview(game, reviewMove(game, 1, 1)!, book)?.text).toBe('This is the Barnes Opening.');
  });

  it('gives book moves full marks', () => {
    expect(reviewAll(1).map((m) => m.label)).toEqual(['book', 'best', 'blunder', 'best']);
    expect(reviewAll(1)[0]?.accuracy).toBe(100);
  });

  it('waits until both positions have a score', () => {
    const partial = game.map((entry, i) => (i === 2 ? { ...entry, score: null, lines: [] } : entry));
    expect([1, 2, 3, 4].map((ply) => reviewMove(partial, ply, 0)?.san ?? null)).toEqual(['f3', null, null, 'Qh4#']);
  });
});

describe('reviewMove, on special moves', () => {
  it("calls Legal's queen sacrifice Brilliant once searched deeply", () => {
    const uci = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6', 'f3e5'];
    const scores: Score[] = uci.map(() => ({ cp: 40 }));
    const lines = uci.map((move) => [move]);
    const after = ['g4d1', 'c4f7', 'e8e7', 'c3d5'];
    const at = (deep: boolean) => reviewMove(analysed(uci, [...scores, { cp: 40 }], [...lines, after], deep), 9, 0);
    expect(at(true)?.label).toBe('brilliant');
    expect(at(false)).toMatchObject({ label: 'best', candidate: 'brilliant' });
    const entries = analysed(uci, [...scores, { cp: 40 }], [...lines, after], true);
    expect(explainReview(entries, at(true)!, NO_BOOK)?.text).toBe('Gives up the queen and keeps the balance. After Bxd1 comes Bxf7+.');
  });

  it('notes when the search after the move disagrees with the one before', () => {
    const entries = analysed(['e2e4', 'e7e5'], [{ cp: 0 }, { cp: -100 }, { cp: 0 }], [['e2e4'], []], false);
    const move = reviewMove(entries, 1, 0)!;
    expect(move).toMatchObject({ label: 'best', loss: 0 });
    expect(move.drift).toBeCloseTo(9.1, 1);
  });

  it('calls a recapture Best even when it is the only good move', () => {
    const entries = analysed(['e2e4', 'd7d5', 'e4d5', 'd8d5'], Array(5).fill({ cp: 0 }), [[], [], [], ['d8d5']], true);
    entries[3] = { ...entries[3]!, lines: [...entries[3]!.lines, { multipv: 2, depth: 10, score: { cp: 400 }, pv: ['a7a6'] }] };
    expect(reviewMove(entries, 4, 0)?.label).toBe('best');
  });

  it('calls ignoring a hung rook a Miss', () => {
    // Black plays Ra8-a2 into the bishop's line; White answers with a king move.
    const fen = 'r5k1/5ppp/8/8/8/1B6/5PPP/6K1 b - - 0 1';
    const positions = positionsFromUci(['a8a2', 'g1f1'], fen);
    const scores: Score[] = [{ cp: 0 }, { cp: 600 }, { cp: 0 }];
    const pv = [['g8f8'], ['b3a2'], ['a2a8']];
    const entries = positions.map((position, i) => ({
      position,
      score: scores[i]!,
      lines: [{ multipv: 1, depth: 10, score: scores[i]!, pv: pv[i]! }],
      deep: false,
    }));
    const miss = reviewMove(entries, 2, 0)!;
    expect(miss.label).toBe('miss');
    expect(explainReview(entries, miss, NO_BOOK)).toMatchObject({ motif: 'misses-material', better: 'Better was Bxa2, winning a rook.' });
  });
});

describe('summarise', () => {
  it('counts labels, ranks key moments by loss, and leaves book moves out of them', () => {
    const scores = game.map((entry) => entry.score!);
    const phases = phasesOf(game.map((entry) => entry.position));
    const summary = summarise(reviewAll(), scores, phases);
    expect(summary.counts.w).toMatchObject({ inaccuracy: 1, blunder: 1, best: 0 });
    expect(summary.counts.b.best).toBe(2);
    expect(summary.keyMoments).toEqual([3, 1]);
    expect(summary.accuracy.b).toBe(100);
    expect(summary.accuracy.w).toBeLessThan(60);
    expect(summary.phases).toEqual({ opening: summary.accuracy, middlegame: { w: null, b: null }, endgame: { w: null, b: null } });
    expect(summarise(reviewAll(1), scores, phases).keyMoments).toEqual([3]);
  });
});

describe('playLine', () => {
  it('converts, limits, and stops at an illegal move', () => {
    const { fen } = positionsFromUci([])[0]!;
    const san = (uci: string[], max: number) => playLine(fen, uci, max).map((move) => move.san);
    expect(san(['e2e4', 'e7e5', 'g1f3'], 2)).toEqual(['e4', 'e5']);
    expect(san(['e2e4', 'e2e4'], 8)).toEqual(['e4']);
    expect(toLineMove(playLine(fen, ['e2e4'], 1)[0]!)).toMatchObject({ san: 'e4', uci: 'e2e4', fen: expect.stringMatching(/ b KQkq/) });
  });

  it('keeps only the start of long engine lines', () => {
    const long = { multipv: 1, depth: 20, score: { cp: 0 }, pv: Array<string>(30).fill('a2a3') };
    expect(trimLines([long])[0]?.pv).toHaveLength(8);
  });
});
