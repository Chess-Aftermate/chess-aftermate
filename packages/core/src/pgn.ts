import { Chess } from 'chess.js';
import { hashText } from './hash.ts';
import { APP_NAME } from './name.ts';
import { formatMove } from './notation.ts';
import { isFinalResult } from './result.ts';
import type { GameRecord, GameReview, MoveLabel, Player, Score } from './types.ts';

export type PgnProblem = 'invalid' | 'unfinished' | 'variant';

export class PgnError extends Error {
  override name = 'PgnError';
  readonly problem: PgnProblem;

  constructor(problem: PgnProblem) {
    super(`PGN is ${problem}`);
    this.problem = problem;
  }
}

const CLOCK = /\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/;
const RESULT_AT_END = /(1-0|0-1|1\/2-1\/2|\*)\s*$/;
const STANDARD_VARIANTS = ['standard', 'chess', 'from position'];

function player(name: string | undefined, elo: string | undefined, fallback: string): Player {
  const rating = Number(elo);
  return { name: name && name !== '?' ? name : fallback, ...(rating > 0 ? { rating } : {}) };
}

/** Reads a finished standard game. Comments, NAGs and variations are skipped; clocks are kept (FR-1.5). */
export function parsePgn(text: string): GameRecord {
  const chess = new Chess();
  try {
    chess.loadPgn(text.trim());
  } catch {
    throw new PgnError('invalid');
  }
  const headers = chess.getHeaders();
  const moves = chess.history({ verbose: true });
  if (headers.Variant && !STANDARD_VARIANTS.includes(headers.Variant.toLowerCase())) throw new PgnError('variant');
  if (!moves.length) throw new PgnError('invalid');

  // Both places must agree that the game is over when both are present (FR-1.6).
  const tagged = /\[Result\s+"([^"]*)"\]/.exec(text)?.[1];
  const atEnd = RESULT_AT_END.exec(text)?.[1];
  const result = tagged ?? atEnd;
  if (!isFinalResult(result) || atEnd === '*') throw new PgnError('unfinished');

  const comments = new Map(chess.getComments().map(({ fen, comment }) => [fen, comment]));
  const clocks = moves.map(({ after }) => {
    const match = CLOCK.exec(comments.get(after) ?? '');
    return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
  });
  const movesUci = moves.map((m) => m.from + m.to + (m.promotion ?? ''));
  return {
    site: 'pgn',
    gameId: hashText(text.trim()),
    white: player(headers.White ?? undefined, headers.WhiteElo ?? undefined, 'White'),
    black: player(headers.Black ?? undefined, headers.BlackElo ?? undefined, 'Black'),
    result,
    ...(headers.TimeControl && headers.TimeControl !== '-' ? { timeControl: headers.TimeControl } : {}),
    ...(headers.FEN ? { startFen: headers.FEN } : {}),
    movesUci,
    ...(clocks.every((c) => c !== null) ? { clocks } : {}),
    source: 'manual',
  };
}

/** The annotation signs every chess program knows. Labels without one are left to the comment. */
const SIGNS: Partial<Record<MoveLabel, string>> = { brilliant: '$3', great: '$1', inaccuracy: '$6', mistake: '$2', miss: '$2', blunder: '$4' };
const LINE_WIDTH = 100;

const clockText = (seconds: number): string => {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(Math.floor(seconds) % 60)}`;
};
const evalText = (score: Score): string => ('mate' in score ? `#${score.mate}` : (score.cp / 100).toFixed(2));

/**
 * The game as a PGN with evaluations, clocks and comments, for any other chess program.
 * @param commentOn the comment on the move that led to a ply
 */
export function writePgn({ game, moves, scores, book }: GameReview, commentOn: (ply: number) => string | null): string {
  const tags: Record<string, string | number | undefined> = {
    Event: 'Reviewed game',
    Site: game.site === 'pgn' ? '?' : game.site,
    GameId: game.site === 'pgn' ? undefined : game.gameId,
    White: game.white.name,
    Black: game.black.name,
    Result: game.result,
    WhiteElo: game.white.rating,
    BlackElo: game.black.rating,
    TimeControl: game.timeControl,
    ECO: book.opening?.eco,
    Opening: book.opening?.name,
    SetUp: game.startFen && '1',
    FEN: game.startFen,
    Annotator: APP_NAME,
  };
  const header = Object.entries(tags).flatMap(([name, value]) =>
    value === undefined ? [] : [`[${name} "${String(value).replace(/["\\]/g, "'")}"]`],
  );
  const words = moves.flatMap(({ ply, san, label }) => {
    const clock = game.clocks?.[ply - 1];
    const score = scores[ply];
    const notes = [score && `[%eval ${evalText(score)}]`, clock !== undefined && `[%clk ${clockText(clock)}]`, commentOn(ply)];
    const comment = notes.filter(Boolean).join(' ');
    return [
      ...formatMove(ply, san).split(' '),
      ...(SIGNS[label] ? [SIGNS[label]] : []),
      ...(comment ? `{ ${comment.replace(/[{}]/g, '')} }`.split(' ') : []),
    ];
  });
  const lines: string[] = [''];
  for (const word of [...words, game.result]) {
    const line = lines.at(-1)!;
    if (line && line.length + word.length >= LINE_WIDTH) lines.push(word);
    else lines[lines.length - 1] = line ? `${line} ${word}` : word;
  }
  return `${header.join('\n')}\n\n${lines.join('\n')}\n`;
}
