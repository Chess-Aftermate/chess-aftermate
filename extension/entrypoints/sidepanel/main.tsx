import { render } from 'preact';
import { App } from './components/App.tsx';
import { start } from './state/controller.ts';
import { bottom, branch, goTo, isPlaying, lastPly, leaveBranch, nextMoment, practice, showLine, step } from './state/store.ts';

const root = document.getElementById('app')!;
root.replaceChildren();
render(<App />, root);

const leave = (): void => {
  practice.value = null;
  leaveBranch();
};
const playLine = (): void => {
  if (branch.value?.kind === 'engine') isPlaying.value = !isPlaying.value;
  else showLine('better');
};
const KEYS: Record<string, () => void> = {
  ArrowLeft: () => step(-1),
  ArrowRight: () => step(1),
  ArrowUp: () => nextMoment(-1),
  ArrowDown: () => nextMoment(1),
  Home: () => goTo(0),
  End: () => goTo(lastPly.value),
  Escape: leave,
  ' ': playLine,
  f: () => (bottom.value = bottom.value === 'w' ? 'b' : 'w'),
};
/** Keys that a focused control uses itself. */
const TYPING = 'textarea, select, input';
const PRESSING = 'button, a';

document.addEventListener('keydown', (event) => {
  const act = KEYS[event.key];
  const target = event.target as HTMLElement;
  const isTaken = target.matches(TYPING) || (event.key === ' ' && target.matches(PRESSING)) || document.querySelector(':popover-open');
  if (!act || isTaken || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !lastPly.value) return;
  // While a mistake is asked about, a step would give the answer away.
  if (practice.value && event.key !== 'Escape' && event.key !== 'f') return;
  event.preventDefault();
  act();
});

void start();
