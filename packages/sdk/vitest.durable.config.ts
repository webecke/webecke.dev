import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// The Durable Object helper (src/durable.ts) runs in workerd, like it does in production.
export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './test/durable/wrangler.jsonc' } })],
  test: {
    include: ['test/durable/**/*.test.ts'],
    // The objects the SDK refuses throw when they start; workerd also reports that
    // throw as uncaught. The tests check each refusal reaches the caller.
    onUnhandledError(error) {
      const message = (error as { message?: string } | undefined)?.message ?? '';
      if (/expireAfter must be|must not define alarm\(\)|must be a SQLite-backed/.test(message)) return false;
    },
  },
});
