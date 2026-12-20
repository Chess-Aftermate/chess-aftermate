import { packOpenings, parsePgn, unpackOpenings, type GameRecord, type Score } from '@aftermate/core';
import { describe, expect, it, vi } from 'vitest';
import {
  EnginePool,
  PASS_2_LIMITS,
  reviewGame,
  ReviewError,
  type ReviewBudget,
  type ReviewEvent,
  type Searcher,
  type SearchRequest,
} from '../src/index.ts';
import { nodeTransport } from './node-transport.ts';

const game = parsePgn('1. f3 e5 2. g4 Qh4# 0-1');
const openings = unpackOpenings([], packOpenings(new Map()).buffer as ArrayBuffer);
const QUICK: ReviewBudget = { pass1: { nodes: 1000, multipv: 2 }, pass2: null };
const FULL: ReviewBudget = { ...QUICK, pass2: { nodes: 9000, multipv: 2 } };

/** Answers every search at once, in reverse order to mimic parallel engines. */
function fakeEngine(scoreOf: (request: SearchRequest, index: number) => Score = (_request, i) => ({ cp: i * 10 })) {
  const runs: SearchRequest[][] = [];
  const engine: Searcher = {
    run: async (batch, { onResult } = {}) => {
      runs.push([...batch]);
      const results = batch.map((request, i) => ({
        request,
        bestMove: 'a2a3',
        nodes: request.nodes,
        lines: [{ multipv: 1, depth: 1, score: scoreOf(request, i), pv: ['a2a3'] }],
      }));
      for (let i = batch.length - 1; i >= 0; i--) onResult?.(i, results[i]!);
      return results;
    },
  };
  return { engine, runs };
}

function review(record: GameRecord, engine: Searcher, budget = QUICK, signal = new AbortController().signal) {
  const events: ReviewEvent[] = [];
  const promise = reviewGame(record, { engine, budget, openings, onEvent: (event) => events.push(event), signal });
  return { promise, events };
}

describe('reviewGame', () => {
  it.each(['*', '', 'unknown'])('never asks the engine about a game with result "%s" (FR-1.6, AC-3)', async (result) => {
    const { engine, runs } = fakeEngine();
    const { promise, events } = review({ ...game, result }, engine);
    await expect(promise).rejects.toMatchObject({ problem: 'unfinished' });
    expect(runs).toEqual([]);
    expect(events).toEqual([]);
  });

  it('searches every position but the mate, and emits the events in order', async () => {
    const { engine, runs } = fakeEngine();
    const { promise, events } = review(game, engine);
    const result = await promise;
    expect(runs).toHaveLength(1);
    expect(runs[0]).toHaveLength(4);
    expect(runs[0]!.every((r) => r.multipv === 2 && r.nodes === 1000)).toBe(true);
    expect(result.moves.map((m) => m.ply)).toEqual([1, 2, 3, 4]);
    expect(result.scores.at(-1)).toEqual({ mate: -1 });
    expect(events[0]?.type).toBe('game');
    expect(events.slice(-2).map((e) => e.type)).toEqual(['summary', 'done']);
    expect(events.filter((e) => e.type === 'progress').at(-1)).toMatchObject({ pass: 1, done: 4, total: 4, etaMs: 0 });
  });

  it('reports nothing after it is cancelled', async () => {
    const controller = new AbortController();
    const engine: Searcher = {
      run: (_batch, options) => new Promise((_resolve, reject) => options?.signal?.addEventListener('abort', () => reject(new Error('stopped')))),
    };
    const { promise, events } = review(game, engine, QUICK, controller.signal);
    setTimeout(() => controller.abort(), 30);
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(events.map((e) => e.type)).toEqual(['game']);
  });

  it('reports engine failures and impossible games', async () => {
    const broken: Searcher = { run: async () => Promise.reject(new Error('crash')) };
    await expect(review(game, broken).promise).rejects.toMatchObject({ problem: 'engine' });
    const silent: Searcher = { run: async () => [] };
    await expect(review(game, silent).promise).rejects.toBeInstanceOf(ReviewError);
    await expect(review({ ...game, movesUci: ['e2e5'] }, fakeEngine().engine).promise).rejects.toMatchObject({ problem: 'invalid-game' });
  });
});

