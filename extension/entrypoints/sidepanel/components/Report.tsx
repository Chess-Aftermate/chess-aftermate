import { firstSentence, formatMove, MOVE_LABELS, PHASES, SIDE_NAME, tellStory, type MoveLabel, type MoveReview, type Phase, type Player, type Score, type Side } from '@aftermate/core';
import { useComputed } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { formatResult, formatTimeControl, plural } from '../../../lib/format.ts';
import { book, bottom, explanationOf, game, goTo, isRunning, lesson, mode, moves, positions, progress, saved, scores, startTour, summary } from '../state/store.ts';
import { EvalGraph } from './EvalGraph.tsx';
import { Icon, Row } from './Icon.tsx';
import { LABEL_NAMES, LABEL_PLURALS, LabelIcon } from './LabelIcon.tsx';

const withRating = ({ name, rating }: Player): string => (rating ? `${name} (${rating})` : name);

export interface ReportProps {
  /** Reviews the game again, where that can be done. */
  onDeeper?: () => void;
  /** Offers to go on with the review on a phone (FR-6.10). */
  hasPhone?: boolean;
}

/** What to know about the game before going through it. The most important first, one thing on each card. */
export function Report({ onDeeper, hasPhone = false }: ReportProps) {
  const { white, black, result, timeControl } = game.value!;
  return (
    <div class="report">
      <h1 class="visually-hidden">
        {withRating(white)} vs {withRating(black)}
      </h1>
      <section class="card" aria-label="Accuracy and moves">
        <div class="score">
          <Competitor side="w" player={white} />
          <p class="result">
            <b>{formatResult(result)}</b>
            {timeControl && <span>{formatTimeControl(timeControl)}</span>}
          </p>
          <Competitor side="b" player={black} />
        </div>
        <Counts />
      </section>
      {isRunning.value ? <Progress /> : <Improvement />}
      <section class="card" aria-label="How the game went">
        <EvalGraph />
        <Story />
      </section>
      <KeyMoments />
      <Opening />
      <Finished onDeeper={onDeeper} hasPhone={hasPhone} />
    </div>
  );
}

/** Around the ring once, in the units of its path. */
const RING = 100;

function Competitor({ side, player: { name, rating } }: { side: Side; player: Player }) {
  const accuracy = summary.value?.accuracy[side];
  const isKnown = typeof accuracy === 'number';
  return (
    <div class={`competitor ${side}`}>
      <p class="accuracy" aria-busy={isRunning.value}>
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="36" />
          <circle cx="40" cy="40" r="36" pathLength={RING} stroke-dasharray={`${isKnown ? accuracy : 0} ${RING}`} class="done" />
        </svg>
        {summary.value && <b>{isKnown ? accuracy.toFixed(1) : '–'}</b>}
        <span>accuracy</span>
      </p>
      <p class="who">
        <span class={`disc ${side}`} aria-hidden="true" />
        <span class="name" title={name}>
          {name}
        </span>
      </p>
      {rating && <p class="rating">{rating}</p>}
    </div>
  );
}

