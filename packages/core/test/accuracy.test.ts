import { describe, expect, it } from 'vitest';
import { gameAccuracy, moveAccuracy, type ScoredMove } from '../src/index.ts';

const moves = (...accuracies: number[]): ScoredMove[] =>
  accuracies.map((accuracy, i) => ({ side: i % 2 ? 'b' : 'w', accuracy, counts: true }));

describe('moveAccuracy', () => {
  it('runs from 100 down to 0', () => {
    expect(moveAccuracy(0)).toBe(100);
    expect(moveAccuracy(10)).toBeCloseTo(64.6, 1);
    expect(moveAccuracy(100)).toBe(0);
  });
});

describe('gameAccuracy', () => {
  it('gives 100 for perfect play', () => {
    expect(gameAccuracy([50, 50, 50, 50, 50], moves(100, 100, 100, 100))).toEqual({ w: 100, b: 100 });
  });

  it('is the mean of the moves when all count the same', () => {
    expect(gameAccuracy([50, 50, 50, 50, 50], moves(100, 100, 50, 100)).w).toBeCloseTo(75, 5);
  });

  it('is not ruined by one terrible move in a good game', () => {
    const list = moves(...Array.from({ length: 50 }, (_, i) => (i === 48 ? 2 : 95)));
    // The small swings of an ordinary game, then the blunder.
    const wins = Array.from({ length: 51 }, (_, i) => (i > 48 ? 10 : i % 2 ? 48 : 54));
    expect(gameAccuracy(wins, list).w).toBeGreaterThan(70);
    expect(gameAccuracy(wins, list).w).toBeLessThan(90);
  });

  it('counts volatile moments more', () => {
    const badWhenCalm = gameAccuracy([50, 50, 50, 50, 90], moves(40, 100, 100, 100)).w!;
    const badWhenSharp = gameAccuracy([50, 90, 90, 90, 90], moves(40, 100, 100, 100)).w!;
    expect(badWhenSharp).toBeLessThan(badWhenCalm);
  });

  it('survives a move with accuracy 0', () => {
    const { w } = gameAccuracy([50, 0, 0, 0, 0], moves(0, 100, 100, 100));
    expect(w).toBeGreaterThanOrEqual(0);
    expect(w).toBeLessThan(50);
  });

  it('leaves out forced moves, and returns null when nothing counts', () => {
    const list = moves(10, 100, 100, 100);
    list[0]!.counts = false;
    expect(gameAccuracy([50, 50, 50, 50, 50], list).w).toBe(100);
    expect(gameAccuracy([50, 50], moves(80)).b).toBeNull();
  });
});
