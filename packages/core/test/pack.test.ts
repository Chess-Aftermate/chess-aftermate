import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  bookOf,
  explainReview,
  findOpening,
  hashNumber,
  PACK_CONFIG,
  PACK_DETAILS,
  PackError,
  packReview,
  packToFit,
  phasesOf,
  positionsFromUci,
  reviewMove,
  summarise,
  unpackOpenings,
  unpackReview,
  type AnalysedPosition,
  type EngineLine,
  type GameRecord,
  type GameReview,
  type OpeningData,
  type PackView,
} from '../src/index.ts';

const DATA = new URL('../../../extension/public/data/', import.meta.url);
const block = readFileSync(new URL('openings.bin', DATA));
const openings = unpackOpenings(
  JSON.parse(readFileSync(new URL('openings.json', DATA), 'utf8')) as OpeningData['names'],
  block.buffer.slice(block.byteOffset, block.byteOffset + block.byteLength),
);

/** Real reviews by the engine, in Standard mode, as the extension saves them. */
const saved = (name: string): GameReview =>
  JSON.parse(readFileSync(new URL(`./reviews/${name}.json`, import.meta.url), 'utf8')) as GameReview;
const REAL = ['live-1', 'live-3', 'kasparov'].map((name) => [name, saved(name)] as const);
const VIEW: PackView = { ply: 12, bottom: 'b', mode: 'standard' };

/** Every text the panel can show about the moves of a review. */
function textsOf({ game, moves, scores, lines, book }: GameReview): unknown[] {
  const analysed = positionsFromUci(game.movesUci, game.startFen).map((position, i) => ({ position, lines: lines[i]!, score: scores[i]!, deep: true }));
  return moves.map((move) => explainReview(analysed, move, book));
}

describe('packReview, with real reviews', () => {
  it.each(REAL)('%s comes back the same', (_name, review) => {
    const { review: back, view } = unpackReview(packReview(review, VIEW), openings);
    expect(view).toEqual(VIEW);
    // A pasted game has no number of its own, and the board comes as it was turned.
    const gameId = review.game.site === 'chess.com' ? review.game.gameId : '0';
    expect(back.game).toEqual({ ...review.game, gameId, bottom: 'b', source: 'manual' });
    expect(back.moves).toEqual(review.moves);
    expect(back.scores).toEqual(review.scores);
    expect(back.book).toEqual(review.book);
    expect(back.summary).toEqual(review.summary);
    expect(back.lines.map(([best]) => best?.pv)).toEqual(review.lines.map(([best]) => best?.pv));
    expect(textsOf(back)).toEqual(textsOf(review));
  });

  it.each(REAL)('%s loses no label or text with shorter lines', (_name, review) => {
    const { review: back } = unpackReview(packReview(review, VIEW, { detail: PACK_DETAILS[1]! }), openings);
    expect(back.moves).toEqual(review.moves);
    expect(textsOf(back)).toEqual(textsOf(review));
  });

  it('takes about 12 bytes a move', () => {
    for (const [, review] of REAL) expect(packReview(review, VIEW).length / review.moves.length).toBeLessThan(29);
  });

  it('leaves out what does not fit, the least missed first', () => {
    const [, review] = REAL[0]!;
    const sizes = PACK_DETAILS.map((detail) => packReview(review, VIEW, { detail }).length);
    expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
    expect(packToFit(review, VIEW, sizes[0]!)).toHaveLength(sizes[0]!);
    const tight = unpackReview(packToFit(review, VIEW, sizes[2]!)!, openings).review;
    expect(tight.game.clocks).toBeUndefined();
    expect(tight.summary).toEqual(review.summary);
    expect(packToFit(review, VIEW, sizes[3]! - 1)).toBeNull();
  });

  it('can leave out who played', () => {
    const [, review] = REAL[0]!;
    const { game } = unpackReview(packReview(review, VIEW, { hasNames: false }), openings).review;
    expect([game.white, game.black, game.site, game.gameId]).toEqual([{ name: 'White' }, { name: 'Black' }, 'pgn', '0']);
  });
});

