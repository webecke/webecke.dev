/**
 * Chess moved into Games (games.webecke.dev). This Worker keeps old links and
 * home-screen shortcuts working: a game, /g/<id>, goes to https://games.webecke.dev/chess/g/<id>; everything else goes to the lobby, https://games.webecke.dev/chess.
 * A permanent redirect (301), so browsers remember it.
 */
import type { AppConfig } from '@webecke/sdk';
import { webeckeApp, type WebeckeEnv } from '@webecke/sdk/worker';
import appJson from '../app.json';
import { newHome } from './forward';

export default webeckeApp<WebeckeEnv>({
  // JSON imports widen "public" to string; webeckeApp checks the config when it starts.
  app: appJson as AppConfig,
  async fetch(request) {
    return new Response(null, { status: 301, headers: { location: newHome(new URL(request.url)), 'cache-control': 'public, max-age=86400' } });
  },
});
