/**
 * A table in a venue (worker/venue/): the table's rules (shared/table/table.ts) and its
 * rows in the database. The venue saves the table, sends everyone connected the table as
 * they may see it, runs the game's clock and retries failed writes.
 *
 * After every change it writes the table's rows (table_games, table_seats) and any
 * finished game's records (table_records).
 */
import { parseClientMessage, type ClientMessage } from '../../shared/table/online';
import { applyMessage, createTable, seatOf, timeout, view, type Person, type TableData } from '../../shared/table/table';
import { rulesFor, type TableGameId } from '../../shared/table/games';
import type { Ctx } from '../../shared/table/rules';
import { VenueHost, type HostDeps, type VenueRules } from '../venue/host';

export { RETRY_MS, type Socket } from '../venue/host';

export interface OpenTable {
  code: string;
  game: TableGameId;
  host: Person;
  reuseAfterMs: number;
}

const newer = (t: string) =>
  `where excluded.created_at > ${t}.created_at or (excluded.created_at = ${t}.created_at and excluded.version > ${t}.version)`;

export const TABLE_VENUE: VenueRules<TableData, ClientMessage, Ctx, OpenTable> = {
  label: 'Table',
  ctx: (now, rand) => ({ now: now.getTime(), rand }),
  reuseAfterMs: (input) => input.reuseAfterMs,
  create: (input, ctx) => createTable({ code: input.code, game: input.game, host: input.host, ctx }),
  parse: parseClientMessage,
  apply: applyMessage,
  timeout,
  deadline: (d) => (d.phase === 'playing' ? (rulesFor(d.game).deadline?.(d.state) ?? null) : null),
  view,
  playing: (d, userId) => seatOf(d, userId) !== null,
  rows(db, d) {
    const toAct = new Set(d.phase === 'playing' ? rulesFor(d.game).toAct(d.state) : []);
    return [
      db
        .prepare(
          `insert into table_games (code, game, host_id, phase, players, version, created_at, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?)
           on conflict (code) do update set game = excluded.game, host_id = excluded.host_id, phase = excluded.phase,
             players = excluded.players, version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at
           ${newer('table_games')}`,
        )
        .bind(d.code, d.game, d.host.id, d.phase, d.seats.length, d.version, d.createdAt, d.updatedAt),
      // Who sits at the table, for each person's "Continue" list: rewritten whole, only if this is newer.
      db
        .prepare(`delete from table_seats where code = ? and (created_at < ? or (created_at = ? and version < ?))`)
        .bind(d.code, d.createdAt, d.createdAt, d.version),
      ...d.seats.flatMap((s, i) =>
        s.kind === 'person'
          ? [
              db
                .prepare(
                  `insert into table_seats (code, user_id, game, phase, your_move, version, created_at, updated_at)
                   values (?, ?, ?, ?, ?, ?, ?, ?)
                   on conflict (code, user_id) do update set game = excluded.game, phase = excluded.phase, your_move = excluded.your_move,
                     version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at
                   ${newer('table_seats')}`,
                )
                .bind(d.code, s.person.id, d.game, d.phase, toAct.has(i) ? 1 : 0, d.version, d.createdAt, d.updatedAt),
            ]
          : [],
      ),
      ...d.unreported.map((r) =>
        db
          .prepare(`insert or ignore into table_records (game_key, user_id, game, place, seats, bots, finished_at) values (?, ?, ?, ?, ?, ?, ?)`)
          .bind(r.key, r.userId, r.game, r.place, r.seats, r.bots, r.finishedAt),
      ),
    ];
  },
  recordKey: (r) => `${r.key} ${r.userId}`,
};

export class TableHost extends VenueHost<TableData, ClientMessage, Ctx, OpenTable> {
  constructor(deps: HostDeps<TableData>) {
    super(TABLE_VENUE, deps);
  }
}
