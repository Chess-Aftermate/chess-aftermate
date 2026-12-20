import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'extension/test/**/*.test.ts', 'tools/**/*.test.ts'],
    testTimeout: 20_000,
    coverage: { include: ['packages/core/src/**'], thresholds: { lines: 90 } },
  },
});
