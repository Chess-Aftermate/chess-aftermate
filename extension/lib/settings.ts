import { ENGINE_CONFIG, MODES, type Mode } from '@ogr/engine';
import { signal } from '@preact/signals';

/** Each setting's choices, the default first (FR-8). */
const CHOICES = {
  mode: ['standard', ...Object.keys(MODES).filter((mode) => mode !== 'standard')] as Mode[],
  orientation: ['auto', 'w', 'b'],
  theme: ['auto', 'light', 'dark'],
  board: ['slate', 'sand', 'dusk'],
  pieces: ['staunton', 'flat', 'classic'],
  workers: Array.from({ length: ENGINE_CONFIG.maxWorkers }, (_, i) => ENGINE_CONFIG.maxWorkers - i),
  bestArrow: [true, false],
  labelOnBoard: [true, false],
  engineLine: [false, true],
} as const;

export interface Settings {
  mode: Mode;
  orientation: 'auto' | 'w' | 'b';
  theme: 'auto' | 'light' | 'dark';
  board: 'slate' | 'sand' | 'dusk';
  pieces: 'staunton' | 'flat' | 'classic';
  workers: number;
  bestArrow: boolean;
  labelOnBoard: boolean;
  engineLine: boolean;
}

const KEYS = Object.keys(CHOICES) as (keyof Settings)[];
const DEFAULTS = Object.fromEntries(KEYS.map((key) => [key, CHOICES[key][0]])) as unknown as Settings;

/** Keeps stored values this version understands. */
function merge(stored: Record<string, unknown>, base: Settings): Settings {
  const known = KEYS.filter((key) => (CHOICES[key] as readonly unknown[]).includes(stored[key]));
  return { ...base, ...Object.fromEntries(known.map((key) => [key, stored[key]])) };
}

export const settings = signal<Settings>(DEFAULTS);

/** Also kept where `theme.js` can read it at once. */
function showTheme(): void {
  const { theme } = settings.value;
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('theme', theme);
}

export async function loadSettings(): Promise<void> {
  chrome.storage.sync.onChanged.addListener((changes) => {
    const changed = Object.fromEntries(Object.entries(changes).map(([key, { newValue }]) => [key, newValue]));
    settings.value = merge(changed, settings.value);
    showTheme();
  });
  settings.value = merge(await chrome.storage.sync.get(KEYS), DEFAULTS);
  showTheme();
}

export function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  settings.value = { ...settings.value, [key]: value };
  showTheme();
  void chrome.storage.sync.set({ [key]: value });
}
