import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import type { EngineTransport } from '../src/uci.ts';

const engineDir = join(dirname(createRequire(import.meta.url).resolve('stockfish')), 'bin');

/** Runs the same WASM engine under Node, for tests and the command-line benchmark. */
export function nodeTransport(script = 'stockfish-19-lite-single.js'): EngineTransport {
  const child = spawn(process.execPath, [join(engineDir, script)], { stdio: ['pipe', 'pipe', 'ignore'] });
  return {
    send: (command) => child.stdin.write(`${command}\n`),
    listen: (onLine, onError) => {
      createInterface({ input: child.stdout }).on('line', (line) => onLine(line.trim()));
      child.on('error', onError);
      child.stdin.on('error', onError);
      child.on('exit', () => onError(new Error('Engine exited')));
    },
    terminate: () => child.kill(),
  };
}
