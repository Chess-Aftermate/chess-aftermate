import { formatMove, MOVE_LABELS, PHASES, tellStory, type MoveReview, type Phase, type Player, type Score, type Side } from '@ogr/core';
import { useComputed } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { firstSentence, formatResult, formatTimeControl } from '../../../lib/format.ts';
import { book, explanationOf, game, goTo, isRunning, mode, moves, positions, progress, saved, scores, summary } from '../state/store.ts';
import { TextButton } from './Icon.tsx';
import { EvalGraph } from './EvalGraph.tsx';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

const withRating = ({ name, rating }: Player): string => (rating ? `${name} (${rating})` : name);

export interface ReportProps {
  /** Reviews the game again, where that can be done. */
  onDeeper?: () => void;
  /** Offers to go on with the review on a phone (FR-6.10). */
  hasPhone?: boolean;
}

/** What to know about the game before going through it. */
export function Report({ onDeeper, hasPhone = false }: ReportProps) {
  const { white, black, result, timeControl } = game.value!;
  return (
    <div class="report">
      <h1 class="visually-hidden">
        {withRating(white)} vs {withRating(black)}
      </h1>
      <section class="score" aria-label="Result and accuracy">
        <Competitor side="w" player={white} />
        <p class="result">
          <b>{formatResult(result)}</b>
          {timeControl && <span>{formatTimeControl(timeControl)}</span>}
        </p>
        <Competitor side="b" player={black} />
      </section>
      <Story />
      <EvalGraph />
      {hasPhone && !isRunning.value && (
        <TextButton class="send" icon="phone" popovertarget="phone">
          Continue on phone
        </TextButton>
      )}
      <Opening />
      <KeyMoments />
      <Comparison />
      <Finished onDeeper={onDeeper} />
    </div>
  );
}

function Competitor({ side, player: { name, rating } }: { side: Side; player: Player }) {
  const accuracy = summary.value?.accuracy[side];
  return (
    <div class={`competitor ${side}`}>
      <p>
        <span class={`disc ${side}`} aria-hidden="true" />
        <span class="name" title={name}>
          {name}
        </span>
        {rating && <span class="rating">{rating}</span>}
      </p>
      <p class="accuracy" aria-busy={isRunning.value}>
        {summary.value ? <b>{typeof accuracy === 'number' ? accuracy.toFixed(1) : '–'}</b> : <i class="blank" />}
        <span>accuracy</span>
      </p>
    </div>
  );
}

/** The game in a few sentences. Until it can be told, how far the review has come. */
function Story() {
  const story = useComputed(() => {
    const known = moves.value.slice(1) as MoveReview[];
    if (isRunning.value || !summary.value || !game.value) return null;
    return tellStory({ moves: known, scores: scores.value as Score[], result: game.value.result });
  });
  if (!story.value) return <Progress />;
  return <p class="story">{withLinks(story.value.text, story.value.plies)}</p>;
}

/** Makes the moves named in a text into links to them. */
function withLinks(text: string, plies: readonly number[]): ComponentChildren[] {
  let rest = text;
  const parts: ComponentChildren[] = [];
  const named = plies
    .flatMap((target) => {
      const move = moves.value[target];
      const name = move && formatMove(target, move.san);
      const at = name ? text.indexOf(name) : -1;
      return name && at >= 0 ? [{ target, name, at }] : [];
    })
    .sort((a, b) => a.at - b.at);
  for (const { target, name } of named) {
    const at = rest.indexOf(name);
    parts.push(
      rest.slice(0, at),
      <button type="button" class="link" onClick={() => goTo(target)}>
        {name}
      </button>,
    );
    rest = rest.slice(at + name.length);
  }
  return [...parts, rest];
}

function Progress() {
  const state = progress.value;
  if (!state) return <p class="story" role="status">Starting the engine…</p>;
  const { pass, done, total, etaMs } = state;
  const seconds = etaMs ? `, about ${Math.ceil(etaMs / 1000)} s left` : '';
  return (
    <div class="story">
      <p>
        {pass === 1 ? `Analysing: ${Math.round((done / total) * 100)}%` : `Refining ${done} of ${total} moments`}
        {seconds}
      </p>
      <p class="facts">{pass === 1 ? 'You can already step through the game.' : 'Labels in grey may still change.'}</p>
    </div>
  );
}

