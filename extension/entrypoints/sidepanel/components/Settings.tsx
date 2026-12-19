import { ENGINE_CONFIG } from '@ogr/engine';
import { useSignal } from '@preact/signals';
import { saveSetting, settings, type Settings as Values } from '../../../lib/settings.ts';
import { forgetSaved } from '../state/controller.ts';

type Choice = 'mode' | 'orientation' | 'board' | 'workers';
const CHOICES: { [K in Choice]: { name: string; options: [value: Values[K], text: string][] } } = {
  mode: {
    name: 'Review mode',
    options: [['fast', 'Fast: one quick pass'], ['standard', 'Standard'], ['deep', 'Deep: slow, most reliable']],
  },
  orientation: { name: 'Side at the bottom', options: [['auto', 'Same as chess.com'], ['w', 'White'], ['b', 'Black']] },
  board: { name: 'Board colours', options: [['slate', 'Slate'], ['sand', 'Sand'], ['dusk', 'Dusk']] },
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

const keysOf = <T extends object>(record: T): (keyof T)[] => Object.keys(record) as (keyof T)[];

export function Settings() {
  return (
    <details class="settings">
      <summary>Settings</summary>
      {keysOf(CHOICES).map((key) => (
        <Select key={key} id={key} />
      ))}
      {keysOf(TOGGLES).map((key) => (
        <label key={key}>
          {TOGGLES[key]}
          <input type="checkbox" checked={settings.value[key]} onChange={(event) => saveSetting(key, event.currentTarget.checked)} />
        </label>
      ))}
      <ClearButton />
    </details>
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
    <p>
      <button type="button" onClick={() => void clear()}>
        Clear saved reviews
      </button>{' '}
      <span role="status">{result.value}</span>
    </p>
  );
}
