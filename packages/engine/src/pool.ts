import { ENGINE_CONFIG } from './config.ts';
import { UciClient, type EngineTransport, type SearchRequest, type SearchResult } from './uci.ts';

export interface RunOptions {
  onResult?: (index: number, result: SearchResult) => void;
  /** Stops the searches early. The run then rejects with the signal's reason. */
  signal?: AbortSignal | undefined;
  /** Goes ahead of every run that is waiting. Searches that have begun are finished first. */
  urgent?: boolean | undefined;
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

/** Searches that were asked for together. */
interface Batch {
  requests: readonly SearchRequest[];
  options: RunOptions;
  results: SearchResult[];
  /** How many requests an engine has taken, and how many have their result. */
  taken: number;
  done: number;
  resolve(results: SearchResult[]): void;
  reject(reason: unknown): void;
}

/** Runs searches on several single-threaded engines, in the order given. Runs may overlap. */
export class EnginePool implements Searcher {
  readonly #createTransport: () => EngineTransport;
  readonly #clients: UciClient[];
  readonly #nps: number;
  readonly #watchdogMinMs: number;
  /** Runs with requests that no engine has taken yet. */
  #waiting: Batch[] = [];
  readonly #busy = new Set<number>();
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

  async run(requests: readonly SearchRequest[], options: RunOptions = {}): Promise<SearchResult[]> {
    const { signal, urgent } = options;
    signal?.throwIfAborted();
    if (!requests.length) return [];
    const { promise, resolve, reject } = Promise.withResolvers<SearchResult[]>();
    const batch: Batch = { requests, options, results: new Array(requests.length), taken: 0, done: 0, resolve, reject };
    const cancel = (): void => this.#abandon(batch, signal!.reason);
    signal?.addEventListener('abort', cancel, { once: true });
    if (urgent) this.#waiting.unshift(batch);
    else this.#waiting.push(batch);
    this.#clients.forEach((_client, slot) => {
      if (!this.#busy.has(slot)) void this.#work(slot);
    });
    return promise.finally(() => signal?.removeEventListener('abort', cancel));
  }

  dispose(): void {
    this.#disposed = true;
    this.#clients.forEach((client) => client.dispose());
  }

  /** One engine takes searches until none is waiting. */
  async #work(slot: number): Promise<void> {
    this.#busy.add(slot);
    for (let batch = this.#waiting[0]; batch; batch = this.#waiting[0]) {
      const index = batch.taken++;
      if (batch.taken === batch.requests.length) this.#remove(batch);
      try {
        const result = await this.#searchWithRetry(slot, batch.requests[index]!, batch.options.signal);
        batch.results[index] = result;
        batch.options.onResult?.(index, result);
        if (++batch.done === batch.requests.length) batch.resolve(batch.results);
      } catch (error) {
        this.#abandon(batch, error);
      }
    }
    this.#busy.delete(slot);
  }

  /** Ends a run early. Its searches that have begun end on their own. */
  #abandon(batch: Batch, reason: unknown): void {
    this.#remove(batch);
    batch.reject(reason);
  }

  #remove(batch: Batch): void {
    this.#waiting = this.#waiting.filter((other) => other !== batch);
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
