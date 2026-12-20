import { finish, mistakes, nextMistake, practise, showAnswer, showHint } from '../state/practice.ts';
import { bottom, currentMove, end, goTo, leaveBranch, mayBePlaying, moves, NOTABLE, nextMoment, ply, practice, step, summary, tab, type Practice } from '../state/store.ts';
import { IconButton, TextButton } from './Icon.tsx';
import { LABEL_NAMES } from './LabelIcon.tsx';

/** The controls within reach of the thumb, or at the same place for the pointer, whatever is on show. */
export function Dock() {
  return (
    <div class="dock">
      {practice.value ? <PracticeControls trial={practice.value} /> : tab.value === 'report' ? <ReportControls /> : <Stepper />}
    </div>
  );
}

function ReportControls() {
  const count = mistakes.value.length;
  return (
    <>
      <TextButton class="primary" icon="play" onClick={() => goTo(0)}>
        Step through the game
      </TextButton>
      {summary.value && count > 0 && !mayBePlaying.value && (
        <TextButton icon="retry" onClick={() => practise(mistakes.value[0]!)}>
          {count === 1 ? 'Retry a mistake' : `Retry ${count} mistakes`}
        </TextButton>
      )}
    </>
  );
}

const flip = (): void => void (bottom.value = bottom.value === 'w' ? 'b' : 'w');

function Stepper() {
  const at = ply.value;
  const move = currentMove.value;
  const hasMoment = moves.value.some((each) => each && each.ply > at && NOTABLE.includes(each.label));
  return (
    <>
      <IconButton icon="flip" name="Flip board" onClick={flip} />
      <IconButton icon="first" name="First position" disabled={at === 0} onClick={() => goTo(0)} />
      <IconButton class="icon-button wide" icon="previous" name="Previous move" disabled={at === 0} onClick={() => step(-1)} />
      <IconButton class="icon-button wide" icon="next" name="Next move" disabled={at === end.value} onClick={() => step(1)} />
      <IconButton icon="last" name="Last position" disabled={at === end.value} onClick={() => step(end.value - at)} />
      <IconButton icon="moment" name="Next key moment" disabled={!hasMoment} onClick={() => nextMoment(1)} />
      <span class="visually-hidden" role="status">
        {move ? `${move.san}, ${LABEL_NAMES[move.label]}` : ''}
      </span>
    </>
  );
}

function PracticeControls({ trial: { state, hint, ply: target } }: { trial: Practice }) {
  const next = nextMistake.value;
  const isAsking = state === 'asking';
  const leave = (): void => {
    practice.value = null;
    leaveBranch();
    goTo(target);
  };
  const toReport = (): void => {
    leave();
    tab.value = 'report';
  };
  if (state === 'finished') {
    return (
      <>
        <TextButton class="primary" onClick={toReport}>
          Back to the report
        </TextButton>
        <TextButton icon="retry" onClick={() => practise(mistakes.value[0]!)}>
          Again
        </TextButton>
      </>
    );
  }
  const isOver = state === 'solved' || state === 'shown';
  return (
    <>
      {isOver ? (
        <TextButton class="primary" icon="next" onClick={() => (next ? practise(next) : finish())}>
          {next ? 'Next mistake' : 'Finish'}
        </TextButton>
      ) : (
        <>
          <TextButton icon="hint" disabled={!isAsking || hint} onClick={showHint}>
            Hint
          </TextButton>
          <TextButton disabled={!isAsking} onClick={showAnswer}>
            Show the answer
          </TextButton>
        </>
      )}
      <IconButton icon="close" name="Stop practising" onClick={leave} />
    </>
  );
}
