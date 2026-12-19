import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: 'elastic-v3.pw.ts',
  workers: 1,
  fullyParallel: false,
  timeout: 50_000,
  outputDir: '../../../../evidence/playwright-elastic',
  use: { baseURL: 'http://127.0.0.1:4186', trace: 'retain-on-failure' },
  projects: [
    { name: 'local-desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 930 } } },
    { name: 'local-mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4186 --strictPort',
    url: 'http://127.0.0.1:4186',
    timeout: 120_000,
    reuseExistingServer: false,
    env: { VITE_API_DVI_BASE_URL: 'http://127.0.0.1:4185' },
  },
});
