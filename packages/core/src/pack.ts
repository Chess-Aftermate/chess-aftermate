/**
 * A whole review as a short row of digits, to be carried in a link or a QR code (FR-6.10).
 *
 * It holds the moves and what the engine found. Labels, reasons, accuracy and the rest are worked out again from those
 * by the same rules, so they come out the same. Digits, because a QR code stores nothing more densely.
 */
import { Chess, type Move } from 'chess.js';
import { Board, squareIndex, squareName } from './board.ts';
import { hashNumber } from './hash.ts';
import { findOpening, type BookResult, type OpeningData } from './openings.ts';
import { phasesOf } from './phases.ts';
import { positionsFromUci, toMove, type GamePosition } from './positions.ts';
import { FINAL_RESULTS, isFinalResult } from './result.ts';
import { mainLine, rememberLine, REVIEW_CONFIG, reviewMove, summarise, type AnalysedPosition } from './review.ts';
import type { EngineLine, GameRecord, GameReview, Player, Score, Side } from './types.ts';

export const PACK_CONFIG = {
  /** The first digit. A reader must keep understanding every format that was ever given out. */
  format: 1,
  checkDigits: 4,
  /** Anybody can write a link, so a reader stops at these. The longest games played have fewer than 600 plies. */
  maxPlies: 600,
  maxDigits: 40_000,
  maxTextBytes: 100,
  maxRating: 4095,
} as const;

/** How much of the engine's lines and the clocks to keep. */
export interface PackDetail {
  linePlies: number;
  hasClocks: boolean;
}
/** The first is everything. The others leave out what is missed least, for a long game that has to fit in a QR code. */
export const PACK_DETAILS: readonly PackDetail[] = [
  { linePlies: REVIEW_CONFIG.linePlies, hasClocks: true },
  { linePlies: 6, hasClocks: true },
  { linePlies: 6, hasClocks: false },
  { linePlies: 4, hasClocks: false },
];

const REVIEW_MODES = ['fast', 'standard', 'deep'] as const;

/** What was on show, so that somebody can go on from there. */
export interface PackView {
  ply: number;
  bottom: Side;
  mode: (typeof REVIEW_MODES)[number];
}

export interface PackOptions {
  detail?: PackDetail;
  /** Without them, nothing in the link says who played. */
  hasNames?: boolean;
}

export type PackProblem =
  /** A review that cannot be packed. */
  | 'unfit'
  /** Cut short, changed, or never one of ours. */
  | 'damaged'
  /** Written by a later version. */
  | 'newer';

export class PackError extends Error {
  override name = 'PackError';
  readonly problem: PackProblem;

  constructor(problem: PackProblem, message: string, options?: ErrorOptions) {
    super(message, options);
    this.problem = problem;
  }
}

const SIDES: readonly Side[] = ['w', 'b'];
/** The engine's best move and the next best. The rest of the second line is never shown. */
const LINES = 2;
const BITS = { score: 18, time: 30, id: 50 } as const;
const TENTHS = 10;

/** Small numbers of known size, one after the other, as one large number. Wastes nothing: a choice of 30 takes 4.9 bits. */
class Writer {
  readonly #parts: [value: number, size: number][] = [];

