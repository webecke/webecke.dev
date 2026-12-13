import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// The Durable Object helper (src/durable.ts) runs in workerd, like it does in production.
export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './test/durable/wrangler.jsonc' } })],
  test: {
    include: ['test/durable/**/*.test.ts'],
    // What the SDK refuses throws (an object that can't start, ctx.storage.setAlarm(), an
    // expired instance being reset), and workerd also reports those throws as uncaught.
    // The tests check each one reaches the caller.
    onUnhandledError(error) {
      const message = (error as { message?: string } | undefined)?.message ?? '';
      if (/expireAfter must be|must not define alarm\(\)|must be a SQLite-backed|ctx\.storage\.(setAlarm|deleteAlarm)\(\) isn't allowed|went unused and its storage was deleted/.test(message)) return false;
    },
  },
});
