import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeTcn, positionsFromUci, TcnError } from '../src/index.ts';

// Hand-encoded from the alphabet: a1=a, h1=h, a2=i, e4=C, e8=8, g8=!, h8=?.
describe('decodeTcn', () => {
  it('decodes an empty list', () => {
    expect(decodeTcn('')).toEqual([]);
  });

  it('decodes castling by both sides as king moves that chess.js accepts', () => {
    const moves = decodeTcn('mC0Kgv5QfA9Ieg!Tlt8!');
    expect(moves).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1g1', 'g8f6', 'd2d3', 'e8g8']);
    expect(positionsFromUci(moves).at(-1)?.fen).toContain('r1bq1rk1/');
  });

  it('decodes en passant, removing the captured pawn', () => {
    const moves = decodeTcn('mCWOCKZJKR');
    expect(moves).toEqual(['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6']);
    expect(positionsFromUci(moves).at(-1)?.fen).toContain('/p2P4/8/8/');
  });

  it('decodes every promotion piece in every direction for White', () => {
    expect(decodeTcn('0{0~0}')).toEqual(['e7d8q', 'e7e8q', 'e7f8q']);
    expect(decodeTcn('0(0^0)')).toEqual(['e7d8n', 'e7e8n', 'e7f8n']);
    expect(decodeTcn('0[0_0]')).toEqual(['e7d8r', 'e7e8r', 'e7f8r']);
    expect(decodeTcn('0@0#0$')).toEqual(['e7d8b', 'e7e8b', 'e7f8b']);
  });

  it('decodes promotions for Black', () => {
    expect(decodeTcn('m{m~m}m^m_m#')).toEqual(['e2d1q', 'e2e1q', 'e2f1q', 'e2e1n', 'e2e1r', 'e2e1b']);
  });

  // Real games from captures: moves only, checked against the moves in chess.com's own PGN.
  const dir = new URL('./fixtures/', import.meta.url);
  it.each(readdirSync(dir))('matches the PGN of every game in %s (FR-1.3)', (file) => {
    const games: { tcn: string; uci: string }[] = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    expect(games.length).toBeGreaterThan(0);
    for (const { tcn, uci } of games) expect(decodeTcn(tcn).join(' ')).toBe(uci);
  });

  it.each([
    ['odd length', 'mC0'],
    ['unknown destination', 'm '],
    ['piece drop (variants only)', '&C'],
    ['promotion from the wrong rank', 'C~'],
    ['promotion off the board', 'i{'],
  ])('rejects %s', (_name, tcn) => {
    expect(() => decodeTcn(tcn)).toThrow(TcnError);
  });
});
