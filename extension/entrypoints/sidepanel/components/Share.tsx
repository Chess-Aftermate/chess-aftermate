import { MOVE_LABELS, tellStory, writePgn, type GameReview, type MoveReview, type Score } from '@ogr/core';
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { CARD_SIZE, drawCard, type Card } from '../../../lib/card.ts';
import { book, bottom, explanationOf, game, lines, moves, NOTABLE, ply, positions, scores, summary, tab, WEAK } from '../state/store.ts';
import { pieceUrl } from './Board.tsx';
import { TextButton } from './Icon.tsx';
import { LABEL_NAMES, LABEL_PATHS, SOLID } from './LabelIcon.tsx';

const signs = Object.fromEntries(
  MOVE_LABELS.map((label) => [label, { path: LABEL_PATHS[label], isSolid: SOLID.includes(label), name: LABEL_NAMES[label] }]),
) as Card['signs'];

/** Reads a colour as it looks in the theme on show. */
function colourOf(name: string): string {
  const probe = document.createElement('i');
  probe.style.color = `var(${name})`;
  (document.querySelector('.board') ?? document.body).append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

/** The whole review as it would be saved. */
const currentReview = (): GameReview => ({
  game: game.value!,
  moves: moves.value.slice(1) as MoveReview[],
  scores: scores.value as Score[],
  lines: lines.value.map((each) => [...(each ?? [])]),
  book: book.value!,
  summary: summary.value!,
});

function cardOf(review: GameReview, hasNames: boolean): Card {
  const story = tellStory({ ...review, result: review.game.result });
  // The position on the board, or the move that decided the game when it is not on show.
  const target = tab.value === 'moves' && ply.value > 0 ? Math.min(ply.value, positions.value.length - 1) : (story.plies[0] ?? positions.value.length - 1);
  const { fen, move } = positions.value[target]!;
  const label = moves.value[target]?.label;
  return {
    ...review,
    story: story.text,
    opening: review.book.opening?.name ?? '',
    fen,
    last: move?.lan ?? null,
    label: label && NOTABLE.includes(label) ? label : null,
    isFlipped: bottom.value === 'b',
    hasNames,
    pieceUrl,
    colour: colourOf,
    signs,
  };
}

/** Comments only where there is something to learn. The evaluations are on every move. */
function pgnOf(review: GameReview): string {
  return writePgn(review, (target) => {
    const label = moves.value[target]?.label;
    if (!label || !(NOTABLE.includes(label) || WEAK.includes(label))) return null;
    const { text, better } = explanationOf(target) ?? {};
    return [`${LABEL_NAMES[label]}.`, text, better].filter(Boolean).join(' ');
  });
}

function save(content: Blob, ending: string): void {
  const { white, black } = game.value!;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content);
  link.download = `${white.name} vs ${black.name}`.replace(/[^\w .-]/g, '_') + ending;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

const imageOf = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), 'image/png'));

/** The game as a picture, or as a PGN with the labels, evaluations and comments. */
export function Share() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hasNames = useSignal(true);
  const message = useSignal('');
  const review = currentReview();
  useEffect(() => {
    drawCard(canvas.current!, cardOf(review, hasNames.value)).catch(() => (message.value = 'The picture could not be drawn'));
  }, [hasNames.value]);

  const run = (work: () => Promise<void> | void, said: string) => async (): Promise<void> => {
    message.value = await Promise.resolve()
      .then(work)
      .then(() => said, () => 'That did not work. Try saving it instead.');
  };
  const copyImage = (): Promise<void> => navigator.clipboard.write([new ClipboardItem({ 'image/png': imageOf(canvas.current!) })]);
  return (
    <div class="share">
      <canvas ref={canvas} {...CARD_SIZE} role="img" aria-label="The game on one picture" />
      <label>
        Show names and ratings
        <input type="checkbox" role="switch" checked={hasNames.value} onChange={(event) => (hasNames.value = event.currentTarget.checked)} />
      </label>
      <div class="row">
        <TextButton class="primary" icon="copy" onClick={run(copyImage, 'Picture copied')}>
          Copy picture
        </TextButton>
        <TextButton icon="download" onClick={run(async () => save(await imageOf(canvas.current!), '.png'), 'Picture saved')}>
          Save
        </TextButton>
      </div>
      <h3>Annotated PGN</h3>
      <p class="facts">With evaluations, labels and comments, for Lichess, ChessBase and other programs.</p>
      <div class="row">
        <TextButton icon="copy" onClick={run(() => navigator.clipboard.writeText(pgnOf(review)), 'PGN copied')}>
          Copy PGN
        </TextButton>
        <TextButton icon="download" onClick={run(() => save(new Blob([pgnOf(review)], { type: 'application/x-chess-pgn' }), '.pgn'), 'PGN saved')}>
          Save
        </TextButton>
      </div>
      <p class="facts" role="status">
        {message.value}
      </p>
    </div>
  );
}
