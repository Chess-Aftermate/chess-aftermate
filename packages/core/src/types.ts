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
  /** The site's id, or a hash of the moves for a pasted game. */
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

/** Phase 1 labels. Brilliant, Great, Miss and Book arrive in Phase 2. */
export const MOVE_LABELS = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder', 'forced'] as const;
export type MoveLabel = (typeof MOVE_LABELS)[number];

export interface MoveReview {
  ply: number;
  side: Side;
  san: string;
  uci: string;
  bestUci: string;
  bestSan: string;
  /** The engine's main line from the position before the move, in SAN. */
  bestLine: string[];
  /** Win percentages for the mover. */
  winBefore: number;
  winAfter: number;
  loss: number;
  accuracy: number;
  label: MoveLabel;
  explanation: string | null;
}

export interface ReviewSummary {
  /** Null when a player made no move that counts. */
  accuracy: Record<Side, number | null>;
  counts: Record<Side, Record<MoveLabel, number>>;
  /** Plies with the largest losses, worst first. */
  keyMoments: number[];
}

export interface GameReview {
  game: GameRecord;
  moves: MoveReview[];
  /** White's-view score of every position, P0 to Pn. */
  scores: Score[];
  summary: ReviewSummary;
}
