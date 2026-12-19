import type { BookResult } from './openings.ts';
import type { Phase } from './phases.ts';

export type Side = 'w' | 'b';

/** White's point of view (FR-2.8). */
export type Score = { cp: number } | { mate: number };

export interface EngineLine {
  multipv: number;
  score: Score;
  depth: number;
  /** UCI moves. */
  pv: string[];
}

export type GameSource = 'callback' | 'pubapi' | 'manual';

export interface Player {
  name: string;
  rating?: number;
}

export interface GameRecord {
  site: 'chess.com' | 'pgn';
  /** The site's id, or a hash of the text for a pasted game. */
  gameId: string;
  white: Player;
  black: Player;
  result: string;
  /** Such as `600` or `180+2`. */
  timeControl?: string;
  startFen?: string;
  movesUci: string[];
  /** Seconds left after each ply. */
  clocks?: number[];
  /** The side shown at the bottom of the board on the site. */
  bottom?: Side;
  source: GameSource;
}

/** In the order the summary lists them (FR-6.5). */
export const MOVE_LABELS = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
  'forced',
] as const;
export type MoveLabel = (typeof MOVE_LABELS)[number];

export interface Explanation {
  motif: string;
  /** What the move does, or what is wrong with it. */
  text: string;
  /** What to play instead, and why. Null when nothing was better. */
  better: string | null;
}

export interface MoveReview {
  ply: number;
  side: Side;
  san: string;
  uci: string;
  bestUci: string;
  bestSan: string;
  /** Win percentages for the mover. */
  winBefore: number;
  winAfter: number;
  loss: number;
  /** How much worse the search after the move rates it than the search before did. Large when the two disagree. */
  drift: number;
  accuracy: number;
  label: MoveLabel;
  /** A label that needs a deeper search before it can be given. Only set while provisional. */
  candidate: MoveLabel | null;
  /** Both positions around the move have had the deeper search. */
  deep: boolean;
}

export interface ReviewSummary {
  /** Null when a player made no move that counts. */
  accuracy: Record<Side, number | null>;
  /** The same, for the moves of one phase of the game. */
  phases: Record<Phase, Record<Side, number | null>>;
  counts: Record<Side, Record<MoveLabel, number>>;
  /** Plies with the largest losses, worst first. */
  keyMoments: number[];
}

export interface GameReview {
  game: GameRecord;
  moves: MoveReview[];
  /** White's-view score of every position, P0 to Pn. */
  scores: Score[];
  /** The engine's best lines from every position, best first. Empty where the game has ended. */
  lines: EngineLine[][];
  book: BookResult;
  summary: ReviewSummary;
}
