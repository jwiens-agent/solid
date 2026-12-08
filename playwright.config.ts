import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env.CI;

// Always test the production build, never the dev server (PLAN §3.7).
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  workers: 2,
  retries: 0,
  forbidOnly: isCI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    // Headed: headless Firefox has no WebGL in our sandbox. Run via `npm run e2e:firefox`.
    {
      name: 'firefox',
      outputDir: 'test-results/firefox',
      use: { ...devices['Desktop Firefox'], headless: false },
    },
    { name: 'chromium', outputDir: 'test-results/chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'chrome',
      outputDir: 'test-results/chrome',
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
  ],
});
