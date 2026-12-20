import { EXPLORE, type Searcher } from '@aftermate/engine';
import { effect } from '@preact/signals';
import { branch, debug, mayBePlaying, ply, searchFailed, track, tried } from './store.ts';

/** Searches positions in growing steps, so that an answer is there at once and then gets better. */
async function deepen(engine: Searcher, fens: readonly string[], signal: AbortSignal): Promise<void> {
  for (const nodes of EXPLORE.steps) {
    const missing = fens.filter((fen) => (tried.peek().get(fen)?.request.nodes ?? 0) < nodes);
    await engine.run(
      missing.map((fen) => ({ fen, nodes, multipv: EXPLORE.multipv })),
      { signal, urgent: true, onResult: (_index, result) => (tried.value = new Map(tried.peek()).set(result.request.fen, result)) },
    );
  }
}

/** Keeps the engine on the moves tried by hand: the one on show, judged by the positions before and after it. */
export function watchTries(engine: Searcher): void {
  effect(() => {
    const away = branch.value;
    if (away?.kind !== 'own' || mayBePlaying.value) return;
    const wanted = [ply.value, ply.value - 1]
      .filter((at) => at > away.start)
      .map((at) => track.value[at])
      .filter((position) => position && !position.terminalScore);
    const stop = new AbortController();
    searchFailed.value = false;
    deepen(engine, wanted.map((position) => position!.fen), stop.signal).catch((error: unknown) => {
      if (stop.signal.aborted) return;
      debug.explore = String(error);
      searchFailed.value = true;
    });
    return () => stop.abort();
  });
}
