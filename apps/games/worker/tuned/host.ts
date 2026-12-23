/**
 * A Tuned In game in a venue (worker/venue/): the game's rules (shared/tuned/game.ts) and
 * its row in the database. The venue saves the game, sends everyone connected the game as
 * they may see it, runs the phase's clock (the mic or the tuning running out) and retries
 * a failed write. Needles move only on each person's own phone; only a locked needle
 * reaches the game, so every message is worth saving.
 *
 * After every change it writes the code's row (tuned_games). Nothing is recorded. The table
 * has no `write` phase (migrations/0031), so everyone writing their clues is down as `clue`.
 */
import { CODE_REUSE_MS, parseClientMessage, type ClientMessage } from '../../shared/tuned/online';
import { applyMessage, createGame, timeout, view, type Ctx, type GameData, type Seat } from '../../shared/tuned/game';
import { VenueHost, type HostDeps, type VenueRules } from '../venue/host';

export { RETRY_MS, type Socket } from '../venue/host';

export interface StartGame {
  code: string;
  host: Seat;
}

export const TUNED_VENUE: VenueRules<GameData, ClientMessage, Ctx, StartGame> = {
  label: 'Tuned In',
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
        `insert into tuned_games (code, host_id, phase, players, version, created_at, updated_at)
         values (?, ?, ?, ?, ?, ?, ?)
         on conflict (code) do update set host_id = excluded.host_id, phase = excluded.phase, players = excluded.players,
           version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at
         where excluded.created_at > tuned_games.created_at
            or (excluded.created_at = tuned_games.created_at and excluded.version > tuned_games.version)`,
      )
      .bind(d.code, d.host.id, d.phase === 'write' ? 'clue' : d.phase, d.players.length, d.version, d.createdAt, d.updatedAt),
  ],
  recordKey: () => '',
};

export class TunedHost extends VenueHost<GameData, ClientMessage, Ctx, StartGame> {
  constructor(deps: HostDeps<GameData>) {
    super(TUNED_VENUE, deps);
  }
}
