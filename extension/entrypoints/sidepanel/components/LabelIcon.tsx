import type { MoveLabel } from '@ogr/core';

export const LABEL_NAMES: Record<MoveLabel, string> = {
  best: 'Best',
  excellent: 'Excellent',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
  forced: 'Forced',
};

/** Original artwork: plain strokes on a 16 by 16 grid. */
const PATHS: Record<MoveLabel, string> = {
  best: 'M8 3l1.5 3.4 3.5.4-2.6 2.4.7 3.6L8 11l-3.1 1.8.7-3.6L3 6.8l3.5-.4z',
  excellent: 'M4 8l4-4 4 4M4 12l4-4 4 4',
  good: 'M4 8.5l2.8 2.8L12 5.5',
  inaccuracy: 'M3.5 9c1.5-3 3-3 4.5-1s3 2 4.5-1',
  mistake: 'M4 5.5l4 4.5 4-4.5',
  blunder: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
  forced: 'M3.5 8h8M8.5 5l3 3-3 3',
};

/** Decorative: every place that shows it also gives the label's name as text. */
export function LabelIcon({ label }: { label: MoveLabel }) {
  return (
    <svg class={`label-icon ${label}`} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="8" />
      <path d={PATHS[label]} />
    </svg>
  );
}