  /** @param size how many values there could be */
  put(value: number, size: number): void {
    if (!Number.isInteger(value) || value < 0 || value >= size) throw new PackError('unfit', `${value} does not fit in ${size}`);
    this.#parts.push([value, size]);
  }
  flag(value: boolean): void {
    this.put(value ? 1 : 0, 2);
  }
  /** A number of any size up to `bits`. Small ones take less. `escapes` leaves room for other things in its place. */
  number(value: number, bits: number, escapes = 0): void {
    const length = value ? value.toString(2).length : 0;
    if (length > bits) throw new PackError('unfit', `${value} has more than ${bits} bits`);
    this.put(length, bits + 1 + escapes);
    if (length > 1) this.put(value - 2 ** (length - 1), 2 ** (length - 1));
  }
  signed(value: number, bits: number, escapes = 0): void {
    this.number(value < 0 ? -2 * value - 1 : 2 * value, bits, escapes);
  }
  text(value: string): void {
    let cut = value;
    let bytes = new TextEncoder().encode(cut);
    while (bytes.length > PACK_CONFIG.maxTextBytes) bytes = new TextEncoder().encode((cut = [...cut].slice(0, -1).join('')));
    this.put(bytes.length, PACK_CONFIG.maxTextBytes + 1);
    for (const byte of bytes) this.put(byte, 256);
  }
  finish(): bigint {
    return this.#parts.reduceRight((total, [value, size]) => total * BigInt(size) + BigInt(value), 0n);
  }
}

/** Reads what a `Writer` wrote, asked in the same order with the same sizes. */
class Reader {
  #rest: bigint;

  constructor(total: bigint) {
    this.#rest = total;
  }
  take(size: number): number {
    if (size < 1) throw new PackError('damaged', 'Nothing to choose from');
    const value = this.#rest % BigInt(size);
    this.#rest /= BigInt(size);
    return Number(value);
  }
  flag(): boolean {
    return this.take(2) === 1;
  }
  /** What follows a length read by `take`. */
  ofLength(length: number): number {
    return length > 1 ? 2 ** (length - 1) + this.take(2 ** (length - 1)) : length;
  }
  number(bits: number): number {
    return this.ofLength(this.take(bits + 1));
  }
  signed(bits: number): number {
    return toSigned(this.number(bits));
  }
  text(): string {
    const bytes = Uint8Array.from({ length: this.take(PACK_CONFIG.maxTextBytes + 1) }, () => this.take(256));
    return new TextDecoder().decode(bytes);
  }
}
const toSigned = (value: number): number => (value % 2 ? -(value + 1) / 2 : value / 2);

/**
 * Every move that could be legal, if it did not matter whether the king is safe, in an order that must never change:
 * a move is stored as its place in this list. Far quicker than asking chess.js, which has the last word when reading.
 */
function candidateMoves(fen: string): string[] {
  const [, side, castling = '', passing = '-'] = fen.split(' ') as [string, Side, string?, string?];
  const board = Board.fromFen(fen);
  const [forward, homeRank, lastRank] = side === 'w' ? [8, 1, 7] : [-8, 6, 0];
  const isFree = (square: number): boolean => board.at(square) === null;
  const targets = (from: number): number[] => {
    const { type } = board.at(from)!;
    const reached = board.attacks(from);
    if (type === 'p') {
      const taken = reached.filter((to) => (isFree(to) ? passing !== '-' && to === squareIndex(passing) : board.at(to)!.side !== side));
      const steps = Math.floor(from / 8) === homeRank ? [from + forward, from + 2 * forward] : [from + forward];
      const blocked = steps.findIndex((to) => !isFree(to));
      return [...taken, ...(blocked < 0 ? steps : steps.slice(0, blocked))];
    }
    const moves = reached.filter((to) => board.at(to)?.side !== side);
    if (type !== 'k') return moves;
    const may = (right: string, between: readonly number[]): boolean => castling.includes(side === 'w' ? right : right.toLowerCase()) && between.every(isFree);
    return [
      ...moves,
      ...(may('K', [from + 1, from + 2]) ? [from + 2] : []),
      ...(may('Q', [from - 1, from - 2, from - 3]) ? [from - 2] : []),
    ];
  };
  return board.pieces(side).flatMap((from) =>
    targets(from).flatMap((to) => {
      const uci = squareName(from) + squareName(to);
      return board.at(from)!.type === 'p' && Math.floor(to / 8) === lastRank ? ['q', 'r', 'b', 'n'].map((piece) => uci + piece) : [uci];
    }),
  );
}

