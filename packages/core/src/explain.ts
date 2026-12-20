import type { Move } from 'chess.js';
import { Board, other, PIECE_NAME, PIECE_VALUE, type PieceType, SIDE_NAME, squareIndex, squareName } from './board.ts';
import { bucket } from './classify.ts';
import { ideaOf } from './ideas.ts';
import { describeHaul, haulOf } from './material.ts';
import type { Opening } from './openings.ts';
import { findSacrifice, hangingPiece, piecesInLine, type Offer } from './sacrifice.ts';
import type { Explanation, MoveLabel, Score, Side } from './types.ts';

const EXPLAIN_CONFIG = {
  /** Material lost that is worth mentioning. */
  minHang: 2,
  minLoss: 1,
  /** Pieces worth this much count as targets of a fork, pin or skewer. */
  minTarget: 3,
  /** Win-percentage points a trade must cost to be called a bad one. */
  minTradeLoss: 15,
  /** Most material, without pawns and kings, either side has in an ending. */
  maxEndingMaterial: 13,
  /** Winning chances in words, from the best down: a position is the first one whose number it reaches. */
  standings: [
    [78, 'winning'],
    [62, 'clearly better'],
    [53, 'slightly better'],
    [47, 'level'],
    [38, 'slightly worse'],
    [22, 'clearly worse'],
    [0, 'losing'],
  ],
} as const;

export interface ExplainInput {
  label: MoveLabel;
  move: Move;
  /** The move just before it. */
  previous: Move | null;
  /** The engine's line instead of the move. */
  best: readonly Move[];
  /** The engine's line after the move, starting with the opponent's reply. */
  reply: readonly Move[];
  scoreBefore: Score;
  scoreAfter: Score;
  /** The mover's winning chances with the best move, and with the one played. */
  bestWin: number;
  playedWin: number;
  /** The engine's choice if the move were not there, and the mover's chances then. */
  alternative: () => { san: string; win: number } | null;
  sacrifice: Offer | null;
  /** For a book move: the opening it belongs to, and the one before it. */
  opening: Opening | null;
  previousOpening: Opening | null;
}

type Cause = Pick<Explanation, 'motif' | 'text'>;
type Detector = (input: ExplainInput) => Cause | null;

const WEAK: readonly MoveLabel[] = ['inaccuracy', 'mistake', 'miss', 'blunder'];

const sentence = (text: string): string => `${text[0]!.toUpperCase()}${text.slice(1)}.`;
const standing = (win: number): string => EXPLAIN_CONFIG.standings.find(([least]) => win >= least)![1];
const named = (board: Board, square: number): string => PIECE_NAME[board.at(square)!.type];
const taken = (move: Move | undefined): number => (move?.captured ? PIECE_VALUE[move.captured] : 0);

/** Moves until mate for `side`, or null when the score is not a mate for it. */
function mateFor(side: Side, score: Score): number | null {
  if (!('mate' in score) || score.mate > 0 !== (side === 'w')) return null;
  return Math.abs(score.mate);
}

const allowsMate: Detector = ({ move, reply, scoreAfter }) => {
  const distance = mateFor(other(move.color), scoreAfter);
  if (!distance || !reply[0]) return null;
  const text = distance === 1 ? `Allows ${reply[0].san}, checkmate.` : `Allows mate in ${distance}, starting with ${reply[0].san}.`;
  return { motif: 'allows-mate', text };
};

