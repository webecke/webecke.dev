/**
 * Everything a venue's Durable Object does, whatever it holds (a table, a Mafia game…),
 * written against small interfaces (saved data, open sockets, the database, the alarm)
 * so tests can run it with fakes. The Durable Object plugs Cloudflare's versions in
 * (`Venue`, object.ts).
 *
 * The game brings its rules (`VenueRules`): how it starts, what a message does, its
 * clock, what each person may see, and its rows in the database. The venue does the rest.
 * After every change it saves the game, sends everyone connected the game as they may see
 * it, and writes the game's rows and any finished game's records. The one alarm runs the
 * game's clock and tries the database again a minute after a write fails.
 */
import type { Person } from '../../shared/venue';
import { EmoteLimit, type Emote, type EmoteMessage } from '../../shared/emotes';
import type { TurnNotices } from '../turns';

/** A connected page: who it is (null for someone not signed in) and how to reach it. */
export interface Socket {
  user: Person | null;
  send(message: string): void;
}

export interface HostDeps<D> {
  load(): D | null;
  save(data: D): void;
  /** Every open socket. The same socket is the same object each time. */
  sockets(): Socket[];
  db: D1Database;
  /** Run tick() at this time (the object's alarm), or never (null). */
  alarmAt(when: number | null): void;
  now(): Date;
  rand(): number;
  /** Sends a game's turn notifications (worker/turns.ts). Never throws. Left out: none are sent. */
  notify?(n: TurnNotices): Promise<void>;
}

/** What a venue keeps for itself in every game's saved data. */
export interface VenueData<R = unknown> {
  code: string;
  updatedAt: string;
  /** Finished games' records the database doesn't have yet. */
  unreported: R[];
  /** When to try the database again after a write failed, or null. */
  retryAt: number | null;
}

/** A change a message or the clock makes: the new game, or why not. */
export type VenueChange<D> = { data: D } | { error: string };

/** What a game held in a venue brings. `C` is what its rules take for the time and dice. */
export interface VenueRules<D extends VenueData, M, C, I> {
  /** Names the game in the log when the database fails. */
  label: string;
  ctx(now: Date, rand: () => number): C;
  /** How long a code's game must sit unused before the code can start a new one. */
  reuseAfterMs(input: I): number;
  create(input: I, ctx: C): D;
  /** A page's message, or null when it makes no sense. */
  parse(raw: string | null): M | null;
  apply(d: D, user: Person | null, msg: M, ctx: C): VenueChange<D>;
  /** The game's clock ran out: what changes, if anything. */
  timeout(d: D, ctx: C): VenueChange<D> | null;
  /** When the game's clock runs out, or null. */
  deadline(d: D): number | null;
  /** The game as this person (or a watcher, null) may see it. */
  view(d: D, userId: string | null, online: Set<string>, watching: number, now: number): unknown;
  /** Whether this person is playing (everyone else connected is watching). */
  playing(d: D, userId: string): boolean;
  /**
   * The game's rows: its own (written only if this version is newer) and the records in
   * `unreported` (each written once, however often this runs).
   */
  rows(db: D1Database, d: D): D1PreparedStatement[];
  /** Tells records apart, to drop only those written. */
  recordKey(r: D['unreported'][number]): string;
  /**
   * The turn notifications a change brings (worker/turns.ts), for games where people take
   * turns. `before` is null for a game just created (one started by invite); `mover` is who
   * sent the change (null: the clock, or the game's creation); `online` has the account ids
   * with the game open. Left out: none.
   */
  notices?(before: D | null, after: D, mover: Person | null, online: Set<string>): TurnNotices | null;
  /**
   * The emote this message is, and the seat it's from, for a game that has them
   * (shared/emotes.ts); null for any other message, or one this person can't send now.
   * `apply` keeps each person's last one.
   */
  emote?(d: D, user: Person | null, msg: M): { from: number; emote: Emote } | null;
  /** A signed-in person opened the game: the game as it should be now, or null for no change (`refreshSeat`). */
  welcomed?(d: D, person: Person): D | null;
}

export const RETRY_MS = 60_000;

/** What a venue sends a page, besides each game's own messages. */
type VenueMessage = { t: 'state'; game: unknown } | { t: 'error'; message: string } | { t: 'gone' } | EmoteMessage<number>;

export class VenueHost<D extends VenueData, M, C, I> {
  private readonly emotes = new EmoteLimit();

  constructor(
    private readonly rules: VenueRules<D, M, C, I>,
    protected readonly deps: HostDeps<D>,
  ) {}

  private ctx(): C {
    return this.rules.ctx(this.deps.now(), () => this.deps.rand());
  }

  /**
   * Starts a game under this code. False if the object holds a game that's still in use;
   * one nobody has touched for long enough gives way to the new one.
   */
  async create(input: I): Promise<boolean> {
    const old = this.deps.load();
    if (old && this.deps.now().getTime() - Date.parse(old.updatedAt) < this.rules.reuseAfterMs(input)) return false;
    const d = this.rules.create(input, this.ctx());
    this.deps.save(d);
    this.schedule(d);
    await this.report();
    await this.sendNotices(null, d, null);
    return true;
  }

