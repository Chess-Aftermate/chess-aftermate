import { render } from 'preact';
import '../../extension/entrypoints/sidepanel/styles/index.css';
import { watchKeys } from '../../extension/entrypoints/sidepanel/state/keys.ts';
import { App } from './App.tsx';
import { start } from './open.ts';
import './phone.css';

/** The newest thing the styles need. Without it, the message in the page stays. */
const isNewEnough = CSS.supports('color', 'light-dark(#000, #fff)') && 'popover' in HTMLElement.prototype;

if (isNewEnough) {
  const root = document.getElementById('app')!;
  root.replaceChildren();
  start();
  render(<App />, root);
  watchKeys();
}
