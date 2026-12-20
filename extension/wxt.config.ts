import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'wxt';
import { APP_NAME } from '../packages/core/src/name.ts';

const require = createRequire(import.meta.url);
const engineDir = join(dirname(require.resolve('stockfish')), 'bin');

const ENGINE_FILES = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];

export default defineConfig({
  manifestVersion: 3,
  imports: false,
  hooks: {
    // Everything ships in the package; nothing is downloaded at run time (NFR-S1).
    'build:publicAssets': (_wxt, files) => {
      for (const file of ENGINE_FILES) files.push({ absoluteSrc: join(engineDir, file), relativeDest: `engine/${file}` });
      files.push({ absoluteSrc: join(import.meta.dirname, '../THIRD_PARTY_LICENSES.md'), relativeDest: 'THIRD_PARTY_LICENSES.md' });
    },
  },
  manifest: {
    name: APP_NAME,
    // The store's summary. 132 characters at most.
    description: 'Free, full reviews of your finished chess.com games. Stockfish runs on your computer: no account, no limits, nothing uploaded.',
    minimum_chrome_version: '123',
    action: { default_title: 'Review this game' },
    permissions: ['sidePanel', 'storage'],
    host_permissions: ['https://www.chess.com/*', 'https://api.chess.com/*'],
    commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+R' } } },
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
  },
});
