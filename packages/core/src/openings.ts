import { hashText } from './hash.ts';
import type { GamePosition } from './positions.ts';

/** Position keys to an index in `names`, or -1 for a position inside a named line. */
export interface OpeningData {
  names: [eco: string, name: string][];
  positions: Record<string, number>;
}

export interface Opening {
  eco: string;
  name: string;
}

/** Identifies a position, without its move counters. Built the same way by the data script. */
export const openingKey = (fen: string): string => hashText(fen.split(' ').slice(0, 4).join(' '));

/**
 * How far the game follows known opening lines, and the most specific name it reaches (FR-4.2, FR-4.3).
 * `bookPlies` counts from the first move, so a game that starts from another position has none.
 */
export function findOpening(positions: readonly GamePosition[], data: OpeningData): { bookPlies: number; opening: Opening | null } {
  const entries = positions.map(({ fen }) => data.positions[openingKey(fen)]);
  const firstUnknown = entries.findIndex((entry, ply) => ply > 0 && entry === undefined);
  const bookPlies = entries[0] === undefined ? 0 : (firstUnknown < 0 ? positions.length : firstUnknown) - 1;
  const named = entries.findLast((entry) => entry !== undefined && entry >= 0);
  const found = named === undefined ? undefined : data.names[named];
  return { bookPlies, opening: found ? { eco: found[0], name: found[1] } : null };
}
