import { render } from 'preact';
import { App } from './components/App.tsx';
import { goTo, lastPly, line, step } from './state/store.ts';
import { start } from './state/controller.ts';

const root = document.getElementById('app')!;
root.replaceChildren();
render(<App />, root);

const KEYS: Record<string, () => void> = {
  ArrowLeft: () => step(-1),
  ArrowRight: () => step(1),
  Home: () => goTo(0),
  End: () => goTo(lastPly.value),
  Escape: () => (line.value = null),
};
document.addEventListener('keydown', (event) => {
  const act = KEYS[event.key];
  const typing = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
  if (!act || typing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !lastPly.value) return;
  event.preventDefault();
  act();
});

void start();
