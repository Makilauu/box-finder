import { defineConfig } from 'vitest/config';

// The table is what one runs it for: it is always printed.
export default defineConfig({ test: { include: ['bench/*.bench.ts'], testTimeout: 180_000, silent: false, disableConsoleIntercept: true } });
