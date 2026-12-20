import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  explainReview,
  findLesson,
  firstSentence,
  parseTimeControl,
  positionsFromUci,
  timeSpent,
  type BookResult,
  type Explanation,
  type GameReview,
  type MoveLabel,
  type MoveReview,
  type Side,
} from '../src/index.ts';

type Weak = [label: MoveLabel, loss: number, explanation?: Partial<Explanation>];
const NO_BOOK: BookResult = { bookPlies: 0, opening: null, openings: [], leftBook: null };

/** White's lesson from a game of 20 moves each. `weak` names the moves that gave something up, by ply. */
function lessonOf(weak: Record<number, Weak>, { clocks, timeControl, book = NO_BOOK }: { clocks?: number[]; timeControl?: string; book?: BookResult } = {}) {
  const moves = Array.from({ length: 40 }, (_, i) => {
    const [label, loss] = weak[i + 1] ?? ['best', 0];
    return { ply: i + 1, side: i % 2 ? 'b' : 'w', san: `m${i + 1}`, label, loss } as MoveReview;
  });
  const explain = (ply: number): Explanation | null => {
    const given = weak[ply]?.[2];
    return given ? { motif: 'generic', text: '', better: null, ...given } : null;
  };
  return findLesson({ game: { ...(clocks && { clocks }), ...(timeControl && { timeControl }) }, moves, side: 'w', book, explain });
}

const takesPawn = { motif: 'loses-material', text: 'Allows Nxd2, which wins a pawn. White is now worse.' };

