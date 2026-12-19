import type { Move } from 'chess.js';
import { Board, other, PIECE_NAME, PIECE_VALUE, squareIndex, squareName, type PieceType } from './board.ts';
import { describeHaul, haulOf } from './material.ts';
import { isRecapture, piecesInLine } from './sacrifice.ts';
import type { Score, Side } from './types.ts';

const IDEAS_CONFIG = {
  /** Full moves that still count as the opening. */
  openingMoves: 12,
  /** Pieces worth this much count as targets of a fork or pin. */
  minTarget: 3,
  /** Most material, without pawns and kings, a side has when its king may come out. */
  maxEndingMaterial: 10,
  /** Ranks a passed pawn must have come before it is worth a word. */
  minPassedRank: 5,
} as const;

/** What a move does: "Nd5 attacks the queen", and "Better was Nd5, attacking the queen". */
export interface Idea {
  does: string;
  doing: string;
}

interface Scene {
  move: Move;
  /** The engine's line, starting with the move. */
  line: readonly Move[];
  previous: Move | null;
  score: Score | null;
  mover: Side;
  before: Board;
  after: Board;
  from: number;
  to: number;
}

type Finder = (scene: Scene) => Idea | null;

const named = (board: Board, square: number): string => PIECE_NAME[board.at(square)!.type];
const namedOn = (board: Board, square: number): string => `${named(board, square)} on ${squareName(square)}`;
const value = (board: Board, square: number): number => PIECE_VALUE[board.at(square)!.type];
const rankFor = (side: Side, square: number): number => (side === 'w' ? Math.floor(square / 8) + 1 : 8 - Math.floor(square / 8));
const moveNumber = (move: Move): number => Number(move.before.split(' ')[5]);
const isSafe = ({ after, to, mover }: Scene): boolean => after.exchangeGain(to, other(mover)) === 0;

const mates: Finder = ({ move }) => (move.san.endsWith('#') ? { does: 'delivers checkmate', doing: 'delivering checkmate' } : null);

const forcesMate: Finder = ({ score, mover }) => {
  if (!score || !('mate' in score) || score.mate > 0 !== (mover === 'w')) return null;
  const distance = Math.abs(score.mate);
  return { does: `forces mate in ${distance}`, doing: `forcing mate in ${distance}` };
};

const promotes: Finder = ({ move }) => {
  if (!move.promotion) return null;
  const piece = `${PIECE_NAME[move.promotion as PieceType]}`;
  return { does: `makes a new ${piece}`, doing: `making a new ${piece}` };
};

const takesBack: Finder = ({ move, previous }) =>
  isRecapture(previous, move)
    ? { does: `takes back the ${PIECE_NAME[move.captured!]}`, doing: `taking back the ${PIECE_NAME[move.captured!]}` }
    : null;

const winsMaterial: Finder = ({ line, mover }) => {
  const haul = haulOf(line, mover);
  if (haul.net < 1) return null;
  const prize = describeHaul(haul);
  return { does: `wins ${prize}`, doing: `winning ${prize}` };
};

const forks: Finder = (scene) => {
  const { after, to, mover } = scene;
  if (!isSafe(scene)) return null;
  const own = value(after, to);
  const targets = after.attacks(to).filter((square) => {
    const piece = after.at(square);
    if (piece?.side !== other(mover) || PIECE_VALUE[piece.type] < IDEAS_CONFIG.minTarget) return false;
    return PIECE_VALUE[piece.type] > own || after.attackers(square, other(mover)).length === 0;
  });
  if (targets.length < 2) return null;
  const [first, second] = targets.sort((a, b) => value(after, b) - value(after, a));
  const pair = `the ${named(after, first!)} and ${named(after, second!)}`;
  return { does: `forks ${pair}`, doing: `forking ${pair}` };
};

