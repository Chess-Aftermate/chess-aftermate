import { other, SIDE_NAME } from './board.ts';
import { bucket } from './classify.ts';
import { formatMove } from './notation.ts';
import type { MoveReview, Score, Side } from './types.ts';
import { winFor } from './winprob.ts';

const STORY_CONFIG = {
  /** A move must give up this much to be named as the one that turned the game. */
  minTurn: 10,
  /** Winning chances worth mentioning when they were let go. */
  chance: 75,
  /** Share of the positions before the turn in which one side must be winning for "most of the game". */
  mostOfGame: 0.6,
} as const;

/** What decided a game, and the moves that the text names, in order. */
export interface Story {
  text: string;
  plies: number[];
}

interface Played {
  moves: readonly MoveReview[];
  /** White's-view score of every position, P0 to Pn. */
  scores: readonly Score[];
  result: string;
}

const moveName = ({ ply, san }: MoveReview): string => formatMove(ply, san);
const LABEL_TEXT: Partial<Record<MoveReview['label'], string>> = {
  blunder: 'a blunder',
  mistake: 'a mistake',
  miss: 'a missed chance',
  inaccuracy: 'an inaccuracy',
};

/** The worst move of `side` between two plies, if it gave up enough to mention. */
function worstMove(moves: readonly MoveReview[], side: Side, from: number, to: number): MoveReview | null {
  const own = moves.filter((move) => move.side === side && move.ply > from && move.ply <= to && move.loss >= STORY_CONFIG.minTurn);
  return own.reduce<MoveReview | null>((worst, move) => (worst && worst.loss >= move.loss ? worst : move), null);
}

/**
 * The game in two or three sentences: how it stood, the move that turned it, and the best chance let go.
 * Works from the engine's scores alone, so it says nothing about time or resignation.
 */
export function tellStory({ moves, scores, result }: Played): Story {
  const winner: Side | null = result === '1-0' ? 'w' : result === '0-1' ? 'b' : null;
  return winner ? decided(moves, scores, winner) : drawn(moves, scores);
}

function decided(moves: readonly MoveReview[], scores: readonly Score[], winner: Side): Story {
  const loser = other(winner);
  const wins = scores.map((score) => winFor(winner, score));
  const last = wins.length - 1;
  if (bucket(wins[last]!) !== 'winning') {
    const standing = bucket(wins[last]!) === 'losing' ? `${SIDE_NAME[loser]} was winning` : 'the position was still level';
    return { text: `${SIDE_NAME[winner]} won the game, but ${standing} on the board at the end.`, plies: [last] };
  }
  // The last time the winner was not yet winning. The next move decided the game.
  const until = wins.findLastIndex((win) => bucket(win) !== 'winning');
  if (until < 0) return { text: `${SIDE_NAME[winner]} was winning from the first move.`, plies: [] };

  // The loser's best chance: the last time it was clearly winning, and the move that gave it away.
  const chance = wins.findLastIndex((win, ply) => ply <= until && 100 - win >= STORY_CONFIG.chance);
  const wasted = chance >= 0 ? worstMove(moves, loser, chance, until) : null;
  const before = wins.slice(0, until + 1);
  const ledMost = before.filter((win) => bucket(win) === 'losing').length >= before.length * STORY_CONFIG.mostOfGame;

  const turn = moves[until];
  const isOneMove = turn?.side === loser && turn.loss >= STORY_CONFIG.minTurn;
  const moment = isOneMove ? moveName(turn) : `about move ${Math.ceil((until + 1) / 2)}`;
  const start = ledMost ? `${SIDE_NAME[loser]} was winning for most of the game, until` : `The game ${wasted ? 'went back and forth' : 'was close'} until`;
  const kind = isOneMove ? (LABEL_TEXT[turn.label] ?? 'the move') : '';
  const sentences = [
    isOneMove ? `${start} ${moment}, ${kind} that decided it for ${SIDE_NAME[winner]}.` : `${start} ${moment}.`,
    ...(isOneMove ? [] : [`${SIDE_NAME[winner]} then took over step by step, without one big mistake.`]),
    ...(wasted ? [`${SIDE_NAME[loser]} had been winning before ${moveName(wasted)}.`] : []),
  ];
  return { text: sentences.join(' '), plies: [...(isOneMove ? [turn.ply] : []), ...(wasted ? [wasted.ply] : [])] };
}

function drawn(moves: readonly MoveReview[], scores: readonly Score[]): Story {
  const best = scores.reduce<{ ply: number; side: Side; win: number }>(
    (found, score, ply) => {
      for (const side of ['w', 'b'] as const) if (winFor(side, score) > found.win) found = { ply, side, win: winFor(side, score) };
      return found;
    },
    { ply: 0, side: 'w', win: 0 },
  );
  if (best.win < STORY_CONFIG.chance) return { text: 'A fair draw: neither side was ever close to winning.', plies: [] };
  const wasted = worstMove(moves, best.side, best.ply, moves.length);
  const start = `${SIDE_NAME[best.side]} was winning after move ${Math.max(1, Math.ceil(best.ply / 2))}`;
  if (!wasted) return { text: `${start}, but the game ended in a draw.`, plies: [best.ply] };
  return { text: `${start}, and gave the win away with ${moveName(wasted)}.`, plies: [wasted.ply] };
}
