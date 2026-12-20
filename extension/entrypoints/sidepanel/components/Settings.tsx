import { ENGINE_CONFIG } from '@ogr/engine';
import { useSignal } from '@preact/signals';
import { saveSetting, settings, type Settings as Values } from '../../../lib/settings.ts';
import { forgetSaved } from '../state/controller.ts';
import { DebugButton } from './Messages.tsx';
import { TextButton } from './Icon.tsx';

type Choice = 'mode' | 'orientation' | 'theme' | 'board' | 'pieces' | 'workers';
const CHOICES: { [K in Choice]: { name: string; options: [value: Values[K], text: string][] } } = {
  mode: {
    name: 'Review mode',
    options: [['fast', 'Fast: one quick pass'], ['standard', 'Standard'], ['deep', 'Deep: slow, most reliable']],
  },
  orientation: { name: 'Side at the bottom', options: [['auto', 'Same as chess.com'], ['w', 'White'], ['b', 'Black']] },
  theme: { name: 'Theme', options: [['auto', 'Same as the browser'], ['light', 'Light'], ['dark', 'Dark']] },
  board: { name: 'Board colours', options: [['slate', 'Slate'], ['sand', 'Sand'], ['dusk', 'Dusk']] },
  pieces: { name: 'Pieces', options: [['staunton', 'Staunton'], ['flat', 'Flat'], ['classic', 'Classic']] },
  workers: {
    name: 'Most engines at once',
    options: Array.from({ length: ENGINE_CONFIG.maxWorkers }, (_, i) => [i + 1, String(i + 1)]),
  },
};
const TOGGLES = {
  bestArrow: 'Show move arrows',
  labelOnBoard: 'Show the label on the board',
  engineLine: 'Always list the engine’s line',
} as const;
const SHORTCUTS: readonly (readonly [keys: string, does: string])[] = [
  ['← →', 'Previous and next move'],
  ['↑ ↓', 'Previous and next key moment'],
  ['Home End', 'Start and end of the game'],
  ['Space', 'Show or pause the better line'],
  ['F', 'Flip the board'],
  ['Esc', 'Back to the game'],
  ['Tab Enter', 'Reach the board, and move a piece'],
];

const keysOf = <T extends object>(record: T): (keyof T)[] => Object.keys(record) as (keyof T)[];

export function Settings() {
  return (
    <div class="settings">
      {keysOf(CHOICES).map((key) => (
        <Select key={key} id={key} />
      ))}
      {keysOf(TOGGLES).map((key) => (
        <label key={key}>
          {TOGGLES[key]}
          <input type="checkbox" role="switch" checked={settings.value[key]} onChange={(event) => saveSetting(key, event.currentTarget.checked)} />
        </label>
      ))}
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
        Open Game Review {chrome.runtime.getManifest().version}, free software under the GNU GPL 3. The engine is Stockfish.{' '}
        <a href="/THIRD_PARTY_LICENSES.md" target="_blank">
          Credits and licences
        </a>
      </p>
    </div>
  );
}

function Select<K extends Choice>({ id }: { id: K }) {
  const { name, options } = CHOICES[id];
  const pick = (text: string): void => {
    const option = options.find(([value]) => String(value) === text);
    if (option) saveSetting(id, option[0]);
  };
  return (
    <label>
      {name}
      <select value={String(settings.value[id])} onChange={(event) => pick(event.currentTarget.value)}>
        {options.map(([value, text]) => (
          <option key={String(value)} value={String(value)}>
            {text}
          </option>
        ))}
      </select>
    </label>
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
