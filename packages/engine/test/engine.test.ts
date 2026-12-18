import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EnginePool, type SearchRequest } from '../src/index.ts';
import { nodeTransport } from './node-transport.ts';

const NODES = 50_000;
const search = (fen: string, multipv = 1): SearchRequest => ({ fen, nodes: NODES, multipv });

describe('Stockfish lite, single-threaded', () => {
  let pool: EnginePool;
  beforeAll(async () => {
    pool = await EnginePool.start(2, () => nodeTransport());
  });
  afterAll(() => pool.dispose());

  it.each([
    ['White mates', '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8', { mate: 1 }],
    ['Black mates', 'r3k3/8/8/8/8/8/5PPP/6K1 b - - 0 1', 'a8a1', { mate: -1 }],
  ])('finds the best move and a White-view mate score: %s', async (_name, fen, bestMove, score) => {
    const [result] = await pool.run([search(fen)]);
    expect(result).toMatchObject({ bestMove, lines: [{ score }] });
  });

  it('takes a hanging queen and scores it from the White side', async () => {
    const [white, black] = await pool.run([
      search('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1'),
      search('4k3/8/2n5/8/3Q4/8/8/4K3 b - - 0 1'),
    ]);
    expect(white?.bestMove).toBe('c3d5');
    expect(black?.bestMove).toBe('c6d4');
    const cp = (r: typeof white): number => (r?.lines[0]?.score as { cp: number }).cp;
    expect(cp(white)).toBeGreaterThanOrEqual(0);
    expect(cp(black)).toBeLessThanOrEqual(0);
  });

  it('gives the same output whatever the worker searched before (FR-2.5)', async () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    const other = 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const results = await pool.run([search(fen, 3), search(other, 2), search(fen, 3), search(other, 1), search(fen, 3)]);
    expect(results[0]?.lines).toHaveLength(3);
    expect(results[2]).toEqual(results[0]);
    expect(results[4]).toEqual(results[0]);
  });

  it('fails cleanly when an engine dies', async () => {
    const broken = EnginePool.start(1, () => nodeTransport('no-such-engine.js'));
    await expect(broken).rejects.toThrow('Engine exited');
  });
});
