import type { GameType } from './url.ts';

/** Every chess.com address and page selector the extension depends on (NFR-M2). */
export const CHESSCOM = {
  hosts: ['www.chess.com', 'chess.com'],
  callbackUrl: (type: GameType, id: string) => `https://www.chess.com/callback/${type}/game/${id}`,
  archivesUrl: (username: string) =>
    `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}/games/archives`,
  /** Player links on a game page. Language-independent, and never touches the board. */
  memberLinkSelector: 'a[href*="/member/"]',
} as const;

export const HTTP = { timeoutMs: 5_000, retryDelayMs: 1_000 } as const;
