import { Chess } from 'chess.js';
import type { Score, Side } from './types.ts';

export interface GamePosition {
  ply: number;
  fen: string;
  turn: Side;
  legalMoves: number;
  /** SAN of the move that led here. Null for the start position. */
  san: string | null;
  /** Set for checkmate, stalemate and insufficient material, which are never searched (FR-3.2). */
  terminalScore: Score | null;
}

function terminalScore(chess: Chess): Score | null {
  // The sign is what matters: the side to move has been mated.
  if (chess.isCheckmate()) return { mate: chess.turn() === 'w' ? -1 : 1 };
  return chess.isStalemate() || chess.isInsufficientMaterial() ? { cp: 0 } : null;
}

const toMove = (uci: string): { from: string; to: string; promotion?: string } => ({
  from: uci.slice(0, 2),
  to: uci.slice(2, 4),
  ...(uci[4] ? { promotion: uci[4] } : {}),
});

/** Positions P0..Pn of a game, where Pk is the position after ply k (FR-3.1). Throws on an illegal move. */
export function positionsFromUci(movesUci: readonly string[], startFen?: string): GamePosition[] {
  const chess = startFen ? new Chess(startFen) : new Chess();
  const snapshot = (ply: number, san: string | null): GamePosition => ({
    ply,
    san,
    fen: chess.fen(),
    turn: chess.turn(),
    legalMoves: chess.moves().length,
    terminalScore: terminalScore(chess),
  });
  return [snapshot(0, null), ...movesUci.map((uci, i) => snapshot(i + 1, chess.move(toMove(uci)).san))];
}

/** SAN for an engine line. Stops at the first move that is not legal. */
export function sanLine(fen: string, uciMoves: readonly string[], maxPlies: number): string[] {
  const chess = new Chess(fen);
  const line: string[] = [];
  for (const uci of uciMoves.slice(0, maxPlies)) {
    try {
      line.push(chess.move(toMove(uci)).san);
    } catch {
      break;
    }
  }
  return line;
}