/** The engine's line must really take the piece; an exchange on paper is not enough. */
const hangsPiece: Detector = ({ move, reply }) => {
  const hanging = hangingPiece(move.after, move.color);
  const capture = reply[0];
  if (!hanging || hanging.cost - taken(move) < EXPLAIN_CONFIG.minHang) return null;
  if (!capture?.captured || capture.to !== hanging.square) return null;
  const { square } = hanging;
  const piece = `${PIECE_NAME[hanging.piece]} on ${square}`;
  const isDefended = Board.fromFen(move.after).attackers(squareIndex(square), move.color).length > 0;
  const before = Board.fromFen(move.before);
  const wasAttacked = square !== move.to && before.exchangeGain(squareIndex(square), other(move.color)) > 0;
  const text = wasAttacked
    ? `Does nothing about the attack on the ${piece}, and ${capture.san} takes it.`
    : isDefended
      ? `Lets ${capture.san} win material: the ${piece} is not defended well enough.`
      : square === move.to
        ? `Puts the ${PIECE_NAME[hanging.piece]} on a square where ${capture.san} simply takes it.`
        : `Leaves the ${piece} undefended.`;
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

/** The opponent comes out ahead in the engine's line, and would not have after the better move. */
const losesMaterial: Detector = ({ move, best, reply }) => {
  const haul = haulOf(reply, other(move.color));
  const net = haul.net - taken(move);
  if (net < EXPLAIN_CONFIG.minLoss || haulOf(best, move.color).net <= -net) return null;
  const prize = describeHaul({ ...haul, net, lost: [...haul.lost, ...(move.captured ? [move.captured as PieceType] : [])] });
  return { motif: 'loses-material', text: `Allows ${reply[0]!.san}, which ${haul.promotes ? 'makes' : 'wins'} ${prize}.` };
};

const badTrade: Detector = ({ move, reply, bestWin, playedWin }) => {
  const back = reply[0];
  if (!move.captured || back?.to !== move.to || !back.captured || bestWin - playedWin < EXPLAIN_CONFIG.minTradeLoss) return null;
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

const allowsSacrifice: Detector = ({ move, reply }) => {
  const [answer, ...rest] = reply;
  if (!answer || !findSacrifice(move.after, answer.lan, rest.map(({ lan }) => lan))) return null;
  return { motif: 'allows-sacrifice', text: `Allows the sacrifice ${answer.san}.` };
};

const allowsThreat: Detector = ({ move, reply }) => {
  const [answer] = reply;
  const idea = answer && ideaOf({ move: answer, line: reply, previous: move, only: 'threats' });
  return idea ? { motif: 'allows-threat', text: `Allows ${answer.san}, ${idea.doing}.` } : null;
};

const losesCastling: Detector = ({ move }) => {
  const rights = (fen: string): string => fen.split(' ')[2]!.replace(move.color === 'w' ? /[^KQ]/g : /[^kq]/g, '');
  if (move.san.startsWith('O-O') || !rights(move.before) || rights(move.after)) return null;
  return { motif: 'loses-castling', text: 'Gives up the right to castle.' };
};

const missesMate: Detector = ({ move, scoreBefore, scoreAfter }) => {
  if (!mateFor(move.color, scoreBefore) || mateFor(move.color, scoreAfter)) return null;
  return { motif: 'misses-mate', text: 'There was a forced mate.' };
};

const missesMaterial: Detector = ({ move, best, reply }) => {
  const missed = haulOf(best, move.color);
  if (missed.net < EXPLAIN_CONFIG.minLoss || missed.net <= taken(move) - haulOf(reply, other(move.color)).net) return null;
  return { motif: 'misses-material', text: `Misses a chance to ${missed.promotes ? 'make' : 'win'} ${describeHaul(missed)}.` };
};

const missesChance: Detector = ({ label, move }) =>
  label === 'miss'
    ? { motif: 'misses-chance', text: `Misses the chance that ${SIDE_NAME[other(move.color)]}’s last move gave.` }
    : null;

/** What is wrong with a weak move. The first that fits is used. */
const CAUSES: readonly Detector[] = [
  allowsMate,
  missesMate,
  hangsPiece,
  allowsFork,
  allowsPinOrSkewer,
  losesMaterial,
  missesMaterial,
  badTrade,
  allowsSacrifice,
  missesChance,
  losesCastling,
  allowsThreat,
];

/** What a weak move changed in the game, in words. */
function swingText({ move, bestWin, playedWin }: ExplainInput): string {
  const name = SIDE_NAME[move.color];
  const [before, after] = [standing(bestWin), standing(playedWin)];
  if (before !== after) {
    if (before === 'level') return `The game was level, and ${name} is now ${after}.`;
    if (after === 'level') return `${name} was ${before}, and now the game is level.`;
    return `${name} was ${before} and is now ${playedWin > 50 ? 'only ' : ''}${after}.`;
  }
  if (before === 'losing') return `${name} was already losing.`;
  if (before === 'level') return `${name} gets slightly the worse of it.`;
  return bestWin > 50 ? `${name} is still ${before}, but by less.` : `${name} stays ${before}, and it gets harder.`;
}

function weakMove(input: ExplainInput): Cause {
  const cause = CAUSES.map((detect) => detect(input)).find((found) => found !== null);
  if (!cause) return { motif: 'generic', text: swingText(input) };
  // Being mated says enough about who is better now.
  if (cause.motif === 'allows-mate') {
    const before = standing(input.bestWin);
    if (input.bestWin < 47) return cause;
    const was = before === 'level' ? 'The game was level' : `${SIDE_NAME[input.move.color]} was ${before}`;
    return { ...cause, text: `${cause.text} ${was} before this.` };
  }
  return { ...cause, text: `${cause.text} ${swingText(input)}` };
}

const PLAIN: Partial<Record<MoveLabel, string>> = {
  best: 'The engine’s first choice.',
  excellent: 'Almost as strong as the best move.',
  good: 'A sound move, though not the strongest.',
};

function fineMove({ label, move, reply, previous, scoreAfter }: ExplainInput): Cause {
  const idea = ideaOf({ move, line: [move, ...reply], previous, score: scoreAfter });
  return idea ? { motif: 'idea', text: sentence(idea.does) } : { motif: 'generic', text: PLAIN[label] ?? '' };
}

function sacrificeText({ move, reply, playedWin, sacrifice }: ExplainInput): Cause {
  const piece = PIECE_NAME[sacrifice?.piece ?? move.piece];
  const reward = bucket(playedWin) === 'winning' ? 'for a winning position' : 'and keeps the balance';
  const [accepts, answer] = reply;
  const follows = accepts?.to === sacrifice?.square && accepts?.captured && answer ? ` After ${accepts.san} comes ${answer.san}.` : '';
  return { motif: 'sacrifice', text: `Gives up the ${piece} ${reward}.${follows}` };
}

function onlyMoveText({ move, reply, previous, scoreAfter, playedWin, alternative }: ExplainInput): Cause {
  const idea = ideaOf({ move, line: [move, ...reply], previous, score: scoreAfter, only: 'reasons' });
  const start = bucket(playedWin) === 'winning' ? 'The only winning move' : 'The only move that holds';
  const second = alternative();
  const without = second && standing(second.win);
  const otherwise = !without
    ? ''
    : without === 'level'
      ? ` The next best, ${second.san}, only keeps the game level.`
      : ` After the next best, ${second.san}, ${SIDE_NAME[move.color]} would be ${without}.`;
  return { motif: 'only-move', text: `${start}${idea ? `: it ${idea.does}` : ''}.${otherwise}` };
}

function bookText({ opening, previousOpening }: ExplainInput): Cause {
  if (!opening) return { motif: 'book', text: 'A known opening move.' };
  const isNew = opening.name !== previousOpening?.name;
  return { motif: 'book', text: isNew ? `This is the ${opening.name}.` : `A usual move in the ${opening.name}.` };
}

function betterText({ label, move, best, reply, previous, scoreBefore, scoreAfter }: ExplainInput): string | null {
  const [better] = best;
  if (!better || better.lan === move.lan) return null;
  const idea = ideaOf({ move: better, line: best, previous, score: scoreBefore });
  const played = ideaOf({ move, line: [move, ...reply], previous, score: scoreAfter });
  // The same reason for both moves explains nothing.
  const why = idea && idea.doing !== played?.doing ? `, ${idea.doing}` : '';
  return `${WEAK.includes(label) ? 'Better' : 'Slightly better'} was ${better.san}${why}.`;
}

/** Says in plain words what a move does or what is wrong with it, from rules alone (FR-5.1). */
export function explainMove(input: ExplainInput): Explanation {
  switch (input.label) {
    case 'forced':
      return { motif: 'forced', text: 'The only legal move.', better: null };
    case 'book':
      return { ...bookText(input), better: null };
    case 'brilliant':
      return { ...sacrificeText(input), better: null };
    case 'great':
      return { ...onlyMoveText(input), better: null };
    case 'best':
      return { ...fineMove(input), better: null };
    case 'excellent':
    case 'good':
      return { ...fineMove(input), better: betterText(input) };
    default:
      return { ...weakMove(input), better: betterText(input) };
  }
}
