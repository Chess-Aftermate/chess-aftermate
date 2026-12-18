import {
  isFinalResult,
  positionsFromUci,
  reviewMove,
  summarise,
  type EngineLine,
  type GamePosition,
  type GameRecord,
  type GameReview,
  type MoveReview,
  type ReviewSummary,
  type Score,
} from '@ogr/core';
import { PASS_1 } from './config.ts';
import type { Searcher } from './pool.ts';

export type ReviewEvent =
  | { type: 'game'; game: GameRecord; positions: GamePosition[] }
  | { type: 'positionResult'; ply: number; score: Score }
  | { type: 'moveLabel'; move: MoveReview }
  | { type: 'progress'; done: number; total: number; etaMs: number }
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
  /** Starts the engines. Called only once the game is known to be over. */
  startEngine: () => Promise<Searcher>;
  /** Node limit for each position. */
  nodes: number;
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
 * Reviews one game with Pass 1 (FR-3.3), reporting results as they arrive.
 *
 * This is the only place that starts an engine for a game, and it refuses one without a final result
 * before doing anything else (FR-1.6). Rejects with the signal's reason when cancelled.
 */
export async function reviewGame(game: GameRecord, options: ReviewOptions): Promise<GameReview> {
  const { startEngine, nodes, onEvent, signal } = options;
  if (!isFinalResult(game.result)) throw new ReviewError('unfinished');
  signal.throwIfAborted();
  const positions = readPositions(game);
  onEvent({ type: 'game', game, positions });

  const lines: (readonly EngineLine[])[] = positions.map(() => []);
  const scores: (Score | null)[] = positions.map((position) => position.terminalScore);
  const moves: MoveReview[] = [];

  /** Labels the move that led to `ply`, once both of its positions have a score. */
  const label = (ply: number): void => {
    const before = positions[ply - 1];
    const after = positions[ply];
    const scoreAfter = scores[ply];
    if (!before || !after || !scoreAfter || !lines[ply - 1]?.length) return;
    const move = reviewMove({ before, after, uci: game.movesUci[ply - 1]!, lines: lines[ply - 1]!, scoreAfter });
    moves[ply - 1] = move;
    onEvent({ type: 'moveLabel', move });
  };

  const jobs = positions.filter((position) => !position.terminalScore);
  let engine: Searcher | null = null;
  const stop = (): void => engine?.dispose();
  signal.addEventListener('abort', stop);
  try {
    engine = await startEngine();
    signal.throwIfAborted();
    const start = performance.now();
    let done = 0;
    await engine.run(
      jobs.map(({ fen }) => ({ fen, nodes, multipv: PASS_1.multipv })),
      (index, result) => {
        const { ply } = jobs[index]!;
        const best = result.lines[0];
        if (signal.aborted || !best) return;
        lines[ply] = result.lines;
        scores[ply] = best.score;
        onEvent({ type: 'positionResult', ply, score: best.score });
        label(ply);
        label(ply + 1);
        done++;
        const etaMs = Math.round(((performance.now() - start) / done) * (jobs.length - done));
        onEvent({ type: 'progress', done, total: jobs.length, etaMs });
      },
    );
    signal.throwIfAborted();
  } catch (error) {
    signal.throwIfAborted();
    throw new ReviewError('engine', error);
  } finally {
    signal.removeEventListener('abort', stop);
    engine?.dispose();
  }

  const finalScores = scores.filter((score) => score !== null);
  if (finalScores.length !== positions.length) throw new ReviewError('engine');
  const summary = summarise(moves, finalScores);
  onEvent({ type: 'summary', summary });
  const review: GameReview = { game, moves, scores: finalScores, summary };
  onEvent({ type: 'done', review });
  return review;
}
