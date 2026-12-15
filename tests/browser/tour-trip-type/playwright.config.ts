import { defineConfig, devices } from '@playwright/test';

// Independent visual/browser smoke test: does NOT run the repository's
// authenticated E2E global setup or require any backend/database secrets.
export default defineConfig({
  testDir: '.',
  testMatch: '*.browser.spec.ts',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4186',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4186 --strictPort',
    url: 'http://127.0.0.1:4186/tests/browser/tour-trip-type/index.html',
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
  },
});
