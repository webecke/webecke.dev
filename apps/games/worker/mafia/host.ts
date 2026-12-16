/**
 * A Mafia game in a venue (worker/venue/): the game's rules (shared/mafia/game.ts) and its
 * rows in the database. The venue saves the game, sends everyone connected the game as
 * they may see it, runs the phase's clock (the night or the vote running out) and retries
 * failed writes.
 *
 * After every change it writes the code's row (mafia_games) and any finished game's
 * records (mafia_records).
 */
import { CODE_REUSE_MS, parseClientMessage, type ClientMessage } from '../../shared/mafia/online';
import { applyMessage, createGame, timeout, view, type Ctx, type GameData, type Seat } from '../../shared/mafia/game';
import { VenueHost, type HostDeps, type VenueRules } from '../venue/host';

export { RETRY_MS, type Socket } from '../venue/host';

export interface StartGame {
  code: string;
  host: Seat;
}

export const MAFIA_VENUE: VenueRules<GameData, ClientMessage, Ctx, StartGame> = {
  label: 'Mafia',
  ctx: (now, rand) => ({ now, rand }),
  reuseAfterMs: () => CODE_REUSE_MS,
  create: (input, ctx) => createGame({ ...input, ctx }),
  parse: parseClientMessage,
  apply: applyMessage,
  timeout,
  deadline: (d) => d.deadline,
  view,
  // A narrating host counts as playing.
  playing: (d, userId) => d.host.id === userId || d.players.some((p) => p.id === userId),
  rows: (db, d) => [
    db
      .prepare(
        `insert into mafia_games (code, host_id, phase, players, version, created_at, updated_at)
         values (?, ?, ?, ?, ?, ?, ?)
         on conflict (code) do update set host_id = excluded.host_id, phase = excluded.phase, players = excluded.players,
           version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at
         where excluded.created_at > mafia_games.created_at
            or (excluded.created_at = mafia_games.created_at and excluded.version > mafia_games.version)`,
      )
      .bind(d.code, d.host.id, d.phase, d.players.length, d.version, d.createdAt, d.updatedAt),
    ...d.unreported.map((r) =>
      db
        .prepare(
          `insert or ignore into mafia_records (game, user_id, role, team, won, survived, finished_at)
           values (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(r.game, r.userId, r.role, r.team, r.won ? 1 : 0, r.survived ? 1 : 0, r.finishedAt),
    ),
  ],
  recordKey: (r) => `${r.game} ${r.userId}`,
};

export class MafiaHost extends VenueHost<GameData, ClientMessage, Ctx, StartGame> {
  constructor(deps: HostDeps<GameData>) {
    super(MAFIA_VENUE, deps);
  }
}
