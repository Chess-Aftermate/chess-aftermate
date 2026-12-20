import type { EngineLine } from '@aftermate/core';
import { ENGINE_CONFIG } from './config.ts';

export interface SearchRequest {
  fen: string;
  nodes: number;
  multipv: number;
}

export interface SearchResult {
  /** What was asked for. A saved result may come from a larger search than the one requested. */
  request: SearchRequest;
  bestMove: string;
  nodes: number;
  lines: EngineLine[];
}

export interface InfoLine extends EngineLine {
  nodes: number;
  seldepth: number;
  nps: number;
  /** The score is only a lower or upper bound, as when a search stops part-way through a depth. */
  bound: boolean;
}

/** One running engine process: a Web Worker in the browser, a child process in Node. */
export interface EngineTransport {
  send(command: string): void;
  listen(onLine: (line: string) => void, onError: (error: Error) => void): void;
  terminate(): void;
}

const SCORE = /\bscore (cp|mate) (-?\d+)/;

/** Parses a scored `info` line. Scores come from the side to move and are flipped to White's view. */
export function parseInfo(line: string, blackToMove: boolean): InfoLine | null {
  if (!line.startsWith('info ')) return null;
  const score = SCORE.exec(line);
  const pv = / pv (.+)$/.exec(line);
  if (!score || !pv) return null;
  const field = (name: string): number => Number(new RegExp(` ${name} (\\d+)`).exec(line)?.[1] ?? 0);
  const raw = Number(score[2]);
  // `raw && -raw` avoids -0.
  const value = blackToMove ? raw && -raw : raw;
  return {
    multipv: field('multipv') || 1,
    depth: field('depth'),
    seldepth: field('seldepth'),
    nodes: field('nodes'),
    nps: field('nps'),
    bound: /\b(lower|upper)bound\b/.test(line),
    score: score[1] === 'mate' ? { mate: value } : { cp: value },
    pv: pv[1]!.trim().split(/\s+/),
  };
}

interface Waiter {
  onLine(line: string): boolean;
  reject(error: Error): void;
}

/** Drives one engine over UCI. Searches must not overlap; EnginePool takes care of that. */
export class UciClient {
  readonly #transport: EngineTransport;
  #waiter: Waiter | null = null;
  #failure: Error | null = null;
  #multipv = 1;

  constructor(transport: EngineTransport) {
    this.#transport = transport;
    transport.listen(
      (line) => {
        if (this.#waiter?.onLine(line)) this.#waiter = null;
      },
      (error) => this.#fail(error),
    );
  }

  async init(): Promise<void> {
    const timer = setTimeout(() => this.#fail(new Error('Engine did not start in time')), ENGINE_CONFIG.startupTimeoutMs);
    try {
      await this.#sendAndWait(['uci'], (line) => line === 'uciok');
      await this.#sync([`setoption name Hash value ${ENGINE_CONFIG.hashMb}`]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** When `signal` aborts, the search ends early and rejects, and the engine stays usable. */
  async search(request: SearchRequest, signal?: AbortSignal): Promise<SearchResult> {
    const { fen, nodes, multipv } = request;
    const setup = ['ucinewgame'];
    if (multipv !== this.#multipv) {
      setup.push(`setoption name MultiPV value ${multipv}`);
      this.#multipv = multipv;
    }
    // Clearing the hash makes a node-limited search repeatable, whatever this worker ran before (FR-2.5).
    await this.#sync(setup);
    signal?.throwIfAborted();

    const blackToMove = fen.split(' ')[1] === 'b';
    const exact = new Map<number, EngineLine>();
    const bounded = new Map<number, EngineLine>();
    let searched = 0;
    const stop = (): void => this.#transport.send('stop');
    signal?.addEventListener('abort', stop);
    const last = await this.#sendAndWait([`position fen ${fen}`, `go nodes ${nodes}`], (line) => {
      const info = parseInfo(line, blackToMove);
      if (info) {
        searched = Math.max(searched, info.nodes);
        const { multipv: rank, score, depth, pv } = info;
        (info.bound ? bounded : exact).set(rank, { multipv: rank, score, depth, pv });
      }
      return line.startsWith('bestmove');
    }).finally(() => signal?.removeEventListener('abort', stop));
    signal?.throwIfAborted();
    const ranks = [...new Set([...exact.keys(), ...bounded.keys()])].sort((a, b) => a - b);
    return {
      request,
      bestMove: last.split(/\s+/)[1] ?? '(none)',
      nodes: searched,
      lines: ranks.map((rank) => (exact.get(rank) ?? bounded.get(rank))!),
    };
  }

  dispose(): void {
    this.#fail(new Error('Engine stopped'));
    this.#transport.terminate();
  }

  async #sync(commands: string[]): Promise<void> {
    await this.#sendAndWait([...commands, 'isready'], (line) => line === 'readyok');
  }

  #sendAndWait(commands: string[], isDone: (line: string) => boolean): Promise<string> {
    if (this.#failure) return Promise.reject(this.#failure);
    if (this.#waiter) return Promise.reject(new Error('Engine is busy'));
    return new Promise((resolve, reject) => {
      this.#waiter = {
        reject,
        onLine: (line) => {
          const done = isDone(line);
          if (done) resolve(line);
          return done;
        },
      };
      for (const command of commands) this.#transport.send(command);
    });
  }

  #fail(error: Error): void {
    this.#failure ??= error;
    this.#waiter?.reject(error);
    this.#waiter = null;
  }
}
