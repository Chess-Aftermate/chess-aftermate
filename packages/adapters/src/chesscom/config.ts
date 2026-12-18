import type { GameType } from './url.ts';

/** Every chess.com address and page selector the extension depends on (NFR-M2). */
export const CHESSCOM = {
  hosts: ['www.chess.com', 'chess.com'],
  callbackUrl: (type: GameType, id: string) => `https://www.chess.com/callback/${type}/game/${id}`,
  apiOrigin: 'https://api.chess.com/',
  playerUrl: (username: string) => `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}/games`,
  /** Player links on a game page. Language-independent, and never touches the board. */
  memberLinkSelector: 'a[href*="/member/"]',
} as const;

/** Limits on the public API search, which must stay small: one game, at human speed. */
export const SEARCH = {
  /** The page can link more people than the two players. */
  maxPlayers: 3,
  /** The newest months to look in when the date of the game is unknown. */
  newestMonths: 2,
  /** A game this close to a month boundary may be filed under the next month. */
  boundaryHours: 24,
} as const;

export const HTTP = { timeoutMs: 5_000, retryDelayMs: 1_000 } as const;
