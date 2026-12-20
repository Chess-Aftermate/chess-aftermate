import { CHESSCOM } from './config.ts';

export type GameType = 'live' | 'daily';

export interface GameRef {
  id: string;
  /** Daily games are recognised but not supported yet (FR-1.7). */
  type: GameType;
}

/** Recognises the URL shapes in FR-1.1. Trailing segments such as `/review` are allowed. */
const SHAPES: { pattern: RegExp }[] = [
  { pattern: /^\/(?:analysis\/)?game\/(?<type>live|daily)\/(?<id>\d+)(?:\/|$)/ },
  { pattern: /^\/(?:live\/)?game\/(?<id>\d+)(?:\/|$)/ },
];

/** Where games are started and played, with or without a number in the address. */
const PLAY_PAGES = /^\/(?:play|live|game)(?:\/|$)/;

export function parseGameUrl(url: string): GameRef | null {
  const path = pathOnSite(url);
  if (!path) return null;
  for (const { pattern } of SHAPES) {
    const groups = pattern.exec(path)?.groups;
    if (groups?.id) return { id: groups.id, type: groups.type === 'daily' ? 'daily' : 'live' };
  }
  return null;
}

/** Pages where somebody could be playing. A game page counts, because its address does not tell whether the game is over. */
export function mayBePlaying(url: string): boolean {
  const path = pathOnSite(url);
  return path !== null && (PLAY_PAGES.test(path) || parseGameUrl(url) !== null);
}

/** The path of a page on the site, or null for any other page. */
function pathOnSite(url: string): string | null {
  if (!URL.canParse(url)) return null;
  const { protocol, hostname, pathname } = new URL(url);
  return protocol === 'https:' && (CHESSCOM.hosts as readonly string[]).includes(hostname) ? pathname : null;
}
