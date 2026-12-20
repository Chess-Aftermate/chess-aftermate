import { CLASSIFY_CONFIG, CRITICAL_CONFIG, hashText, REVIEW_CONFIG, type EngineLine, type GameReview } from '@aftermate/core';
import { covers, MODES, PASS_1, PASS_2, PASS_2_LIMITS, type Mode, type ResultCache } from '@aftermate/engine';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

/** Identifies the engine's results. Change it with the engine files. */
const ENGINE_BUILD = 'stockfish-19-lite-single';
/** Change it when reviews come out differently for a reason the configs do not show: opening data, or the shape of a review. */
const REVIEW_VERSION = 3;
const LIMITS = { reviews: 500, positions: 50_000 } as const;

export interface SavedReview {
  key: string;
  mode: Mode;
  savedAt: number;
  review: GameReview;
}

interface SavedPosition {
  key: string;
  nodes: number;
  multipv: number;
  bestMove: string;
  lines: EngineLine[];
  usedAt: number;
}

interface Schema extends DBSchema {
  reviews: { key: string; value: SavedReview; indexes: { age: number } };
  positions: { key: string; value: SavedPosition; indexes: { age: number } };
}

let connection: Promise<IDBPDatabase<Schema>> | null = null;
function database(): Promise<IDBPDatabase<Schema>> {
  connection ??= openDB<Schema>('reviews', 1, {
    upgrade(db) {
      db.createObjectStore('reviews', { keyPath: 'key' }).createIndex('age', 'savedAt');
      db.createObjectStore('positions', { keyPath: 'key' }).createIndex('age', 'usedAt');
    },
  });
  return connection;
}

/** Changes whenever the same game could get a different review. Leaves out the machine's speed on purpose. */
const configHash = (mode: Mode): string =>
  hashText(
    JSON.stringify([
      chrome.runtime.getManifest().version,
      ENGINE_BUILD,
      REVIEW_VERSION,
      [PASS_1, PASS_2, PASS_2_LIMITS, MODES[mode]],
      [CLASSIFY_CONFIG, CRITICAL_CONFIG, REVIEW_CONFIG],
    ]),
  );

/** `gameKey` is `site:gameId`. */
const reviewKey = (gameKey: string, mode: Mode): string => `${gameKey}:${configHash(mode)}`;
const DEEPEST_FIRST: readonly Mode[] = ['deep', 'standard', 'fast'];

/** The deepest saved review of a game that is at least as thorough as `mode`. */
export async function findReview(gameKey: string, mode: Mode): Promise<SavedReview | null> {
  const modes = DEEPEST_FIRST.slice(0, DEEPEST_FIRST.indexOf(mode) + 1);
  const store = (await database()).transaction('reviews').store;
  const found = await Promise.all(modes.map((each) => store.get(reviewKey(gameKey, each))));
  return found.find((saved) => saved !== undefined) ?? null;
}

/** The games reviewed last, newest first, each with its newest review. */
export async function recentReviews(limit: number): Promise<SavedReview[]> {
  const found = new Map<string, SavedReview>();
  const index = (await database()).transaction('reviews').store.index('age');
  for (let cursor = await index.openCursor(null, 'prev'); cursor && found.size < limit; cursor = await cursor.continue()) {
    const { site, gameId } = cursor.value.review.game;
    const game = `${site}:${gameId}`;
    if (!found.has(game)) found.set(game, cursor.value);
  }
  return [...found.values()];
}

export async function saveReview(gameKey: string, mode: Mode, review: GameReview): Promise<void> {
  await (await database()).put('reviews', { key: reviewKey(gameKey, mode), mode, savedAt: Date.now(), review });
  await Promise.all([trim('reviews'), trim('positions')]);
}

/** Forgets the oldest entries over the limit (FR-7.1). */
async function trim(name: 'reviews' | 'positions'): Promise<void> {
  const tx = (await database()).transaction(name, 'readwrite');
  let excess = (await tx.store.count()) - LIMITS[name];
  for (let cursor = await tx.store.index('age').openCursor(); cursor && excess > 0; excess--) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}

/** FR-7.3 */
export async function clearSaved(): Promise<void> {
  const tx = (await database()).transaction(['reviews', 'positions'], 'readwrite');
  await Promise.all([tx.objectStore('reviews').clear(), tx.objectStore('positions').clear(), tx.done]);
}

const positionKey = (fen: string): string => `${ENGINE_BUILD}:${fen}`;

/** Engine results for single positions, so a review that was cut short picks up where it stopped (NFR-R3). */
export const positionCache: ResultCache = {
  async read(requests) {
    const tx = (await database()).transaction('positions', 'readwrite');
    const usedAt = Date.now();
    const results = await Promise.all(
      requests.map(async (asked) => {
        const saved = await tx.store.get(positionKey(asked.fen));
        if (!saved || !covers(saved, asked)) return undefined;
        void tx.store.put({ ...saved, usedAt });
        const { nodes, multipv, bestMove, lines } = saved;
        return { request: { fen: asked.fen, nodes, multipv }, bestMove, nodes, lines };
      }),
    );
    await tx.done;
    return results;
  },
  write({ request: { fen, nodes, multipv }, bestMove, lines }) {
    const entry: SavedPosition = { key: positionKey(fen), nodes, multipv, bestMove, lines, usedAt: Date.now() };
    // Losing one result only means searching that position again.
    void database()
      .then((db) => db.put('positions', entry))
      .catch(() => {});
  },
};
