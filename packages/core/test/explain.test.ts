import { describe, expect, it } from 'vitest';
import { explainMove, playLine, type ExplainInput } from '../src/index.ts';

interface Case {
  fen: string;
  played: string;
  best: string[];
  reply: string[];
  extra?: Partial<ExplainInput>;
}

function explain({ fen, played, best, reply, extra }: Case) {
  const move = playLine(fen, [played], 1)[0]!;
  return explainMove({
    label: 'blunder',
    move,
    previous: null,
    best: playLine(fen, best, 8),
    reply: playLine(move.after, reply, 8),
    scoreBefore: { cp: 0 },
    scoreAfter: { cp: 0 },
    bestWin: 50,
    playedWin: 25,
    alternative: () => null,
    sacrifice: null,
    opening: null,
    previousOpening: null,
    ...extra,
  });
}

/** What every blunder in the cases below did to the game. */
const WORSE = (side: string) => `The game was level, and ${side} is now clearly worse.`;

describe('explainMove, on weak moves', () => {
  const cases: [motif: string, text: string, better: string, Case][] = [
    [
      'allows-mate',
      'Allows Qh4#, checkmate. The game was level before this.',
      'Better was e4, taking space in the centre.',
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', played: 'g2g4', best: ['e2e4'], reply: ['d8h4'], extra: { scoreAfter: { mate: -1 } } },
    ],
    [
      'misses-mate',
      `There was a forced mate. ${WORSE('Black')}`,
      'Better was Qh4#, delivering checkmate.',
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', played: 'd7d6', best: ['d8h4'], reply: ['e2e4'], extra: { scoreBefore: { mate: -1 } } },
    ],
    [
      'hangs-piece',
      `Puts the knight on a square where Rxd5 simply takes it. ${WORSE('White')}`,
      'Better was Ke2, bringing the king into play.',
      { fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', played: 'e3d5', best: ['e1e2'], reply: ['d8d5'] },
    ],
    [
      'hangs-piece',
      `Lets exd5 win material: the knight on d5 is not defended well enough. ${WORSE('White')}`,
      'Better was Kd2, bringing the king into play.',
      { fen: '4k3/8/4p3/8/8/2N1N3/8/4K3 w - - 0 1', played: 'c3d5', best: ['e1d2'], reply: ['e6d5', 'e3d5'] },
    ],
    [
      'hangs-piece',
      `Does nothing about the attack on the knight on d5, and Rxd5 takes it. ${WORSE('White')}`,
      'Better was Nc3, moving the knight out of danger.',
      { fen: '3rk3/8/8/3N4/8/8/8/6K1 w - - 0 1', played: 'g1h2', best: ['d5c3'], reply: ['d8d5'] },
    ],
    [
      'hangs-piece',
      `Leaves the knight on d5 undefended. ${WORSE('White')}`,
      'Better was Kf1.',
      { fen: '3rk3/8/8/3N4/2B5/8/8/6K1 w - - 0 1', played: 'c4a6', best: ['g1f1'], reply: ['d8d5'] },
    ],
    [
      'allows-fork',
      `Allows Nc7+, forking the king and rook. ${WORSE('Black')}`,
      'Better was Kd7, bringing the king into play.',
      { fen: 'r3k3/7p/8/1N6/8/8/8/4K3 b - - 0 1', played: 'h7h6', best: ['e8d7'], reply: ['b5c7', 'e8d7', 'c7a8'] },
    ],
    [
      'allows-skewer',
      `Allows Ra5+, a skewer through the king to the queen. ${WORSE('Black')}`,
      'Better was Kf6.',
      { fen: '8/7p/8/4k2q/8/8/8/R3K3 b - - 0 1', played: 'h7h6', best: ['e5f6'], reply: ['a1a5', 'e5e4', 'a5h5'] },
    ],
    [
      'allows-pin',
      `Allows Bb5, pinning the rook to the king. ${WORSE('Black')}`,
      'Better was Ke7, bringing the king into play.',
      { fen: '4k3/3r3p/8/8/8/8/8/4KB2 b - - 0 1', played: 'h7h6', best: ['e8e7'], reply: ['f1b5', 'e8e7', 'b5d7'] },
    ],
    [
      'loses-material',
      `Allows Qe4, which wins a rook. ${WORSE('White')}`,
      'Better was Rd1, putting the rook on the open d-file.',
      { fen: '4k3/4q3/8/8/8/8/5PPP/1R4K1 w - - 0 1', played: 'g1f1', best: ['b1d1'], reply: ['e7e4', 'f1g1', 'e4b1'] },
    ],
    [
      'misses-material',
      `Misses a chance to win a pawn. ${WORSE('White')}`,
      'Better was Rxd5, winning a pawn.',
      { fen: '4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1', played: 'e1e2', best: ['d1d5'], reply: ['e8e7'] },
    ],
    [
      'misses-material',
      `Misses a chance to make a new queen. ${WORSE('White')}`,
      'Better was a8=Q+, making a new queen.',
      { fen: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1', played: 'e1e2', best: ['a7a8q'], reply: ['e8d7'] },
    ],
    [
      'loses-material',
      `Allows a1=Q+, which makes a new queen. ${WORSE('White')}`,
      'Better was Ra5+, winning a pawn.',
      { fen: 'R7/8/8/7k/8/8/p6P/6K1 w - - 0 1', played: 'a8b8', best: ['a8a5', 'h5g6', 'a5a2'], reply: ['a2a1q', 'g1g2'] },
    ],
    [
      'bad-trade',
      `The trade leads to a lost ending. ${WORSE('White')}`,
      'Better was Rc1, attacking the pawn on c7.',
      { fen: '3rk3/ppp5/8/8/8/8/PP6/3RK3 w - - 0 1', played: 'd1d8', best: ['d1c1'], reply: ['e8d8'] },
    ],
    [
      'allows-sacrifice',
      `Allows the sacrifice Bxh7+. ${WORSE('Black')}`,
      'Better was h6.',
      { fen: 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R b KQ - 0 7', played: 'a7a6', best: ['h7h6'], reply: ['d3h7', 'g8h7', 'f3g5'] },
    ],
    [
      'loses-castling',
      `Gives up the right to castle. ${WORSE('White')}`,
      'Better was d3.',
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', played: 'e1e2', best: ['d2d3'], reply: ['b8c6'] },
    ],
    [
      'allows-threat',
      `Allows b5, attacking the bishop on c4. ${WORSE('White')}`,
      'Better was Nc3, developing the knight.',
      { fen: 'rnbqkbnr/1ppp1ppp/p7/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 0 3', played: 'a2a3', best: ['b1c3'], reply: ['b7b5', 'c4b3'] },
    ],
  ];
  it.each(cases)('%s: %s', (motif, text, better, position) => {
    expect(explain(position)).toEqual({ motif, text, better });
  });

  it('calls a trade worse rather than lost while the game is open', () => {
    const position = { fen: '3rk3/ppp5/8/8/8/8/PP6/3RK3 w - - 0 1', played: 'd1d8', best: ['d1c1'], reply: ['e8d8'] };
    expect(explain({ ...position, extra: { bestWin: 60, playedWin: 42 } }).text).toMatch(/^The trade leads to a worse ending\./);
    expect(explain({ ...position, extra: { playedWin: 40 } }).motif).not.toBe('bad-trade');
  });

  it('does not name an idea the engine line never carries out', () => {
    const fork = { fen: 'r3k3/7p/8/1N6/8/8/8/4K3 b - - 0 1', played: 'h7h6', best: ['e8d7', 'b5c3'], reply: ['b5c7', 'e8d7', 'c7d5'] };
    expect(explain(fork).motif).not.toBe('allows-fork');
    const hanging = { fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', played: 'e3d5', best: ['e1e2'], reply: ['e8f8'] };
    expect(explain(hanging)).toEqual({ motif: 'generic', text: WORSE('White'), better: 'Better was Ke2, bringing the king into play.' });
  });

  it('says when a chance was missed', () => {
    const position = { fen: '4k3/8/8/8/8/8/7P/4K3 w - - 0 1', played: 'h2h3', best: ['e1e2'], reply: ['e8e7'] };
    expect(explain({ ...position, extra: { label: 'miss' } }).text).toMatch(/^Misses the chance that Black’s last move gave\./);
  });

  it.each([
    [90, 70, 'White was winning and is now only clearly better.'],
    [70, 50, 'White was clearly better, and now the game is level.'],
    [55, 30, 'White was slightly better and is now clearly worse.'],
    [52, 44, 'The game was level, and White is now slightly worse.'],
    [95, 80, 'White is still winning, but by less.'],
    [53, 47.5, 'White was slightly better, and now the game is level.'],
    [52.5, 47.2, 'White gets slightly the worse of it.'],
    [37, 25, 'White stays clearly worse, and it gets harder.'],
    [20, 3, 'White was already losing.'],
  ])('describes a fall from %d to %d', (bestWin, playedWin, text) => {
    const quiet = { fen: '4k3/8/8/8/8/8/7P/4K3 w - - 0 1', played: 'h2h3', best: ['e1e2'], reply: ['e8e7'] };
    expect(explain({ ...quiet, extra: { bestWin, playedWin } }).text).toBe(text);
  });
});

describe('explainMove, on good moves', () => {
  const knight = { fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', played: 'e3d5', best: ['e3d5'], reply: [] };
  const as = (position: Case, extra: Partial<ExplainInput>) => explain({ ...position, extra });

  it('describes sacrifices', () => {
    const sacrifice = { piece: 'n', square: 'd5', cost: 3 } as const;
    expect(as(knight, { label: 'brilliant', playedWin: 80, sacrifice }).text).toBe('Gives up the knight for a winning position.');
    const accepted = { ...knight, fen: '3rk3/8/8/8/2B5/4N3/8/4K3 w - - 0 1', reply: ['d8d5', 'c4d5'] };
    expect(as(accepted, { label: 'brilliant', playedWin: 50, sacrifice }).text).toBe(
      'Gives up the knight and keeps the balance. After Rxd5 comes Bxd5.',
    );
  });

  it('describes only moves, and what the next best would have meant', () => {
    expect(as(knight, { label: 'great', playedWin: 80 }).text).toBe('The only winning move.');
    const alternative = (win: number) => () => ({ san: 'Ke2', win });
    expect(as(knight, { label: 'great', playedWin: 80, alternative: alternative(50) }).text).toBe(
      'The only winning move. The next best, Ke2, only keeps the game level.',
    );
    const fork = { fen: 'r3k3/7p/8/1N6/8/8/8/4K3 w - - 0 1', played: 'b5c7', best: ['b5c7'], reply: ['e8d7', 'c7a8'] };
    expect(as(fork, { label: 'great', playedWin: 50, alternative: alternative(30) }).text).toBe(
      'The only move that holds: it wins a rook. After the next best, Ke2, White would be clearly worse.',
    );
  });

  it('says what a good move does, and names a better one only when there is one', () => {
    const start = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const develops = { fen: start, played: 'g1f3', best: ['g1f3'], reply: ['b8c6'] };
    expect(as(develops, { label: 'best' })).toEqual({ motif: 'idea', text: 'Develops the knight and attacks the pawn on e5.', better: null });
    expect(as({ ...develops, best: ['d2d4'] }, { label: 'good' }).better).toBe(
      'Slightly better was d4, taking space in the centre and attacking the pawn on e5.',
    );
    const king = { fen: '4k3/8/8/8/8/8/7P/4K3 w - - 0 1', played: 'h2h3', best: ['h2h3'], reply: ['e8e7'] };
    expect(as(king, { label: 'best' }).text).toBe('The engine’s first choice.');
  });

  it('gives no reason that fits both moves', () => {
    const position = { fen: '4k3/8/8/3p1p2/8/4N3/8/4K3 w - - 0 1', played: 'e3f5', best: ['e3d5'], reply: ['e8f7'] };
    expect(as(position, { label: 'good' })).toEqual({ motif: 'idea', text: 'Wins a pawn.', better: 'Slightly better was Nxd5.' });
  });

  it('keeps to the facts about forced and book moves', () => {
    expect(as(knight, { label: 'forced' })).toEqual({ motif: 'forced', text: 'The only legal move.', better: null });
    const pirc = { eco: 'B07', name: 'Pirc Defense' };
    expect(as(knight, { label: 'book' }).text).toBe('A known opening move.');
    expect(as(knight, { label: 'book', opening: pirc }).text).toBe('This is the Pirc Defense.');
    expect(as(knight, { label: 'book', opening: pirc, previousOpening: pirc }).text).toBe('A usual move in the Pirc Defense.');
  });
});
