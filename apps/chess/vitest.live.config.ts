import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// The game's Durable Object (worker/live.ts) in workerd, behind the real Worker, with the
// real migrations on a local D1.
export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './tests/live/wrangler.jsonc' },
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations('./migrations'),
          WEBECKE_DEV_USER: JSON.stringify({ id: 'sam', name: 'Sam Example', email: 'sam@example.com', groups: [] }),
        },
      },
    }),
  ],
  test: {
    include: ['tests/live/**/*.test.ts'],
    setupFiles: ['./tests/live/setup.ts'],
  },
}));
