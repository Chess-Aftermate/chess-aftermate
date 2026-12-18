import type { Side } from './types.ts';

/** PRD section 5, "Accuracy": lichess's published fit plus one point for uncertainty. */
const CURVE = { scale: 103.1668, decay: -0.04354, offset: -3.1669, uncertainty: 1 } as const;
const WINDOW = { pliesPerStep: 10, min: 2, max: 8 } as const;
const WEIGHT = { min: 0.5, max: 12 } as const;
/** Stops a single move with accuracy 0 from dividing by zero in the harmonic mean. */
const HARMONIC_FLOOR = 1;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Accuracy, 0 to 100, of a move that gave up `loss` win-percentage points. */
export function moveAccuracy(loss: number): number {
  return clamp(CURVE.scale * Math.exp(CURVE.decay * loss) + CURVE.offset + CURVE.uncertainty, 0, 100);
}

function standardDeviation(values: readonly number[]): number {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
}

/** How much each move counts: the volatility of the window of positions ending with that move. */
function moveWeights(wins: readonly number[]): number[] {
  const plies = wins.length - 1;
  const size = clamp(Math.floor(plies / WINDOW.pliesPerStep), WINDOW.min, WINDOW.max);
  return Array.from({ length: plies }, (_, i) => {
    const start = Math.max(0, i + 2 - size);
    return clamp(standardDeviation(wins.slice(start, start + size)), WEIGHT.min, WEIGHT.max);
  });
}

export interface ScoredMove {
  side: Side;
  accuracy: number;
  /** Forced moves say nothing about how well someone played. */
  counts: boolean;
}

/**
 * Game accuracy per player.
 * @param wins White's win percentage for every position, P0 to Pn
 * @param moves one entry per ply
 */
export function gameAccuracy(wins: readonly number[], moves: readonly ScoredMove[]): Record<Side, number | null> {
  const weights = moveWeights(wins);
  const forSide = (side: Side): number | null => {
    const own = moves.flatMap((m, i) => (m.side === side && m.counts ? [{ value: m.accuracy, weight: weights[i]! }] : []));
    if (!own.length) return null;
    const weighted = own.reduce((sum, m) => sum + m.value * m.weight, 0) / own.reduce((sum, m) => sum + m.weight, 0);
    const harmonic = own.length / own.reduce((sum, m) => sum + 1 / Math.max(HARMONIC_FLOOR, m.value), 0);
    return (weighted + harmonic) / 2;
  };
  return { w: forSide('w'), b: forSide('b') };
}
