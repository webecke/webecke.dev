import type { NotifyBinding } from '@webecke/sdk/notify';
import type { WebeckeEnv } from '@webecke/sdk/worker';
import type { PenPalsLive } from './penpals/object';
import type { TackGame } from './tack/object';
import type { GameVenue } from './venue/object';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-games: Waddles', Birdle's and the arcade games' leaderboards, Chess's games, Tack's lobby and records, Mafia's and Undertow's codes and records, and play counts (`plays`). */
  DB: D1Database;
  /** Tack's online games: one Durable Object per game (worker/tack/object.ts). */
  TACK_GAMES: DurableObjectNamespace<TackGame>;
  /** Every game joined by a code (tables, Mafia, Undertow, Webecke Party rooms): one Durable Object per code (worker/venue/object.ts). */
  VENUES: DurableObjectNamespace<GameVenue>;
  /** Pen Pals' live strokes between two open pages: one Durable Object per book (worker/penpals/object.ts). */
  PENPALS_LIVE: DurableObjectNamespace<PenPalsLive>;
  /** The built page (dist/). */
  ASSETS: Fetcher;
  /** Notifications ("notify": true in app.json; the deploy adds it): turn notifications (worker/turns.ts). Left out locally, where they're logged. */
  WEBECKE_NOTIFY?: NotifyBinding;
}
