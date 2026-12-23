/**
 * Everything one Undertow game's Durable Object does, written against small interfaces
 * (saved data, open sockets, the database, a repeating timer, the alarm) so tests can run
 * it with fakes. The Durable Object (object.ts) plugs Cloudflare's versions in.
 *
 * Unlike Mafia's, the game stays in memory while the object is awake: people walk about
 * ten times a second, and that isn't saved. Everything else is saved as it happens.
 * While a game is on, a clock runs ten times a second (TICK_MS): it moves the game along
 * (the reveal, the meeting's stages, a cracked hull) and sends each page where the
 * people it can see are. It stops when the game ends or everyone has gone, so a quiet
 * game can sleep.
 *
 * The code's row (undertow_games) is written when the phase or the number of players
 * changes, and each finished game's records (undertow_records) once. If that fails, the
 * alarm tries again a minute later.
 */
import { CODE_REUSE_MS, parseClientMessage, type GameView, type ServerMessage } from '../../shared/undertow/online';
import { apply, createGame, positions, tick, tvView, view, type Ctx, type GameData, type Seat } from '../../shared/undertow/game';

/**
 * A connected page: who it is (null for someone not signed in) and how to reach it. A TV
 * (`tv`) is never anyone: it watches, and gets only what the whole room may see.
 */
export interface Socket {
  user: Seat | null;
  tv?: boolean;
  send(message: string): void;
}

export interface HostDeps {
  load(): GameData | null;
  save(data: GameData): void;
  /** Every open socket. The same socket is the same object each time. */
  sockets(): Socket[];
  db: D1Database;
  /** Run alarm() at this time, or never (null). */
  alarmAt(when: number | null): void;
  now(): number;
  rand(): number;
  /** Runs `fn` every `ms` until the returned function is called. */
  every(ms: number, fn: () => void): () => void;
}

export const RETRY_MS = 60_000;
export const TICK_MS = 100;

export class UndertowHost {
  /** The game, once loaded (undefined until then). */
  private d: GameData | null | undefined;
  private stopClock: (() => void) | null = null;
  /** What each page was last sent of where people are, so a still game sends nothing. */
  private lastPos = new WeakMap<Socket, string>();
  /** The code's row as last written: phase and players. */
  private reported = '';

  constructor(private readonly deps: HostDeps) {}

  private game(): GameData | null {
    if (this.d === undefined) this.d = this.deps.load();
    return this.d;
  }

  private ctx(): Ctx {
    return { now: this.deps.now(), rand: () => this.deps.rand() };
  }

  /** Starts a game under this code. False if the object holds a game that's still in use. */
  async create(input: { code: string; host: Seat }): Promise<boolean> {
    const old = this.game();
    if (old && this.deps.now() - Date.parse(old.updatedAt) < CODE_REUSE_MS) return false;
    this.stop();
    this.d = createGame({ ...input, ctx: this.ctx() });
    this.deps.save(this.d);
    await this.report();
    return true;
  }

  /** A page connected: send it the game, or say there isn't one. */
  welcome(socket: Socket): void {
    const d = this.game();
    if (!d) return send(socket, { t: 'gone' });
    this.broadcast(d);
    this.clock(d);
  }

  /** A page went away: the others' "online" dots changed. */
  left(): void {
    const d = this.game();
    if (d) this.broadcast(d);
  }

  async message(socket: Socket, raw: string | ArrayBuffer): Promise<void> {
    const d = this.game();
    if (!d) return send(socket, { t: 'gone' });
    const msg = parseClientMessage(typeof raw === 'string' ? raw : null);
    if (!msg) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    const out = apply(d, socket.user?.id ?? null, msg, this.ctx(), socket.user ?? undefined);
    if ('error' in out) {
      send(socket, { t: 'error', message: out.error });
      this.sendTo(socket, d);
      return;
    }
    if (out.all) await this.commit(d);
    else if (out.me) this.sendTo(socket, d);
    this.clock(d);
  }

  /** The clock, ten times a second while a game is on. */
  async tick(): Promise<void> {
    const d = this.game();
    const sockets = this.deps.sockets();
    if (!d || sockets.length === 0 || !running(d)) return this.stop();
    const out = tick(d, this.ctx());
    if (!('error' in out) && out.all) await this.commit(d);
    if (d.phase === 'play' || d.phase === 'reveal') {
      const now = this.deps.now();
      for (const s of sockets) {
        // A TV never learns where anyone is: the room would see the Mimics at work.
        if (s.tv) continue;
        const p = JSON.stringify({ t: 'pos', p: positions(d, s.user?.id ?? null, now) } satisfies ServerMessage);
        if (this.lastPos.get(s) === p) continue;
        this.lastPos.set(s, p);
        raw(s, p);
      }
    }
    if (!running(d)) this.stop();
  }

