import { defineConfig } from 'vitest/config';

// The sending logic and the crypto run in Node (WebCrypto is the same API); the Worker
// entrypoint is a thin wrapper around them.
export default defineConfig({ test: { include: ['test/**/*.test.ts'] } });
