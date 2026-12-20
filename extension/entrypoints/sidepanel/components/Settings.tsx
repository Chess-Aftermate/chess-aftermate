import { APP_NAME } from '@aftermate/core';
import { useSignal } from '@preact/signals';
import { forgetSaved } from '../state/controller.ts';
import { DebugButton } from './Messages.tsx';
import { TextButton } from './Icon.tsx';
import { Preferences } from './Preferences.tsx';

const SHORTCUTS: readonly (readonly [keys: string, does: string])[] = [
  ['← →', 'Previous and next move'],
  ['↑ ↓', 'Previous and next key moment'],
  ['Home End', 'Start and end of the game'],
  ['Space', 'Show or pause the better line'],
  ['F', 'Flip the board'],
  ['Esc', 'Back to the game'],
  ['Tab Enter', 'Reach the board, and move a piece'],
];

export function Settings() {
  return (
    <div class="settings">
      <Preferences />
      <h3>Keys</h3>
      <dl>
        {SHORTCUTS.map(([keys, does]) => (
          <div key={keys}>
            <dt>
              {keys.split(' ').map((each) => (
                <kbd key={each}>{each}</kbd>
              ))}
            </dt>
            <dd>{does}</dd>
          </div>
        ))}
      </dl>
      <h3>On this computer</h3>
      <p class="facts">Reviews are made and kept here. Nothing is uploaded.</p>
      <div class="row">
        <ClearButton />
        <DebugButton />
      </div>
      <h3>About</h3>
      <p class="facts">
        {APP_NAME} {chrome.runtime.getManifest().version}, free software under the GNU GPL 3. The engine is Stockfish.{' '}
        <a href="/THIRD_PARTY_LICENSES.md" target="_blank">
          Credits and licences
        </a>
      </p>
    </div>
  );
}

function ClearButton() {
  const result = useSignal('');
  const clear = async (): Promise<void> => {
    result.value = await forgetSaved().then(() => 'Cleared', () => 'Could not clear');
  };
  return (
    <>
      <TextButton onClick={() => void clear()}>Clear saved reviews</TextButton>
      <span role="status">{result.value}</span>
    </>
  );
}
