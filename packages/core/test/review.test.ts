import { describe, expect, it } from 'vitest';
import { positionsFromUci, reviewMove, sanLine, summarise, type Score } from '../src/index.ts';

const uci = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const positions = positionsFromUci(uci);
const scores: Score[] = [{ cp: 30 }, { cp: -60 }, { cp: -50 }, { mate: -1 }, positions[4]!.terminalScore!];
const best = ['e2e4', 'e7e5', 'e2e4', 'd8h4'];
const moves = uci.map((played, i) =>
  reviewMove({
    before: positions[i]!,
    after: positions[i + 1]!,
    uci: played,
    lines: [{ multipv: 1, depth: 10, score: scores[i]!, pv: [best[i]!] }],
    scoreAfter: scores[i + 1]!,
  }),
);

describe("reviewMove, on fool's mate", () => {
  it('judges each move from its own side', () => {
    expect(moves.map((m) => [m.san, m.side, m.label])).toEqual([
      ['f3', 'w', 'inaccuracy'],
      ['e5', 'b', 'best'],
      ['g4', 'w', 'blunder'],
      ['Qh4#', 'b', 'best'],
    ]);
  });

  it('names the better move, and stays quiet about the best one', () => {
    expect(moves[2]?.explanation).toBe('Better was e4. The engine line: e4.');
    expect(moves[3]?.explanation).toBeNull();
  });
});

describe('summarise', () => {
  it('counts labels and ranks key moments by loss', () => {
    const summary = summarise(moves, scores);
    expect(summary.counts.w).toMatchObject({ inaccuracy: 1, blunder: 1, best: 0 });
    expect(summary.counts.b.best).toBe(2);
    expect(summary.keyMoments).toEqual([3, 1]);
    expect(summary.accuracy.b).toBe(100);
    expect(summary.accuracy.w).toBeLessThan(60);
  });
});

describe('sanLine', () => {
  it('converts, limits, and stops at an illegal move', () => {
    const { fen } = positions[0]!;
    expect(sanLine(fen, ['e2e4', 'e7e5', 'g1f3'], 2)).toEqual(['e4', 'e5']);
    expect(sanLine(fen, ['e2e4', 'e2e4'], 8)).toEqual(['e4']);
  });
});
