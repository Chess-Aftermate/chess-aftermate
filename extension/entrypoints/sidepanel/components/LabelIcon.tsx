import type { MoveLabel } from '@ogr/core';

export const LABEL_NAMES: Record<MoveLabel, string> = {
  brilliant: 'Brilliant',
  great: 'Great',
  best: 'Best',
  excellent: 'Excellent',
  good: 'Good',
  book: 'Book',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  miss: 'Miss',
  blunder: 'Blunder',
  forced: 'Forced',
};

/** Original artwork: plain strokes on a 16 by 16 grid. */
export const LABEL_PATHS: Record<MoveLabel, string> = {
  brilliant: 'M8 2.8c.6 3.4 1.8 4.6 5.2 5.2-3.4.6-4.6 1.8-5.2 5.2-.6-3.4-1.8-4.6-5.2-5.2 3.4-.6 4.6-1.8 5.2-5.2z',
  great: 'M8 12.5v-8M4.5 8L8 4.5 11.5 8',
  best: 'M8 3l1.5 3.4 3.5.4-2.6 2.4.7 3.6L8 11l-3.1 1.8.7-3.6L3 6.8l3.5-.4z',
  excellent: 'M4 8l4-4 4 4M4 12l4-4 4 4',
  good: 'M4 8.5l2.8 2.8L12 5.5',
  book: 'M8 5.2C6.5 4 5 4 3.5 4.5v7c1.5-.5 3-.5 4.5.7 1.5-1.2 3-1.2 4.5-.7v-7C11 4 9.5 4 8 5.2zM8 5.2v7',
  inaccuracy: 'M3.5 9c1.5-3 3-3 4.5-1s3 2 4.5-1',
  mistake: 'M4 5.5l4 4.5 4-4.5',
  miss: 'M8 4.3a3.7 3.7 0 1 0 3.7 3.7M8 8l4-4',
  blunder: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
  forced: 'M3.5 8h8M8.5 5l3 3-3 3',
};
/** Filled rather than drawn in outline. */
export const SOLID: readonly MoveLabel[] = ['brilliant', 'best'];

/** Decorative: every place that shows it also gives the label's name as text. */
export function LabelIcon({ label }: { label: MoveLabel }) {
  return (
    <svg class={`label-icon ${label}`} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="8" />
      <path d={LABEL_PATHS[label]} />
    </svg>
  );
}
