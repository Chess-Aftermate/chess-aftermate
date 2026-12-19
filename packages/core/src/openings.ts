import { Chess } from 'chess.js';
import { hashNumber } from './hash.ts';
import type { GamePosition } from './positions.ts';

const OPENINGS_CONFIG = {
  /** Book moves suggested where a game leaves the book. */
  maxUsual: 3,
  /** Steps of popularity for each doubling of the number of games. A byte then covers any number we can meet. */
  popularitySteps: 10,
} as const;

/** Marks a position without a name of its own. */
const NO_NAME = 0xffff;
/** Each position takes a 32-bit key, a 16-bit name and an 8-bit popularity, stored as three lists in that order. */
const BYTES_PER_POSITION = 7;

export interface Opening {
  eco: string;
  name: string;
}

/** Every position of the opening book. Entry `i` of each list describes the same position. */
export interface OpeningData {
  names: readonly (readonly [eco: string, name: string])[];
  /** Ascending, so a position is found by halving. */
  keys: Uint32Array;
  /** Index in `names`, or `NO_NAME`. */
  nameOf: Uint16Array;
  /** How often strong players reach it, on a logarithmic scale. 0 when it is only part of a named line. */
  popularity: Uint8Array;
}

/** Where a game leaves the opening book, and what strong players usually play there, most popular first. */
export interface LeftBook {
  ply: number;
  usual: string[];
}

export interface BookResult {
  /** Counts from the first move, so a game that starts from another position has none. */
  bookPlies: number;
  opening: Opening | null;
  /** The opening reached by each ply up to `bookPlies`. Null before the first name. */
  openings: (Opening | null)[];
  /** Null when the whole game is in the book, or none of it. */
  leftBook: LeftBook | null;
}

/** Identifies a position, without its move counters. Built the same way by the data script. */
export const openingKey = (fen: string): number => hashNumber(fen.split(' ').slice(0, 4).join(' ')) >>> 0;

/** Writes the lists of `OpeningData` into one block, for the data script. */
export function packOpenings(positions: ReadonlyMap<number, { name?: number; games?: number }>): Uint8Array {
  const sorted = [...positions].sort(([a], [b]) => a - b);
  const bytes = new Uint8Array(sorted.length * BYTES_PER_POSITION);
  const { keys, nameOf, popularity } = unpackOpenings([], bytes.buffer);
  sorted.forEach(([key, { name = NO_NAME, games }], i) => {
    keys[i] = key;
    nameOf[i] = name;
    popularity[i] = games ? 1 + Math.round(OPENINGS_CONFIG.popularitySteps * Math.log2(games)) : 0;
  });
  return bytes;
}

export function unpackOpenings(names: OpeningData['names'], block: ArrayBuffer): OpeningData {
  const count = block.byteLength / BYTES_PER_POSITION;
  return {
    names,
    keys: new Uint32Array(block, 0, count),
    nameOf: new Uint16Array(block, count * 4, count),
    popularity: new Uint8Array(block, count * 6, count),
  };
}

/** Index of a position in the lists, or -1. */
function indexOf({ keys }: OpeningData, fen: string): number {
  const key = openingKey(fen);
  let low = 0;
  let high = keys.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const found = keys[middle]!;
    if (found === key) return middle;
    if (found < key) low = middle + 1;
    else high = middle - 1;
  }
  return -1;
}

function usualMoves(fen: string, data: OpeningData): string[] {
  return new Chess(fen)
    .moves({ verbose: true })
    .map(({ san, after }) => ({ san, popularity: data.popularity[indexOf(data, after)] ?? 0 }))
    .filter(({ popularity }) => popularity > 0)
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, OPENINGS_CONFIG.maxUsual)
    .map(({ san }) => san);
}

/** How far the game follows the book, and the most specific name it reaches (FR-4.2, FR-4.3). */
export function findOpening(positions: readonly GamePosition[], data: OpeningData): BookResult {
  const found = positions.map(({ fen }) => indexOf(data, fen));
  const firstUnknown = found.indexOf(-1);
  const bookPlies = Math.max(0, (firstUnknown < 0 ? positions.length : firstUnknown) - 1);
  const openings = found.map((index): Opening | null => {
    const [eco, name] = data.names[data.nameOf[index] ?? NO_NAME] ?? [];
    return eco && name ? { eco, name } : null;
  });
  return {
    bookPlies,
    opening: openings.findLast((opening) => opening !== null) ?? null,
    openings: openings.slice(0, bookPlies + 1),
    leftBook: firstUnknown > 0 ? { ply: firstUnknown, usual: usualMoves(positions[bookPlies]!.fen, data) } : null,
  };
}
