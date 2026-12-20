import globals from 'globals';
import tseslint from 'typescript-eslint';

const BROWSER_ONLY = ['window', 'document', 'chrome', 'browser', 'fetch', 'self', 'navigator', 'localStorage', 'indexedDB'];

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/.output/**', '**/.wxt/**', 'web/dist/**', 'coverage/**', 'playwright-report/**', 'test-results/**', 'captures/**', 'skills/**'] },
  ...tseslint.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  { files: ['**/*.mjs'], languageOptions: { globals: globals.node } },
  {
    // PRD appendix rule 3: core stays free of browser APIs.
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', ...BROWSER_ONLY.map((name) => ({ name, message: 'core must not use browser APIs' }))],
    },
  },
);