/** The same numbers every time. */
function dice(seed: number): (sides: number) => number {
  let state = seed;
  return (sides) => ((state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff) >>> 8) % sides;
}

const BASE: GameRecord = { site: 'pgn', gameId: '0', white: { name: 'A' }, black: { name: 'B' }, result: '1-0', movesUci: [], source: 'manual' };

/** A review with made-up engine lines, legal but senseless. */
function invented(game: Partial<GameRecord>, seed = 1): GameReview {
  const record = { ...BASE, ...game };
  const roll = dice(seed);
  const positions = positionsFromUci(record.movesUci, record.startFen);
  const walk = (fen: string, first: number, length: number): string[] => {
    const chess = new Chess(fen);
    const line: string[] = [];
    for (let legal = chess.moves(); line.length < length && legal.length; legal = chess.moves()) {
      line.push(chess.move(legal[line.length ? roll(legal.length) : first]!).lan);
    }
    return line;
  };
  const score = (): EngineLine['score'] => (roll(9) ? { cp: roll(4000) - 2000 } : { mate: (roll(12) + 1) * (roll(2) ? 1 : -1) });
  const lines = positions.map(({ fen, terminalScore, legalMoves }): EngineLine[] =>
    terminalScore ? [] : Array.from({ length: Math.min(2, legalMoves) }, (_, i) => ({ multipv: i + 1, depth: 0, score: score(), pv: walk(fen, i, i ? 1 : 8) })),
  );
  const scores = positions.map(({ terminalScore }, i) => terminalScore ?? lines[i]![0]!.score);
  const book = findOpening(positions, openings);
  const [quick, deep] = [false, true].map((isDeep) =>
    positions.map((position, at): AnalysedPosition => ({ position, lines: lines[at]!, score: scores[at]!, deep: isDeep })),
  );
  const moves = record.movesUci.map((_, i) => reviewMove(roll(2) ? deep! : quick!, i + 1, book.bookPlies)!);
  return { game: record, moves, scores, lines, book, summary: summarise(moves, scores, phasesOf(positions)) };
}

function randomGame(plies: number, seed: number): string[] {
  const roll = dice(seed);
  for (;;) {
    const chess = new Chess();
    const moves: string[] = [];
    for (let legal = chess.moves(); moves.length < plies && legal.length; legal = chess.moves()) {
      moves.push(chess.move(legal[roll(legal.length)]!).lan);
    }
    if (moves.length === plies) return moves;
  }
}

/** Never change this: codes like it are on people's phones and in their messages. */
const FIRST_CODE = '1144281542636665621436869747556051240704330392074490454261619218748435795447131972812101745614672929638514';

const back = (review: GameReview, view = VIEW): GameReview => unpackReview(packReview(review, view), openings).review;
/** Everything but where it came from and who sits where. */
const compared = ({ game: { source: _source, bottom: _bottom, ...game }, ...rest }: GameReview): unknown => ({ game, ...rest });
const expectSame = (review: GameReview): void => expect(compared(back(review))).toEqual(compared(review));

