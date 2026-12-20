import type { MoveLabel } from '@aftermate/core';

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

/** Several moves with the same label, inside a sentence. */
export const LABEL_PLURALS: Record<MoveLabel, string> = {
  brilliant: 'brilliant moves',
  great: 'great moves',
  best: 'best moves',
  excellent: 'excellent moves',
  good: 'good moves',
  book: 'book moves',
  inaccuracy: 'inaccuracies',
  mistake: 'mistakes',
  miss: 'misses',
  blunder: 'blunders',
  forced: 'forced moves',
};

/** Original artwork: one bold sign for each label, on a 24 by 24 grid. */
export const LABEL_PATHS: Record<MoveLabel, string> = {
  brilliant: 'M11 5.4c.9 4.7 2.1 5.9 6.8 6.8-4.7.9-5.9 2.1-6.8 6.8-.9-4.7-2.1-5.9-6.8-6.8 4.7-.9 5.9-2.1 6.8-6.8zM17.6 4.6c.3 1.5.7 1.9 2.2 2.2-1.5.3-1.9.7-2.2 2.2-.3-1.5-.7-1.9-2.2-2.2 1.5-.3 1.9-.7 2.2-2.2z',
  great: 'M13.2 5.2L7.4 12.8h3.9l-.6 6 5.9-7.8h-3.9z',
  best: 'M12 5.6l1.9 4 4.4.6-3.2 3 .8 4.4-3.9-2.1-3.9 2.1.8-4.4-3.2-3 4.4-.6z',
  excellent: 'M4.8 12.6l3.5 3.5 6.2-7.2M11.8 15.6l.6.5 6.4-7.2',
  good: 'M7 12.6l3.5 3.5L17 8.6',
  book: 'M12 8.4c-1.8-1.3-4-1.6-6.2-1.2v8.8c2.2-.4 4.4-.1 6.2 1.2 1.8-1.3 4-1.6 6.2-1.2V7.2c-2.2-.4-4.4-.1-6.2 1.2zM12 8.6v8.4',
  inaccuracy: 'M5.8 13.6c1.7-3.8 4-3.6 6.2-1.6s4.5 2.2 6.2-1.6',
  mistake: 'M12 6.6v10.2M7.6 12.8L12 17.2l4.4-4.4',
  miss: 'M10.2 9.8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17.2 6.3a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6z',
  blunder: 'M8 8l8 8M16 8l-8 8',
  forced: 'M6.8 12h10M12.8 7.8L17 12l-4.2 4.2',
};
/** Filled as well as drawn in outline. */
export const SOLID: readonly MoveLabel[] = ['brilliant', 'great', 'best'];

/** Decorative: every place that shows it also gives the label's name as text. */
export function LabelIcon({ label }: { label: MoveLabel }) {
  return (
    <svg class={`label-icon ${label} ${SOLID.includes(label) ? 'solid' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={LABEL_PATHS[label]} />
    </svg>
  );
}
