/**
 * Everything one table's Durable Object does, for any table game, written against small
 * interfaces (saved data, open sockets, the database, the alarm) so tests can run it with
 * fakes. The Durable Object (object.ts) plugs Cloudflare's versions in.
 *
 * After every change it saves the table, sends everyone connected the table as they may
 * see it, and writes the table's rows (table_games, table_seats) and any finished game's
 * records (table_records). The one alarm runs the game's clock and tries the database
 * again a minute after a write fails.
 */
import { parseClientMessage, type ServerMessage } from '../../shared/table/online';
import { applyMessage, createRoom, nextAlarm, seatOf, timeout, view, type Person, type RoomData } from '../../shared/table/room';
import { rulesFor, type TableGameId } from '../../shared/table/games';
import type { Ctx } from '../../shared/table/rules';

/** A connected page: who it is (null for someone not signed in) and how to reach it. */
export interface Socket {
  user: Person | null;
  send(message: string): void;
}

export interface HostDeps {
  load(): RoomData | null;
  save(data: RoomData): void;
  /** Every open socket. The same socket is the same object each time. */
  sockets(): Socket[];
  db: D1Database;
  /** Run tick() at this time (the object's alarm), or never (null). */
  alarmAt(when: number | null): void;
  now(): Date;
  rand(): number;
}

export const RETRY_MS = 60_000;

export class TableHost {
  constructor(private readonly deps: HostDeps) {}

  private ctx(): Ctx {
    return { now: this.deps.now().getTime(), rand: () => this.deps.rand() };
  }

  /**
   * Opens a table under this code. False if the object holds a table that's still in use;
   * one nobody has touched for a month gives way to the new one.
   */
  async create(input: { code: string; game: TableGameId; host: Person; reuseAfterMs: number }): Promise<boolean> {
    const old = this.deps.load();
    if (old && this.deps.now().getTime() - Date.parse(old.updatedAt) < input.reuseAfterMs) return false;
    const d = createRoom({ code: input.code, game: input.game, host: input.host, ctx: this.ctx() });
    this.deps.save(d);
    this.schedule(d);
    await this.report();
    return true;
  }

  welcome(socket: Socket): void {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    this.broadcast(d);
  }

  left(): void {
    const d = this.deps.load();
    if (d) this.broadcast(d);
  }

  async message(socket: Socket, raw: string | ArrayBuffer): Promise<void> {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    const msg = parseClientMessage(typeof raw === 'string' ? raw : null);
    if (!msg) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    const change = applyMessage(d, socket.user, msg, this.ctx());
    if ('error' in change) {
      send(socket, { t: 'error', message: change.error });
      this.sendTo(socket, d);
      return;
    }
    await this.apply(d, change.data);
  }

  /** The alarm: the game's clock ran out, or the database needs another try. */
  async tick(): Promise<void> {
    const d = this.deps.load();
    if (!d) return;
    const change = timeout(d, this.ctx());
    if (change && 'data' in change) await this.apply(d, change.data);
    else if (d.retryAt !== null && this.deps.now().getTime() >= d.retryAt) await this.report();
    else this.schedule(d);
  }

  private async apply(before: RoomData, after: RoomData): Promise<void> {
    if (after === before) return;
    this.deps.save(after);
    this.broadcast(after);
    this.schedule(after);
    await this.report();
  }

  private schedule(d: RoomData): void {
    this.deps.alarmAt(nextAlarm(d));
  }

  /**
   * Writes the table's rows and any unreported records. Safe to run twice: an older
   * version never overwrites a newer one, and a record is written once.
   */
  async report(): Promise<void> {
    const d = this.deps.load();
    if (!d) return;
    const db = this.deps.db;
    const rules = rulesFor(d.game);
    const toAct = new Set(d.phase === 'playing' ? rules.toAct(d.state) : []);
    const newer = `where excluded.created_at > %t.created_at or (excluded.created_at = %t.created_at and excluded.version > %t.version)`;
    const statements = [
      db
        .prepare(
          `insert into table_games (code, game, host_id, phase, players, version, created_at, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?)
           on conflict (code) do update set game = excluded.game, host_id = excluded.host_id, phase = excluded.phase,
             players = excluded.players, version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at
           ${newer.replaceAll('%t', 'table_games')}`,
        )
        .bind(d.code, d.game, d.host.id, d.phase, d.seats.length, d.version, d.createdAt, d.updatedAt),
      // Who sits at the table, for each person's "Continue" list: rewritten whole, only if this is newer.
      db
        .prepare(
          `delete from table_seats where code = ? and (created_at < ? or (created_at = ? and version < ?))`,
        )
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
                   ${newer.replaceAll('%t', 'table_seats')}`,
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
    try {
      await db.batch(statements);
    } catch (error) {
      console.error('Table: saving to the database failed; trying again soon', error);
      const latest = this.deps.load()!;
      const next = { ...latest, retryAt: this.deps.now().getTime() + RETRY_MS };
      this.deps.save(next);
      this.schedule(next);
      return;
    }
    const latest = this.deps.load()!;
    if (d.unreported.length === 0 && latest.retryAt === null) return;
    const written = new Set(d.unreported.map((r) => `${r.key} ${r.userId}`));
    const next = { ...latest, retryAt: null, unreported: latest.unreported.filter((r) => !written.has(`${r.key} ${r.userId}`)) };
    this.deps.save(next);
    if (latest.retryAt !== null) this.schedule(next);
  }

  private online(sockets: Socket[]): Set<string> {
    return new Set(sockets.flatMap((s) => (s.user ? [s.user.id] : [])));
  }

  private watching(d: RoomData, sockets: Socket[]): number {
    return sockets.filter((s) => seatOf(d, s.user?.id) === null).length;
  }

  private sendTo(socket: Socket, d: RoomData): void {
    const sockets = this.deps.sockets();
    send(socket, { t: 'state', game: view(d, socket.user?.id ?? null, this.online(sockets), this.watching(d, sockets), this.deps.now().getTime()) });
  }

  private broadcast(d: RoomData): void {
    const sockets = this.deps.sockets();
    const online = this.online(sockets);
    const watching = this.watching(d, sockets);
    const now = this.deps.now().getTime();
    for (const s of sockets) send(s, { t: 'state', game: view(d, s.user?.id ?? null, online, watching, now) });
  }
}

function send(socket: Socket, message: ServerMessage): void {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // The page went away mid-send; it gets the latest when it reconnects.
  }
}
