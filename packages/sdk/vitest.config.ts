import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Set here, not left to whichever tsconfig.json Vite finds: there's none in this
  // package, so it would walk up the directory tree (and in CI, find nothing).
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['test/**/*.test.{ts,tsx}'],
    // Durable Objects need workerd: vitest.durable.config.ts runs those.
    exclude: ['test/durable/**', 'node_modules/**'],
  },
});
