import { bookOf, PackError, unpackReview, type PackProblem } from '@aftermate/core';
import { effect, signal } from '@preact/signals';
import { fetchOpenings } from '../../extension/lib/openings.ts';
import { loadSettings, type SettingsStorage } from '../../extension/lib/settings.ts';
import { watchTries } from '../../extension/entrypoints/sidepanel/state/explore.ts';
import { judgeAnswers } from '../../extension/entrypoints/sidepanel/state/practice.ts';
import { book, bottom, goTo, ply, positions, practice, screen, showReview, tab } from '../../extension/entrypoints/sidepanel/state/store.ts';
import { engine, warmUp } from './engine.ts';

/** Why there is no review on show. `none` is the page without a link. */
export const problem = signal<Exclude<PackProblem, 'unfit'> | 'none' | null>(null);

const PLACE = 'place';
/** Where somebody was in a review. Phones drop pages that are out of sight, and load them again later. */
interface Place {
  link: string;
  ply: number;
  tab: typeof tab.value;
  bottom: typeof bottom.value;
}

const pageSettings: SettingsStorage = {
  read: async (keys) =>
    Object.fromEntries(
      keys.flatMap((key) => {
        const stored = localStorage.getItem(`setting-${key}`);
        return stored === null ? [] : [[key, JSON.parse(stored) as unknown]];
      }),
    ),
  write: (change) => {
    for (const [key, value] of Object.entries(change)) localStorage.setItem(`setting-${key}`, JSON.stringify(value));
  },
};

/** Shows the review in the link, at the move that was on show when it was made. */
function open(): void {
  const link = location.hash.slice(1);
  if (!link) return void (problem.value = 'none');
  try {
    const { review, view } = unpackReview(link, null);
    const left = JSON.parse(sessionStorage.getItem(PLACE) ?? 'null') as Place | null;
    const place = left?.link === link ? left : { ...view, tab: view.ply ? 'moves' : 'report' } as const;
    showReview(review, view.mode);
    bottom.value = place.bottom;
    goTo(place.ply);
    tab.value = place.tab;
    effect(() => sessionStorage.setItem(PLACE, JSON.stringify({ link, ply: ply.value, tab: tab.value, bottom: bottom.value } satisfies Place)));
  } catch (error) {
    if (!(error instanceof PackError)) throw error;
    problem.value = error.problem === 'newer' ? 'newer' : 'damaged';
    return;
  }
  // The names of openings are the largest part of the page, and nothing has to wait for them.
  fetchOpenings().then(
    (openings) => (book.value = bookOf(positions.value, book.value!.bookPlies, openings)),
    () => {},
  );
}

export function start(): void {
  void loadSettings(pageSettings);
  open();
  watchTries(engine);
  judgeAnswers();
  // While somebody thinks about a mistake there is time to fetch the engine.
  effect(() => {
    if (screen.value.kind === 'review' && practice.value) warmUp();
  });
  // Another link in the same page.
  addEventListener('hashchange', () => location.reload());
}
