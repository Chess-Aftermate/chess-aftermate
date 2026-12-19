import { describe, expect, it } from 'vitest';
import { EnginePool, type EngineTransport } from '../src/index.ts';

type Behaviour = 'ok' | 'crash' | 'hang' | 'until-stopped';

/** A scripted engine. `behaviour` decides what happens when a search starts. */
function fakeTransport(behaviour: Behaviour): EngineTransport {
  let line = (_text: string): void => {};
  let fail = (_error: Error): void => {};
  return {
    listen: (onLine, onError) => ((line = onLine), (fail = onError)),
    terminate: () => {},
    send: (command) =>
      queueMicrotask(() => {
        if (command === 'uci') line('uciok');
        if (command === 'isready') line('readyok');
        if (command === 'stop' && behaviour === 'until-stopped') line('bestmove e2e4');
        if (!command.startsWith('go')) return;
        if (behaviour === 'crash') fail(new Error('boom'));
        if (behaviour === 'ok') {
          line('info depth 1 multipv 1 score cp 5 nodes 9 pv e2e4');
          line('bestmove e2e4');
        }
      }),
  };
}

/** Each new engine takes the next behaviour; the last one repeats. */
async function start(size: number, ...behaviours: Behaviour[]) {
  let started = 0;
  const create = () => fakeTransport(behaviours[Math.min(started++, behaviours.length - 1)]!);
  const pool = await EnginePool.start(size, create, { nps: 1e9, watchdogMinMs: 20 });
  return { pool, started: () => started };
}
const request = { fen: '8/8/8/8/8/8/8/K1k5 w - - 0 1', nodes: 9, multipv: 1 };

describe('EnginePool (FR-2.6)', () => {
  it.each(['crash', 'hang'] as const)('replaces an engine after a %s, and loses no job', async (behaviour) => {
    const { pool, started } = await start(2, behaviour, 'ok');
    const seen: number[] = [];
    const results = await pool.run([request, request, request, request], { onResult: (index) => seen.push(index) });
    expect(results.map((r) => r.bestMove)).toEqual(Array(4).fill('e2e4'));
    expect(seen.sort()).toEqual([0, 1, 2, 3]);
    expect(started()).toBe(3);
  });

  it('gives up when the same job fails twice', async () => {
    const { pool, started } = await start(1, 'crash');
    await expect(pool.run([request, request])).rejects.toThrow('boom');
    expect(started()).toBe(2);
  });

  it('stops searching when cancelled, and can be used again', async () => {
    const { pool, started } = await start(2, 'until-stopped');
    for (let round = 0; round < 2; round++) {
      const controller = new AbortController();
      const run = pool.run([request, request, request], { signal: controller.signal });
      setTimeout(() => controller.abort(), 5);
      await expect(run).rejects.toMatchObject({ name: 'AbortError' });
    }
    expect(started()).toBe(2);
  });

  it('lets an urgent run go ahead of the searches that are waiting', async () => {
    const { pool } = await start(1, 'ok');
    const order: string[] = [];
    const review = pool.run([request, request, request], { onResult: (index) => order.push(`review ${index}`) });
    const tried = pool.run([request], { urgent: true, onResult: () => order.push('tried move') });
    await Promise.all([review, tried]);
    // The search that had begun is finished first.
    expect(order).toEqual(['review 0', 'tried move', 'review 1', 'review 2']);
  });

  it('cancels a run that no engine has reached, and leaves the others alone', async () => {
    const { pool } = await start(1, 'ok');
    const controller = new AbortController();
    const first = pool.run([request, request]);
    const second = pool.run([request], { signal: controller.signal });
    controller.abort();
    await expect(second).rejects.toMatchObject({ name: 'AbortError' });
    expect(await first).toHaveLength(2);
    expect(await pool.run([])).toEqual([]);
  });

  it('does not restart engines after it is disposed', async () => {
    const { pool, started } = await start(1, 'hang');
    const run = pool.run([request]);
    setTimeout(() => pool.dispose(), 5);
    await expect(run).rejects.toThrow('Engine stopped');
    expect(started()).toBe(1);
  });
});