const listOf = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`);

function Opening() {
  const { opening, leftBook } = book.value ?? {};
  const move = leftBook && positions.value[leftBook.ply]?.move;
  if (!opening && !move) return null;
  return (
    <section class="opening" aria-label="Opening">
      {opening && (
        <p>
          <span class="eco">{opening.eco}</span> {opening.name}
        </p>
      )}
      {move && (
        <p class="facts">
          Left the book at{' '}
          <button type="button" class="link" onClick={() => goTo(leftBook.ply)}>
            {formatMove(leftBook.ply, move.san)}
          </button>
          .{leftBook.usual.length > 0 && ` Strong players usually choose ${listOf(leftBook.usual)}.`}
        </p>
      )}
    </section>
  );
}

const percent = (value: number): string => `${Math.round(value)}%`;

/** The largest losses in the order they happened, as a way into the game (FR-6.5). */
function KeyMoments() {
  const found = useComputed(() =>
    (summary.value?.keyMoments ?? [])
      .toSorted((a, b) => a - b)
      .flatMap((target) => {
        const move = moves.value[target];
        return move ? [{ move, text: explanationOf(target)?.text ?? '' }] : [];
      }),
  );
  if (!found.value.length) return null;
  return (
    <section class="moments" aria-labelledby="moments">
      <h2 id="moments">Key moments</h2>
      <ol>
        {found.value.map(({ move: { ply: target, san, label, winBefore, winAfter }, text }) => (
          <li key={target}>
            <button type="button" onClick={() => goTo(target)}>
              <LabelIcon label={label} />
              <b>{formatMove(target, san)}</b>
              <span class="aside">{LABEL_NAMES[label]}</span>
              <span class="swing" title="Winning chances of the player who moved, before and after">
                {percent(winBefore)} → {percent(winAfter)}
              </span>
              <span class="why" title={text}>
                {firstSentence(text)}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

const PHASE_NAMES: Record<Phase, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };

/** Both players side by side, the same way round as their names above. */
function Comparison() {
  const result = summary.value;
  if (!result) return null;
  const phases = PHASES.filter((phase) => result.phases[phase].w !== null || result.phases[phase].b !== null);
  const labels = MOVE_LABELS.filter((label) => label !== 'forced' || result.counts.w.forced + result.counts.b.forced > 0);
  const most = Math.max(1, ...labels.flatMap((label) => [result.counts.w[label], result.counts.b[label]]));
  return (
    <table class="comparison" aria-busy={isRunning.value}>
      <thead class="visually-hidden">
        <tr>
          <th scope="col">White</th>
          <td />
          <th scope="col">Black</th>
        </tr>
      </thead>
      <tbody class="phases">
        <tr>
          <th scope="rowgroup" colSpan={3}>
            Accuracy by phase
          </th>
        </tr>
        {phases.map((phase) => (
          <tr key={phase}>
            <td>{result.phases[phase].w?.toFixed(0) ?? '–'}</td>
            <th scope="row">{PHASE_NAMES[phase]}</th>
            <td>{result.phases[phase].b?.toFixed(0) ?? '–'}</td>
          </tr>
        ))}
      </tbody>
      <tbody class="counts">
        <tr>
          <th scope="rowgroup" colSpan={3}>
            Moves
          </th>
        </tr>
        {labels.map((label) => {
          const [white, black] = [result.counts.w[label], result.counts.b[label]];
          return (
            <tr key={label} class={white + black ? label : `${label} none`}>
              <td>
                <Count value={white} most={most} />
              </td>
              <th scope="row">
                <LabelIcon label={label} />
                {LABEL_NAMES[label]}
              </th>
              <td>
                <Count value={black} most={most} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Count({ value, most }: { value: number; most: number }) {
  return (
    <span class="count">
      <span>{value}</span>
      <span class="track">
        <i style={{ width: `${(value / most) * 100}%` }} />
      </span>
    </span>
  );
}

function Finished({ onDeeper }: { onDeeper?: (() => void) | undefined }) {
  if (isRunning.value) return null;
  return (
    <section class="finished">
      <p class="facts">
        {saved.value && <span class="tag">Saved review</span>}
        {mode.value === 'fast' && 'Quick review. Labels close to a boundary may be off by one step.'}
        {mode.value === 'standard' && 'The moves that mattered were checked twice.'}
        {mode.value === 'deep' && 'Deep review. The moves that mattered were checked thoroughly.'}
      </p>
      {onDeeper && mode.value !== 'deep' && <TextButton onClick={onDeeper}>Re-analyse deeper</TextButton>}
    </section>
  );
}
