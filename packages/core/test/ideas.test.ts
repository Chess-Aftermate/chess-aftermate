import { Chess, type Move } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { describeHaul, haulOf, ideaOf, takenBy, type IdeaInput, type PieceType } from '../src/index.ts';

const START = new Chess().fen();

function play(fen: string, line: string): Move[] {
  const chess = new Chess(fen);
  return line.split(' ').map((san) => chess.move(san));
}

/** What the first move of a line does. */
function does(fen: string, line: string, extra: Partial<IdeaInput> = {}): string | undefined {
  const moves = play(fen, line);
  return ideaOf({ move: moves[0]!, line: moves, previous: null, ...extra })?.does;
}

describe('ideaOf', () => {
  it.each([
    ['delivers checkmate', 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', 'Qh4#'],
    ['makes a new queen', '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', 'e8=Q'],
    ['wins a knight', '4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'Rxd5'],
    ['forks the king and rook', 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'Nc7+'],
    ['pins the rook to the king', '4k3/3r4/8/8/8/8/8/4KB2 w - - 0 1', 'Bb5'],
    ['skewers the king and the queen', '8/8/8/4k2q/8/8/8/R3K3 w - - 0 1', 'Ra5+'],
    ['gets the king to safety', 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5', 'O-O'],
    ['moves the bishop out of danger', 'rnbqkbnr/2pp1ppp/p7/1p2p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 0 4', 'Bb3'],
    ['develops the knight and attacks the pawn on e5', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'Nf3'],
    ['takes space in the centre', START, 'd4'],
    ['fights for the centre', START, 'c4'],
    ['attacks the knight on d5', '4k3/8/8/3n4/8/8/8/R3K3 w - - 0 20', 'Rd1'],
    ['opens an attack on the knight on d6', '4k3/8/3n4/8/8/3B4/8/3RK3 w - - 0 20', 'Ba6'],
    ['trades rooks', '3rk3/8/8/8/8/8/8/3RK3 w - - 0 20', 'Rxd8+ Kxd8'],
    ['trades the bishop for the knight', 'rnbqk1nr/pppp1ppp/8/4p3/1b2P3/2N5/PPPP1PPP/R1BQKBNR b KQkq - 0 3', 'Bxc3 dxc3'],
    ['gives check', '4k3/p7/8/8/8/8/P7/3RK3 w - - 0 20', 'Rd8+'],
    ['defends the pawn on e5', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 20', 'Qe7'],
    ['stops the threat to the pawn on c4', 'k1r5/8/8/1P6/1NP5/8/8/K7 w - - 0 20', 'Nc6'],
    ['pushes the passed pawn', '4k3/8/8/1P6/8/8/8/4K3 w - - 0 40', 'b6'],
    ['makes a passed pawn', '4k3/8/1p6/2P5/3P4/8/8/4K3 w - - 0 40', 'c6'],
    ['puts the rook on the open d-file', '4k3/p7/8/8/8/8/P7/R3K3 w - - 0 20', 'Rd1'],
    ['puts the rook on the half-open d-file', '4k3/p2p4/8/8/8/8/P7/R3K3 w - - 0 20', 'Rd1'],
    ['brings the king into play', '4k3/8/8/8/8/8/P7/4K3 w - - 0 40', 'Kd2'],
  ])('%s', (expected, fen, line) => {
    expect(does(fen, line)).toBe(expected);
  });

  it('says nothing about a quiet move', () => {
    expect(does('4k3/8/8/8/8/8/P7/4K3 w - - 0 40', 'a3')).toBeUndefined();
  });

  it('needs the score to know about a forced mate', () => {
    const fen = '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1';
    expect(does(fen, 'Qg6', { score: { mate: 2 } })).toBe('forces mate in 2');
    expect(does(fen, 'Qg6', { score: { mate: -2 } })).toBeUndefined();
  });

  it('knows a recapture, and an answer to a check', () => {
    const [capture] = play('4k3/2p5/3p4/8/8/8/8/3RK3 w - - 0 20', 'Rxd6');
    expect(does(capture!.after, 'cxd6', { previous: capture! })).toBe('takes back the rook');
    const [check] = play('4k3/8/8/8/8/8/8/R3K3 w - - 0 20', 'Ra8+');
    expect(does(check!.after, 'Ke7', { previous: check! })).toBe('gets out of check');
  });

  it('can leave out what is never a reason, or look for threats alone', () => {
    const fen = '4k3/p7/8/8/8/8/P7/3RK3 w - - 0 20';
    expect(does(fen, 'Rd8+', { only: 'reasons' })).toBeUndefined();
    expect(does(START, 'd4', { only: 'threats' })).toBeUndefined();
    expect(does('4k3/8/8/3n4/8/8/8/R3K3 w - - 0 20', 'Rd1', { only: 'threats' })).toBe('attacks the knight on d5');
  });
});

describe('haulOf', () => {
  const FEN = '3rk3/8/5n2/3p4/8/2N5/8/3RK3 w - - 0 20';

  it('counts an exchange to its end', () => {
    expect(haulOf(play(FEN, 'Nxd5 Nxd5 Rxd5 Rxd5'), 'w')).toMatchObject({ net: -4, won: ['p', 'n'], lost: ['n', 'r'] });
  });

  it('does not count a capture that can be taken back', () => {
    expect(haulOf(play(FEN, 'Nxd5'), 'w').net).toBe(0);
    expect(haulOf([], 'w').net).toBe(0);
  });
});

describe('takenBy', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  it('lists what a side has captured, pawns first', () => {
    const fen = 'r1bqkb1r/ppp2ppp/8/8/8/8/PPPP1PPP/RNB1KBNR w KQkq - 0 1';
    expect(takenBy('w', start, fen)).toEqual(['p', 'p', 'n', 'n']);
    expect(takenBy('b', start, fen)).toEqual(['p', 'q']);
    expect(takenBy('w', start, start)).toEqual([]);
  });

  it('does not take a promoted pawn for a captured one', () => {
    const fen = 'rnbqkbnr/1ppppppp/8/8/8/8/PPPPPPP1/RNBQKBNQ w KQkq - 0 1';
    // White has no h-pawn and no king's rook, but a second queen.
    expect(takenBy('b', start, fen)).toEqual(['r']);
    expect(takenBy('w', start, fen)).toEqual(['p']);
  });
});

describe('describeHaul', () => {
  it.each([
    ['a pawn', 'p', ''],
    ['two pawns', 'pp', ''],
    ['several pawns', 'ppp', ''],
    ['a knight and a pawn', 'np', ''],
    ['the exchange', 'r', 'b'],
    ['the queen for a rook', 'q', 'r'],
    ['a rook', 'nr', 'b'],
    ['material', 'qr', 'nn'],
  ])('%s', (expected, won, lost) => {
    const pieces = (letters: string): PieceType[] => [...letters] as PieceType[];
    expect(describeHaul({ net: 1, won: pieces(won), lost: pieces(lost), promotes: false })).toBe(expected);
  });

  it('puts a new queen first', () => {
    expect(describeHaul({ net: 8, won: ['p'], lost: [], promotes: true })).toBe('a new queen');
  });
});
