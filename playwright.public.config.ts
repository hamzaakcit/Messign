import { defineConfig, devices } from '@playwright/test';

/**
 * Browser checks for the public site's first load and the sign-in gate, against the production build (the same build
 * Vercel serves), not the dev server. Storage behaviour (empty, malformed, unavailable) is set up by each test.
 *
 *   npm run e2e:public
 */
export default defineConfig({
  testDir: './e2e-public',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:3320',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Builds the client as Vercel does, then serves the output. A preview has no API: the calls it makes fail, which is
    // the same as an offline API for these checks.
    command: 'npm --prefix client run build && npm --prefix client run preview -- --host 127.0.0.1 --port 3320 --strictPort',
    url: 'http://127.0.0.1:3320',
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    env: { VITE_PRODUCT_SURFACE: 'workspace' },
  },
});
