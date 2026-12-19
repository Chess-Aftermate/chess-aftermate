import type { MoveReview } from '@ogr/core';
import { useEffect } from 'preact/hooks';
import { formatClock, formatMove } from '../../../lib/format.ts';
import { settings } from '../../../lib/settings.ts';
import { currentMove, game, line, ply, positions, step } from '../state/store.ts';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

/** Time between moves while a line plays. */
const LINE_STEP_MS = 900;

const PLAIN_TEXT: Partial<Record<MoveReview['label'], string>> = {
  best: 'This was the engine’s choice, or just as good.',
  book: 'A known opening move.',
  forced: 'This was the only legal move.',
};

export function Explanation() {
  const position = positions.value[ply.value];
  const move = currentMove.value;
  if (!position?.move) return <section class="explanation">Use the arrow keys to step through the game.</section>;
  const clock = game.value?.clocks?.[position.ply - 1];
  const text = move ? (move.explanation?.text ?? PLAIN_TEXT[move.label]) : 'Analysing this move...';
  return (
    <section class="explanation" aria-label="Selected move">
      <h2>
        {move && <LabelIcon label={move.label} />}
        {formatMove(position.ply, position.move.san)}
        {move && <span title={whyThisLabel(move)}>{LABEL_NAMES[move.label]}</span>}
        {clock !== undefined && <small>{formatClock(clock)} left</small>}
      </h2>
      {text && <p>{text}</p>}
      {move && <EngineLine moves={move.bestLine} />}
    </section>
  );
}

const whyThisLabel = ({ winBefore, winAfter, loss }: MoveReview): string =>
  `Winning chances ${winBefore.toFixed(0)}% before, ${winAfter.toFixed(0)}% after: ${loss.toFixed(1)} points lost`;

/** "Show line" plays the engine's line on the board (FR-5.3). The arrow keys step through it too. */
function EngineLine({ moves }: { moves: MoveReview['bestLine'] }) {
  const shown = line.value;
  const playing = shown !== null && shown.at > 0 && shown.at < shown.moves.length;

  // A step by hand changes `at` as well, which starts the wait again.
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => step(1), LINE_STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, shown?.at]);

  if (!moves.length) return null;
  return (
    <div class="line">
      <button type="button" onClick={() => (line.value = shown ? null : { ply: ply.value, moves, at: 1 })}>
        {shown ? 'Back to the game' : 'Show line'}
      </button>
      {(shown || settings.value.engineLine) && (
        <ol aria-label="Engine line">
          {moves.map((move, i) => (
            <li key={i} aria-current={shown?.at === i + 1 ? 'true' : undefined}>
              {move.san}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
