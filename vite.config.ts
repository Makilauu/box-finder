import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  build: {
    // Not the folder that is online: scripts/deploy.sh puts it there, once everything has been checked.
    outDir: 'dist',
    assetsDir: 'static',
    // A client may open an offer on an old phone.
    target: ['es2021', 'safari15.4', 'chrome100', 'edge100', 'firefox100'],
    // The app, and the page opened from a link: same code, another title and another preview.
    rolldownOptions: { input: ['index.html', 'shared.html'] },
    // Three.js and the PDF maker are loaded on demand, each in its own file.
    chunkSizeWarningLimit: 1200,
  },
  server: { port: 3000 },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // Recent versions of Node have a localStorage of their own, without a file to write in: it would hide the one of the tests.
    execArgv: process.allowedNodeEnvironmentFlags.has('--experimental-webstorage') ? ['--no-experimental-webstorage'] : [],
    restoreMocks: true,
  },
});
