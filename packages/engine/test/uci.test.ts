import { describe, expect, it } from 'vitest';
import { nodeBudget, parseInfo, PASS_1, PASS_2, workerCount } from '../src/index.ts';

const INFO = 'info depth 12 seldepth 18 multipv 2 score cp 35 nodes 50123 nps 900000 hashfull 10 tbhits 0 time 55 pv e2e4 e7e5';

describe('parseInfo', () => {
  it('reads every field', () => {
    expect(parseInfo(INFO, false)).toEqual({
      multipv: 2, depth: 12, seldepth: 18, nodes: 50123, nps: 900000, bound: false, score: { cp: 35 }, pv: ['e2e4', 'e7e5'],
    });
  });

  it("flips scores to White's view when Black is to move", () => {
    expect(parseInfo(INFO, true)?.score).toEqual({ cp: -35 });
    expect(parseInfo('info depth 5 score mate -3 nodes 9 pv a7a6', true)?.score).toEqual({ mate: 3 });
    expect(parseInfo('info depth 5 score cp 0 nodes 9 pv a7a6', true)?.score).toEqual({ cp: 0 });
  });

  it('flags bounds and ignores lines without a score', () => {
    expect(parseInfo('info depth 9 score cp 12 lowerbound nodes 9 pv a2a3', false)?.bound).toBe(true);
    expect(parseInfo('info depth 9 currmove e2e4 currmovenumber 1', false)).toBeNull();
    expect(parseInfo('bestmove e2e4', false)).toBeNull();
  });
});

describe('budgets', () => {
  it('scales with speed, clamps, and ignores small speed differences', () => {
    expect(nodeBudget(1_000_000, PASS_1)).toBe(150_000);
    expect(nodeBudget(1_000_000, PASS_2)).toBe(1_500_000);
    expect(nodeBudget(1_040_000, PASS_1)).toBe(nodeBudget(1_000_000, PASS_1));
    expect(nodeBudget(1, PASS_1)).toBe(50_000);
    expect(nodeBudget(1e9, PASS_2)).toBe(3_000_000);
  });

  it('keeps one core free and stays within 1 to 4 workers', () => {
    expect([1, 2, 4, 8, 32].map((threads) => workerCount(threads))).toEqual([1, 1, 3, 4, 4]);
  });
});
