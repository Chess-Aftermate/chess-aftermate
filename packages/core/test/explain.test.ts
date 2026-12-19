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
    best: playLine(fen, best, 8),
    reply: playLine(move.after, reply, 8),
    scoreBefore: { cp: 0 },
    scoreAfter: { cp: 0 },
    loss: 25,
    playedWin: 25,
    sacrifice: null,
    ...extra,
  });
}

describe('explainMove', () => {
  const cases: [motif: string, text: string, Case][] = [
    [
      'misses-mate',
      'Missed mate in 1 with Qh4#.',
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', played: 'd7d6', best: ['d8h4'], reply: ['e2e4'], extra: { scoreBefore: { mate: -1 } } },
    ],
    [
      'hangs-piece',
      'Nd5 leaves the knight on d5 undefended. Best was Ke2.',
      { fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', played: 'e3d5', best: ['e1e2'], reply: ['d8d5'] },
    ],
    [
      'hangs-piece',
      'Ncd5 lets exd5 win material: the knight on d5 is not defended well enough. Best was Kd2.',
      { fen: '4k3/8/4p3/8/8/2N1N3/8/4K3 w - - 0 1', played: 'c3d5', best: ['e1d2'], reply: ['e6d5', 'e3d5'] },
    ],
    [
      'allows-fork',
      'Allows Nc7+, forking the king and rook. Best was Kd7.',
      { fen: 'r3k3/7p/8/1N6/8/8/8/4K3 b - - 0 1', played: 'h7h6', best: ['e8d7'], reply: ['b5c7', 'e8d7', 'c7a8'] },
    ],
    [
      'allows-skewer',
      'Allows Ra5+, a skewer through the king to the queen. Best was Kf6.',
      { fen: '8/7p/8/4k2q/8/8/8/R3K3 b - - 0 1', played: 'h7h6', best: ['e5f6'], reply: ['a1a5', 'e5e4', 'a5h5'] },
    ],
    [
      'allows-pin',
      'Allows Bb5, pinning the rook to the king. Best was Ke7.',
      { fen: '4k3/3r3p/8/8/8/8/8/4KB2 b - - 0 1', played: 'h7h6', best: ['e8e7'], reply: ['f1b5', 'e8e7', 'b5d7'] },
    ],
    [
      'misses-capture',
      'Missed Rxd5, which wins a pawn.',
      { fen: '4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1', played: 'e1e2', best: ['d1d5'], reply: ['e8e7'] },
    ],
    [
      'bad-trade',
      'The trade leads to a lost ending. Best was Rc1.',
      { fen: '3rk3/ppp5/8/8/8/8/PP6/3RK3 w - - 0 1', played: 'd1d8', best: ['d1c1'], reply: ['e8d8'] },
    ],
  ];
  it.each(cases)('%s: %s', (motif, text, position) => {
    expect(explain(position)).toEqual({ motif, text });
  });

  it('calls a trade worse rather than lost while the game is open', () => {
    const position = { fen: '3rk3/ppp5/8/8/8/8/PP6/3RK3 w - - 0 1', played: 'd1d8', best: ['d1c1'], reply: ['e8d8'] };
    expect(explain({ ...position, extra: { playedWin: 40 } })?.text).toBe('The trade leads to a worse ending. Best was Rc1.');
    expect(explain({ ...position, extra: { loss: 12 } })?.motif).toBe('generic');
  });

  it('does not name an idea the engine line never carries out', () => {
    const fork = { fen: 'r3k3/7p/8/1N6/8/8/8/4K3 b - - 0 1', played: 'h7h6', best: ['e8d7', 'b5c3'], reply: ['b5c7', 'e8d7', 'c7d5'] };
    expect(explain(fork)).toEqual({ motif: 'generic', text: 'Better was Kd7. The engine line: Kd7 Nc3.' });
    const hanging = { fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', played: 'e3d5', best: ['e1e2'], reply: ['e8f8'] };
    expect(explain(hanging)?.motif).toBe('generic');
  });

  it('describes sacrifices and only moves', () => {
    const position = { fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', played: 'e3d5', best: ['e3d5'], reply: [] };
    const as = (extra: Partial<ExplainInput>) => explain({ ...position, extra })?.text;
    const sacrifice = { piece: 'n', square: 'd5', cost: 3 } as const;
    expect(as({ label: 'brilliant', playedWin: 80, sacrifice })).toBe('Nd5 gives up the knight for a winning position.');
    expect(as({ label: 'great', playedWin: 80 })).toBe('Nd5 is the only move that keeps the win.');
    expect(as({ label: 'great', playedWin: 50 })).toBe('Nd5 is the only move that holds.');
  });

  it('adds nothing to best, book and forced moves, and only the line to good ones', () => {
    const position = { fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', played: 'e3d5', best: ['e1e2'], reply: ['d8d5'] };
    for (const label of ['best', 'book', 'forced'] as const) expect(explain({ ...position, extra: { label } })).toBeNull();
    expect(explain({ ...position, extra: { label: 'good' } })?.motif).toBe('generic');
  });
});
