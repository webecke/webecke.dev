import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { generateSigningKey } from '@webecke/sdk/token';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('migrations');
  const { privateJwk } = await generateSigningKey('test-key');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-123',
            GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
            GOOGLE_CLIENT_SECRET: 'test-client-secret',
            SIGNING_KEY: JSON.stringify(privateJwk),
            ADMIN_EMAILS: 'Admin@Example.com',
          },
        },
      }),
    ],
    test: { setupFiles: ['./test/setup.ts'] },
  };
});
