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

  it('calls a known opening move Book, whatever the engine thinks', () => {
    expect(move(50, 0, { isBook: true }).label).toBe('book');
    expect(move(50, -100, { isBook: true }).label).toBe('mistake');
  });

  it('needs an engine line', () => {
    expect(() => move(0, 0, { before: [] })).toThrow();
  });
});

describe('Great', () => {
  const before = [line('e2e4', { cp: 20 }), line('a2a3', { cp: -400 }, 2)];
  const only = (extra: Partial<MoveContext> = {}) => move(0, 20, { played: 'e2e4', before, deep: true, ...extra });

  it('is the only move that keeps the result', () => {
    expect(only()).toMatchObject({ label: 'great', candidate: null });
    expect(only({ mover: 'b', before: before.map((l) => ({ ...l, score: { cp: -('cp' in l.score ? l.score.cp : 0) } })) }).label).toBe('great');
  });

  it('waits for the deeper search', () => {
    expect(only({ deep: false })).toMatchObject({ label: 'best', candidate: 'great' });
  });

  it('is not a recapture, nor a choice between two wins', () => {
    expect(only({ isRecapture: true })).toMatchObject({ label: 'best', candidate: null });
    expect(only({ before: [line('e2e4', { cp: 1500 }), line('a2a3', { cp: 300 }, 2)] }).label).toBe('best');
    expect(only({ before: [line('e2e4', { cp: 20 })] }).label).toBe('best');
  });

  it('is not simply taking a piece that was left to be taken', () => {
    expect(only({ captureGain: () => 3 })).toMatchObject({ label: 'best', candidate: null });
    expect(only({ captureGain: () => 1 }).label).toBe('great');
  });
});

describe('Brilliant', () => {
  const offer = (from: number, to: number, extra: Partial<MoveContext> = {}) =>
    move(from, to, { played: 'e2e4', before: [line('e2e4', { cp: from })], deep: true, isSacrifice: () => true, ...extra });

  it('needs a sacrifice, a sound one, and a game still open', () => {
    expect(offer(20, 20).label).toBe('brilliant');
    expect(offer(20, 20, { isSacrifice: () => false }).label).toBe('best');
    expect(offer(20, 20, { isRecapture: true }).label).toBe('best');
    expect(offer(900, 900).label).toBe('best');
    expect(offer(-200, -200).label).toBe('best');
    expect(offer(50, -50, { played: 'a2a3' }).label).toBe('inaccuracy');
  });

  it('may be the move that makes the win, but not one of several wins', () => {
    const withOther = (cp: number) => [line('e2e4', { cp: 730 }), line('a2a3', { cp }, 2)];
    expect(offer(730, 730, { before: withOther(40) }).label).toBe('brilliant');
    expect(offer(730, 730, { before: withOther(650) }).label).toBe('best');
    // The sacrifice is the second choice here, and the first choice wins anyway.
    expect(offer(730, 700, { played: 'a2a3', before: withOther(700) }).label).toBe('excellent');
  });

  it('is never given on the quick search alone', () => {
    expect(offer(20, 20, { deep: false })).toMatchObject({ label: 'best', candidate: 'brilliant' });
  });
});

describe('Miss', () => {
  const previous = { loss: 30, winBefore: 50 };

  it('is a chance let go after the opponent slipped', () => {
    expect(move(500, 20, { previous }).label).toBe('miss');
  });

  it('is not given when the move also loses, or nothing was on offer', () => {
    expect(move(500, -400, { previous }).label).toBe('blunder');
    expect(move(500, 450, { previous }).label).toBe('good');
    expect(move(500, 20).label).toBe('blunder');
    expect(move(500, 20, { previous: { loss: 5, winBefore: 80 } }).label).toBe('blunder');
    expect(move(500, 20, { previous: { loss: 30, winBefore: 84 } }).label).toBe('blunder');
  });
});
