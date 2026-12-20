import { EngineKeeper, EnginePool, webTransport, withCache, workerCount } from '@aftermate/engine';
import { positionCache } from '../../../lib/saved.ts';
import { settings } from '../../../lib/settings.ts';
import { debug } from './store.ts';

const ENGINE_SCRIPT = 'engine/stockfish-19-lite-single.js';
const NPS_KEY = 'nps';

/** The engines of this panel. None is started before the first search, which comes only after a game is known to be over. */
export const keeper = new EngineKeeper(async () => {
  const started = performance.now();
  const workers = workerCount(navigator.hardwareConcurrency, settings.value.workers);
  const createTransport = (): ReturnType<typeof webTransport> => webTransport(chrome.runtime.getURL(ENGINE_SCRIPT));
  const pool = await EnginePool.start(workers, createTransport, { nps: (await readSpeed()) || undefined });
  Object.assign(debug, { workers, engineMs: Math.round(performance.now() - started) });
  return pool;
});

/** The same engines, behind everything they have found before. */
export const engine = withCache(keeper, positionCache);

/** Nodes per second of one engine on this machine, or 0 until it has been measured. */
export async function readSpeed(): Promise<number> {
  const { [NPS_KEY]: nps } = await chrome.storage.local.get<{ [NPS_KEY]?: number }>(NPS_KEY);
  return nps ?? 0;
}

export const saveSpeed = (nps: number): Promise<void> => chrome.storage.local.set({ [NPS_KEY]: nps });
