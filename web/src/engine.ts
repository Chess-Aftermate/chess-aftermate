import { EngineKeeper, EnginePool, webTransport, workerCount } from '@aftermate/engine';

const SCRIPT = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;
/** One for the position before a move and one for the position after it. More would only drain the battery. */
const MAX_WORKERS = 2;
/** For a browser that does not say how many threads it has. */
const USUAL_THREADS = 4;

let files: Promise<unknown> | null = null;
/** Fetches the engine into the browser's cache, so that a slow connection does not look like an engine that will not start. */
function fetchFiles(): Promise<unknown> {
  files ??= Promise.all(
    [SCRIPT, SCRIPT.replace(/js$/, 'wasm')].map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`The engine answered ${response.status}`);
      await response.arrayBuffer();
    }),
  ).catch((error: unknown) => {
    files = null;
    throw error;
  });
  return files;
}

export const warmUp = (): void => void fetchFiles().catch(() => {});

/** Nothing is downloaded or started before somebody tries a move (FR-6.7). */
export const engine = new EngineKeeper(async () => {
  await fetchFiles();
  return EnginePool.start(workerCount(navigator.hardwareConcurrency || USUAL_THREADS, MAX_WORKERS), () => webTransport(SCRIPT));
});
