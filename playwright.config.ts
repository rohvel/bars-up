import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
export const BASE = `http://localhost:${PORT}/bars-up/`;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE,
    trace: 'retain-on-failure',
    permissions: [],
  },
  webServer: {
    command: 'npm run preview',
    url: BASE,
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        launchOptions: {
          args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
        },
      },
    },
    {
      name: 'mobile-chrome',
      testMatch: /smoke\.spec\.ts/,
      use: { ...devices['Pixel 7'], channel: 'chrome', launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } },
    },
    { name: 'firefox', testMatch: /smoke\.spec\.ts/, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testMatch: /smoke\.spec\.ts/, use: { ...devices['iPhone 13'] } },
  ],
});
