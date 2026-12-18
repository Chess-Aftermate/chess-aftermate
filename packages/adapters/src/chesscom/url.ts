import { CHESSCOM } from './config.ts';

export type GameType = 'live' | 'daily';

export interface GameRef {
  id: string;
  /** Types to try, in order. `/game/{id}` does not say which one it is. */
  types: GameType[];
}

/** Recognises the URL shapes in FR-1.1. Trailing segments such as `/review` are allowed. */
const SHAPES: { pattern: RegExp; types?: GameType[] }[] = [
  { pattern: /^\/(?:analysis\/)?game\/(?<type>live|daily)\/(?<id>\d+)(?:\/|$)/ },
  { pattern: /^\/live\/game\/(?<id>\d+)(?:\/|$)/, types: ['live'] },
  { pattern: /^\/game\/(?<id>\d+)(?:\/|$)/, types: ['live', 'daily'] },
];

export function parseGameUrl(url: string): GameRef | null {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  if (parsed?.protocol !== 'https:' || !(CHESSCOM.hosts as readonly string[]).includes(parsed.hostname)) return null;
  for (const { pattern, types } of SHAPES) {
    const groups = pattern.exec(parsed.pathname)?.groups;
    if (groups?.id) return { id: groups.id, types: types ?? [groups.type as GameType] };
  }
  return null;
}