describe('packReview, with unusual games', () => {
  it('keeps castling, taking in passing, promotion and checkmate', () => {
    expectSame(invented({ movesUci: ['e2e4', 'g8f6', 'e4e5', 'd7d5', 'e5d6', 'g7g6', 'd6c7', 'f8g7', 'c7b8n', 'e8g8', 'g1f3', 'a8b8', 'f1e2', 'b7b6', 'e1g1'] }));
    expectSame(invented({ movesUci: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], result: '0-1' }));
  });

  it('keeps a game from a position of its own', () => {
    const startFen = '7k/P7/8/8/8/8/8/K7 w - - 0 1';
    expectSame(invented({ startFen, movesUci: ['a7a8r', 'h8g7', 'a8a7'], result: '1/2-1/2' }));
  });

  it('keeps a move that was the only one', () => {
    expectSame(invented({ startFen: 'k7/8/1K6/8/8/8/8/7R b - - 0 1', movesUci: ['a8b8', 'h1h8'] }));
  });

  it('keeps a very long game, and clocks that gain time', () => {
    const movesUci = randomGame(300, 7);
    const clocks = movesUci.map((_, i) => Math.round((180 + (i % 40) * 1.7 - i * 0.3) * 10) / 10);
    expectSame(invented({ movesUci, clocks, timeControl: '180+2', white: { name: 'Игрок', rating: 1500 }, black: { name: '棋手', rating: 3200 } }));
  });

  it('keeps clocks in whole seconds, without knowing where they started', () => {
    expectSame(invented({ movesUci: ['e2e4', 'e7e5', 'g1f3'], clocks: [5400, 5399, 5000] }));
  });

  it('cuts a name that is far too long, between two letters', () => {
    const { name } = back(invented({ movesUci: ['e2e4'], white: { name: 'é'.repeat(200) } })).game.white;
    expect(name).toBe('é'.repeat(PACK_CONFIG.maxTextBytes / 2));
  });

  it('keeps what an engine cut short still gave', () => {
    const review = invented({ movesUci: ['e2e4', 'e7e5'] });
    review.lines[1] = review.lines[1]!.slice(0, 1);
    review.lines[2] = [{ ...review.lines[2]![0]!, pv: review.lines[2]![0]!.pv.slice(0, 3) }];
    expect(back(review).lines).toEqual(review.lines);
  });
});

describe('unpackReview', () => {
  const good = packReview(REAL[0]![1], VIEW);
  const withCheck = (body: string): string => body + String(hashNumber(body) % 10_000).padStart(4, '0');

  it('still reads the codes of the first version', () => {
    const { review, view } = unpackReview(FIRST_CODE, openings);
    expect(review.game).toMatchObject({ white: { name: 'Ann', rating: 1500 }, black: { name: 'Bob' }, timeControl: '180+2', clocks: [181.5, 179.9, 170] });
    expect(review.moves.map(({ san, label }) => `${san} ${label}`)).toEqual(['e4 book', 'e5 book', 'Nf3 book']);
    expect(review.lines[2]![0]).toMatchObject({ score: { cp: 31 }, pv: ['g1f3', 'b8c6'] });
    expect(view).toEqual({ ply: 2, bottom: 'b', mode: 'deep' });
  });

  it('packs only a finished game (FR-1.6)', () => {
    expect(() => packReview({ ...REAL[0]![1], game: { ...REAL[0]![1].game, result: '*' } }, VIEW)).toThrow(PackError);
  });

  it.each([
    ['nothing', '', 'damaged'],
    ['letters', `${good}x`, 'damaged'],
    ['a link cut short', good.slice(0, -40), 'damaged'],
    ['a digit that changed', good.slice(0, 500) + ((Number(good[500]) + 1) % 10) + good.slice(501), 'damaged'],
    ['a later format', withCheck(`2${good.slice(1, -4)}`), 'newer'],
    ['far too many digits', withCheck('1'.repeat(PACK_CONFIG.maxDigits)), 'damaged'],
  ])('refuses %s', (_what, digits, problem) => {
    expect(() => unpackReview(digits, openings)).toThrow(expect.objectContaining({ name: 'PackError', problem }));
  });

  it('can add the names of openings later', () => {
    const { review } = unpackReview(good, null);
    const known = REAL[0]![1];
    expect(review.moves).toEqual(known.moves);
    expect(review.book.opening).toBeNull();
    expect(bookOf(positionsFromUci(review.game.movesUci), review.book.bookPlies, openings)).toEqual(known.book);
  });

  it('never breaks in any other way, whatever the digits say', () => {
    const roll = dice(3);
    for (let i = 0; i < 60; i++) {
      const digits = withCheck(`1${Array.from({ length: 20 + roll(300) }, () => roll(10)).join('')}`);
      try {
        expect(unpackReview(digits, openings).review.moves.length).toBeLessThanOrEqual(PACK_CONFIG.maxPlies);
      } catch (error) {
        expect(error).toBeInstanceOf(PackError);
      }
    }
  });
});
