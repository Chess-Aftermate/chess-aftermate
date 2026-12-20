import { render } from 'preact';
import { App } from './components/App.tsx';
import { start } from './state/controller.ts';
import { watchKeys } from './state/keys.ts';

const root = document.getElementById('app')!;
root.replaceChildren();
render(<App />, root);
watchKeys();
void start();
