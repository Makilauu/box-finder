import { defineConfig, devices } from '@playwright/test';

// E2E runs against a locally-served production build (the fixed code).
export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5055',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    // Software WebGL so three.js renders in headless Chromium.
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx serve -s build_verify -l 5055',
    cwd: '..',
    url: 'http://localhost:5055',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
