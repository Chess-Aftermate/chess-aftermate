import { describe, expect, it } from 'vitest';
import { firstSentence, formatClock, formatDay, formatResult, formatScore, formatSpent, formatTimeControl, plural } from '../lib/format.ts';

describe('format', () => {
  it('writes times the way chess sites do', () => {
    expect(['600', '180+2', '30', '90+1', '1/86400'].map(formatTimeControl)).toEqual(['10+0', '3+2', '0:30', '1:30+1', '1/86400']);
    expect([0, 9.9, 598.7, 3661].map(formatClock)).toEqual(['0:00', '0:09', '9:58', '1:01:01']);
    expect([0.84, 9.96, 12.4, 95].map(formatSpent)).toEqual(['0.8 s', '10.0 s', '12 s', '1:35']);
  });

  it('writes scores from White’s view', () => {
    expect([{ cp: 130 }, { cp: -42 }, { cp: 0 }, { mate: 3 }, { mate: -2 }].map(formatScore)).toEqual(['+1.3', '-0.4', '0.0', 'M3', '-M2']);
  });

  it('writes results with a proper dash', () => {
    expect(['1-0', '0-1', '1/2-1/2'].map(formatResult)).toEqual(['1–0', '0–1', '½–½']);
  });

  it('counts days by the calendar, and gives the date after a week', () => {
    const now = new Date(2026, 11, 19, 0, 30).getTime();
    const before = (days: number, hours = 0) => new Date(2026, 11, 19 - days, 23 - hours).getTime();
    expect(formatDay(now, now)).toBe('Today');
    expect(formatDay(before(1), now)).toBe('Yesterday');
    expect(formatDay(before(6, 20), now)).toBe('6 days ago');
    expect(formatDay(before(8), now)).toBe('11 Dec 2026');
  });

  it('cuts a text after its first sentence, and not after a move number', () => {
    expect(firstSentence('Allows Re8, attacking the pawn on e4. The game was level.')).toBe('Allows Re8, attacking the pawn on e4.');
    expect(firstSentence('After 24. Rxh7+ the king is lost. Better was Qh2+.')).toBe('After 24. Rxh7+ the king is lost.');
    expect(firstSentence('The only legal move.')).toBe('The only legal move.');
    expect(firstSentence('')).toBe('');
  });

  it('gets plurals right', () => {
    expect([plural(1, 'mistake'), plural(2, 'mistake'), plural(0, 'try', 'tries')]).toEqual(['1 mistake', '2 mistakes', '0 tries']);
  });
});
