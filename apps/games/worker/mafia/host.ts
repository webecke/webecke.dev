/**
 * Everything one Mafia game's Durable Object does, written against small interfaces
 * (saved data, open sockets, the database, the alarm) so tests can run it with fakes.
 * The Durable Object (object.ts) plugs Cloudflare's versions in.
 *
 * After every change it saves the game, sends everyone connected the game as they may
 * see it, and writes the code's row and any finished game's records to the database. The
 * one alarm does two jobs: the phase's clock (the night or the vote running out) and
 * trying the database again a minute after a write fails.
 */
import { CODE_REUSE_MS, parseClientMessage, type ServerMessage } from '../../shared/mafia/online';
import {
  act,
  advance,
  again,
  cancel,
  chat,
  createRoom,
  join,
  kick,
  leave,
  ready,
  remove,
  reveal,
  setSettings,
  shoot,
  start,
  timeout,
  view,
  vote,
  type Change,
  type Ctx,
  type RoomData,
  type Seat,
} from './room';

/** A connected page: who it is (null for someone not signed in) and how to reach it. */
export interface Socket {
  user: Seat | null;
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

export class MafiaHost {
  constructor(private readonly deps: HostDeps) {}

  private ctx(): Ctx {
    return { now: this.deps.now(), rand: () => this.deps.rand() };
  }

  /**
   * Starts a game under this code. False if the object holds a game that's still in use;
   * one nobody has touched in a couple of days gives way to the new one.
   */
  async create(input: { code: string; host: Seat }): Promise<boolean> {
    const old = this.deps.load();
    if (old && this.deps.now().getTime() - Date.parse(old.updatedAt) < CODE_REUSE_MS) return false;
    const d = createRoom({ ...input, ctx: this.ctx() });
    this.deps.save(d);
    this.schedule(d);
    await this.report();
    return true;
  }

  /** A page connected: send it the game, or say there isn't one. */
  welcome(socket: Socket): void {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    this.broadcast(d);
  }

  /** A page went away: the others' "online" dots changed. */
  left(): void {
    const d = this.deps.load();
    if (d) this.broadcast(d);
  }

  async message(socket: Socket, raw: string | ArrayBuffer): Promise<void> {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    const msg = parseClientMessage(typeof raw === 'string' ? raw : null);
    if (!msg) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    const ctx = this.ctx();
    const who = socket.user;
    let change: Change;
    switch (msg.t) {
      case 'join':
        change = join(d, who, ctx);
        break;
      case 'leave':
        change = leave(d, who, ctx);
        break;
      case 'kick':
        change = kick(d, who, msg.key, ctx);
        break;
      case 'settings':
        change = setSettings(d, who, msg.settings, ctx);
        break;
      case 'start':
        change = start(d, who, ctx);
        break;
      case 'ready':
        change = ready(d, who, ctx);
        break;
      case 'act':
        change = act(d, who, msg.target, ctx);
        break;
      case 'chat':
        change = chat(d, who, msg.text, ctx);
        break;
      case 'vote':
        change = vote(d, who, msg.target, ctx);
        break;
      case 'reveal':
        change = reveal(d, who, ctx);
        break;
      case 'shoot':
        change = shoot(d, who, msg.target, ctx);
        break;
      case 'advance':
        change = advance(d, who, ctx);
        break;
      case 'remove':
        change = remove(d, who, msg.key, ctx);
        break;
      case 'again':
        change = again(d, who, ctx);
        break;
      case 'cancel':
        change = cancel(d, who, ctx);
        break;
    }
    if ('error' in change) {
      send(socket, { t: 'error', message: change.error });
      this.sendTo(socket, d);
      return;
    }
    await this.apply(d, change.data);
  }

  /** The alarm: a phase's clock ran out, or the database needs another try. */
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

  /** Sets the alarm for whichever comes first: the phase's clock or the next database try. */
  private schedule(d: RoomData): void {
    const times = [d.deadline, d.retryAt].filter((t): t is number => t !== null);
    this.deps.alarmAt(times.length ? Math.min(...times) : null);
  }

  /**
   * Writes the code's row and any unreported records. Safe to run twice: an older version
   * never overwrites a newer one, and a record is written once.
   */
  async report(): Promise<void> {
    const d = this.deps.load();
    if (!d) return;
    const db = this.deps.db;
    const statements = [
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
    ];
    try {
      await db.batch(statements);
    } catch (error) {
      console.error('Mafia: saving to the database failed; trying again soon', error);
      const latest = this.deps.load()!;
      const next = { ...latest, retryAt: this.deps.now().getTime() + RETRY_MS };
      this.deps.save(next);
      this.schedule(next);
      return;
    }
    const latest = this.deps.load()!;
    if (d.unreported.length === 0 && latest.retryAt === null) return;
    // Other changes may have landed while this wrote: drop only what was written.
    const written = new Set(d.unreported.map((r) => `${r.game} ${r.userId}`));
    const next = { ...latest, retryAt: null, unreported: latest.unreported.filter((r) => !written.has(`${r.game} ${r.userId}`)) };
    this.deps.save(next);
    if (latest.retryAt !== null) this.schedule(next);
  }

  private sendTo(socket: Socket, d: RoomData): void {
    const sockets = this.deps.sockets();
    const online = new Set(sockets.flatMap((s) => (s.user ? [s.user.id] : [])));
    send(socket, { t: 'state', game: view(d, socket.user?.id ?? null, online, this.watching(d, sockets), this.deps.now().getTime()) });
  }

  /** People connected who aren't playing (a narrating host counts as playing). */
  private watching(d: RoomData, sockets: Socket[]): number {
    const seated = new Set([d.host.id, ...d.players.map((p) => p.id)]);
    return sockets.filter((s) => !s.user || !seated.has(s.user.id)).length;
  }

  /** Sends everyone the game as they may see it. */
  private broadcast(d: RoomData): void {
    const sockets = this.deps.sockets();
    const online = new Set(sockets.flatMap((s) => (s.user ? [s.user.id] : [])));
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
