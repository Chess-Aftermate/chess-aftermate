import type { MoveLabel } from '@aftermate/core';
import { batch, computed, effect, signal, untracked } from '@preact/signals';
import { bottom, branch, currentMove, leaveWith, mayBePlaying, moves, ply, practice, tab, tour, tryMove, type Practice } from './store.ts';

/** Moves worth playing again (FR-6.6). */
export const REPLAYED: readonly MoveLabel[] = ['mistake', 'miss', 'blunder'];
const PRACTICE = {
  /** Any move that gives up no more than this is right. */
  maxLoss: 2,
  /** Beyond these the first, quick search is enough to decide. */
  surelyRight: 0.5,
  surelyWrong: 10,
  /** The answer is shown after this many wrong moves. */
  misses: 2,
  /** A wrong move stays on the board this long. */
  wrongMs: 1600,
} as const;

/** The mistakes of the side at the bottom, in the order they were played. Turning the board during practice does not change the side. */
export const mistakes = computed(() => {
  const side = moves.value[practice.value?.ply ?? 0]?.side ?? bottom.value;
  return moves.value.flatMap((move) => (move && move.side === side && REPLAYED.includes(move.label) ? [move.ply] : []));
});
/** The plies found without seeing the answer. */
export const solved = signal<ReadonlySet<number>>(new Set());
export const nextMistake = computed(() => mistakes.value.find((each) => each > (practice.value?.ply ?? 0)) ?? null);

/** Puts the position before a mistake on the board and asks for a better move. */
export function practise(target: number): void {
  batch(() => {
    if (!practice.value || practice.value.state === 'finished') solved.value = new Set();
    practice.value = { ply: target, misses: 0, state: 'asking', hint: false };
    branch.value = null;
    tour.value = null;
    ply.value = target - 1;
    tab.value = 'moves';
  });
}

const update = (change: Partial<Practice>): void => {
  if (practice.value) practice.value = { ...practice.value, ...change };
};
export const showHint = (): void => update({ hint: true });
export const showAnswer = (): void => reset('shown');
export const finish = (): void => reset('finished');

function reset(state: Practice['state']): void {
  const trial = practice.value;
  if (!trial) return;
  batch(() => {
    branch.value = null;
    ply.value = trial.ply - 1;
    update({ state });
  });
}

/** Whether moves can be made on the board now. */
export const takesMoves = computed(() => !mayBePlaying.value && (!practice.value || practice.value.state === 'asking'));

/** Takes a move made on the board: an answer while a mistake is asked about, otherwise a move to try. */
export function playMove(uci: string): void {
  if (!takesMoves.value) return;
  if (!practice.value) return tryMove(uci);
  // It is judged by `judgeAnswers` as soon as the engine knows enough.
  batch(() => {
    leaveWith(uci);
    update({ state: 'checking' });
  });
}

/** Decides about each answer, from the same judgement that any tried move gets. */
export function judgeAnswers(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  effect(() => {
    const trial = practice.value;
    clearTimeout(timer);
    if (trial?.state === 'wrong') {
      timer = setTimeout(() => reset(trial.misses >= PRACTICE.misses ? 'shown' : 'asking'), PRACTICE.wrongMs);
      return;
    }
    if (trial?.state !== 'checking') return;
    const move = currentMove.value;
    const mistake = moves.value[trial.ply];
    const uci = branch.value?.positions[0]?.move?.lan;
    const isBest = uci === mistake?.bestUci;
    const isSame = uci === mistake?.uci;
    if (!isBest && !isSame) {
      if (!move) return;
      const isClear = move.loss <= PRACTICE.surelyRight || move.loss >= PRACTICE.surelyWrong;
      if (!move.deep && !isClear) return;
    }
    const isRight = isBest || (!isSame && move!.loss <= PRACTICE.maxLoss);
    untracked(() =>
      batch(() => {
        if (isRight) solved.value = new Set([...solved.value, trial.ply]);
        update(isRight ? { state: 'solved' } : { state: 'wrong', misses: trial.misses + 1 });
      }),
    );
  });
}
