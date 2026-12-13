import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The API on Node's SQLite (tests/*.test.ts). The game's Durable Object runs in workerd:
// vitest.live.config.ts.
export default defineConfig({
  resolve: { alias: { 'cloudflare:workers': fileURLToPath(new URL('./tests/cloudflare-workers-stub.mjs', import.meta.url)) } },
  test: { include: ['tests/*.test.ts'] },
});
