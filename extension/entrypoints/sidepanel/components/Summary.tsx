import { MOVE_LABELS, type Player } from '@ogr/core';
import { formatMove, formatTimeControl } from '../../../lib/format.ts';
import { reviewAgain } from '../state/controller.ts';
import { book, explanationOf, game, goTo, isRunning, mode, moves, progress, saved, summary } from '../state/store.ts';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

const playerText = ({ name, rating }: Player): string => (rating ? `${name} (${rating})` : name);

export function Header() {
  const record = game.value;
  const opening = book.value?.opening;
  if (!record) return null;
  return (
    <header>
      <h1>
        {playerText(record.white)} vs {playerText(record.black)}
      </h1>
      <p>
        {record.result}
        {record.timeControl && ` · ${formatTimeControl(record.timeControl)}`}
        {saved.value && <span class="tag">Saved review</span>}
      </p>
      {opening && (
        <p>
          {opening.eco} {opening.name}
        </p>
      )}
    </header>
  );
}

export function Progress() {
  if (!isRunning.value) return <Finished />;
  const state = progress.value;
  if (!state) return <p role="status">Starting the engine...</p>;
  const { pass, done, total, etaMs } = state;
  const seconds = etaMs ? `, about ${Math.ceil(etaMs / 1000)} s left` : '';
  return (
    <div class="progress">
      <label for="progress">
        {pass === 1 ? `Analysing: ${Math.round((done / total) * 100)}%` : `Refining ${done} of ${total} moments`}
        {seconds}
      </label>
      <progress id="progress" max={total} value={done} />
    </div>
  );
}

function Finished() {
  return (
    <div class="finished">
      {mode.value === 'fast' && <p class="note">Quick review. Labels close to a boundary may be off by one step.</p>}
      {mode.value !== 'deep' && (
        <button type="button" onClick={() => reviewAgain('deep')}>
          Re-analyse deeper
        </button>
      )}
    </div>
  );
}

/** The largest losses, as a way into the game (FR-6.5). */
export function KeyMoments() {
  const plies = summary.value?.keyMoments ?? [];
  if (!plies.length) return null;
  return (
    <section class="moments" aria-labelledby="moments">
      <h2 id="moments">Key moments</h2>
      <ol>
        {plies.map((target) => {
          const move = moves.value[target]!;
          return (
            <li key={target}>
              <button type="button" onClick={() => goTo(target)}>
                <LabelIcon label={move.label} />
                <b>{formatMove(target, move.san)}</b>
                <span class="visually-hidden">, {LABEL_NAMES[move.label]}:</span>
                <span class="why">{explanationOf(target)?.text}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const accuracyText = (value: number | null | undefined): string => value?.toFixed(1) ?? '–';

export function Summary() {
  const result = summary.value;
  return (
    <table class="summary" aria-busy={isRunning.value}>
      <thead>
        <tr>
          <td />
          <th scope="col">White</th>
          <th scope="col">Black</th>
        </tr>
      </thead>
      <tbody>
        <tr class="accuracy">
          <th scope="row">Accuracy</th>
          <td>{accuracyText(result?.accuracy.w)}</td>
          <td>{accuracyText(result?.accuracy.b)}</td>
        </tr>
        {MOVE_LABELS.map((label) => (
          <tr key={label}>
            <th scope="row">
              <LabelIcon label={label} />
              {LABEL_NAMES[label]}
            </th>
            <td>{result?.counts.w[label] ?? '–'}</td>
            <td>{result?.counts.b[label] ?? '–'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
