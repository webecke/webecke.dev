import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        // Tests pass a fake Account in env; this only satisfies the config.
        serviceBindings: { ACCOUNT: () => new Response('not used in tests', { status: 500 }) },
        bindings: { ACCOUNT_ORIGIN: 'https://account.webecke.dev' },
      },
    }),
  ],
});