  /** A page connected: send it the game, or say there isn't one. */
  welcome(socket: Socket): void {
    let d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    const fresh = socket.user && this.rules.welcomed?.(d, socket.user);
    if (fresh) this.deps.save((d = fresh));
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
    const msg = this.rules.parse(typeof raw === 'string' ? raw : null);
    if (msg === null) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    const emote = this.rules.emote?.(d, socket.user, msg);
    if (emote) {
      // Too many too fast: dropped without a word.
      if (!this.emotes.take(socket.user!.id, this.deps.now().getTime())) return;
      for (const s of this.deps.sockets()) if (s !== socket) send(s, { t: 'emote', ...emote });
      const kept = this.rules.apply(d, socket.user, msg, this.ctx());
      if ('error' in kept || kept.data === d) return;
      // Saved and shown, but the database doesn't hold emotes, and nobody is notified of one.
      this.deps.save(kept.data);
      return this.broadcast(kept.data);
    }
    const change = this.rules.apply(d, socket.user, msg, this.ctx());
    if ('error' in change) {
      send(socket, { t: 'error', message: change.error });
      this.sendTo(socket, d);
      return;
    }
    await this.apply(d, change.data, socket.user);
  }

  /** The alarm: the game's clock ran out, or the database needs another try. */
  async tick(): Promise<void> {
    const d = this.deps.load();
    if (!d) return;
    const change = this.rules.timeout(d, this.ctx());
    if (change && 'data' in change) await this.apply(d, change.data, null);
    else if (d.retryAt !== null && this.deps.now().getTime() >= d.retryAt) await this.report();
    else this.schedule(d);
  }

  private async apply(before: D, after: D, mover: Person | null): Promise<void> {
    if (after === before) return;
    this.deps.save(after);
    this.broadcast(after);
    this.schedule(after);
    await this.report();
    await this.sendNotices(before, after, mover);
  }

  private async sendNotices(before: D | null, after: D, mover: Person | null): Promise<void> {
    const notices = this.deps.notify && this.rules.notices?.(before, after, mover, this.online(this.deps.sockets()));
    if (notices?.notices.length) await this.deps.notify!(notices);
  }

  /** Sets the alarm for whichever comes first: the game's clock or the next database try. */
  private schedule(d: D): void {
    const times = [this.rules.deadline(d), d.retryAt].filter((t): t is number => t !== null);
    this.deps.alarmAt(times.length ? Math.min(...times) : null);
  }

  /**
   * Writes the game's rows and any unreported records. Safe to run twice: an older
   * version never overwrites a newer one, and a record is written once.
   */
  async report(): Promise<void> {
    const d = this.deps.load();
    if (!d) return;
    try {
      await this.deps.db.batch(this.rules.rows(this.deps.db, d));
    } catch (error) {
      console.error(`${this.rules.label}: saving to the database failed; trying again soon`, error);
      const latest = this.deps.load()!;
      const next = { ...latest, retryAt: this.deps.now().getTime() + RETRY_MS };
      this.deps.save(next);
      this.schedule(next);
      return;
    }
    const latest = this.deps.load()!;
    if (d.unreported.length === 0 && latest.retryAt === null) return;
    // Other changes may have landed while this wrote: drop only what was written.
    const written = new Set(d.unreported.map((r) => this.rules.recordKey(r)));
    const next = { ...latest, retryAt: null, unreported: latest.unreported.filter((r) => !written.has(this.rules.recordKey(r))) };
    this.deps.save(next);
    if (latest.retryAt !== null) this.schedule(next);
  }

  private online(sockets: Socket[]): Set<string> {
    return new Set(sockets.flatMap((s) => (s.user ? [s.user.id] : [])));
  }

  /** People connected who aren't playing. */
  private watching(d: D, sockets: Socket[]): number {
    return sockets.filter((s) => !s.user || !this.rules.playing(d, s.user.id)).length;
  }

  private sendTo(socket: Socket, d: D): void {
    const sockets = this.deps.sockets();
    send(socket, { t: 'state', game: this.rules.view(d, socket.user?.id ?? null, this.online(sockets), this.watching(d, sockets), this.deps.now().getTime()) });
  }

  /** Sends everyone the game as they may see it. */
  private broadcast(d: D): void {
    const sockets = this.deps.sockets();
    const online = this.online(sockets);
    const watching = this.watching(d, sockets);
    const now = this.deps.now().getTime();
    for (const s of sockets) send(s, { t: 'state', game: this.rules.view(d, s.user?.id ?? null, online, watching, now) });
  }
}

function send(socket: Socket, message: VenueMessage): void {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // The page went away mid-send; it gets the latest when it reconnects.
  }
}
