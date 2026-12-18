import { MOVE_LABELS, type Player } from '@ogr/core';
import { formatTimeControl } from '../../../lib/format.ts';
import { game, progress, summary } from '../state/store.ts';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

const playerText = ({ name, rating }: Player): string => (rating ? `${name} (${rating})` : name);

export function Header() {
  const record = game.value;
  if (!record) return null;
  return (
    <header>
      <h1>
        {playerText(record.white)} vs {playerText(record.black)}
      </h1>
      <p>
        {record.result}
        {record.timeControl && ` · ${formatTimeControl(record.timeControl)}`}
      </p>
    </header>
  );
}

export function Progress() {
  const state = progress.value;
  if (summary.value) return <p class="note">Quick review. Labels close to a boundary may be off by one step.</p>;
  if (!state) return <p role="status">Starting the engine...</p>;
  const percent = Math.round((state.done / state.total) * 100);
  return (
    <div class="progress">
      <label for="progress">
        Analysing: {percent}%, about {Math.ceil(state.etaMs / 1000)} s left
      </label>
      <progress id="progress" max={state.total} value={state.done} />
    </div>
  );
}

const accuracyText = (value: number | null | undefined): string => value?.toFixed(1) ?? '–';

export function Summary() {
  const result = summary.value;
  return (
    <table class="summary" aria-busy={!result}>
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
