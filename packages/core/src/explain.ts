import type { Move } from 'chess.js';
import { Board, other, PIECE_NAME, PIECE_VALUE, squareIndex, squareName, type PieceType } from './board.ts';
import { bucket } from './classify.ts';
import { hangingPiece, piecesInLine, type Offer } from './sacrifice.ts';
import type { Explanation, MoveLabel, Score, Side } from './types.ts';

const EXPLAIN_CONFIG = {
  /** Moves of the engine's line quoted in the fallback. */
  quotedPlies: 3,
  /** Material won or lost that is worth mentioning. */
  minHang: 2,
  minCapture: 1,
  /** Pieces worth this much count as targets of a fork, pin or skewer. */
  minTarget: 3,
  /** Win-percentage points a trade must cost to be called a bad one. */
  minTradeLoss: 15,
  /** Most material, without pawns and kings, either side has in an ending. */
  maxEndingMaterial: 13,
} as const;

export interface ExplainInput {
  label: MoveLabel;
  move: Move;
  /** The engine's line instead of the move. */
  best: readonly Move[];
  /** The engine's line after the move, starting with the opponent's reply. */
  reply: readonly Move[];
  scoreBefore: Score;
  scoreAfter: Score;
  loss: number;
  playedWin: number;
  sacrifice: Offer | null;
}

const WEAK: readonly MoveLabel[] = ['inaccuracy', 'mistake', 'miss', 'blunder'];
const SILENT: readonly MoveLabel[] = ['best', 'book', 'forced'];

/** Moves until mate for `side`, or null when the score is not a mate for it. */
function mateFor(side: Side, score: Score): number | null {
  if (!('mate' in score) || score.mate > 0 !== (side === 'w')) return null;
  return Math.abs(score.mate);
}

const named = (board: Board, square: number): string => PIECE_NAME[board.at(square)!.type];
const taken = (move: Move | undefined): number => (move?.captured ? PIECE_VALUE[move.captured] : 0);

type Detector = (input: ExplainInput) => Explanation | null;

const allowsMate: Detector = ({ move, reply, scoreAfter }) => {
  const distance = mateFor(other(move.color), scoreAfter);
  if (!distance || !reply[0]) return null;
  return { motif: 'allows-mate', text: `Allows mate in ${distance}, starting with ${reply[0].san}.` };
};

const missesMate: Detector = ({ move, best, scoreBefore, scoreAfter }) => {
  const distance = mateFor(move.color, scoreBefore);
  if (!distance || mateFor(move.color, scoreAfter) || !best[0]) return null;
  return { motif: 'misses-mate', text: `Missed mate in ${distance} with ${best[0].san}.` };
};

/** The engine's line must really take the piece; an exchange on paper is not enough. */
const hangsPiece: Detector = ({ move, reply }) => {
  const hanging = hangingPiece(move.after, move.color);
  if (!hanging || hanging.cost - taken(move) < EXPLAIN_CONFIG.minHang) return null;
  if (!reply[0]?.captured || reply[0].to !== hanging.square) return null;
  const { piece, square } = hanging;
  const defended = Board.fromFen(move.after).attackers(squareIndex(square), move.color).length > 0;
  const text = defended
    ? `${move.san} lets ${reply[0].san} win material: the ${PIECE_NAME[piece]} on ${square} is not defended well enough.`
    : `${move.san} leaves the ${PIECE_NAME[piece]} on ${square} undefended.`;
  return { motif: 'hangs-piece', text };
};

const allowsFork: Detector = ({ move, reply }) => {
  const [fork, , capture] = reply;
  if (!fork) return null;
  const board = Board.fromFen(fork.after);
  const from = squareIndex(fork.to);
  const targets = board
    .attacks(from)
    .filter((square) => board.at(square)?.side === move.color && PIECE_VALUE[board.at(square)!.type] >= EXPLAIN_CONFIG.minTarget);
  if (targets.length < 2 || board.exchangeGain(from, move.color) > 0) return null;
  // The same piece must go on to take something in the engine's line.
  if (capture?.from !== fork.to || !capture.captured) return null;
  const [first, second] = targets.sort((a, b) => PIECE_VALUE[board.at(b)!.type] - PIECE_VALUE[board.at(a)!.type]);
  return { motif: 'allows-fork', text: `Allows ${fork.san}, forking the ${named(board, first!)} and ${named(board, second!)}.` };
};