describe('findLesson', () => {
  it('picks what cost the most in all, not the single worst move', () => {
    const lesson = lessonOf({
      5: ['mistake', 14, takesPawn],
      9: ['blunder', 25, { motif: 'misses-mate', text: 'There was a forced mate.' }],
      11: ['mistake', 16, takesPawn],
      12: ['blunder', 60, { motif: 'allows-mate', text: 'Allows Qh5, checkmate.' }],
    });
    expect(lesson).toMatchObject({ theme: 'reply', plies: [5, 11] });
    expect(lesson.fact).toBe('6. m11 allows Nxd2, which wins a pawn. 3. m5 had the same problem.');
    expect(lesson.habit).toContain('every check, capture and threat');
  });

  it('counts the other moves with the same problem', () => {
    const fact = (count: number) => lessonOf(Object.fromEntries(Array.from({ length: count }, (_, i) => [2 * i + 1, ['mistake', 20 - i, takesPawn]]))).fact;
    expect(fact(1)).toBe('1. m1 allows Nxd2, which wins a pawn.');
    expect(fact(3)).toBe('1. m1 allows Nxd2, which wins a pawn. 2. m3 and one other move had the same problem.');
    expect(fact(5)).toBe('1. m1 allows Nxd2, which wins a pawn. 2. m3 and 3 other moves had the same problem.');
  });

  it('words reasons that do not start with the move', () => {
    expect(lessonOf({ 3: ['miss', 30, { motif: 'misses-mate', text: 'There was a forced mate.' }] }).fact).toBe('2. m3 misses a forced mate.');
    expect(lessonOf({ 3: ['mistake', 30, { motif: 'bad-trade', text: 'The trade leads to a worse ending.' }] }).fact).toBe('2. m3 trades into a worse ending.');
  });

  it('takes the advice from the better move when the played one has no fault of its own', () => {
    const themeFor = (better: string | null) => lessonOf({ 7: ['inaccuracy', 9, { text: 'The game was level.', better }] });
    expect(themeFor('Better was f4, forking the queen and knight.')).toMatchObject({
      theme: 'attack',
      fact: '4. m7 gives ground. Better was f4, forking the queen and knight.',
    });
    expect(themeFor('Better was Qh5, moving the queen out of danger.').theme).toBe('danger');
    expect(themeFor('Better was O-O, getting the king to safety.').theme).toBe('castle');
    expect(themeFor('Better was Ra8, putting the rook on the open a-file.').theme).toBe('plan');
    expect(themeFor(null)).toMatchObject({ theme: 'plan', fact: '4. m7 gives ground.' });
    expect(lessonOf({ 7: ['inaccuracy', 9] }).theme).toBe('plan');
  });

  it('looks at the clock first when most was lost in a hurry', () => {
    // 10 minutes: every move takes 10 seconds, apart from two that took one.
    const clocks = Array.from({ length: 40 }, (_, i) => 600 - 10 * (Math.floor(i / 2) + 1));
    clocks[10] = clocks[8]! - 1;
    clocks[14] = clocks[12]! - 1;
    const weak: Record<number, Weak> = { 11: ['mistake', 18, takesPawn], 15: ['blunder', 24, takesPawn], 17: ['inaccuracy', 8, takesPawn] };
    expect(lessonOf(weak, { clocks, timeControl: '600' })).toMatchObject({
      theme: 'haste',
      fact: '6. m11 and 8. m15 took only a moment, with plenty of time left.',
      plies: [11, 15],
    });
    // Without a starting time, or with one hasty move only, it says nothing about the clock.
    expect(lessonOf(weak, { clocks }).theme).toBe('reply');
    expect(lessonOf({ 11: weak[11]! }, { clocks, timeControl: '600' }).theme).toBe('reply');
  });

  it('knows time trouble', () => {
    const clocks = Array.from({ length: 40 }, (_, i) => Math.max(4, 180 - 12 * Math.floor(i / 2)));
    const lesson = lessonOf({ 31: ['blunder', 30, takesPawn], 35: ['mistake', 15, takesPawn] }, { clocks, timeControl: '180+2' });
    expect(lesson).toMatchObject({ theme: 'trouble', fact: '16. m31 and 18. m35 came with the clock nearly out.' });
  });

  it('finds a next step in a game without mistakes', () => {
    expect(lessonOf({ 9: ['good', 4, { better: 'Slightly better was Rd6, defending the knight on f6.' }] })).toMatchObject({
      theme: 'refine',
      fact: '5. m9 gave up the most. Slightly better was Rd6, defending the knight on f6.',
      plies: [9],
    });
    const left = (ply: number): BookResult => ({ ...NO_BOOK, bookPlies: ply - 1, leftBook: { ply, usual: ['Nf6', 'Bg4'] } });
    expect(lessonOf({}, { book: left(7) })).toMatchObject({ theme: 'book', plies: [7] });
    expect(lessonOf({}, { book: left(7) }).fact).toBe('The known moves ended at move 4, where strong players usually choose Nf6.');
    expect(lessonOf({}, { book: left(8) })).toMatchObject({ theme: 'clean', fact: '', plies: [] });
  });

  it.each([
    ['live-1', 'w', 'reply', '24. Kf1 allows Nxd2+, which wins a pawn. 25. Qe1 and 4 other moves had the same problem.'],
    ['live-1', 'b', 'chance', '24... Qc7 misses a chance to win a pawn. 20... Qb8 had the same problem.'],
    ['live-3', 'b', 'king', '33... Rf7 allows Qxf7#, checkmate. 31... Ke7 and one other move had the same problem.'],
    ['kasparov', 'b', 'refine', '30... Qc4 gave up the most. Slightly better was Rd6, defending the knight on f6.'],
  ] as const)('is concrete about a real game: %s, %s', (name, side, theme, fact) => {
    const { game, moves, lines, scores, book } = JSON.parse(readFileSync(new URL(`./reviews/${name}.json`, import.meta.url), 'utf8')) as GameReview;
    const analysed = positionsFromUci(game.movesUci, game.startFen).map((position, i) => ({ position, lines: lines[i]!, score: scores[i]!, deep: true }));
    const explain = (ply: number) => explainReview(analysed, moves[ply - 1]!, book);
    expect(findLesson({ game, moves, side: side as Side, book, explain })).toMatchObject({ theme, fact });
  });
});

describe('time on the clock', () => {
  it('reads the time control', () => {
    expect(parseTimeControl('600')).toEqual({ base: 600, increment: 0 });
    expect(parseTimeControl('180+2')).toEqual({ base: 180, increment: 2 });
    expect(parseTimeControl('1/259200')).toBeNull();
    expect(parseTimeControl(undefined)).toBeNull();
  });

  it('knows how long a move took', () => {
    const game = { timeControl: '60+1', clocks: [58, 55, 50.5, 56] };
    expect([1, 2, 3, 4, 5].map((ply) => timeSpent(game, ply))).toEqual([3, 6, 8.5, 0, null]);
    expect(timeSpent({ clocks: [58] }, 1)).toBeNull();
    expect(timeSpent({ timeControl: '60' }, 1)).toBeNull();
  });
});

describe('firstSentence', () => {
  it('cuts a text after its first sentence, and not after a move number', () => {
    expect(firstSentence('Allows Re8, attacking the pawn on e4. The game was level.')).toBe('Allows Re8, attacking the pawn on e4.');
    expect(firstSentence('After 24. Rxh7+ the king is lost. Better was Qh2+.')).toBe('After 24. Rxh7+ the king is lost.');
    expect(firstSentence('The only legal move.')).toBe('The only legal move.');
    expect(firstSentence('')).toBe('');
  });
});
