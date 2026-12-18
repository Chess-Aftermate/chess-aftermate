import { formatClock, formatMove } from '../../../lib/format.ts';
import { currentMove, game, ply, positions } from '../state/store.ts';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

export function Explanation() {
  const position = positions.value[ply.value];
  const move = currentMove.value;
  if (!position?.san) return <section class="explanation">Use the arrow keys to step through the game.</section>;
  const clock = game.value?.clocks?.[position.ply - 1];
  return (
    <section class="explanation" aria-label="Selected move">
      <h2>
        {move && <LabelIcon label={move.label} />}
        {formatMove(position.ply, position.san)}
        {move && <span>{LABEL_NAMES[move.label]}</span>}
        {clock !== undefined && <small>{formatClock(clock)} left</small>}
      </h2>
      {move?.explanation && <p>{move.explanation}</p>}
      {!move && <p>Analysing this move...</p>}
      {move?.label === 'best' && <p>This was the engine’s choice, or just as good.</p>}
      {move?.label === 'forced' && <p>This was the only legal move.</p>}
    </section>
  );
}
