import { describe, expect, it } from 'vitest';
import {
  playLine,
  positionsFromUci,
  reviewMove,
  summarise,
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

  it('explains the weak moves, and stays quiet about the best ones', () => {
    const moves = reviewAll();
    expect(moves[0]?.explanation).toEqual({ motif: 'generic', text: 'Better was e4. The engine line: e4.' });
    expect(moves[2]?.explanation?.text).toBe('Allows mate in 1, starting with Qh4#. Best was e4.');
    expect(moves[3]?.explanation).toBeNull();
    expect(moves[2]?.bestLine).toMatchObject([{ san: 'e4', uci: 'e2e4' }]);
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
    expect(at(true)).toMatchObject({
      label: 'brilliant',
      explanation: { motif: 'sacrifice', text: 'Nxe5 gives up the queen and keeps the balance.' },
    });
    expect(at(false)).toMatchObject({ label: 'best', candidate: 'brilliant', explanation: null });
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
    expect(reviewMove(entries, 2, 0)).toMatchObject({
      label: 'miss',
      explanation: { text: 'Missed Bxa2, which wins a rook.' },
    });
  });
});

describe('summarise', () => {
  it('counts labels, ranks key moments by loss, and leaves book moves out of them', () => {
    const scores = game.map((entry) => entry.score!);
    const opening = { eco: 'A00', name: "Barnes Opening: Fool's Mate" };
    const summary = summarise(reviewAll(), scores, { opening, leftBook: { ply: 1, usual: ['e4'] } });
    expect(summary.counts.w).toMatchObject({ inaccuracy: 1, blunder: 1, best: 0 });
    expect(summary.counts.b.best).toBe(2);
    expect(summary.keyMoments).toEqual([3, 1]);
    expect(summary.accuracy.b).toBe(100);
    expect(summary.accuracy.w).toBeLessThan(60);
    expect(summary).toMatchObject({ opening, leftBook: { ply: 1, usual: ['e4'] } });
    expect(summarise(reviewAll(1), scores, { opening: null, leftBook: null }).keyMoments).toEqual([3]);
  });
});

describe('playLine', () => {
  it('converts, limits, and stops at an illegal move', () => {
    const { fen } = positionsFromUci([])[0]!;
    const san = (uci: string[], max: number) => playLine(fen, uci, max).map((move) => move.san);
    expect(san(['e2e4', 'e7e5', 'g1f3'], 2)).toEqual(['e4', 'e5']);
    expect(san(['e2e4', 'e2e4'], 8)).toEqual(['e4']);
  });
});
