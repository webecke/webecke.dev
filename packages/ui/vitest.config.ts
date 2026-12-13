import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Set JSX explicitly, as the other workspaces do.
  esbuild: { jsx: 'automatic' },
  test: { include: ['test/**/*.test.{ts,tsx}'] },
});
