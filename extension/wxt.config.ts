import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'wxt';

const engineDir = join(dirname(createRequire(import.meta.url).resolve('stockfish')), 'bin');
const ENGINE_FILES = ['stockfish-19-lite-single', 'stockfish-19-lite'].flatMap((name) => [`${name}.js`, `${name}.wasm`]);

/**
 * Build modes:
 *   production      the PRD's target manifest
 *   capture         the same, plus the Phase 0 "Capture" button
 *   capture-no-coep the same as capture, without cross-origin isolation
 */
export default defineConfig({
  manifestVersion: 3,
  imports: false,
  hooks: {
    // The engine ships in the package; nothing is downloaded at run time (NFR-S1).
    'build:publicAssets': (_wxt, files) => {
      for (const file of ENGINE_FILES) files.push({ absoluteSrc: join(engineDir, file), relativeDest: `engine/${file}` });
    },
  },
  vite: ({ mode }) => ({ define: { __CAPTURE__: JSON.stringify(mode.startsWith('capture')) } }),
  manifest: ({ mode }) => ({
    name: 'Open Game Review',
    description: 'Free chess game review with Stockfish, running in your browser.',
    minimum_chrome_version: '116',
    action: { default_title: 'Review this game' },
    permissions: ['sidePanel', 'storage'],
    host_permissions: ['https://www.chess.com/*', 'https://api.chess.com/*'],
    commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+R' } } },
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
    ...(mode === 'capture-no-coep'
      ? {}
      : {
          cross_origin_embedder_policy: { value: 'require-corp' },
          cross_origin_opener_policy: { value: 'same-origin' },
        }),
  }),
});
