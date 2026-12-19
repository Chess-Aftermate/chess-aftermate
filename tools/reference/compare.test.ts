import { expect, it } from 'vitest';
import { compare, describe as print, toVerdict, type Pair } from './compare.ts';

const pairs: Pair[] = [
  { human: 'blunder', ours: 'blunder' },
  { human: 'fine', ours: 'inaccuracy' },
  { human: 'blunder', ours: 'fine' },
  { human: 'mistake', ours: 'miss' },
  { human: 'fine', ours: 'brilliant' },
  { human: 'fine', ours: 'fine' },
];

it('scores only the moves that either side marked', () => {
  const result = compare(pairs);
  expect(result).toMatchObject({ marked: 5, exact: 1, close: 3, brilliant: { given: 1, right: 0 } });
  expect(result.matrix.mistake.miss).toBe(1);
  expect(print('All', result)).toContain('Same label:            20% (1 of 5)');
});

it('treats every unmarked label as fine', () => {
  expect((['best', 'book', 'forced', 'good', 'excellent', 'miss'] as const).map(toVerdict)).toEqual(['fine', 'fine', 'fine', 'fine', 'fine', 'miss']);
});
