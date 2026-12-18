import { UciClient, type EngineTransport, type SearchRequest, type SearchResult } from './uci.ts';

/**
 * Runs searches on several single-threaded engines, in the order given.
 * Phase 0 version: the watchdog, restart and requeue of FR-2.6 arrive in Phase 1.
 */
export class EnginePool {
  readonly #clients: UciClient[];

  private constructor(clients: UciClient[]) {
    this.#clients = clients;
  }

  static async start(size: number, createTransport: () => EngineTransport): Promise<EnginePool> {
    const clients = Array.from({ length: size }, () => new UciClient(createTransport()));
    try {
      await Promise.all(clients.map((client) => client.init()));
    } catch (error) {
      clients.forEach((client) => client.dispose());
      throw error;
    }
    return new EnginePool(clients);
  }

  get size(): number {
    return this.#clients.length;
  }

  async run(requests: readonly SearchRequest[], onResult?: (index: number) => void): Promise<SearchResult[]> {
    const results: SearchResult[] = new Array(requests.length);
    let next = 0;
    await Promise.all(
      this.#clients.map(async (client) => {
        while (next < requests.length) {
          const index = next++;
          results[index] = await client.search(requests[index]!);
          onResult?.(index);
        }
      }),
    );
    return results;
  }

  dispose(): void {
    this.#clients.forEach((client) => client.dispose());
  }
}
