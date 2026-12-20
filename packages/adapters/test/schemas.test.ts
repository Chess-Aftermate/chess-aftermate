import { readdirSync, readFileSync } from 'node:fs';
import { decodeTcn, isFinalResult, parsePgn } from '@aftermate/core';
import { describe, expect, it } from 'vitest';
import { callbackSchema, publicGameSchema } from '../src/index.ts';

const dir = new URL('./fixtures/', import.meta.url);

describe.each(readdirSync(dir))('captured responses: %s', (file) => {
  const fixture = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
  const callback = callbackSchema.parse(fixture.callback);
  const publicGame = publicGameSchema.parse(fixture.publicGame);

  it('both sources describe the same finished game', () => {
    expect(callback.game.isFinished).toBe(true);
    expect(isFinalResult(callback.game.pgnHeaders.Result)).toBe(true);
    expect(callback.game.moveList).toBe(publicGame.tcn);
    expect(decodeTcn(callback.game.moveList)).toEqual(parsePgn(publicGame.pgn).movesUci);
    expect(decodeTcn(callback.game.moveList)).toHaveLength(callback.game.plyCount);
  });

  it('reads callback clocks as tenths of a second, matching the PGN', () => {
    const fromPgn = [...publicGame.pgn.matchAll(/%clk (\d+):(\d+):([\d.]+)/g)].map(([, h, m, s]) =>
      Math.round((Number(h) * 3600 + Number(m) * 60 + Number(s)) * 10),
    );
    if (!callback.game.isLiveGame) return;
    const clocks = callback.game.moveTimestamps?.split(',').map(Number);
    expect(clocks?.slice(0, callback.game.plyCount)).toEqual(fromPgn);
  });

  it('rejects a response whose shape has changed', () => {
    const changed = { ...callback, game: { ...callback.game, moveList: undefined } };
    expect(callbackSchema.safeParse(changed).success).toBe(false);
  });
});
