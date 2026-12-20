import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { formatDay, formatResult, formatTimeControl } from '../../../lib/format.ts';
import { recentReviews, type SavedReview } from '../../../lib/saved.ts';
import { SAMPLE } from '../../../lib/sample.ts';
import { openSaved, reviewPgn } from '../state/controller.ts';
import { TextButton } from './Icon.tsx';
import { closePopover } from './Popover.tsx';

/** As many as fit without scrolling at the panel's usual height. */
const RECENT = 6;

/** Starts on another game. The popover this may have been chosen in has done its work. */
const choose = (start: () => void) => (): void => {
  closePopover('another');
  start();
};

/** The ways to another game: its PGN, or a review made before. */
export function NewGame() {
  return (
    <div class="new-game">
      <PasteBox />
      <Recent />
    </div>
  );
}

function PasteBox() {
  const text = useSignal('');
  const isOver = useSignal(false);
  const drop = (event: DragEvent): void => {
    isOver.value = false;
    const [file] = event.dataTransfer?.files ?? [];
    if (!file) return;
    event.preventDefault();
    void file.text().then((pgn) => (text.value = pgn));
  };
  return (
    <form
      class={isOver.value ? 'paste over' : 'paste'}
      onDragOver={(event) => {
        event.preventDefault();
        isOver.value = true;
      }}
      onDragLeave={() => (isOver.value = false)}
      onDrop={drop}
      onSubmit={(event) => {
        event.preventDefault();
        if (text.value.trim()) choose(() => reviewPgn(text.value))();
      }}
    >
      <label for="pgn">Paste a PGN</label>
      <textarea
        id="pgn"
        rows={4}
        spellcheck={false}
        placeholder="1. e4 e5 2. Nf3 … or drop a .pgn file here"
        value={text.value}
        onInput={(event) => (text.value = event.currentTarget.value)}
      />
      <TextButton type="submit" class="primary" disabled={!text.value.trim()}>
        Review PGN
      </TextButton>
    </form>
  );
}

function Recent() {
  const found = useSignal<readonly SavedReview[] | null>(null);
  useEffect(() => {
    recentReviews(RECENT).then((reviews) => (found.value = reviews), () => (found.value = []));
  }, []);
  if (!found.value) return null;
  if (!found.value.length) {
    return (
      <p>
        No game at hand? Try{' '}
        <button type="button" class="link" onClick={choose(() => reviewPgn(SAMPLE.pgn))}>
          {SAMPLE.name}
        </button>
        .
      </p>
    );
  }
  return (
    <section class="recent" aria-labelledby="recent">
      <h2 id="recent">Recent reviews</h2>
      <ul>
        {found.value.map((saved) => {
          const { white, black, result, timeControl } = saved.review.game;
          return (
            <li key={saved.key}>
              <button type="button" onClick={choose(() => openSaved(saved))}>
                <span class="who">
                  {white.name} <span class="versus">vs</span> {black.name}
                </span>
                <span class="facts">
                  {[formatResult(result), timeControl && formatTimeControl(timeControl), formatDay(saved.savedAt)].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
