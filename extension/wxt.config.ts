import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'wxt';

const require = createRequire(import.meta.url);
const engineDir = join(dirname(require.resolve('stockfish')), 'bin');
const boardDir = join(import.meta.dirname, 'node_modules/cm-chessboard/assets');

const ENGINE_FILES = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];
// The library's default set, staunty, is CC BY-NC-SA and must not ship.
const BOARD_FILES = ['pieces/standard.svg', 'extensions/arrows/arrows.svg', 'extensions/markers/markers.svg'];

export default defineConfig({
  manifestVersion: 3,
  imports: false,
  hooks: {
    // Everything ships in the package; nothing is downloaded at run time (NFR-S1).
    'build:publicAssets': (_wxt, files) => {
      for (const file of ENGINE_FILES) files.push({ absoluteSrc: join(engineDir, file), relativeDest: `engine/${file}` });
      files.push({ absoluteSrc: join(import.meta.dirname, '../THIRD_PARTY_LICENSES.md'), relativeDest: 'THIRD_PARTY_LICENSES.md' });
      for (const file of BOARD_FILES) files.push({ absoluteSrc: join(boardDir, file), relativeDest: `board/${file}` });
    },
  },
  manifest: {
    name: 'Open Game Review',
    description: 'Free chess game review with Stockfish, running in your browser.',
    minimum_chrome_version: '116',
    action: { default_title: 'Review this game' },
    permissions: ['sidePanel', 'storage'],
    host_permissions: ['https://www.chess.com/*', 'https://api.chess.com/*'],
    commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+R' } } },
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
  },
});