  /** The alarm: the database needs another try. */
  async alarm(): Promise<void> {
    const d = this.game();
    if (d && d.retryAt !== null && this.deps.now() >= d.retryAt) await this.report();
  }

  private clock(d: GameData) {
    if (running(d) && !this.stopClock) this.stopClock = this.deps.every(TICK_MS, () => void this.tick());
  }

  private stop() {
    this.stopClock?.();
    this.stopClock = null;
  }

  private async commit(d: GameData): Promise<void> {
    this.deps.save(d);
    this.broadcast(d);
    if (d.unreported.length || this.reported !== `${d.phase}:${d.players.length}`) await this.report();
  }

  /**
   * Writes the code's row and any unreported records. Safe to run twice: an older version
   * never overwrites a newer one, and a record is written once.
   */
  async report(): Promise<void> {
    const d = this.game();
    if (!d) return;
    const db = this.deps.db;
    const rows = [...d.unreported];
    const statements = [
      db
        .prepare(
          `insert into undertow_games (code, host_id, phase, players, version, created_at, updated_at)
           values (?, ?, ?, ?, ?, ?, ?)
           on conflict (code) do update set host_id = excluded.host_id, phase = excluded.phase, players = excluded.players,
             version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at
           where excluded.created_at > undertow_games.created_at
              or (excluded.created_at = undertow_games.created_at and excluded.version > undertow_games.version)`,
        )
        .bind(d.code, d.host.id, d.phase, d.players.length, d.version, d.createdAt, d.updatedAt),
      ...rows.map((r) =>
        db
          .prepare(
            `insert or ignore into undertow_records (game, user_id, role, won, survived, finished_at)
             values (?, ?, ?, ?, ?, ?)`,
          )
          .bind(r.game, r.userId, r.role, r.won ? 1 : 0, r.survived ? 1 : 0, r.finishedAt),
      ),
    ];
    const wrote = `${d.phase}:${d.players.length}`;
    try {
      await db.batch(statements);
    } catch (error) {
      console.error('Undertow: saving to the database failed; trying again soon', error);
      d.retryAt = this.deps.now() + RETRY_MS;
      this.deps.save(d);
      this.deps.alarmAt(d.retryAt);
      return;
    }
    this.reported = wrote;
    // Other changes may have landed while this wrote: drop only what was written.
    const written = new Set(rows.map((r) => `${r.game} ${r.userId}`));
    const hadRetry = d.retryAt !== null;
    d.unreported = d.unreported.filter((r) => !written.has(`${r.game} ${r.userId}`));
    d.retryAt = null;
    if (rows.length || hadRetry) this.deps.save(d);
    if (hadRetry) this.deps.alarmAt(null);
  }

  private online(sockets: Socket[]) {
    return new Set(sockets.flatMap((s) => (s.user ? [s.user.id] : [])));
  }

  /** People connected who aren't playing. */
  private watching(d: GameData, sockets: Socket[]): number {
    const seated = new Set(d.players.filter((p) => !p.left).map((p) => p.id));
    return sockets.filter((s) => !s.user || !seated.has(s.user.id)).length;
  }

  private sendTo(socket: Socket, d: GameData): void {
    const sockets = this.deps.sockets();
    send(socket, { t: 'state', game: viewFor(socket, d, this.deps.now(), this.online(sockets), this.watching(d, sockets)) });
  }

  /** Sends everyone the game as they may see it. */
  private broadcast(d: GameData): void {
    const sockets = this.deps.sockets();
    const online = this.online(sockets);
    const watching = this.watching(d, sockets);
    const now = this.deps.now();
    for (const s of sockets) send(s, { t: 'state', game: viewFor(s, d, now, online, watching) });
  }
}

function viewFor(s: Socket, d: GameData, now: number, online: Set<string>, watching: number): GameView {
  return s.tv ? tvView(d, now, online, watching) : view(d, s.user?.id ?? null, now, online, watching);
}

const running = (d: GameData) => d.phase === 'reveal' || d.phase === 'play' || d.phase === 'meeting';

function send(socket: Socket, message: ServerMessage): void {
  raw(socket, JSON.stringify(message));
}

function raw(socket: Socket, message: string): void {
  try {
    socket.send(message);
  } catch {
    // The page went away mid-send; it gets the latest when it reconnects.
  }
}