/** How many moves of each type both players made. Each leads to those moves on the board. */
function Counts() {
  const result = summary.value;
  const labels = MOVE_LABELS.filter((label) => label !== 'forced' || (result && result.counts.w.forced + result.counts.b.forced > 0));
  return (
    <table class="counts" aria-busy={isRunning.value}>
      <thead class="visually-hidden">
        <tr>
          <th scope="col">White</th>
          <td />
          <th scope="col">Black</th>
        </tr>
      </thead>
      <tbody>
        {labels.map((label) => (
          <tr key={label} class={label}>
            <td>
              <Count label={label} side="w" />
            </td>
            <th scope="row">
              <button type="button" disabled={!result?.counts.w[label] && !result?.counts.b[label]} title={`Go through all ${LABEL_PLURALS[label]}`} onClick={() => startTour({ label, side: null })}>
                <LabelIcon label={label} />
                {LABEL_NAMES[label]}
              </button>
            </th>
            <td>
              <Count label={label} side="b" />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Count({ label, side }: { label: MoveLabel; side: Side }) {
  const value = summary.value?.counts[side][label];
  const name = `${SIDE_NAME[side]}: ${plural(value ?? 0, LABEL_NAMES[label].toLowerCase(), LABEL_PLURALS[label])}`;
  return (
    <button type="button" class="count" disabled={!value} aria-label={value ? `${name}. Go through them` : name} onClick={() => startTour({ label, side })}>
      {value}
    </button>
  );
}

/** The one thing to take from the game (FR-6.11), for the player at the bottom of the board. */
function Improvement() {
  if (!lesson.value) return null;
  const { title, habit, fact, plies } = lesson.value;
  const { white, black } = game.value!;
  const side = bottom.value;
  const turn = (): void => void (bottom.value = side === 'w' ? 'b' : 'w');
  return (
    <section class="card improvement" aria-labelledby="improvement">
      <header>
        <span class="tile amber">
          <Icon name="rise" />
        </span>
        <p class="aside">
          To work on
          <button type="button" class="plain" title="Show the other player’s" onClick={turn}>
            <span class="name">{(side === 'w' ? white : black).name}</span>
            <Icon name="swap" />
          </button>
        </p>
        <h2 id="improvement">{title}</h2>
      </header>
      <p>{habit}</p>
      {fact && <p class="facts">{withLinks(fact, plies, (target) => startTour({ plies }, target))}</p>}
    </section>
  );
}

/** The game in a few sentences. */
function Story() {
  const story = useComputed(() => {
    const known = moves.value.slice(1) as MoveReview[];
    if (isRunning.value || !summary.value || !game.value) return null;
    return tellStory({ moves: known, scores: scores.value as Score[], result: game.value.result });
  });
  if (!story.value) return null;
  return <p class="story">{withLinks(story.value.text, story.value.plies)}</p>;
}

/** Makes the moves named in a text into links to them. */
function withLinks(text: string, plies: readonly number[], open: (target: number) => void = goTo): ComponentChildren[] {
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
      <button type="button" class="link" onClick={() => open(target)}>
        {name}
      </button>,
    );
    rest = rest.slice(at + name.length);
  }
  return [...parts, rest];
}

/** How far the review has come. Afterwards its place is taken by what came out of it. */
function Progress() {
  const state = progress.value;
  if (!state) return <p class="card progress-text" role="status">Starting the engine…</p>;
  const { pass, done, total, etaMs } = state;
  const seconds = etaMs ? `, about ${Math.ceil(etaMs / 1000)} s left` : '';
  return (
    <div class="card progress-text">
      <p>
        {pass === 1 ? `Analysing: ${Math.round((done / total) * 100)}%` : `Refining ${done} of ${total} moments`}
        {seconds}
      </p>
      <p class="facts">{pass === 1 ? 'You can already step through the game.' : 'Labels in grey may still change.'}</p>
    </div>
  );
}

const listOf = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`);

/** How well each phase was played, and how far the opening was known. */
function Opening() {
  const { opening, leftBook } = book.value ?? {};
  const move = leftBook && positions.value[leftBook.ply]?.move;
  const result = summary.value;
  const phases = PHASES.filter((phase) => result && (result.phases[phase].w !== null || result.phases[phase].b !== null));
  if (!opening && !move && !phases.length) return null;
  return (
    <section class="card opening" aria-labelledby="phases">
      <h2 id="phases">Phases</h2>
      {phases.length > 0 && (
        <table class="phases" aria-busy={isRunning.value}>
          <thead>
            <tr>
              <td />
              <th scope="col">White</th>
              <th scope="col">Black</th>
            </tr>
          </thead>
          <tbody>
            {phases.map((phase) => (
              <tr key={phase}>
                <th scope="row">{PHASE_NAMES[phase]}</th>
                <td>{result!.phases[phase].w?.toFixed(0) ?? '–'}</td>
                <td>{result!.phases[phase].b?.toFixed(0) ?? '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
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

const PHASE_NAMES: Record<Phase, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };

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
    <section class="card moments" aria-labelledby="moments">
      <h2 id="moments">Key moments</h2>
      <ol>
        {found.value.map(({ move: { ply: target, san, label }, text }) => (
          <li key={target}>
            <button type="button" class="line-button" onClick={() => goTo(target)}>
              <LabelIcon label={label} />
              <span class="what">
                <b>{formatMove(target, san)}</b>
                <span class="aside">{LABEL_NAMES[label]}</span>
                <span class="why" title={text}>
                  {firstSentence(text)}
                </span>
              </span>
              <Icon name="next" />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** What else can be done with a finished review. */
function Finished({ onDeeper, hasPhone }: { onDeeper: (() => void) | undefined; hasPhone: boolean }) {
  if (isRunning.value) return null;
  return (
    <section class="finished" aria-label="More to do">
      <ul class="card">
        {hasPhone && (
          <Row icon="phone" tone="green" popovertarget="phone">
            Continue on phone
          </Row>
        )}
        <Row icon="share" tone="blue" popovertarget="share">
          Share or save
        </Row>
        {onDeeper && mode.value !== 'deep' && (
          <Row icon="deeper" tone="violet" onClick={onDeeper}>
            Re-analyse deeper
          </Row>
        )}
      </ul>
      <p class="facts">
        {saved.value && (
          <>
            <span>Saved review</span>.{' '}
          </>
        )}
        {mode.value === 'fast' && 'Quick review. Labels close to a boundary may be off by one step.'}
        {mode.value === 'standard' && 'The moves that mattered were checked twice.'}
        {mode.value === 'deep' && 'Deep review. The moves that mattered were checked thoroughly.'}
      </p>
    </section>
  );
}
