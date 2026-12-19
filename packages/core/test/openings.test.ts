import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { criticalMoves, decodeTcn, findOpening, positionsFromUci, type MoveReview, type OpeningData } from '../src/index.ts';

const path = new URL('../../../extension/public/data/openings.json', import.meta.url);
const data = JSON.parse(readFileSync(path, 'utf8')) as OpeningData;
const opening = (...uci: string[]) => findOpening(positionsFromUci(uci), data);

describe('findOpening, with the bundled data (FR-4.2, FR-4.3)', () => {
  it('names the most specific line reached', () => {
    expect(opening('e2e4', 'c7c5')).toEqual({ bookPlies: 2, opening: { eco: 'B20', name: 'Sicilian Defense' } });
    expect(opening('e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5').opening?.name).toMatch(/^Ruy Lopez/);
  });

  it('ends the book at the first unknown position, and keeps the last name', () => {
    expect(opening('e2e4', 'c7c5', 'h2h3', 'h7h5', 'h1h2')).toEqual({ bookPlies: 2, opening: { eco: 'B20', name: 'Sicilian Defense' } });
  });

  it('has no book for a game that starts elsewhere', () => {
    expect(findOpening(positionsFromUci(['e1e2'], '4k3/8/8/8/8/8/8/4K3 w - - 0 1'), data)).toEqual({ bookPlies: 0, opening: null });
  });

  it('names every saved game', () => {
    const games = [1, 2, 3].flatMap((n) =>
      (JSON.parse(readFileSync(new URL(`fixtures/tcn-live-${n}.json`, import.meta.url), 'utf8')) as { tcn: string }[]).map((g) => g.tcn),
    );
    expect(games.length).toBeGreaterThan(40);
    for (const tcn of games) expect(findOpening(positionsFromUci(decodeTcn(tcn)), data).opening).not.toBeNull();
  });
});

describe('criticalMoves', () => {
  const move = (loss: number, extra: Partial<MoveReview> = {}) =>
    ({ loss, drift: loss, uci: 'a', bestUci: 'b', label: 'good', candidate: null, deep: false, ...extra }) as MoveReview;

  it('takes every real loss and the candidates, largest loss first', () => {
    const great = move(0, { uci: 'b', label: 'best', candidate: 'great' });
    const picked = criticalMoves([move(4), move(30), move(1), move(7.5), great, move(14), move(7, { label: 'miss' })]);
    expect(picked.map((m) => m.loss)).toEqual([30, 14, 0, 7.5, 7, 4]);
  });

  it("checks the engine's first choice when the next search rates it much lower", () => {
    const first = { uci: 'b', label: 'best' } as const;
    expect(criticalMoves([move(0, { ...first, drift: 5 }), move(0, { ...first, drift: 1 })]).map((m) => m.drift)).toEqual([5]);
  });

  it('skips moves that are already settled', () => {
    expect(criticalMoves([move(30, { deep: true }), move(30, { label: 'forced' }), move(30, { label: 'book' })])).toEqual([]);
  });
});
