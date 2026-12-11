/// <reference types="@cloudflare/vitest-plugin/types" />
import type { Env as AccountEnv } from '../src/env';

declare global {
  namespace Cloudflare {
    interface Env extends AccountEnv {
      TEST_MIGRATIONS: { name: string; queries: string[] }[];
    }
  }
}
export {};
