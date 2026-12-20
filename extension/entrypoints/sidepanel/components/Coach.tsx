import { formatMove, playLine, REVIEW_CONFIG, SIDE_NAME, type MoveReview } from '@aftermate/core';
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { formatClock, formatSpent } from '../../../lib/format.ts';
import { settings } from '../../../lib/settings.ts';
import { mistakes, practise, REPLAYED, solved } from '../state/practice.ts';
import {
  analysed,
  branch,
  currentMove,
  end,
  explanation,
  game,
  isAway,
  isPlaying,
  leaveBranch,
  lines,
  moves,
  ply,
  positions,
  practice,
  searchFailed,
  showLine,
  shown,
  step,
  timeSpent,
  tryMove,
  WEAK,
  type Branch,
  type Practice,
} from '../state/store.ts';
import { TextButton } from './Icon.tsx';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';
import { evalText } from './Players.tsx';

/** Time between moves while a line plays by itself. */
const LINE_STEP_MS = 900;

/** What there is to say about the position on show. Always as tall, so that nothing around it moves. */
export function Coach() {
  if (practice.value) return <PracticeCard trial={practice.value} />;
  if (branch.value?.kind === 'engine') return <LineCard away={branch.value} />;
  if (isAway.value) return <TriedCard />;
  return <MoveCard />;
}

interface CardProps {
  name: string;
  move?: MoveReview | null | undefined;
  title: ComponentChildren;
  /** The label's name, or what else the title needs. */
  aside?: ComponentChildren;
  hasScore?: boolean;
  actions?: ComponentChildren;
  children: ComponentChildren;
}

function Card({ name, move, title, aside, hasScore = true, actions, children }: CardProps) {
  return (
    <section class="coach" aria-label={name}>
      <h2>
        {move && <LabelIcon label={move.label} />}
        <span class="title">{title}</span>
        {(aside ?? move) && <span class="aside">{aside ?? LABEL_NAMES[move!.label]}</span>}
        {hasScore && (
          <span class="eval-text" title="Evaluation, from White’s side">
            {evalText()}
          </span>
        )}
      </h2>
      <div class="words">{children}</div>
      {actions && <div class="actions">{actions}</div>}
    </section>
  );
}

/** What the move did, and on a line of its own what would have been better. */
function Reason({ text, better }: { text: string; better: string | null | undefined }) {
  return (
    <>
      <p>{text}</p>
      {better && (
        <p class="better">
          <LabelIcon label="best" />
          {better}
        </p>
      )}
    </>
  );
}

const percent = (value: number): string => `${Math.round(value)}%`;
const NO_ENGINE = 'The engine could not be loaded. Check your connection, then try the move again.';
/** A phone has buttons to point at instead of keys. */
const hasKeys = matchMedia('(any-pointer: fine)').matches;

/** A move of the game. */
function MoveCard() {
  const position = positions.value[ply.value];
  const move = currentMove.value;
  if (!position?.move) return <StartCard />;
  const target = position.ply;
  const { text, better } = explanation.value ?? {};
  const spent = timeSpent(target);
  const clock = game.value?.clocks?.[target - 1];
  const facts = [
    move && `Winning chances ${percent(move.winBefore)} → ${percent(move.winAfter)}`,
    spent !== null ? `took ${formatSpent(spent)}` : clock !== undefined && `${formatClock(clock)} left`,
  ].filter(Boolean);
  const hasLine = move && move.label !== 'book' && (lines.value[target - 1]?.length ?? 0) > 0;
  return (
    <Card
      name="Selected move"
      move={move}
      title={formatMove(target, position.move.san)}
      actions={
        move && (
          <>
            {hasLine && (
              <TextButton icon="play" onClick={() => showLine('better')}>
                Show line
              </TextButton>
            )}
            {WEAK.includes(move.label) && (lines.value[target]?.length ?? 0) > 0 && (
              <TextButton icon="play" onClick={() => showLine('reply')}>
                Show reply
              </TextButton>
            )}
            {REPLAYED.includes(move.label) && (
              <TextButton icon="retry" onClick={() => practise(target)}>
                Retry
              </TextButton>
            )}
          </>
        )
      }
    >
      {text ? (
        <Reason text={text} better={better} />
      ) : (
        <p class="waiting">Analysing this move…</p>
      )}
      {facts.length > 0 && <p class="facts">{facts.join(' · ')}</p>}
      {settings.value.engineLine && hasLine && <p class="facts">Engine: {engineLine(target)}</p>}
    </Card>
  );
}

/** The engine's line from the position before a move, as text. */
function engineLine(target: number): string {
  const line = playLine(positions.value[target - 1]!.fen, lines.value[target - 1]![0]!.pv, REVIEW_CONFIG.linePlies);
  return line.map(({ san }, i) => (i === 0 || (target + i) % 2 ? formatMove(target + i, san) : san)).join(' ');
}

function StartCard() {
  return (
    <Card name="Selected move" title="Start of the game">
      <p>Step through with the {hasKeys ? 'arrow keys' : 'arrows below'}, or drag a piece to try a move of your own.</p>
      <p class="facts">{hasKeys ? '↑ and ↓ jump between the moves that mattered.' : 'The flag goes to the next move that mattered.'}</p>
    </Card>
  );
}

