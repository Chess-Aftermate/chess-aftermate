import { ENGINE_CONFIG } from './config.ts';
import type { RunOptions, Searcher } from './pool.ts';
import type { SearchRequest, SearchResult } from './uci.ts';

interface Engine extends Searcher {
  dispose(): void;
}

/**
 * Starts the engines at the first search and keeps them for the next review: memory from stopped workers
 * lingers, so starting new ones each time adds up (NFR-P8). Runs never overlap.
 */
export class EngineKeeper implements Searcher {
  readonly #start: () => Promise<Engine>;
  readonly #idleMs: number;
  #engine: Engine | null = null;
  #last: Promise<unknown> = Promise.resolve();
  #idle: ReturnType<typeof setTimeout> | undefined;

  constructor(start: () => Promise<Engine>, idleMs: number = ENGINE_CONFIG.idleMs) {
    this.#start = start;
    this.#idleMs = idleMs;
  }

  run(requests: readonly SearchRequest[], options: RunOptions = {}): Promise<SearchResult[]> {
    return this.#afterLast(() => this.#run(requests, options));
  }

  /** Stops the engines once the current run ends. The next run starts new ones. */
  retire(): Promise<void> {
    return this.#afterLast(async () => this.#dispose());
  }

  #afterLast<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#last.then(work);
    this.#last = result.catch(() => {});
    return result;
  }

  async #run(requests: readonly SearchRequest[], options: RunOptions): Promise<SearchResult[]> {
    options.signal?.throwIfAborted();
    clearTimeout(this.#idle);
    try {
      this.#engine ??= await this.#start();
      return await this.#engine.run(requests, options);
    } catch (error) {
      // A cancelled run leaves the engines healthy. After any other failure, start afresh.
      if (!options.signal?.aborted) this.#dispose();
      throw error;
    } finally {
      this.#idle = setTimeout(() => this.#dispose(), this.#idleMs);
    }
  }

  #dispose(): void {
    clearTimeout(this.#idle);
    this.#engine?.dispose();
    this.#engine = null;
  }
}
