import { ENGINE_CONFIG } from './config.ts';
import { UciClient, type EngineTransport, type SearchRequest, type SearchResult } from './uci.ts';

export interface RunOptions {
  onResult?: (index: number, result: SearchResult) => void;
  /** Stops the searches early. The run then rejects with the signal's reason. */
  signal?: AbortSignal | undefined;
}

/** What the orchestrator needs from an engine. Tests and other engines can supply their own. */
export interface Searcher {
  run(requests: readonly SearchRequest[], options?: RunOptions): Promise<SearchResult[]>;
}

interface PoolOptions {
  /** Measured speed of one engine, for the watchdog. */
  nps?: number | undefined;
  watchdogMinMs?: number;
}

/** Runs searches on several single-threaded engines, in the order given. */
export class EnginePool implements Searcher {
  readonly #createTransport: () => EngineTransport;
  readonly #clients: UciClient[];
  readonly #nps: number;
  readonly #watchdogMinMs: number;
  #disposed = false;

  private constructor(clients: UciClient[], createTransport: () => EngineTransport, options: PoolOptions) {
    this.#clients = clients;
    this.#createTransport = createTransport;
    this.#nps = options.nps ?? ENGINE_CONFIG.fallbackNps;
    this.#watchdogMinMs = options.watchdogMinMs ?? ENGINE_CONFIG.watchdogMinMs;
  }

  static async start(size: number, createTransport: () => EngineTransport, options: PoolOptions = {}): Promise<EnginePool> {
    const clients = Array.from({ length: size }, () => new UciClient(createTransport()));
    try {
      await Promise.all(clients.map((client) => client.init()));
    } catch (error) {
      clients.forEach((client) => client.dispose());
      throw error;
    }
    return new EnginePool(clients, createTransport, options);
  }

  async run(requests: readonly SearchRequest[], { onResult, signal }: RunOptions = {}): Promise<SearchResult[]> {
    signal?.throwIfAborted();
    const results: SearchResult[] = new Array(requests.length);
    let next = 0;
    let failed = false;
    await Promise.all(
      this.#clients.map(async (_client, slot) => {
        while (next < requests.length && !failed) {
          const index = next++;
          try {
            results[index] = await this.#searchWithRetry(slot, requests[index]!, signal);
          } catch (error) {
            failed = true; // the other engines finish their current search and stop
            throw error;
          }
          onResult?.(index, results[index]);
        }
      }),
    );
    return results;
  }

  dispose(): void {
    this.#disposed = true;
    this.#clients.forEach((client) => client.dispose());
  }

  /** FR-2.6: a crashed or stuck engine is replaced, and its job runs once more. */
  async #searchWithRetry(slot: number, request: SearchRequest, signal?: AbortSignal): Promise<SearchResult> {
    try {
      return await this.#search(slot, request, signal);
    } catch (error) {
      if (this.#disposed || signal?.aborted) throw error;
      this.#clients[slot]!.dispose();
      const replacement = new UciClient(this.#createTransport());
      this.#clients[slot] = replacement;
      await replacement.init();
      return this.#search(slot, request, signal);
    }
  }

  async #search(slot: number, request: SearchRequest, signal?: AbortSignal): Promise<SearchResult> {
    const client = this.#clients[slot]!;
    const expectedMs = (request.nodes / this.#nps) * 1000;
    const limit = Math.max(this.#watchdogMinMs, expectedMs * ENGINE_CONFIG.watchdogFactor);
    const watchdog = setTimeout(() => client.dispose(), limit);
    try {
      return await client.search(request, signal);
    } finally {
      clearTimeout(watchdog);
    }
  }
}
