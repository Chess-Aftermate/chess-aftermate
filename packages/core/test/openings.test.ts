import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  criticalMoves,
  decodeTcn,
  findOpening,
  openingKey,
  packOpenings,
  positionsFromUci,
  unpackOpenings,
  type MoveReview,
} from '../src/index.ts';

const shipped = (name: string) => readFileSync(new URL(`../../../extension/public/data/${name}`, import.meta.url));
const data = unpackOpenings(JSON.parse(shipped('openings.json').toString()), Uint8Array.from(shipped('openings.bin')).buffer);
/** The opening of a game given as its moves, such as `e4 c5`. */
const opening = (moves: string) => {
  const chess = new Chess();
  return findOpening(positionsFromUci(moves.split(' ').map((san) => chess.move(san).lan)), data);
};

describe('findOpening, with the bundled data (FR-4.2, FR-4.3)', () => {
  it('names the most specific line reached', () => {
    const sicilian = { eco: 'B20', name: 'Sicilian Defense' };
    expect(opening('e4 c5')).toEqual({
      bookPlies: 2,
      opening: sicilian,
      openings: [null, { eco: 'B00', name: "King's Pawn Game" }, sicilian],
      leftBook: null,
    });
    expect(opening('e4 e5 Nf3 Nc6 Bb5').opening?.name).toMatch(/^Ruy Lopez/);
  });

  it('ends the book at the first unknown position, keeps the last name, and lists the usual moves', () => {
    const result = opening('e4 c5 h3 h5 Rh2');
    expect(result).toMatchObject({ bookPlies: 2, opening: { eco: 'B20', name: 'Sicilian Defense' }, leftBook: { ply: 3 } });
    expect(result.leftBook?.usual[0]).toBe('Nf3');
    expect(result.leftBook?.usual).toHaveLength(3);
  });

  it('knows what strong players play, not only the named lines', () => {
    // From a real game. The tables of named lines stop after 2. Nf3.
    expect(opening('e4 d6 Nf3 Nf6 Nc3 g6 h3 Bg7')).toMatchObject({ bookPlies: 6, leftBook: { ply: 7 } });
    expect(opening('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7').leftBook).toBeNull();
    expect(opening('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O').leftBook).toBeNull();
  });

  it('finds a known position reached in another order', () => {
    expect(opening('Nf3 d5 d4 Nf6 c4 e6').opening?.name).toMatch(/^Queen's Gambit/);
  });

  it('has no book for a game that starts elsewhere', () => {
    const elsewhere = positionsFromUci(['e1e2'], '4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    expect(findOpening(elsewhere, data)).toEqual({ bookPlies: 0, opening: null, openings: [null], leftBook: null });
  });

  it('names every saved game', () => {
    const games = [1, 2, 3].flatMap((n) =>
      (JSON.parse(readFileSync(new URL(`fixtures/tcn-live-${n}.json`, import.meta.url), 'utf8')) as { tcn: string }[]).map((g) => g.tcn),
    );
    expect(games.length).toBeGreaterThan(40);
    for (const tcn of games) expect(findOpening(positionsFromUci(decodeTcn(tcn)), data).opening).not.toBeNull();
  });

  it('packs positions so each is found again', () => {
    const [start, e4, e5] = positionsFromUci(['e2e4', 'e7e5']);
    const packed = packOpenings(new Map([[openingKey(start!.fen), {}], [openingKey(e4!.fen), { name: 0, games: 900 }]]));
    const book = unpackOpenings([['B00', 'King’s Pawn']], packed.buffer as ArrayBuffer);
    expect(findOpening([start!, e4!, e5!], book)).toEqual({
      bookPlies: 1,
      opening: { eco: 'B00', name: 'King’s Pawn' },
      openings: [null, { eco: 'B00', name: 'King’s Pawn' }],
      leftBook: { ply: 2, usual: [] },
    });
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
