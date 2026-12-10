import { defineConfig, devices } from '@playwright/test';

// Builds the site under a sub-path with the test harness pages, then serves it with `astro preview`.
// E2E_BASE_URL points the suite at an already-deployed site instead (used by the integration check).
const PORT = 4329;
const BASE = '/rms-test/';
const remote = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: 'tests/e2e',
  // Against a deployed site only the production checks apply; the harness pages are not deployed.
  testMatch: remote ? 'production.spec.ts' : '**/*.spec.ts',
  timeout: 60_000,
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: remote ?? `http://localhost:${PORT}${BASE}`,
    trace: 'retain-on-failure',
  },
  expect: {
    toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.002 },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true },
      testMatch: /audit\.spec\.ts$/,
    },
  ],
  webServer: remote
    ? undefined
    : {
        command: `npm run build && npx astro preview --port ${PORT}`,
        url: `http://localhost:${PORT}${BASE}`,
        env: { BASE_PATH: BASE, RMS_HARNESS: '1' },
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
