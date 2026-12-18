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

export function parseGameUrl(url: string): GameRef | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || !(CHESSCOM.hosts as readonly string[]).includes(parsed.hostname)) return null;
  for (const { pattern } of SHAPES) {
    const groups = pattern.exec(parsed.pathname)?.groups;
    if (groups?.id) return { id: groups.id, type: groups.type === 'daily' ? 'daily' : 'live' };
  }
  return null;
}