const pins: Finder = (scene) => {
  const { after, before, to, move, mover } = scene;
  if (!isSafe(scene)) return null;
  for (const [front, back] of piecesInLine(after, move.to)) {
    if (value(after, front) < IDEAS_CONFIG.minTarget || value(after, back) <= value(after, to)) continue;
    // Moving along a line keeps a pin that was already there.
    if (before.at(squareIndex(move.from))?.side === mover && piecesInLine(before, move.from).some(([f, b]) => f === front && b === back)) continue;
    const isPin = value(after, back) > value(after, front);
    const pair = isPin ? `the ${named(after, front)} to the ${named(after, back)}` : `the ${named(after, front)} and the ${named(after, back)}`;
    return isPin ? { does: `pins ${pair}`, doing: `pinning ${pair}` } : { does: `skewers ${pair}`, doing: `skewering ${pair}` };
  }
  return null;
};

const savesItself: Finder = (scene) => {
  const { before, after, from, to, mover } = scene;
  if (before.at(from)!.type === 'k' || !before.exchangeGain(from, other(mover)) || !isSafe(scene)) return null;
  const piece = named(after, to);
  return { does: `moves the ${piece} out of danger`, doing: `moving the ${piece} out of danger` };
};

/** Own pieces, most valuable first, that could be won before the move and no longer can. */
const defends: Finder = ({ before, after, from, to, mover }) => {
  const threatened = before
    .pieces(mover)
    .filter((square) => square !== from && before.at(square)!.type !== 'k')
    .filter((square) => before.exchangeGain(square, other(mover)) > 0 && after.exchangeGain(square, other(mover)) === 0)
    .sort((a, b) => value(before, b) - value(before, a));
  const [saved] = threatened;
  if (saved === undefined) return null;
  const piece = namedOn(before, saved);
  return after.attacks(to).includes(saved)
    ? { does: `defends the ${piece}`, doing: `defending the ${piece}` }
    : { does: `stops the threat to the ${piece}`, doing: `stopping the threat to the ${piece}` };
};

/** The most valuable enemy piece that can be won next, and could not be before. */
const attacks: Finder = (scene) => {
  const { before, after, to, mover } = scene;
  if (!isSafe(scene)) return null;
  const gain = (board: Board, square: number): number => (board.at(square)?.type === 'k' ? 0 : board.exchangeGain(square, mover));
  const [target] = after
    .pieces(other(mover))
    .filter((square) => gain(after, square) > Math.max(0, before.at(square) ? gain(before, square) : 0))
    .sort((a, b) => gain(after, b) - gain(after, a));
  if (target === undefined) return null;
  const piece = namedOn(after, target);
  return after.attacks(to).includes(target)
    ? { does: `attacks the ${piece}`, doing: `attacking the ${piece}` }
    : { does: `opens an attack on the ${piece}`, doing: `opening an attack on the ${piece}` };
};

const castles: Finder = ({ move }) =>
  move.san.startsWith('O-O') ? { does: 'gets the king to safety', doing: 'getting the king to safety' } : null;

const trades: Finder = ({ move, line }) => {
  const reply = line[1];
  if (!move.captured || !reply?.captured || reply.to !== move.to) return null;
  if (PIECE_VALUE[move.captured] !== PIECE_VALUE[move.piece]) return null;
  const pair =
    move.captured === move.piece
      ? `${PIECE_NAME[move.piece]}s`
      : `the ${PIECE_NAME[move.piece]} for the ${PIECE_NAME[move.captured]}`;
  return { does: `trades ${pair}`, doing: `trading ${pair}` };
};

const develops: Finder = ({ move, mover, from }) => {
  if (!['n', 'b'].includes(move.piece) || rankFor(mover, from) !== 1 || moveNumber(move) > IDEAS_CONFIG.openingMoves) return null;
  return { does: `develops the ${PIECE_NAME[move.piece]}`, doing: `developing the ${PIECE_NAME[move.piece]}` };
};

const opensFile: Finder = ({ move, after, to }) => {
  if (move.piece !== 'r' || move.from[0] === move.to[0]) return null;
  const pawns = Array.from({ length: 8 }, (_, rank) => after.at(rank * 8 + (to % 8))).filter((piece) => piece?.type === 'p');
  if (pawns.some((pawn) => pawn!.side === move.color)) return null;
  const file = `${pawns.length ? 'half-open' : 'open'} ${move.to[0]}-file`;
  return { does: `puts the rook on the ${file}`, doing: `putting the rook on the ${file}` };
};