const allowsPinOrSkewer: Detector = ({ move, reply }) => {
  const [attack, , follow] = reply;
  if (!attack || attack.captured) return null;
  const board = Board.fromFen(attack.after);
  if (board.exchangeGain(squareIndex(attack.to), move.color) > 0) return null;
  const value = (square: number): number => PIECE_VALUE[board.at(square)!.type];
  for (const [front, back] of piecesInLine(board, attack.to)) {
    if (value(front) < EXPLAIN_CONFIG.minTarget || value(back) < EXPLAIN_CONFIG.minTarget) continue;
    const confirmed = follow?.captured && [squareName(front), squareName(back)].includes(follow.to);
    if (!confirmed) continue;
    if (value(front) > value(back)) {
      return { motif: 'allows-skewer', text: `Allows ${attack.san}, a skewer through the ${named(board, front)} to the ${named(board, back)}.` };
    }
    if (value(back) > value(front)) {
      return { motif: 'allows-pin', text: `Allows ${attack.san}, pinning the ${named(board, front)} to the ${named(board, back)}.` };
    }
  }
  return null;
};

const missesCapture: Detector = ({ move, best }) => {
  const capture = best[0];
  if (!capture?.captured) return null;
  const gain = Board.fromFen(move.before).exchangeGain(squareIndex(capture.to), move.color);
  const played = move.captured ? Board.fromFen(move.before).exchangeGain(squareIndex(move.to), move.color) : 0;
  if (gain < EXPLAIN_CONFIG.minCapture || played >= gain) return null;
  const prize = gain === PIECE_VALUE[capture.captured] ? `a ${PIECE_NAME[capture.captured]}` : 'material';
  return { motif: 'misses-capture', text: `Missed ${capture.san}, which wins ${prize}.` };
};

const badTrade: Detector = ({ move, reply, loss, playedWin }) => {
  const back = reply[0];
  if (!move.captured || back?.to !== move.to || !back.captured || loss < EXPLAIN_CONFIG.minTradeLoss) return null;
  const board = Board.fromFen(back.after);
  const before = Board.fromFen(move.before);
  if (board.balance(move.color) !== before.balance(move.color)) return null;
  const heavy = (side: Side): number =>
    board.pieces(side).reduce((sum, square) => {
      const { type } = board.at(square)!;
      return type === 'p' || type === 'k' ? sum : sum + PIECE_VALUE[type];
    }, 0);
  if (Math.max(heavy('w'), heavy('b')) > EXPLAIN_CONFIG.maxEndingMaterial) return null;
  const kind = bucket(playedWin) === 'losing' ? 'a lost' : 'a worse';
  return { motif: 'bad-trade', text: `The trade leads to ${kind} ending.` };
};

const WEAK_DETECTORS: readonly Detector[] = [
  allowsMate,
  missesMate,
  hangsPiece,
  allowsFork,
  allowsPinOrSkewer,
  missesCapture,
  badTrade,
];

function sacrificeText({ move, playedWin, sacrifice }: ExplainInput): Explanation {
  const piece: PieceType = sacrifice?.piece ?? move.piece;
  const reward = bucket(playedWin) === 'winning' ? 'for a winning position' : 'and keeps the balance';
  return { motif: 'sacrifice', text: `${move.san} gives up the ${PIECE_NAME[piece]} ${reward}.` };
}

function onlyMoveText({ move, playedWin }: ExplainInput): Explanation {
  const result = bucket(playedWin) === 'winning' ? 'keeps the win' : 'holds';
  return { motif: 'only-move', text: `${move.san} is the only move that ${result}.` };
}

/** One or two sentences about a move, built from rules (FR-5.1). Null when there is nothing to add. */
export function explainMove(input: ExplainInput): Explanation | null {
  const { label, best } = input;
  if (label === 'brilliant') return sacrificeText(input);
  if (label === 'great') return onlyMoveText(input);
  const better = best[0]?.san;
  if (SILENT.includes(label) || !better) return null;
  if (WEAK.includes(label)) {
    for (const detect of WEAK_DETECTORS) {
      const found = detect(input);
      if (!found) continue;
      const namesIt = found.text.includes(` ${better}`);
      return namesIt ? found : { ...found, text: `${found.text} Best was ${better}.` };
    }
  }
  const line = best.slice(0, EXPLAIN_CONFIG.quotedPlies).map((m) => m.san).join(' ');
  return { motif: 'generic', text: `Better was ${better}. The engine line: ${line}.` };
}
