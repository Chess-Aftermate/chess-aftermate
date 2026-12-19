import { ENGINE_CONFIG } from './config.ts';
import type { RunOptions, Searcher } from './pool.ts';
import type { SearchRequest, SearchResult } from './uci.ts';

interface Engine extends Searcher {
  dispose(): void;
}

/** Engines that run together, and how many runs use them now. */
interface Crew {
  engine: Promise<Engine>;
  runs: number;
  retired: boolean;
}

/**
 * Starts the engines at the first search and keeps them for the next review: memory from stopped workers
 * lingers, so starting new ones each time adds up (NFR-P8). Runs may overlap.
 */
export class EngineKeeper implements Searcher {
  readonly #start: () => Promise<Engine>;
  readonly #idleMs: number;
  #crew: Crew | null = null;
  #idle: ReturnType<typeof setTimeout> | undefined;

  constructor(start: () => Promise<Engine>, idleMs: number = ENGINE_CONFIG.idleMs) {
    this.#start = start;
    this.#idleMs = idleMs;
  }

  async run(requests: readonly SearchRequest[], options: RunOptions = {}): Promise<SearchResult[]> {
    options.signal?.throwIfAborted();
    clearTimeout(this.#idle);
    const crew = (this.#crew ??= { engine: this.#start(), runs: 0, retired: false });
    crew.runs++;
    try {
      const engine = await crew.engine;
      return await engine.run(requests, options);
    } catch (error) {
      // A cancelled run leaves the engines healthy. After any other failure, start afresh.
      if (!options.signal?.aborted) this.#retire(crew);
      throw error;
    } finally {
      crew.runs--;
      this.#rest(crew);
    }
  }

  /** The next run starts new engines. These ones stop when their last run ends. */
  retire(): void {
    if (!this.#crew) return;
    const crew = this.#crew;
    this.#retire(crew);
    this.#rest(crew);
  }

  #retire(crew: Crew): void {
    crew.retired = true;
    if (this.#crew === crew) this.#crew = null;
  }

  /** Called whenever engines may have nothing left to do. */
  #rest(crew: Crew): void {
    if (crew.runs) return;
    clearTimeout(this.#idle);
    if (crew.retired) void crew.engine.then((engine) => engine.dispose(), () => {});
    else this.#idle = setTimeout(() => this.retire(), this.#idleMs);
  }
}
