// Chess moved into Games: this app only forwards old links there.
import { describe, expect, it } from 'vitest';
import type { WebeckeEnv } from '@webecke/sdk/worker';
import worker from '../worker/index';
import { newHome } from '../worker/forward';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const call = (url: string, user = 'anonymous') =>
  worker.fetch!(new Request(url) as Request<unknown, IncomingRequestCfProperties>, { WEBECKE_DEV_USER: user } as unknown as WebeckeEnv, ctx);

describe('Chess, moved to Games', () => {
  it('sends a game link to the same game in Games, and anything else to the lobby', () => {
    const id = '0b6f2a9e-4c1d-4e8b-9a77-2f4f1c3d5e6a';
    expect(newHome(new URL(`https://chess.webecke.dev/g/${id}`))).toBe(`https://games.webecke.dev/chess/g/${id}`);
    expect(newHome(new URL('https://chess.webecke.dev/'))).toBe('https://games.webecke.dev/chess');
    expect(newHome(new URL('https://chess.webecke.dev/g/not-an-id'))).toBe('https://games.webecke.dev/chess');
    expect(newHome(new URL('https://chess.webecke.dev/api/games'))).toBe('https://games.webecke.dev/chess');
  });

  it('forwards for everyone, signed in or not, with a permanent redirect', async () => {
    const signedIn = JSON.stringify({ id: 'dev:sam@example.com', name: 'Sam Example', email: 'sam@example.com', groups: ['family'] });
    for (const user of ['anonymous', signedIn]) {
      const res = await call('https://chess.webecke.dev/', user);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(newHome(new URL('https://chess.webecke.dev/')));
    }
  });
});
