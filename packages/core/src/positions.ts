import { Chess } from 'chess.js';

export interface GamePosition {
  ply: number;
  fen: string;
  /** Checkmate, stalemate or insufficient material: scored directly, never searched (FR-3.2). */
  terminal: boolean;
}

/** Positions P0..Pn of a game, where Pk is the position after ply k (FR-3.1). Throws on an illegal move. */
export function positionsFromUci(movesUci: readonly string[], startFen?: string): GamePosition[] {
  const chess = startFen ? new Chess(startFen) : new Chess();
  const snapshot = (ply: number): GamePosition => ({
    ply,
    fen: chess.fen(),
    terminal: chess.isCheckmate() || chess.isStalemate() || chess.isInsufficientMaterial(),
  });
  const positions = [snapshot(0)];
  movesUci.forEach((uci, i) => {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) });
    positions.push(snapshot(i + 1));
  });
  return positions;
}

/** UCI moves from a PGN. Comments, clocks and variations are ignored. */
export function uciFromPgn(pgn: string): string[] {
  const chess = new Chess();
  chess.loadPgn(pgn);
  return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}
