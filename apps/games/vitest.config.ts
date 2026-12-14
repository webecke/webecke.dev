import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Durable Objects import cloudflare:workers, which only workerd has; tests get a stand-in.
  resolve: { alias: { 'cloudflare:workers': fileURLToPath(new URL('./tests/cloudflare-workers.ts', import.meta.url)) } },
  test: { include: ['tests/**/*.test.ts'] },
});
