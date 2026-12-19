import type { EngineLine, MoveLabel, Score, Side } from './types.ts';
import { winFor } from './winprob.ts';

/** Every threshold of PRD section 5, in win-percentage points unless noted. */
export const CLASSIFY_CONFIG = {
  /** Largest loss for each label. */
  loss: { best: 0.05, excellent: 2, good: 5, inaccuracy: 10, mistake: 20 },
  /** A known move that gives up more is judged like any other, so a popular trap is not praised. */
  book: { maxLoss: 10 },
  /** Below the first number is losing, above the second winning. */
  buckets: { losing: 35, winning: 65 },
  brilliant: { maxLoss: 2, maxOtherWin: 90, minPlayedWin: 45 },
  /** A capture that wins more than `maxCapture` at once is not hard to find, so it is not Great. */
  great: { minGap: 15, maxCapture: 2 },
  miss: { minOpponentLoss: 10, minChance: 10, minLoss: 5, minPlayedWin: 40 },
} as const;

export type Bucket = 'losing' | 'drawish' | 'winning';

export function bucket(win: number): Bucket {
  const { losing, winning } = CLASSIFY_CONFIG.buckets;
  if (win < losing) return 'losing';
  return win > winning ? 'winning' : 'drawish';
}

export interface MoveContext {
  mover: Side;
  /** Legal moves in the position before the move. */
  legalMoves: number;
  played: string;
  /** Engine lines for the position before the move, best first. */
  before: readonly EngineLine[];
  /** Score of the position after the move. */
  after: Score;
  isBook?: boolean;
  /** Both positions come from the deeper search. Brilliant and Great are never given without it. */
  deep?: boolean;
  /** The opponent's previous move: its loss, and the mover's winning chances before it. */
  previous?: { loss: number; winBefore: number } | null;
  /** Takes back on the square where the opponent just captured, for at least the same value. */
  isRecapture?: boolean;
  /** Whether the move gives up material. Costly, so asked only when everything else fits. */
  isSacrifice?: () => boolean;
  /** Material the move wins at once by capturing. */
  captureGain?: () => number;
}

export interface Judgement {
  label: MoveLabel;
  /** Brilliant or Great, when only the deeper search is missing. */
  candidate: MoveLabel | null;
  bestWin: number;
  playedWin: number;
  loss: number;
}

type Wins = Pick<Judgement, 'bestWin' | 'playedWin' | 'loss'>;

/** Win percentages before and after a move, and what it gave up. */
export function measureMove({ mover, played, before, after }: Pick<MoveContext, 'mover' | 'played' | 'before' | 'after'>): Wins {
  const best = before[0];
  if (!best) throw new Error('No engine line for the position before the move');
  const bestWin = winFor(mover, best.score);
  // A score from the same search is the fairest comparison; otherwise use the position after the move.
  const searched = before.find((line) => line.pv[0] === played);
  const playedWin = winFor(mover, searched?.score ?? after);
  return { bestWin, playedWin, loss: Math.max(0, bestWin - playedWin) };
}

export function classifyMove(ctx: MoveContext): Judgement {
  const wins = measureMove(ctx);
  if (ctx.legalMoves === 1) return { ...wins, label: 'forced', candidate: null };
  if (ctx.isBook && wins.loss <= CLASSIFY_CONFIG.book.maxLoss) return { ...wins, label: 'book', candidate: null };
  const special = isBrilliant(ctx, wins) ? 'brilliant' : isGreat(ctx, wins) ? 'great' : null;
  if (special && ctx.deep) return { ...wins, label: special, candidate: null };
  return { ...wins, label: ordinaryLabel(ctx, wins), candidate: special };
}

const isTopMove = (ctx: MoveContext): boolean => ctx.before[0]!.pv[0] === ctx.played;

function isBrilliant(ctx: MoveContext, { bestWin, playedWin, loss }: Wins): boolean {
  const { maxLoss, maxOtherWin, minPlayedWin } = CLASSIFY_CONFIG.brilliant;
  if (loss > maxLoss || playedWin < minPlayedWin || ctx.isRecapture) return false;
  // Already winning means winning without this move: a sacrifice that makes the win still counts.
  const other = ctx.before.find((line) => line.pv[0] !== ctx.played);
  if ((other ? winFor(ctx.mover, other.score) : bestWin) >= maxOtherWin) return false;
  return ctx.isSacrifice?.() ?? false;
}

function isGreat(ctx: MoveContext, { bestWin }: Wins): boolean {
  const second = ctx.before[1];
  if (!isTopMove(ctx) || !second || ctx.isRecapture) return false;
  const { minGap, maxCapture } = CLASSIFY_CONFIG.great;
  const secondWin = winFor(ctx.mover, second.score);
  if (bestWin - secondWin < minGap || bucket(bestWin) === bucket(secondWin)) return false;
  return (ctx.captureGain?.() ?? 0) <= maxCapture;
}

function isMiss({ previous }: MoveContext, { bestWin, playedWin, loss }: Wins): boolean {
  const { minOpponentLoss, minChance, minLoss, minPlayedWin } = CLASSIFY_CONFIG.miss;
  if (!previous || previous.loss < minOpponentLoss) return false;
  return bestWin - previous.winBefore >= minChance && loss >= minLoss && playedWin >= minPlayedWin;
}

function ordinaryLabel(ctx: MoveContext, wins: Wins): MoveLabel {
  const limit = CLASSIFY_CONFIG.loss;
  if (isTopMove(ctx) || wins.loss < limit.best) return 'best';
  if (isMiss(ctx, wins)) return 'miss';
  if (wins.loss <= limit.excellent) return 'excellent';
  if (wins.loss <= limit.good) return 'good';
  if (wins.loss <= limit.inaccuracy) return 'inaccuracy';
  if (wins.loss <= limit.mistake) return 'mistake';
  return 'blunder';
}
