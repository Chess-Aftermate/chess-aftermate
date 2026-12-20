import { describe, expect, it } from 'vitest';
import { tellStory, type MoveLabel, type MoveReview, type Score } from '../src/index.ts';

/** Centipawns for about 50, 60, 80 and 95 percent. Negative numbers favour Black. */
const [LEVEL, BETTER, WINNING, WON] = [0, 110, 380, 800] as const;

/** A game from White's-view scores. `weak` names the moves that were weak, by ply. */
function game(cps: number[], result: string, weak: Record<number, [label: MoveLabel, loss: number]> = {}) {
  const scores: Score[] = cps.map((cp) => ({ cp }));
  const moves = cps.slice(1).map((_, i) => {
    const [label, loss] = weak[i + 1] ?? ['best', 0];
    return { ply: i + 1, side: i % 2 ? 'b' : 'w', san: `m${i + 1}`, label, loss } as MoveReview;
  });
  return tellStory({ moves, scores, result });
}

describe('tellStory', () => {
  it('names the move that decided a close game', () => {
    const story = game([LEVEL, LEVEL, BETTER, LEVEL, WINNING, WON], '1-0', { 4: ['blunder', 30] });
    expect(story).toEqual({ text: 'The game was close until 2... m4, a blunder that decided it for White.', plies: [4] });
  });

  it('remembers the best chance the loser let go', () => {
    const story = game([LEVEL, LEVEL, WINNING, LEVEL, LEVEL, -WON, -WON], '0-1', { 3: ['miss', 30], 5: ['mistake', 18] });
    expect(story.text).toBe(
      'The game went back and forth until 3. m5, a mistake that decided it for Black. White had been winning before 2. m3.',
    );
    expect(story.plies).toEqual([5, 3]);
  });

  it('says when the loser had been winning almost all the time', () => {
    const story = game([LEVEL, WON, WON, WON, WON, WON, WON, -WON], '0-1', { 7: ['blunder', 90] });
    expect(story.text).toBe('White was winning for most of the game, until 4. m7, a blunder that decided it for Black.');
  });

  it('does not blame one move for a slow decline', () => {
    const story = game([LEVEL, LEVEL, BETTER, BETTER, WINNING, WON], '1-0', { 4: ['inaccuracy', 8] });
    expect(story).toEqual({
      text: 'The game was close until about move 2. White then took over step by step, without one big mistake.',
      plies: [],
    });
  });

  it('knows a win on time from a win on the board', () => {
    expect(game([LEVEL, LEVEL, WON], '0-1').text).toBe('Black won the game, but White was winning on the board at the end.');
    expect(game([LEVEL, LEVEL, LEVEL], '1-0').text).toBe('White won the game, but the position was still level on the board at the end.');
    expect(game([WON, WON], '1-0').text).toBe('White was winning from the first move.');
  });

  it('tells a fair draw from a win thrown away', () => {
    expect(game([LEVEL, BETTER, LEVEL], '1/2-1/2').text).toBe('A fair draw: neither side was ever close to winning.');
    const wasted = game([LEVEL, LEVEL, WON, LEVEL], '1/2-1/2', { 3: ['blunder', 45] });
    expect(wasted).toEqual({ text: 'White was winning after move 1, and gave the win away with 2. m3.', plies: [3] });
    expect(game([LEVEL, LEVEL, WON, WINNING, BETTER], '1/2-1/2').text).toBe('White was winning after move 1, but the game ended in a draw.');
  });
});
