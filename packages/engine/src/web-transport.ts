import type { EngineTransport } from './uci.ts';

/** Runs a bundled Stockfish script, which is already a complete worker entry, as a Web Worker. */
export function webTransport(scriptUrl: string): EngineTransport {
  const worker = new Worker(scriptUrl);
  return {
    send: (command) => worker.postMessage(command),
    listen: (onLine, onError) => {
      worker.onmessage = (event: MessageEvent) => {
        for (const line of String(event.data).split('\n')) onLine(line.trim());
      };
      worker.onerror = (event) => onError(new Error(event.message || 'Engine worker failed'));
    },
    terminate: () => worker.terminate(),
  };
}