function writeMove(out: Writer, fen: string, uci: string): void {
  const moves = candidateMoves(fen);
  out.put(moves.indexOf(uci), moves.length);
}

/** Reads moves and plays them. One that is not legal means that the link was not written by us. */
function readMoves(from: Reader, chess: Chess, count: number): Move[] {
  return Array.from({ length: count }, () => {
    const moves = candidateMoves(chess.fen());
    return chess.move(toMove(moves[from.take(moves.length)]!));
  });
}

/** A score is stored as the change from the last one like it. One length that no number has stands for a mate. */
function writeScore(out: Writer, score: Score, near: number): number {
  if ('cp' in score) {
    out.signed(score.cp - near, BITS.score, 1);
    return score.cp;
  }
  out.put(BITS.score + 1, BITS.score + 2);
  out.signed(score.mate, BITS.score);
  return near;
}
function readScore(from: Reader, near: number): Score {
  const length = from.take(BITS.score + 2);
  return length > BITS.score ? { mate: from.signed(BITS.score) } : { cp: near + toSigned(from.ofLength(length)) };
}

/** How many lines the engine gives for a position, unless something was cut short. */
const usualLines = ({ terminalScore, legalMoves: count }: GamePosition): number => (terminalScore ? 0 : Math.min(LINES, count));

/** The rest of the last line, when the game went on with its first move. The engine often stays with it. */
const expectedLine = (last: readonly Move[], played: Move | null): readonly Move[] => (last.length && last[0]!.lan === played?.lan ? last.slice(1) : []);

function writeLines(out: Writer, positions: readonly GamePosition[], lines: readonly (readonly EngineLine[])[], linePlies: number): void {
  const isUsual = positions.every((position, ply) => Math.min(LINES, lines[ply]!.length) === usualLines(position));
  out.flag(isUsual);
  let near = 0;
  let last: readonly Move[] = [];
  positions.forEach((position, ply) => {
    const [best, second] = lines[ply]!;
    if (!isUsual) out.put(best ? (second ? 2 : 1) : 0, LINES + 1);
    const expected = expectedLine(last, position.move);
    last = [];
    if (!best) return;
    near = writeScore(out, best.score, near);
    const line = mainLine({ position, lines: lines[ply]! }).slice(0, linePlies);
    last = line;
    const isFull = line.length === linePlies;
    out.flag(isFull);
    if (!isFull) out.put(line.length, linePlies);
    const differs = line.findIndex(({ lan }, i) => lan !== expected[i]?.lan);
    const same = differs < 0 ? line.length : differs;
    out.put(same, line.length + 1);
    for (const { before, lan } of line.slice(same)) writeMove(out, before, lan);
    if (!second) return;
    writeScore(out, second.score, near);
    writeMove(out, position.fen, second.pv[0]!);
  });
}

function readLines(from: Reader, positions: readonly GamePosition[], linePlies: number): EngineLine[][] {
  const isUsual = from.flag();
  let near = 0;
  let last: readonly Move[] = [];
  return positions.map((position) => {
    const count = isUsual ? usualLines(position) : from.take(LINES + 1);
    const expected = expectedLine(last, position.move);
    last = [];
    if (!count) return [];
    const score = readScore(from, near);
    if ('cp' in score) near = score.cp;
    const length = from.flag() ? linePlies : from.take(linePlies);
    const same = expected.slice(0, from.take(length + 1));
    const played = [...same, ...readMoves(from, new Chess(same.at(-1)?.after ?? position.fen), length - same.length)];
    last = played;
    const found: EngineLine[] = [{ multipv: 1, score, depth: 0, pv: played.map(({ lan }) => lan) }];
    if (count > 1) {
      const second = readScore(from, near);
      const moves = candidateMoves(position.fen);
      found.push({ multipv: 2, score: second, depth: 0, pv: [moves[from.take(moves.length)]!] });
    }
    rememberLine(found, played);
    return found;
  });
}

