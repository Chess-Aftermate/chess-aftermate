import { render } from 'preact';
import { App } from './components/App.tsx';
import { goTo, lastPly, ply } from './state/store.ts';
import { start } from './state/controller.ts';

const root = document.getElementById('app')!;
root.replaceChildren();
render(<App />, root);

const KEYS: Record<string, () => number> = {
  ArrowLeft: () => ply.value - 1,
  ArrowRight: () => ply.value + 1,
  Home: () => 0,
  End: () => lastPly.value,
};
document.addEventListener('keydown', (event) => {
  const target = KEYS[event.key];
  const typing = event.target instanceof HTMLTextAreaElement;
  if (!target || typing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !lastPly.value) return;
  event.preventDefault();
  goTo(target());
});

void start();
