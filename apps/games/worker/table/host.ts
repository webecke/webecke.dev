/**
 * A table in a venue (worker/venue/): the table's rules (shared/table/table.ts) and its
 * rows in the database. The venue saves the table, sends everyone connected the table as
 * they may see it, runs the game's clock and retries failed writes.
 *
 * After every change it writes the table's rows (table_games, and seats for every player) and any
 * finished game's records (table_records).
 */
import { parseClientMessage, type ClientMessage } from '../../shared/table/online';
import { applyMessage, createTable, refreshSeat, seatOf, timeout, view, type Person, type TableData } from '../../shared/table/table';
import { rulesFor, type TableGameId } from '../../shared/table/games';
import type { Ctx } from '../../shared/table/rules';
import { seatStatements } from '../seats';
import { turnNotices, type TurnTable } from '../turns';
import { VenueHost, type HostDeps, type VenueRules } from '../venue/host';

export { RETRY_MS, type Socket } from '../venue/host';

export interface OpenTable {
  code: string;
  game: TableGameId;
  host: Person;
  reuseAfterMs: number;
  /** People to start the game with at once, the first of them moving first (worker/invite.ts). */
  invite?: Person[];
  /** The game's settings, already checked; its usual ones if left out. */
  options?: unknown;
}

const newer = (t: string) =>
  `where excluded.created_at > ${t}.created_at or (excluded.created_at = ${t}.created_at and excluded.version > ${t}.version)`;

export const TABLE_VENUE: VenueRules<TableData, ClientMessage, Ctx, OpenTable> = {
  label: 'Table',
  ctx: (now, rand) => ({ now: now.getTime(), rand }),
  reuseAfterMs: (input) => input.reuseAfterMs,
  create: (input, ctx) => createTable({ code: input.code, game: input.game, host: input.host, invite: input.invite, options: input.options, ctx }),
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
      // Who sits at the table and whose move it is, for "Your games" (worker/seats.ts).
      ...seatStatements(db, {
        game: d.game,
        ref: d.code,
        phase: d.phase === 'lobby' ? 'waiting' : d.phase,
        version: d.version,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        players: d.seats.length,
        seats: d.seats.flatMap((s, i) => (s.kind === 'person' ? [{ userId: s.person.id, yourMove: toAct.has(i) }] : [])),
      }),
      ...d.unreported.map((r) =>
        db
          .prepare(`insert or ignore into table_records (game_key, user_id, game, place, seats, bots, finished_at) values (?, ?, ?, ?, ?, ?, ?)`)
          .bind(r.key, r.userId, r.game, r.place, r.seats, r.bots, r.finishedAt),
      ),
    ];
  },
  recordKey: (r) => `${r.key} ${r.userId}`,
  notices(before, after, mover, online) {
    const rules = rulesFor(after.game);
    const same = before !== null && before.game === after.game;
    const notices = turnNotices({
      game: after.game,
      before: same ? turnTable(before) : null,
      after: turnTable(after),
      // A table just opened by invite: the host started it.
      ...(before === null ? { mover: after.host.name, startedBy: after.host.id } : { mover: mover?.name ?? null }),
      online,
      wants: rules.notifyTurn && ((seat) => rules.notifyTurn!(after.state, seat, same && before.phase === 'playing' ? before.state : null)),
    });
    return { game: after.game, ref: after.code, notices };
  },
  emote(d, user, msg) {
    const from = seatOf(d, user?.id);
    return msg.t === 'emote' && d.phase === 'over' && from !== null ? { from, emote: msg.emote } : null;
  },
  welcomed: refreshSeat,
};

/** A table as its turn notifications see it (worker/turns.ts). */
function turnTable(d: TableData): TurnTable {
  const toAct = new Set(d.phase === 'playing' ? rulesFor(d.game).toAct(d.state) : []);
  return {
    phase: d.phase === 'lobby' ? 'waiting' : d.phase,
    seats: d.seats.map((s, i) => ({
      userId: s.kind === 'person' ? s.person.id : null,
      name: s.kind === 'person' ? s.person.name : s.name,
      toAct: toAct.has(i),
      place: d.places?.[i] ?? null,
    })),
    again: d.again,
  };
}

export class TableHost extends VenueHost<TableData, ClientMessage, Ctx, OpenTable> {
  constructor(deps: HostDeps<TableData>) {
    super(TABLE_VENUE, deps);
  }
}