function isPassed(board: Board, square: number, side: Side): boolean {
  return board.pieces(other(side)).every((each) => {
    const isAhead = rankFor(side, each) > rankFor(side, square) && Math.abs((each % 8) - (square % 8)) <= 1;
    return board.at(each)!.type !== 'p' || !isAhead;
  });
}

const pushesPawn: Finder = ({ move, before, after, from, to, mover }) => {
  if (move.piece !== 'p' || !isPassed(after, to, mover)) return null;
  if (!isPassed(before, from, mover)) return { does: 'makes a passed pawn', doing: 'making a passed pawn' };
  if (rankFor(mover, to) < IDEAS_CONFIG.minPassedRank) return null;
  return { does: 'pushes the passed pawn', doing: 'pushing the passed pawn' };
};

const takesCentre: Finder = ({ move }) => {
  if (moveNumber(move) > IDEAS_CONFIG.openingMoves) return null;
  if (move.piece === 'p' && /^[de][45]$/.test(move.to)) return { does: 'takes space in the centre', doing: 'taking space in the centre' };
  if (move.piece === 'p' && /^[cf][45]$/.test(move.to)) return { does: 'fights for the centre', doing: 'fighting for the centre' };
  return null;
};

const usesKing: Finder = ({ move, previous, after, from, to, mover }) => {
  if (move.piece !== 'k' || previous?.san.endsWith('+')) return null;
  const material = after.pieces(other(mover)).reduce((sum, square) => {
    const { type } = after.at(square)!;
    return type === 'p' || type === 'k' ? sum : sum + PIECE_VALUE[type];
  }, 0);
  const toCentre = (square: number): number => Math.max(Math.abs((square % 8) - 3.5), Math.abs(Math.floor(square / 8) - 3.5));
  if (material > IDEAS_CONFIG.maxEndingMaterial || toCentre(to) >= toCentre(from)) return null;
  return { does: 'brings the king into play', doing: 'bringing the king into play' };
};

const checks: Finder = ({ move }) => (move.san.endsWith('+') ? { does: 'gives check', doing: 'giving check' } : null);

const answersCheck: Finder = ({ previous }) =>
  previous?.san.endsWith('+') ? { does: 'gets out of check', doing: 'getting out of check' } : null;

/** The most important idea comes first. */
const FINDERS: readonly Finder[] = [
  mates,
  forcesMate,
  promotes,
  takesBack,
  winsMaterial,
  forks,
  pins,
  castles,
  savesItself,
  develops,
  takesCentre,
  attacks,
  trades,
  checks,
  defends,
  pushesPawn,
  opensFile,
  usesKing,
  answersCheck,
];

/** Ideas the opponent has to answer. The others only improve a position. */
const FORCING: readonly Finder[] = [mates, forcesMate, promotes, winsMaterial, forks, pins, attacks];
/** True of a move, but never the reason to play it. */
const INCIDENTAL: readonly Finder[] = [checks, answersCheck];

/** Ideas that say little alone, and gain from naming a threat too. */
const MODEST: readonly Finder[] = [develops, castles, takesCentre];

export interface IdeaInput {
  move: Move;
  /** The engine's line, starting with the move. May be the move alone. */
  line: readonly Move[];
  /** The move played just before. */
  previous: Move | null;
  /** The engine's score for the line. */
  score?: Score | null;
  /** Which ideas to look for: any, those that explain a choice, or those that must be answered. */
  only?: 'any' | 'reasons' | 'threats';
}

/** What a move does, as far as the board and the engine's line show it. Null when nothing stands out. */
export function ideaOf({ move, line, previous, score = null, only = 'any' }: IdeaInput): Idea | null {
  const scene: Scene = {
    move,
    line,
    previous,
    score,
    mover: move.color,
    before: Board.fromFen(move.before),
    after: Board.fromFen(move.after),
    from: squareIndex(move.from),
    to: squareIndex(move.to),
  };
  const finders = only === 'threats' ? FORCING : FINDERS.filter((find) => only === 'any' || !INCIDENTAL.includes(find));
  for (const find of finders) {
    const idea = find(scene);
    if (!idea) continue;
    const threat = MODEST.includes(find) ? attacks(scene) : null;
    return threat ? { does: `${idea.does} and ${threat.does}`, doing: `${idea.doing} and ${threat.doing}` } : idea;
  }
  return null;
}
