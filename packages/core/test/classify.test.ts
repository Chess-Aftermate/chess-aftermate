import { describe, expect, it } from 'vitest';
import { classifyMove, winFor, winPercent, type EngineLine, type MoveContext, type Score } from '../src/index.ts';

const line = (uci: string, score: Score, multipv = 1): EngineLine => ({ multipv, score, depth: 12, pv: [uci] });
const move = (from: number, to: number, extra: Partial<MoveContext> = {}) =>
  classifyMove({ mover: 'w', legalMoves: 20, played: 'a2a3', before: [line('e2e4', { cp: from })], after: { cp: to }, ...extra });

describe('winPercent', () => {
  it('matches the reference values', () => {
    expect(winPercent({ cp: 0 })).toBe(50);
    expect(winPercent({ cp: 300 })).toBeCloseTo(75.1, 1);
    expect(winPercent({ mate: 4 })).toBe(100);
    expect(winPercent({ mate: -4 })).toBe(0);
    expect(winFor('b', { mate: -4 })).toBe(100);
  });
});

describe('classifyMove', () => {
  it('does not call +800 to +500 a Mistake or Blunder', () => {
    expect(move(800, 500)).toMatchObject({ label: 'inaccuracy', loss: expect.closeTo(8.7, 1) });
  });

  it('calls +50 to -300 a Blunder, for either side', () => {
    expect(move(50, -300).label).toBe('blunder');
    expect(move(-50, 300, { mover: 'b' }).label).toBe('blunder');
  });

  it('calls the only legal move Forced, even when it loses', () => {
    expect(move(50, -900, { legalMoves: 1 }).label).toBe('forced');
  });

  it("calls the engine's first choice Best, even when the next search disagrees", () => {
    expect(move(50, -300, { played: 'e2e4' })).toMatchObject({ label: 'best', loss: 0 });
  });

  it('calls an equally good move Best', () => {
    expect(move(30, 30).label).toBe('best');
    expect(move(30, 80)).toMatchObject({ label: 'best', loss: 0 });
  });

  it('prefers the score from the same search over the position after the move', () => {
    const before = [line('e2e4', { cp: 40 }), line('a2a3', { cp: 30 }, 2)];
    expect(move(0, -500, { before }).label).toBe('excellent');
  });

  it.each([
    [1.9, 'excellent'],
    [4.9, 'good'],
    [9.9, 'inaccuracy'],
    [19.9, 'mistake'],
    [20.1, 'blunder'],
  ])('loss of %d points is %s', (loss, label) => {
    const cp = -Math.log(100 / (50 - loss) - 1) / 0.00368208;
    expect(move(0, cp).label).toBe(label);
  });

  it('treats missing a mate while staying far ahead as a small loss', () => {
    expect(move(0, 900, { before: [line('e2e4', { mate: 2 })] }).label).toBe('good');
  });

  it('needs an engine line', () => {
    expect(() => move(0, 0, { before: [] })).toThrow();
  });
});
