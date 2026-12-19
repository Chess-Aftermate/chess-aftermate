import { Board } from './board.ts';
import type { GamePosition } from './positions.ts';

export const PHASES = ['opening', 'middlegame', 'endgame'] as const;
export type Phase = (typeof PHASES)[number];

/** Counts of knights, bishops, rooks and queens. A full board has 14. */
const PHASE_CONFIG = {
  /** The middlegame begins when no more than this many are left, */
  middlegamePieces: 10,
  /** or when no more than this many knights and bishops still stand where they started. */
  undeveloped: 2,
  /** The endgame begins when no more than this many are left. */
  endgamePieces: 6,
} as const;

const HOME_SQUARES = { n: { w: [1, 6], b: [57, 62] }, b: { w: [2, 5], b: [58, 61] } } as const;

function phaseAt(fen: string): Phase {
  const { squares } = Board.fromFen(fen);
  let pieces = 0;
  let undeveloped = 0;
  squares.forEach((piece, square) => {
    if (!piece || piece.type === 'p' || piece.type === 'k') return;
    pieces++;
    if (piece.type !== 'n' && piece.type !== 'b') return;
    if ((HOME_SQUARES[piece.type][piece.side] as readonly number[]).includes(square)) undeveloped++;
  });
  if (pieces <= PHASE_CONFIG.endgamePieces) return 'endgame';
  return pieces <= PHASE_CONFIG.middlegamePieces || undeveloped <= PHASE_CONFIG.undeveloped ? 'middlegame' : 'opening';
}

/** The phase each move was played in, by ply. A game never goes back to an earlier phase. */
export function phasesOf(positions: readonly GamePosition[]): Phase[] {
  let reached = 0;
  const phases = positions.map(({ fen }) => {
    reached = Math.max(reached, PHASES.indexOf(phaseAt(fen)));
    return PHASES[reached]!;
  });
  // A move belongs to the position it was played from.
  return [phases[0]!, ...phases.slice(0, -1)];
}