const startSeconds = (timeControl: string | undefined): number => Number(/^\d+/.exec(timeControl ?? '')?.[0] ?? 0);

/** Time is stored as what each move took. Games with whole seconds only do not pay for the tenths. */
function writeClocks(out: Writer, clocks: readonly number[], timeControl: string | undefined): void {
  const hasTenths = clocks.some((clock) => !Number.isInteger(clock));
  const units = hasTenths ? TENTHS : 1;
  out.flag(hasTenths);
  const left = clocks.map((clock) => Math.round(clock * units));
  left.forEach((clock, i) => out.signed((left[i - 2] ?? startSeconds(timeControl) * units) - clock, BITS.time));
}
function readClocks(from: Reader, count: number, timeControl: string | undefined): number[] {
  const units = from.flag() ? TENTHS : 1;
  const left: number[] = [];
  for (let i = 0; i < count; i++) left.push((left[i - 2] ?? startSeconds(timeControl) * units) - from.signed(BITS.time));
  return left.map((clock) => clock / units);
}

function writePlayer(out: Writer, { name, rating }: Player): void {
  out.text(name);
  out.put(Math.min(PACK_CONFIG.maxRating, Math.max(0, Math.round(rating ?? 0))), PACK_CONFIG.maxRating + 1);
}
function readPlayer(from: Reader): Player {
  const name = from.text();
  const rating = from.take(PACK_CONFIG.maxRating + 1);
  return { name, ...(rating ? { rating } : {}) };
}

const checkOf = (digits: string): string => String(hashNumber(digits) % 10 ** PACK_CONFIG.checkDigits).padStart(PACK_CONFIG.checkDigits, '0');
const orUndefined = (text: string): string | undefined => text || undefined;

/** Only a finished game can be packed (FR-1.6). */
export function packReview(review: GameReview, view: PackView, { detail = PACK_DETAILS[0]!, hasNames = true }: PackOptions = {}): string {
  const { game, moves, lines, book } = review;
  if (!isFinalResult(game.result)) throw new PackError('unfit', 'The game is not over');
  const positions = positionsFromUci(game.movesUci, game.startFen);
  const plies = game.movesUci.length;
  const out = new Writer();

  // The site's number for the game leads to the players too.
  const id = hasNames && game.site === 'chess.com' ? Number(game.gameId) : 0;
  out.number(Number.isSafeInteger(id) && id < 2 ** BITS.id ? id : 0, BITS.id);
  out.flag(hasNames);
  if (hasNames) for (const player of [game.white, game.black]) writePlayer(out, player);
  out.put(FINAL_RESULTS.indexOf(game.result), FINAL_RESULTS.length);
  out.text(game.timeControl ?? '');
  out.text(game.startFen ?? '');
  out.put(REVIEW_MODES.indexOf(view.mode), REVIEW_MODES.length);
  out.put(SIDES.indexOf(view.bottom), SIDES.length);

  out.put(plies, PACK_CONFIG.maxPlies + 1);
  out.put(Math.min(plies, Math.max(0, view.ply)), plies + 1);
  out.put(book.bookPlies, plies + 1);
  for (const { move } of positions.slice(1)) writeMove(out, move!.before, move!.lan);

  out.put(detail.linePlies, REVIEW_CONFIG.linePlies + 1);
  writeLines(out, positions, lines, detail.linePlies);
  for (const { deep } of moves) out.flag(deep);

  const clocks = detail.hasClocks && game.clocks?.length === plies ? game.clocks : null;
  out.flag(clocks !== null);
  if (clocks) writeClocks(out, clocks, game.timeControl);

  const digits = `${PACK_CONFIG.format}${out.finish()}`;
  return digits + checkOf(digits);
}

