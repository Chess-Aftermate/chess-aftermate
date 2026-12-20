import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const ROOT = join(import.meta.dirname, '..');
const ENGINE = join(dirname(createRequire(import.meta.url).resolve('stockfish')), 'bin');
const ENGINE_FILES = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];

/** The same engine and licences as in the extension (NFR-S1). */
const sharedFiles: Plugin = {
  name: 'shared-files',
  generateBundle() {
    const add = (fileName: string, path: string): void => void this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
    for (const file of ENGINE_FILES) add(`engine/${file}`, join(ENGINE, file));
    add('THIRD_PARTY_LICENSES.md', join(ROOT, 'THIRD_PARTY_LICENSES.md'));
  },
};

/** The page that a QR code opens (FR-6.10). It is the same for everyone: the review is in the part of the link that browsers keep. */
export default defineConfig({
  root: import.meta.dirname,
  // Works under any address, so also in a folder of GitHub Pages.
  base: './',
  // Pieces, icons and opening names come from the extension.
  publicDir: join(ROOT, 'extension/public'),
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { target: ['chrome123', 'safari17.5'], outDir: 'dist', emptyOutDir: true },
  plugins: [sharedFiles],
});
