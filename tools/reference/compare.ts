import type { MoveLabel } from '../../packages/core/src/index.ts';

/** The labels a person marks by hand. Every other move counts as fine. */
export const MARKS = ['brilliant', 'great', 'miss', 'inaccuracy', 'mistake', 'blunder'] as const;
export type Mark = (typeof MARKS)[number];
export type Verdict = Mark | 'fine';

export interface Pair {
  human: Verdict;
  ours: Verdict;
}

export const toVerdict = (label: MoveLabel): Verdict => ((MARKS as readonly string[]).includes(label) ? (label as Mark) : 'fine');

/** Labels one step apart. A Miss sits beside every kind of error, because it describes one. */
const NEIGHBOURS: readonly (readonly [Verdict, Verdict])[] = [
  ['fine', 'inaccuracy'],
  ['inaccuracy', 'mistake'],
  ['mistake', 'blunder'],
  ['miss', 'inaccuracy'],
  ['miss', 'mistake'],
  ['miss', 'blunder'],
  ['fine', 'great'],
  ['great', 'brilliant'],
];
const isClose = ({ human, ours }: Pair): boolean =>
  human === ours || NEIGHBOURS.some((pair) => pair.includes(human) && pair.includes(ours));

export interface Comparison {
  /** Moves that either side marked. The shares below are of these. */
  marked: number;
  exact: number;
  close: number;
  brilliant: { given: number; right: number };
  /** Rows are the person's verdicts, columns ours. */
  matrix: Record<Verdict, Record<Verdict, number>>;
}

const VERDICTS: readonly Verdict[] = [...MARKS, 'fine'];

export function compare(pairs: readonly Pair[]): Comparison {
  const row = (): Record<Verdict, number> => Object.fromEntries(VERDICTS.map((verdict) => [verdict, 0])) as Record<Verdict, number>;
  const matrix = Object.fromEntries(VERDICTS.map((verdict) => [verdict, row()])) as Comparison['matrix'];
  for (const { human, ours } of pairs) matrix[human][ours]++;
  const marked = pairs.filter(({ human, ours }) => human !== 'fine' || ours !== 'fine');
  const given = pairs.filter(({ ours }) => ours === 'brilliant');
  return {
    marked: marked.length,
    exact: marked.filter(({ human, ours }) => human === ours).length,
    close: marked.filter(isClose).length,
    brilliant: { given: given.length, right: given.filter(({ human }) => human === 'brilliant').length },
    matrix,
  };
}

const share = (part: number, whole: number): string => (whole ? `${((part / whole) * 100).toFixed(0)}% (${part} of ${whole})` : 'none');

export function describe(title: string, result: Comparison): string {
  const { marked, exact, close, brilliant, matrix } = result;
  const line = (name: string, cells: string[]): string => `${name.padEnd(12)}${cells.map((cell) => cell.padStart(11)).join('')}`;
  return [
    `## ${title}`,
    `Same label:            ${share(exact, marked)}, target 80%`,
    `Same or one step off:  ${share(close, marked)}, target 95%`,
    `Brilliant precision:   ${share(brilliant.right, brilliant.given)}, target 70%`,
    '',
    line('you \\ ours', [...VERDICTS]),
    ...VERDICTS.map((human) => line(human, VERDICTS.map((ours) => String(matrix[human][ours] || '.')))),
    '',
  ].join('\n');
}
