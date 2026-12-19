import type { Searcher } from './pool.ts';
import type { SearchRequest, SearchResult } from './uci.ts';

/** Saved search results. A cache may forget anything at any time. */
export interface ResultCache {
  /** One entry per request, in order. Missing unless a search at least as large has been saved. */
  read(requests: readonly SearchRequest[]): Promise<(SearchResult | undefined)[]>;
  write(result: SearchResult): void;
}

/** Whether a search with `done` limits answers one with `asked` limits (FR-7.2). */
export const covers = (done: Omit<SearchRequest, 'fen'>, asked: Omit<SearchRequest, 'fen'>): boolean =>
  done.nodes >= asked.nodes && done.multipv >= asked.multipv;

/** Answers from the cache where it can, and asks the engine only for the rest. */
export function withCache(engine: Searcher, cache: ResultCache): Searcher {
  return {
    async run(requests, { onResult, signal } = {}) {
      const results = await cache.read(requests).catch(() => requests.map(() => undefined));
      signal?.throwIfAborted();
      const missing = requests.flatMap((_request, index) => (results[index] ? [] : [index]));
      results.forEach((result, index) => result && onResult?.(index, result));
      if (!missing.length) return results as SearchResult[];
      const found = await engine.run(
        missing.map((index) => requests[index]!),
        {
          signal,
          onResult: (i, result) => {
            cache.write(result);
            onResult?.(missing[i]!, result);
          },
        },
      );
      found.forEach((result, i) => (results[missing[i]!] = result));
      return results as SearchResult[];
    },
  };
}
