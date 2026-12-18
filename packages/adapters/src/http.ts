import { HTTP } from './chesscom/config.ts';

export type FetchFailure = 'timeout' | 'network' | 'blocked' | 'http' | 'not-json';

export class FetchError extends Error {
  override name = 'FetchError';
  readonly code: FetchFailure;
  readonly status: number | undefined;

  constructor(code: FetchFailure, message: string, status?: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export interface HttpClient {
  getJson(url: string): Promise<unknown>;
}

interface HttpOptions {
  fetch: typeof fetch;
  timeoutMs?: number;
  retryDelayMs?: number;
}

const isRetryable = (error: unknown): boolean =>
  error instanceof FetchError && error.status !== undefined && (error.status === 429 || error.status >= 500);

/** One request at a time per host, a timeout, and one retry on 429 or 5xx (FR-1.4). */
export function createHttpClient(options: HttpOptions): HttpClient {
  const { timeoutMs = HTTP.timeoutMs, retryDelayMs = HTTP.retryDelayMs } = options;
  const queues = new Map<string, Promise<unknown>>();

  async function request(url: string): Promise<unknown> {
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      // The user's own chess.com session, as when their browser opens the page.
      const response = await options.fetch(url, { signal, credentials: 'include', headers: { accept: 'application/json' } });
      if (response.headers.get('cf-mitigated') === 'challenge') {
        // A bot check. It is for the user to pass on the site itself; never retried or worked around.
        throw new FetchError('blocked', 'chess.com asked for a browser check', response.status);
      }
      if (!response.ok) throw new FetchError('http', `HTTP ${response.status}`, response.status);
      const body = await response.text();
      try {
        return JSON.parse(body) as unknown;
      } catch {
        throw new FetchError('not-json', 'The response was not JSON', response.status);
      }
    } catch (error) {
      if (error instanceof FetchError) throw error;
      if (signal.aborted) throw new FetchError('timeout', `No answer within ${timeoutMs} ms`);
      throw new FetchError('network', error instanceof Error ? error.message : String(error));
    }
  }

  async function withRetry(url: string): Promise<unknown> {
    try {
      return await request(url);
    } catch (error) {
      if (!isRetryable(error) || (error as FetchError).code === 'blocked') throw error;
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      return request(url);
    }
  }

  return {
    getJson(url) {
      const host = new URL(url).host;
      const result = (queues.get(host) ?? Promise.resolve()).then(() => withRetry(url));
      queues.set(host, result.catch(() => undefined));
      return result;
    },
  };
}
