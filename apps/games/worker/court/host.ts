/**
 * A Kangaroo Court game in a venue (worker/venue/): the game's rules (shared/court/game.ts)
 * and its row in the database. The venue saves the game, sends everyone connected the
 * game as they may see it, runs the clock (writing, the jury, each verdict) and retries
 * failed writes.
 *
 * After every change it writes the code's row (court_games). It keeps no records.
 */
import { CODE_REUSE_MS, parseClientMessage, type ClientMessage } from '../../shared/court/online';
import { applyMessage, createGame, timeout, view, type Ctx, type GameData, type Seat } from '../../shared/court/game';
import { VenueHost, type HostDeps, type VenueRules } from '../venue/host';

export { RETRY_MS, type Socket } from '../venue/host';

export interface StartGame {
  code: string;
  host: Seat;
}

export const COURT_VENUE: VenueRules<GameData, ClientMessage, Ctx, StartGame> = {
  label: 'Kangaroo Court',
  ctx: (now, rand) => ({ now, rand }),
  reuseAfterMs: () => CODE_REUSE_MS,
  create: (input, ctx) => createGame({ ...input, ctx }),
  parse: parseClientMessage,
  apply: applyMessage,
  timeout,
  deadline: (d) => d.deadline,
  view,
  playing: (d, userId) => d.players.some((p) => p.id === userId),
  rows: (db, d) => [
    db
      .prepare(
        `insert into court_games (code, host_id, phase, players, version, created_at, updated_at)
         values (?, ?, ?, ?, ?, ?, ?)
         on conflict (code) do update set host_id = excluded.host_id, phase = excluded.phase, players = excluded.players,
           version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at
         where excluded.created_at > court_games.created_at
            or (excluded.created_at = court_games.created_at and excluded.version > court_games.version)`,
      )
      .bind(d.code, d.host.id, d.phase, d.players.length, d.version, d.createdAt, d.updatedAt),
  ],
  recordKey: () => '',
};

export class CourtHost extends VenueHost<GameData, ClientMessage, Ctx, StartGame> {
  constructor(deps: HostDeps<GameData>) {
    super(COURT_VENUE, deps);
  }
}
