import type { LeftBook, Opening } from './openings.ts';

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

/** One move of a line that can be shown on the board. */
export interface LineMove {
  san: string;
  uci: string;
  fen: string;
}

export interface Explanation {
  motif: string;
  text: string;
}

export interface MoveReview {
  ply: number;
  side: Side;
  san: string;
  uci: string;
  bestUci: string;
  bestSan: string;
  /** The engine's main line from the position before the move. */
  bestLine: LineMove[];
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
  explanation: Explanation | null;
}

export interface ReviewSummary {
  /** Null when a player made no move that counts. */
  accuracy: Record<Side, number | null>;
  counts: Record<Side, Record<MoveLabel, number>>;
  /** Plies with the largest losses, worst first. */
  keyMoments: number[];
  opening: Opening | null;
  leftBook: LeftBook | null;
}

export interface GameReview {
  game: GameRecord;
  moves: MoveReview[];
  /** White's-view score of every position, P0 to Pn. */
  scores: Score[];
  summary: ReviewSummary;
}
