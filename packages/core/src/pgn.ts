import { Chess } from 'chess.js';
import { isFinalResult } from './result.ts';
import type { GameRecord, Player } from './types.ts';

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

/** A short, stable id for a pasted game (FNV-1a). */
function hash(text: string): string {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  return (value >>> 0).toString(16).padStart(8, '0');
}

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
    gameId: hash(`${headers.FEN ?? ''} ${movesUci.join(' ')}`),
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
