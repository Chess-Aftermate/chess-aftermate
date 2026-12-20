import {
  criticalMoves,
  findOpening,
  isFinalResult,
  phasesOf,
  positionsFromUci,
  reviewMove,
  summarise,
  trimLines,
  type AnalysedPosition,
  type BookResult,
  type EngineLine,
  type GamePosition,
  type GameRecord,
  type GameReview,
  type MoveReview,
  type OpeningData,
  type ReviewSummary,
  type Score,
} from '@aftermate/core';
import { covers } from './cache.ts';
import { PASS_2_LIMITS, type PassBudget, type ReviewBudget } from './config.ts';
import { pause } from './pause.ts';
import type { Searcher } from './pool.ts';

/** Pass 1 counts positions; Pass 2 counts the moves being checked again. */
export interface ReviewProgress {
  pass: 1 | 2;
  done: number;
  total: number;
  etaMs: number;
}

export type ReviewEvent =
  | { type: 'game'; game: GameRecord; positions: GamePosition[]; book: BookResult }
  | { type: 'positionResult'; ply: number; score: Score; lines: EngineLine[] }
  | { type: 'moveLabel'; move: MoveReview }
  | ({ type: 'progress' } & ReviewProgress)
  /** Sent after each pass. The last one is final. */
  | { type: 'summary'; summary: ReviewSummary }
  | { type: 'done'; review: GameReview };

export type ReviewProblem = 'unfinished' | 'invalid-game' | 'engine';

export class ReviewError extends Error {
  override name = 'ReviewError';
  readonly problem: ReviewProblem;

  constructor(problem: ReviewProblem, cause?: unknown) {
    super(`Review failed: ${problem}`, { cause });
    this.problem = problem;
  }
}

export interface ReviewOptions {
  /** Must not start anything until its first search: that comes only once the game is known to be over. */
  engine: Searcher;
  budget: ReviewBudget;
  openings: OpeningData;
  onEvent: (event: ReviewEvent) => void;
  signal: AbortSignal;
}

function readPositions(game: GameRecord): GamePosition[] {
  try {
    return positionsFromUci(game.movesUci, game.startFen);
  } catch (error) {
    throw new ReviewError('invalid-game', error);
  }
}

/**
 * Reviews one game: every position quickly, then the critical ones again with a larger search (FR-3.3, FR-3.4).
 * Results are reported as they arrive, and a label may change until `done`.
 *
 * This is the only place that asks an engine about a game, and it refuses one without a final result
 * before doing anything else (FR-1.6). Rejects with the signal's reason when cancelled.
 */
export async function reviewGame(game: GameRecord, options: ReviewOptions): Promise<GameReview> {
  const { engine, budget, openings, onEvent, signal } = options;
  if (!isFinalResult(game.result)) throw new ReviewError('unfinished');
  signal.throwIfAborted();
  const positions = readPositions(game);
  await pause();
  signal.throwIfAborted();
  const book = findOpening(positions, openings);
  const phases = phasesOf(positions);
  onEvent({ type: 'game', game, positions, book });
  await pause();

  const analysed: AnalysedPosition[] = positions.map((position) => ({
    position,
    lines: [],
    score: position.terminalScore,
    deep: position.terminalScore !== null,
  }));
  const moves: MoveReview[] = [];

  /** Labels the move that led to `ply`, once both of its positions have a score. */
  const label = (ply: number): void => {
    const move = reviewMove(analysed, ply, book.bookPlies);
    if (!move) return;
    moves[ply - 1] = move;
    onEvent({ type: 'moveLabel', move });
  };

  const search = async (plies: readonly number[], limits: PassBudget, onStep: (done: number, etaMs: number) => void): Promise<void> => {
    const start = performance.now();
    let done = 0;
    await engine.run(
      plies.map((ply) => ({ fen: positions[ply]!.fen, ...limits })),
      {
        signal,
        onResult: (index, { lines, request }) => {
          const ply = plies[index]!;
          const score = lines[0]?.score;
          if (signal.aborted || !score) return;
          const deep = budget.pass2 !== null && covers(request, budget.pass2);
          analysed[ply] = { position: positions[ply]!, lines, score, deep };
          onEvent({ type: 'positionResult', ply, score, lines: trimLines(lines) });
          // A result changes the moves on both sides, and the next one's chance of being a Miss.
          for (const affected of [ply, ply + 1, ply + 2]) label(affected);
          done++;
          onStep(done, Math.round(((performance.now() - start) / done) * (plies.length - done)));
        },
      },
    );
  };

  const summary = (): ReviewSummary => {
    const scores = analysed.map(({ score }) => score).filter((score) => score !== null);
    if (scores.length !== positions.length) throw new Error('Some positions have no result');
    return summarise(moves, scores, phases);
  };

  const firstPass = async (): Promise<void> => {
    const plies = positions.filter((position) => !position.terminalScore).map(({ ply }) => ply);
    await search(plies, budget.pass1, (done, etaMs) => onEvent({ type: 'progress', pass: 1, done, total: plies.length, etaMs }));
  };

  /** A second round picks up moves that only look critical once the first has finished. */
  const secondPass = async (limits: PassBudget): Promise<void> => {
    let left: number = PASS_2_LIMITS.maxPositions;
    for (let round = 0; round < PASS_2_LIMITS.rounds && left > 0; round++) {
      const critical = criticalMoves(moves).map(({ ply }) => ply);
      const plies = [...new Set(critical.flatMap((ply) => [ply - 1, ply]))].filter((ply) => !analysed[ply]!.deep).slice(0, left);
      if (!plies.length) return;
      left -= plies.length;
      onEvent({ type: 'summary', summary: summary() });
      const total = critical.length;
      onEvent({ type: 'progress', pass: 2, done: 0, total, etaMs: 0 });
      await search(plies, limits, (_done, etaMs) => {
        const settled = critical.filter((ply) => moves[ply - 1]!.deep).length;
        onEvent({ type: 'progress', pass: 2, done: settled, total, etaMs });
      });
    }
  };

  try {
    await firstPass();
    if (budget.pass2) await secondPass(budget.pass2);
    signal.throwIfAborted();
    const review: GameReview = {
      game,
      moves,
      scores: analysed.map(({ score }) => score!),
      lines: analysed.map(({ lines }) => trimLines(lines)),
      book,
      summary: summary(),
    };
    onEvent({ type: 'summary', summary: review.summary });
    onEvent({ type: 'done', review });
    return review;
  } catch (error) {
    signal.throwIfAborted();
    throw new ReviewError('engine', error);
  }
}