/** The review with as much detail as `maxDigits` allow, or null when even the least is too long. */
export function packToFit(review: GameReview, view: PackView, maxDigits: number, hasNames = true): string | null {
  for (const detail of PACK_DETAILS) {
    const digits = packReview(review, view, { detail, hasNames });
    if (digits.length <= maxDigits) return digits;
  }
  return null;
}

/** What is known of the opening book. Without its data the names are missing, but not which moves were in it. */
export const bookOf = (positions: readonly GamePosition[], bookPlies: number, openings: OpeningData | null): BookResult =>
  openings ? { ...findOpening(positions, openings), bookPlies } : { bookPlies, opening: null, openings: [], leftBook: null };

/** Throws a `PackError` for anything that `packReview` did not write. Names of openings can be added later with `bookOf`. */
export function unpackReview(digits: string, openings: OpeningData | null): { review: GameReview; view: PackView } {
  const body = digits.slice(0, -PACK_CONFIG.checkDigits);
  if (!/^\d{6,}$/.test(digits) || digits.length > PACK_CONFIG.maxDigits) throw new PackError('damaged', 'Not a packed review');
  if (checkOf(body) !== digits.slice(-PACK_CONFIG.checkDigits)) throw new PackError('damaged', 'The check digits differ');
  if (body[0] !== String(PACK_CONFIG.format)) throw new PackError('newer', 'Written by a later version');
  try {
    return rebuild(new Reader(BigInt(body.slice(1))), openings);
  } catch (error) {
    throw error instanceof PackError ? error : new PackError('damaged', 'Not a packed review', { cause: error });
  }
}

function rebuild(from: Reader, openings: OpeningData | null): { review: GameReview; view: PackView } {
  const id = from.number(BITS.id);
  const hasNames = from.flag();
  const [white, black] = hasNames ? [readPlayer(from), readPlayer(from)] : [{ name: 'White' }, { name: 'Black' }];
  const result = FINAL_RESULTS[from.take(FINAL_RESULTS.length)]!;
  const timeControl = orUndefined(from.text());
  const startFen = orUndefined(from.text());
  const mode = REVIEW_MODES[from.take(REVIEW_MODES.length)]!;
  const bottom = SIDES[from.take(SIDES.length)]!;

  const plies = from.take(PACK_CONFIG.maxPlies + 1);
  const ply = from.take(plies + 1);
  const bookPlies = from.take(plies + 1);
  const movesUci = readMoves(from, startFen ? new Chess(startFen) : new Chess(), plies).map(({ lan }) => lan);
  const positions = positionsFromUci(movesUci, startFen);

  const linePlies = from.take(REVIEW_CONFIG.linePlies + 1);
  const lines = readLines(from, positions, linePlies);
  const scores = positions.map(({ terminalScore }, at): Score => {
    const score = terminalScore ?? lines[at]![0]?.score;
    if (!score) throw new PackError('damaged', 'A position has no score');
    return score;
  });

  // The deeper search is known for each move, not for each position, so a move is judged among its own kind.
  const analysed = (deep: boolean): AnalysedPosition[] => positions.map((position, at) => ({ position, lines: lines[at]!, score: scores[at]!, deep }));
  const [quick, deep] = [analysed(false), analysed(true)];
  const moves = movesUci.map((_uci, i) => reviewMove(from.flag() ? deep : quick, i + 1, bookPlies)!);

  const clocks = from.flag() ? readClocks(from, plies, timeControl) : undefined;
  const game: GameRecord = {
    site: id ? 'chess.com' : 'pgn',
    gameId: String(id),
    white,
    black,
    result,
    ...(timeControl ? { timeControl } : {}),
    ...(startFen ? { startFen } : {}),
    movesUci,
    ...(clocks ? { clocks } : {}),
    bottom,
    source: 'manual',
  };
  return {
    review: { game, moves, scores, lines, book: bookOf(positions, bookPlies, openings), summary: summarise(moves, scores, phasesOf(positions)) },
    view: { ply, bottom, mode },
  };
}