/** Plays the moves of a line one after the other. A step by hand stops it. */
function usePlayback(): void {
  const at = ply.value;
  const isOn = isPlaying.value;
  useEffect(() => {
    if (!isOn) return;
    if (at >= end.peek()) return void (isPlaying.value = false);
    const timer = setTimeout(() => step(1, false), LINE_STEP_MS);
    return () => clearTimeout(timer);
  }, [isOn, at]);
}

/** Moves away from the game. Each can be clicked. */
function BranchMoves({ away }: { away: Branch }) {
  return (
    <ol class="line" aria-label={away.kind === 'engine' ? 'Engine line' : 'Your moves'}>
      {away.positions.map(({ ply: target, move }, i) => (
        <li key={target}>
          <button type="button" aria-current={target === ply.value ? 'true' : undefined} onClick={() => step(target - ply.value)}>
            {i === 0 || target % 2 ? formatMove(target, move!.san) : move!.san}
          </button>
        </li>
      ))}
    </ol>
  );
}

function LineCard({ away }: { away: Branch }) {
  usePlayback();
  const played = positions.value[away.home]?.move;
  const isBetter = away.start < away.home;
  const isAtEnd = ply.value === end.value;
  return (
    <Card
      name="Engine line"
      title={isBetter ? 'The better line' : 'The best reply'}
      aside={played && `${isBetter ? 'instead of' : 'to'} ${formatMove(away.home, played.san)}`}
      actions={
        <>
          <TextButton
            icon={isPlaying.value ? 'pause' : 'play'}
            onClick={() => {
              if (isAtEnd) step(away.start + 1 - ply.value);
              isPlaying.value = isAtEnd || !isPlaying.value;
            }}
          >
            {isPlaying.value ? 'Pause' : isAtEnd ? 'Play again' : 'Play'}
          </TextButton>
          <TextButton onClick={leaveBranch}>Back to the game</TextButton>
        </>
      }
    >
      <BranchMoves away={away} />
    </Card>
  );
}

/** A move tried by hand, judged by the same rules as those of the game. */
function TriedCard() {
  const { move, ply: target } = shown.value!;
  const review = currentMove.value;
  const found = analysed.value[ply.value]?.lines[0];
  const { text, better } = explanation.value ?? {};
  const reply = found?.pv[0];
  return (
    <Card
      name="Your move"
      move={review}
      title={formatMove(target, move!.san)}
      aside={review ? undefined : 'your move'}
      actions={
        <>
          <TextButton onClick={leaveBranch}>Back to the game</TextButton>
          {reply && (
            <TextButton icon="play" onClick={() => tryMove(reply)}>
              Best reply
            </TextButton>
          )}
        </>
      }
    >
      {text ? (
        <Reason text={text} better={better} />
      ) : (
        <p class="waiting">{shown.value!.terminalScore ? 'The game would end here.' : searchFailed.value ? NO_ENGINE : 'Looking at your move…'}</p>
      )}
      <BranchMoves away={branch.value!} />
      {found && <p class="facts">Searched {found.depth} half-moves deep</p>}
    </Card>
  );
}

/** A mistake played again (FR-6.6). */
function PracticeCard({ trial }: { trial: Practice }) {
  const { ply: target, state, misses, hint } = trial;
  const mistake = moves.value[target]!;
  const played = <span class="move-name">{formatMove(target, mistake.san)}</span>;
  const index = mistakes.value.indexOf(target);
  const count = mistakes.value.length;
  const aside = index >= 0 && state !== 'finished' ? `${index + 1} of ${count}` : undefined;
  if (state === 'finished') {
    const right = solved.value.size;
    return (
      <Card name="Practice" title={right === count ? 'All of them solved' : `${right} of ${count} solved`} hasScore={false}>
        <p>{right === count ? 'You found a better move every time.' : 'Go through them again now, or come back to this game in a few days.'}</p>
      </Card>
    );
  }
  const answer = isAway.value ? shown.value!.move! : null;
  const tried = answer && formatMove(target, answer.san);
  const reason = explanation.value?.text;
  return (
    <Card
      name="Practice"
      move={state === 'solved' || state === 'wrong' ? currentMove.value : null}
      title={state === 'asking' ? 'Find a better move' : state === 'shown' ? formatMove(target, mistake.bestSan) : tried}
      aside={aside}
      hasScore={state !== 'asking'}
    >
      {state === 'asking' && (
        <p>
          {misses > 0 && 'One more try. '}
          {SIDE_NAME[mistake.side]} to move. In the game {played} was played. {hint && 'The marked piece has the better move.'}
        </p>
      )}
      {state === 'checking' && <p class="waiting">{searchFailed.value ? NO_ENGINE : 'Checking your move…'}</p>}
      {state === 'wrong' && <p>Not the one. {reason}</p>}
      {state === 'solved' && (
        <p>
          <b>Solved.</b> {answer?.lan === mistake.bestUci ? 'It is the engine’s choice too.' : `The engine chose ${mistake.bestSan}, but this is as good.`}
        </p>
      )}
      {state === 'shown' && (
        <p>
          Keeps {SIDE_NAME[mistake.side]}’s winning chances at {percent(mistake.winBefore)}. After {played} they were {percent(mistake.winAfter)}.
        </p>
      )}
      {(state === 'solved' || state === 'shown') && <p class="facts">Engine: {engineLine(target)}</p>}
    </Card>
  );
}
