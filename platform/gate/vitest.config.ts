import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        // Tests inject a fake account service and apps; these just satisfy the config.
        serviceBindings: {
          ACCOUNT: () => new Response('not used in tests', { status: 500 }),
          ACCOUNT_WEB: () => new Response('not used in tests', { status: 500 }),
        },
      },
    }),
  ],
});
