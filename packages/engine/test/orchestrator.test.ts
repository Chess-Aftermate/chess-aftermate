import { parsePgn, type GameRecord } from '@ogr/core';
import { describe, expect, it, vi } from 'vitest';
import { EnginePool, reviewGame, ReviewError, type ReviewEvent, type Searcher, type SearchRequest } from '../src/index.ts';
import { nodeTransport } from './node-transport.ts';

const game = parsePgn('1. f3 e5 2. g4 Qh4# 0-1');

/** Answers every search at once with the same line, in reverse order to mimic parallel engines. */
function fakeEngine(): Searcher & { requests: SearchRequest[] } {
  const requests: SearchRequest[] = [];
  return {
    requests,
    dispose: vi.fn(),
    run: async (batch, onResult) => {
      requests.push(...batch);
      const results = batch.map((request, i) => ({
        fen: request.fen,
        bestMove: 'a2a3',
        nodes: request.nodes,
        lines: [{ multipv: 1, depth: 1, score: { cp: i * 10 }, pv: ['a2a3'] }],
      }));
      for (let i = batch.length - 1; i >= 0; i--) onResult?.(i, results[i]!);
      return results;
    },
  };
}

function review(record: GameRecord, engine: Searcher, signal = new AbortController().signal) {
  const events: ReviewEvent[] = [];
  const startEngine = vi.fn(async () => engine);
  const promise = reviewGame(record, { startEngine, nodes: 1000, onEvent: (e) => events.push(e), signal });
  return { promise, events, startEngine };
}

describe('reviewGame', () => {
  it.each(['*', '', 'unknown'])('never starts an engine for a game with result "%s" (FR-1.6, AC-3)', async (result) => {
    const { promise, events, startEngine } = review({ ...game, result }, fakeEngine());
    await expect(promise).rejects.toMatchObject({ problem: 'unfinished' });
    expect(startEngine).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it('searches every position but the mate, and emits the events in order', async () => {
    const engine = fakeEngine();
    const { promise, events } = review(game, engine);
    const result = await promise;
    expect(engine.requests).toHaveLength(4);
    expect(engine.requests.every((r) => r.multipv === 2 && r.nodes === 1000)).toBe(true);
    expect(result.moves.map((m) => m.ply)).toEqual([1, 2, 3, 4]);
    expect(result.scores.at(-1)).toEqual({ mate: -1 });
    expect(events[0]?.type).toBe('game');
    expect(events.slice(-2).map((e) => e.type)).toEqual(['summary', 'done']);
    expect(events.filter((e) => e.type === 'progress').at(-1)).toMatchObject({ done: 4, total: 4, etaMs: 0 });
    expect(engine.dispose).toHaveBeenCalled();
  });

  it('stops the engine when cancelled, and reports nothing more', async () => {
    const controller = new AbortController();
    let fail = (_error: Error): void => {};
    const engine: Searcher = {
      run: () => new Promise((_resolve, reject) => (fail = reject)),
      dispose: vi.fn(() => fail(new Error('Engine stopped'))),
    };
    const { promise, events } = review(game, engine, controller.signal);
    setTimeout(() => controller.abort(), 5);
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(engine.dispose).toHaveBeenCalled();
    expect(events.map((e) => e.type)).toEqual(['game']);
  });

  it('reports engine failures and impossible games', async () => {
    const broken = { ...fakeEngine(), run: async () => Promise.reject(new Error('crash')) };
    await expect(review(game, broken).promise).rejects.toMatchObject({ problem: 'engine' });
    const silent = { ...fakeEngine(), run: async () => [] };
    await expect(review(game, silent).promise).rejects.toBeInstanceOf(ReviewError);
    await expect(review({ ...game, movesUci: ['e2e5'] }, fakeEngine()).promise).rejects.toMatchObject({ problem: 'invalid-game' });
  });

  it('labels a real game with the real engine', async () => {
    const pool = await EnginePool.start(2, () => nodeTransport());
    const result = await review(game, pool).promise;
    expect(result.moves[2]?.label).toBe('blunder');
    expect(result.moves.at(-1)).toMatchObject({ san: 'Qh4#', label: 'best' });
    expect(result.summary.accuracy.b).toBeGreaterThan(result.summary.accuracy.w!);
  });
});