describe('Pass 2 (FR-3.4, FR-3.5)', () => {
  const long = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Be7 1-0');
  const AFTER_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
  const AFTER_NC6 = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const isDeep = (request: SearchRequest) => request.nodes > 1000;

  it('searches the positions around critical moves again, and corrects their labels', async () => {
    // Only the quick search thinks 2. Nf3 loses a piece, which would make 2... Nc6 a blunder in return.
    const { engine, runs } = fakeEngine((request) => ({ cp: request.fen === AFTER_NF3 && !isDeep(request) ? -400 : 0 }));
    const { promise, events } = review(long, engine, FULL);
    const { moves } = await promise;
    expect(runs).toHaveLength(2);
    expect(runs[1]).toHaveLength(3);
    expect(runs[1]![0]).toMatchObject({ nodes: 9000, multipv: 2 });
    const labels = events.filter((e) => e.type === 'moveLabel' && e.move.ply === 3).map((e) => e.type === 'moveLabel' && e.move.label);
    expect(labels).toContain('blunder');
    expect(moves[2]).toMatchObject({ label: 'best', deep: true });
    expect(events.filter((e) => e.type === 'summary')).toHaveLength(2);
    expect(events.filter((e) => e.type === 'progress').at(-1)).toMatchObject({ pass: 2, done: 2, total: 2, etaMs: 0 });
  });

  it('looks once more at moves that only become critical later', async () => {
    // The deeper search finds that 2... Nc6 loses, so 3. Bc4 may have let a win go.
    const { engine, runs } = fakeEngine((request) => {
      if (request.fen === AFTER_NC6 && isDeep(request)) return { cp: 500 };
      return { cp: request.fen === AFTER_NF3 && !isDeep(request) ? -400 : 0 };
    });
    await review(long, engine, FULL).promise;
    expect(runs).toHaveLength(3);
    expect(runs[2]!.map((request) => request.fen)).toEqual([expect.stringContaining('2B1P3')]);
  });

  it('keeps to its limit in a wild game', async () => {
    const shuffle = Array.from({ length: 80 }, (_, i) => ['g1f3', 'g8f6', 'f3g1', 'f6g8'][i % 4]!);
    const { engine, runs } = fakeEngine((request) => ({ cp: request.fen.includes(' w ') ? 500 : -500 }));
    await review({ ...game, movesUci: shuffle }, engine, FULL).promise;
    expect(runs.slice(1).flat()).toHaveLength(PASS_2_LIMITS.maxPositions);
  });

  it('finds nothing to do when every label is clear', async () => {
    const { engine, runs } = fakeEngine(() => ({ cp: 0 }));
    await review(long, engine, FULL).promise;
    expect(runs).toHaveLength(1);
  });
});

it('reviews a real game with the real engine', async () => {
  const pool = await EnginePool.start(2, () => nodeTransport());
  const budget: ReviewBudget = { pass1: { nodes: 5000, multipv: 2 }, pass2: { nodes: 20_000, multipv: 2 } };
  const dispose = vi.fn(() => pool.dispose());
  const result = await review(game, pool, budget).promise.finally(dispose);
  expect(result.moves[2]).toMatchObject({ label: 'blunder', deep: true });
  // The engine's lines come with the review, so any move can be explained later.
  expect(result.lines[3]?.[0]?.pv[0]).toBe('d8h4');
  expect(result.lines.at(-1)).toEqual([]);
  expect(result.moves.at(-1)).toMatchObject({ san: 'Qh4#', label: 'best' });
  expect(result.summary.accuracy.b).toBeGreaterThan(result.summary.accuracy.w!);
});
