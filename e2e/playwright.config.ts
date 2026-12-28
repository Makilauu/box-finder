import { defineConfig, devices } from '@playwright/test';

/** The built app, as visitors get it: `npm run build` first. BASE_URL tests the one of a real web server instead. */
const { BASE_URL } = process.env;

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  // The 3D without a graphics card keeps a small computer busy.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL ?? 'http://localhost:5055',
    viewport: { width: 1366, height: 768 },
    locale: 'en-GB',
    trace: 'retain-on-failure',
    // 3D without a graphics card.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: BASE_URL ? undefined : {
    command: 'npm run preview',
    cwd: '..',
    url: 'http://localhost:5055',
    reuseExistingServer: !process.env.CI,
  },
});
