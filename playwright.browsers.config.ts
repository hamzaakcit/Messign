import { defineConfig, devices } from '@playwright/test';

/**
 * Pop-ups and the notification file in the browsers that visitors use (PX-14). The real SDK files on a small test shop
 * (e2e-browsers/shop.ts): no database, no server, no network. Needs `npx playwright install chromium firefox webkit`.
 * WebKit is Safari's engine, not Safari; docs/quality/device-list.md says what only a real device can show.
 */
export default defineConfig({
  testDir: './e2e-browsers',
  timeout: 60_000,
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results/browsers',
  use: { actionTimeout: 8_000, navigationTimeout: 15_000, screenshot: 'only-on-failure', trace: 'retain-on-failure', locale: 'tr-TR' },
  projects: [
    // The full Chromium: the small one that tests use by default has no notifications.
    { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chromium' } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'safari', use: { ...devices['Desktop Safari'] } },
    { name: 'android', use: { ...devices['Pixel 7'], channel: 'chromium' } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'iphone-small', use: { ...devices['iPhone SE'] } },
  ],
});
