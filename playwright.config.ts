import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  // Engine timings are only meaningful when nothing else is running.
  workers: 1,
  timeout: 100_000,
  forbidOnly: !!process.env.CI,
});
