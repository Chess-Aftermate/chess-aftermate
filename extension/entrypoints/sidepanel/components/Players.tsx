import { Board, other, SIDE_NAME, takenBy, winPercent, type Side } from '@ogr/core';
import { formatClock, formatResult, formatScore } from '../../../lib/format.ts';
import { bottom, clockOf, game, isAway, lastPly, ply, positions, score, shown, summary } from '../state/store.ts';
import { pieceUrl } from './Board.tsx';

/** One player, above or below the board as they sit at it: material taken, accuracy and clock. */
export function PlayerStrip({ place }: { place: 'top' | 'bottom' }) {
  const side: Side = place === 'bottom' ? bottom.value : other(bottom.value);
  const { white, black } = game.value!;
  const { name, rating } = side === 'w' ? white : black;
  const { fen } = shown.value!;
  const taken = takenBy(side, positions.value[0]!.fen, fen);
  const lead = Board.fromFen(fen).balance(side);
  const accuracy = summary.value?.accuracy[side];
  const clock = clockOf(side);
  return (
    <div class={`player ${place}`}>
      <span class={`disc ${side}`} aria-hidden="true" />
      <span class="name" title={name}>
        <span class="visually-hidden">{SIDE_NAME[side]}: </span>
        {name}
      </span>
      {rating && <span class="rating">{rating}</span>}
      <span class="taken" role="img" aria-label={lead > 0 ? `${lead} ahead in material` : 'Not ahead in material'}>
        {taken.map((type, i) => (
          <img key={i} class={type === taken[i - 1] ? 'same' : undefined} src={pieceUrl(other(side) + type.toUpperCase())} alt="" />
        ))}
        {lead > 0 && <span>+{lead}</span>}
      </span>
      {typeof accuracy === 'number' && (
        <span class="strip-accuracy" title="Accuracy">
          {accuracy.toFixed(1)}%
        </span>
      )}
      {clock !== null && (
        <span class={`clock ${fen.split(' ')[1] === side ? 'on' : ''}`} title="Time left">
          {formatClock(clock)}
        </span>
      )}
    </div>
  );
}

/** The value of the position as text: the result once the game is over. */
export function evalText(): string {
  const value = score.value;
  if (!value) return '…';
  const isEnd = !isAway.value && ply.value === lastPly.value && positions.value[ply.value]?.terminalScore;
  return isEnd ? formatResult(game.value!.result) : formatScore(value);
}

/** White's winning chances as a share of the bar, so that it always agrees with the graph (FR-6.2). */
export function EvalBar() {
  const white = score.value ? winPercent(score.value) : 50;
  return (
    <div class={`eval-bar ${bottom.value === 'b' ? 'flipped' : ''}`} role="img" aria-label={`Evaluation ${evalText()}`}>
      <span style={{ transform: `scaleY(${(white / 100).toFixed(4)})` }} />
    </div>
  );
}
