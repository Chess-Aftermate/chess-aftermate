import { describe, expect, it, vi } from 'vitest';
import { EngineKeeper, reviewBudget, withCache, workerCount, type ResultCache, type Searcher, type SearchRequest } from '../src/index.ts';

const request = (fen: string, nodes = 10): SearchRequest => ({ fen, nodes, multipv: 2 });
const answer = (asked: SearchRequest) => ({ request: asked, bestMove: 'a2a3', nodes: asked.nodes, lines: [] });

function fakeEngine() {
  return {
    dispose: vi.fn(),
    run: vi.fn<Searcher['run']>(async (batch, { onResult } = {}) => {
      await new Promise((resolve) => setTimeout(resolve, 2));
      if (batch[0]?.fen === 'crash') throw new Error('crash');
      batch.forEach((asked, i) => onResult?.(i, answer(asked)));
      return batch.map(answer);
    }),
  };
}

describe('EngineKeeper', () => {
  it('starts nothing until the first search, then keeps the engine until it is retired', async () => {
    const engine = fakeEngine();
    const start = vi.fn(async () => engine);
    const keeper = new EngineKeeper(start);
    expect(start).not.toHaveBeenCalled();
    await Promise.all([keeper.run([request('a')]), keeper.run([request('b')])]);
    await keeper.run([request('c')]);
    expect(start).toHaveBeenCalledTimes(1);

    // A run that has begun is finished first, while the next one already gets new engines.
    const last = keeper.run([request('d')]);
    keeper.retire();
    const next = keeper.run([request('e')]);
    expect(start).toHaveBeenCalledTimes(2);
    expect(engine.dispose).not.toHaveBeenCalled();
    await last;
    await vi.waitFor(() => expect(engine.dispose).toHaveBeenCalledTimes(1));
    await next;
    keeper.retire();
    await vi.waitFor(() => expect(engine.dispose).toHaveBeenCalledTimes(2));
  });

  it('stops after an idle spell', async () => {
    const engine = fakeEngine();
    await new EngineKeeper(async () => engine, 5).run([request('a')]);
    expect(engine.dispose).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(engine.dispose).toHaveBeenCalledTimes(1));
  });

  it('replaces the engine after a failure, but not after a cancelled run', async () => {
    const engine = fakeEngine();
    const start = vi.fn(async () => engine);
    const keeper = new EngineKeeper(start);
    await expect(keeper.run([request('a')], { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });
    expect(start).not.toHaveBeenCalled();
    await expect(keeper.run([request('crash')])).rejects.toThrow('crash');
    await vi.waitFor(() => expect(engine.dispose).toHaveBeenCalledTimes(1));
    const controller = new AbortController();
    const run = keeper.run([request('crash')], { signal: controller.signal });
    controller.abort();
    await expect(run).rejects.toThrow();
    expect(engine.dispose).toHaveBeenCalledTimes(1);
    keeper.retire();
  });
});

describe('withCache (FR-7.2)', () => {
  const cache = (known: Record<string, number>): ResultCache & { saved: string[] } => {
    const saved: string[] = [];
    return {
      saved,
      read: async (requests) => requests.map(({ fen }) => (known[fen] ? answer(request(fen, known[fen])) : undefined)),
      write: ({ request: { fen } }) => saved.push(fen),
    };
  };

  it('searches and saves only what is missing, and reports each position once under its own number', async () => {
    const engine = fakeEngine();
    const store = cache({ a: 99, c: 10 });
    const seen: [number, string][] = [];
    const results = await withCache(engine, store).run(
      ['a', 'b', 'c', 'd'].map((fen) => request(fen)),
      { onResult: (i, result) => seen.push([i, result.request.fen]) },
    );
    expect(results.map((r) => r.request.fen)).toEqual(['a', 'b', 'c', 'd']);
    expect(seen.sort()).toEqual([[0, 'a'], [1, 'b'], [2, 'c'], [3, 'd']]);
    expect(store.saved).toEqual(['b', 'd']);
  });

  it('never touches the engine when everything is saved', async () => {
    const engine = fakeEngine();
    await withCache(engine, cache({ a: 10 })).run([request('a')]);
    expect(engine.run).not.toHaveBeenCalled();
  });

  it('works without a cache when it cannot be read', async () => {
    const engine = fakeEngine();
    const broken: ResultCache = { read: async () => Promise.reject(new Error('blocked')), write: () => {} };
    expect(await withCache(engine, broken).run([request('a')])).toHaveLength(1);
  });
});

describe('budgets (FR-3.6)', () => {
  it('scale with the machine and the mode', () => {
    expect(reviewBudget(0, 'standard')).toEqual({ pass1: { nodes: 50_000, multipv: 2 }, pass2: { nodes: 250_000, multipv: 2 } });
    expect(reviewBudget(1_000_000, 'fast')).toEqual({ pass1: { nodes: 75_000, multipv: 2 }, pass2: null });
    expect(reviewBudget(1_000_000, 'deep')).toMatchObject({ pass1: { nodes: 300_000 }, pass2: { nodes: 2_800_000 } });
    expect(workerCount(8)).toBe(4);
    expect(workerCount(8, 2)).toBe(2);
  });
});
