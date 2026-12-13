// Tack moved into Games: this app only forwards old links there.
import { describe, expect, it } from 'vitest';
import type { WebeckeEnv } from '@webecke/sdk/worker';
import worker from '../worker/index';
import { newHome } from '../worker/forward';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const call = (url: string, user = 'anonymous') =>
  worker.fetch!(new Request(url) as Request<unknown, IncomingRequestCfProperties>, { WEBECKE_DEV_USER: user } as unknown as WebeckeEnv, ctx);

describe('Tack, moved to Games', () => {
  it('sends every page to Tack in Games', () => {
    expect(newHome(new URL('https://tack.webecke.dev/'))).toBe('https://games.webecke.dev/tack');
    expect(newHome(new URL('https://tack.webecke.dev/anything?x=1'))).toBe('https://games.webecke.dev/tack');
  });

  it('forwards for everyone, signed in or not, with a permanent redirect', async () => {
    const signedIn = JSON.stringify({ id: 'dev:sam@example.com', name: 'Sam Example', email: 'sam@example.com', groups: ['family'] });
    for (const user of ['anonymous', signedIn]) {
      const res = await call('https://tack.webecke.dev/', user);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(newHome(new URL('https://tack.webecke.dev/')));
    }
  });
});
