/**
 * A Webecke Party room in a venue (worker/venue/), written against small interfaces (saved
 * data, open sockets, the database, the alarm) so tests can run it with fakes, like the
 * shared VenueHost. The room's rules are shared/party/room.ts; this does the rest: after
 * every change it saves the room, sends every page the room as it may see it, and writes
 * the code's row (party_rooms). The one alarm runs the game's clock, says when the host
 * has been away long enough for someone to take over, and tries the database again a
 * minute after a write fails.
 *
 * A page is a phone (its own id, and whoever is signed in) or a TV. A phone's seat is
 * found from those each time, so a page that joins needs no new socket.
 *
 * For a game that runs on the TV or a player's page (`runsOn` in shared/party/activity.ts),
 * this picks the page that runs it (its runner): the first TV open, or the host's page if
 * they're playing, else another player's. It keeps that page while it's open, and picks
 * another when it goes. Only the runner's `run` messages reach the game's rules.
 *
 * Stream messages (`s`) are passed on as the game's `stream` says and never saved; the
 * game's clock (`clock`) runs while a game is on and anyone is here. Both may change the
 * game quietly, in memory only: the room is kept in memory while the venue is awake, and
 * saved with the next change that isn't quiet.
 */
import { EmoteLimit, type Emote } from '../../shared/emotes';
import { ACTIVITIES, type ActivityId } from '../../shared/party/activities';
import { clockMs, runsOnNow, type Heard, type Outgoing, type StreamTo } from '../../shared/party/activity';
import { HOST_AWAY_MS, ROOM_FOR_MS, type ServerMessage } from '../../shared/party/online';
import {
  activityData,
  applyMessage,
  createRoom,
  deadline,
  gameCtx,
  isEnded,
  isPaused,
  fromRunner,
  parseMessage,
  presence,
  seatOf,
  timeout,
  view,
  type RoomChange,
  type RoomCtx,
  type RoomData,
  type Who,
} from '../../shared/party/room';
import type { Person } from '../../shared/venue';
import { RETRY_MS, type HostDeps } from '../venue/host';

export interface PartySocket {
  who: Who;
  send(message: string): void;
}

export interface OpenRoom {
  code: string;
  opener: Person;
  secret: string;
  /** A game to have picked already: opened from that game's own page. */
  game?: ActivityId | null;
}

export type PartyDeps = Omit<HostDeps<RoomData>, 'sockets'> & {
  sockets(): PartySocket[];
  /** Runs `fn` every `ms` until the returned function is called (while the venue is awake). */
  every(ms: number, fn: () => void): () => void;
};

export class PartyHost {
  /** The room as it is now, once read (undefined until then): quiet changes live only here. */
  private d: RoomData | null | undefined;
  /** The page running the game being played, for a game that runs on the TV or a page. */
  private runner: PartySocket | null = null;
  private stopClock: (() => void) | null = null;
  /** How often the running clock ticks, to start it again when the game changes its pace. */
  private clockEvery = 0;
  private readonly emotes = new EmoteLimit();

  constructor(private readonly deps: PartyDeps) {}

  private load(): RoomData | null {
    if (this.d === undefined) this.d = this.deps.load();
    return this.d;
  }

  private save(d: RoomData): void {
    this.d = d;
    this.deps.save(d);
  }

  /** Who's here: the seats with a page open, and the TVs. */
  private ctx(d: RoomData): RoomCtx {
    const sockets = this.deps.sockets();
    const online = new Set(sockets.flatMap((s) => seatOf(d, s.who)?.key ?? []));
    return { now: this.deps.now(), rand: () => this.deps.rand(), online, tvs: sockets.filter((s) => s.who.tv).length };
  }

  /** Opens a room under this code. False if the code's last room was used too recently. */
  async create(input: OpenRoom): Promise<boolean> {
    const old = this.load();
    if (old && !isEnded(old) && this.deps.now().getTime() - Date.parse(old.updatedAt) < ROOM_FOR_MS) return false;
    const d = createRoom(input, { now: this.deps.now(), rand: () => this.deps.rand() });
    this.runner = null;
    this.save(d);
    this.schedule(d);
    await this.report();
    return true;
  }

  welcome(socket: PartySocket): void {
    const d = this.load();
    if (!d || isEnded(d)) return send(socket, { t: 'gone' });
    this.settlePresence(d);
  }

  left(): void {
    const d = this.load();
    if (d && !isEnded(d)) this.settlePresence(d);
  }

  /** Pages came or went: note whether the host is here, and tell everyone who's online. */
  private settlePresence(d: RoomData): void {
    const moved = presence(d, this.ctx(d));
    if (moved) {
      this.save(moved);
      this.schedule(moved);
    }
    this.broadcast(moved ?? d);
  }

  async message(socket: PartySocket, raw: string | ArrayBuffer): Promise<void> {
    const d = this.load();
    if (!d || isEnded(d)) return send(socket, { t: 'gone' });
    const msg = parseMessage(typeof raw === 'string' ? raw : null);
    if (msg === null) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    if (msg.t === 's') return this.stream(d, socket, msg.m);
    if (msg.t === 'emote') return this.emote(d, socket, msg.emote);
    let change: RoomChange;
    if (msg.t === 'run') {
      this.pickRunner(d);
      if (socket !== this.runner) return; // An old runner's last words, or someone else's: dropped.
      change = fromRunner(d, socket.who, msg.m, this.ctx(d));
    } else change = applyMessage(d, socket.who, msg, this.ctx(d));
    if ('error' in change) {
      send(socket, { t: 'error', message: change.error });
      this.sendTo(socket, d);
      return;
    }
    if (change.data === d) return this.sendTo(socket, d);
    // The host's sound levels come many a second while a slider moves, and change nothing
    // the code's row keeps: saved and sent, without a database write each time.
    if (msg.t === 'audio') {
      this.save(change.data);
      return this.broadcast(change.data);
    }
    // A page that just took a seat is now online as it.
    const after = presence(change.data, this.ctx(change.data)) ?? change.data;
    await this.apply(after);
  }

  /** The alarm: the game's clock ran out, the host has been away long enough, or the database needs another try. */
  async tick(): Promise<void> {
    const d = this.load();
    if (!d) return;
    const change = timeout(d, this.ctx(d));
    if (change && 'data' in change && change.data !== d) return this.apply(change.data);
    if (d.retryAt !== null && this.deps.now().getTime() >= d.retryAt) await this.report();
    else {
      this.broadcast(d);
      this.schedule(d);
    }
  }

  private async apply(after: RoomData): Promise<void> {
    this.save(after);
    this.broadcast(after);
    this.schedule(after);
    await this.report();
  }

  // ---------- The runner, the stream and the clock ----------

  /**
   * Keeps the game's runner: the same page while it's open and the game is on, else the
   * first TV (a game on the TV) or the host's page, else another player's (a game on a page).
   */
  private pickRunner(d: RoomData): PartySocket | null {
    const now = d.now;
    const runsOn = now && now.winners === null ? runsOnNow(ACTIVITIES[now.id], now.data) : 'server';
    if (!now || runsOn === 'server') return (this.runner = null);
    const sockets = this.deps.sockets();
    const fits = (s: PartySocket) => (runsOn === 'tv' ? s.who.tv : now.players.includes(seatOf(d, s.who)?.key ?? ''));
    if (this.runner && sockets.includes(this.runner) && fits(this.runner)) return this.runner;
    const fit = sockets.filter(fits);
    return (this.runner = fit.find((s) => seatOf(d, s.who)?.key === d.host) ?? fit[0] ?? null);
  }

  /** A stream message: passed on as the game says, then heard by its rules. Never saved here. */
  private async stream(d: RoomData, socket: PartySocket, input: unknown): Promise<void> {
    const now = d.now;
    if (!now || now.winners !== null) return;
    const stream = ACTIVITIES[now.id].stream;
    if (!stream) return;
    const fromRunner = socket === this.pickRunner(d);
    const seat = seatOf(d, socket.who)?.key;
    // A runner's page may be a player's too: the runner's stream wins.
    const side = fromRunner && stream.runner ? stream.runner : seat && now.players.includes(seat) ? stream.player : undefined;
    // Paused, players' controls and moves go nowhere; the runner's page may still show what it has.
    if (!side || (side === stream.player && isPaused(now))) return;
    const m = side.parse(input);
    if (m === null) return;
    const from = side === stream.runner ? null : seat!;
    if (side.to) this.out(d, { to: side.to, m }, from, socket);
    if (side === stream.player && stream.hear) await this.heard(stream.hear(now.data, seat!, m, gameCtx(now, this.ctx(d))));
  }

  /** An emote (shared/emotes.ts): from anyone seated, once the game is over, to every other page. Never saved. */
  private emote(d: RoomData, socket: PartySocket, emote: Emote): void {
    const from = seatOf(d, socket.who)?.key;
    if (!from || !d.now || d.now.winners === null || !this.emotes.take(from, this.deps.now().getTime())) return;
    for (const s of this.deps.sockets()) if (s !== socket) send(s, { t: 'emote', from, emote });
  }

  /** What the rules made of a stream message or a tick: quiet changes stay in memory, others are saved and sent. */
  private async heard(h: Heard<unknown> | null): Promise<void> {
    if (!h) return;
    const d = this.load();
    if (!d) return;
    let after = d;
    if (h.data !== undefined && d.now && d.now.winners === null) {
      if (h.quiet) {
        after = { ...d, now: { ...d.now, data: h.data } };
        this.d = after;
      } else {
        const c = activityData(d, h.data, this.ctx(d));
        if ('data' in c && c.data !== d) {
          after = c.data;
          await this.apply(after);
        }
      }
    }
    for (const o of h.send ?? []) this.out(after, o, null, null);
  }

  /** Sends a stream message to its pages, never back to the one it came from. */
  private out(d: RoomData, o: Outgoing, from: string | null, sender: PartySocket | null): void {
    const text = JSON.stringify({ t: 's', from, m: o.m } satisfies ServerMessage);
    const runner = this.pickRunner(d);
    const players = new Set(d.now?.players ?? []);
    const to: StreamTo = o.to;
    for (const s of this.deps.sockets()) {
      if (s === sender) continue;
      const seat = seatOf(d, s.who)?.key;
      const gets =
        typeof to === 'object'
          ? seat === to.seat
          : to === 'everyone'
            ? true
            : to === 'runner'
              ? s === runner
              : to === 'tvs'
                ? s.who.tv
                : to === 'players'
                  ? !!seat && players.has(seat)
                  : !s.who.tv && !(seat && players.has(seat));
      if (gets) raw(s, text);
    }
  }

  /** The game's clock: on while a game with one is on and anyone is here, off otherwise. */
  private clock(d: RoomData): void {
    const now = d.now;
    const clock = now && now.winners === null ? ACTIVITIES[now.id].clock : undefined;
    const on = !!clock && this.deps.sockets().length > 0 && !isPaused(now!) && (clock.running?.(now!.data) ?? true);
    const every = on ? clockMs(clock, now!.data) : 0;
    // Off, or ticking at another pace than the game now wants: stop it (and start it again below).
    if (this.stopClock && every !== this.clockEvery) {
      this.stopClock();
      this.stopClock = null;
    }
    if (on && !this.stopClock) {
      this.clockEvery = every;
      this.stopClock = this.deps.every(every, () => void this.beat());
    }
  }

  /** One tick of the game's clock. */
  async beat(): Promise<void> {
    const d = this.load();
    const clock = d?.now && d.now.winners === null ? ACTIVITIES[d.now.id].clock : undefined;
    if (!d || !clock || this.deps.sockets().length === 0) {
      this.stopClock?.();
      this.stopClock = null;
      return;
    }
    if (isPaused(d.now!)) return this.clock(d);
    await this.heard(clock.tick(d.now!.data, gameCtx(d.now!, this.ctx(d))));
    const after = this.load();
    if (after) this.clock(after);
  }

  /** The alarm for whichever comes first: the game's clock, the host's time away, or the next database try. */
  private schedule(d: RoomData): void {
    const now = this.deps.now().getTime();
    const away = d.hostAwaySince === null ? null : d.hostAwaySince + HOST_AWAY_MS;
    const times = [deadline(d), away !== null && away > now ? away : null, d.retryAt].filter((t): t is number => t !== null);
    this.deps.alarmAt(times.length ? Math.min(...times) : null);
  }

  /** Writes the code's row. An older version never overwrites a newer one, so it's safe to run twice. */
  async report(): Promise<void> {
    const d = this.load();
    if (!d) return;
    const db = this.deps.db;
    const rows = [...d.unreported];
    try {
      await db.batch([
        ...rows.map((r) => db.prepare(r.sql).bind(...r.values)),
        db
          .prepare(
            `insert into party_rooms (code, opener_id, seats, activity, version, created_at, updated_at, ended_at)
             values (?, ?, ?, ?, ?, ?, ?, ?)
             on conflict (code) do update set opener_id = excluded.opener_id, seats = excluded.seats, activity = excluded.activity,
               version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at, ended_at = excluded.ended_at
             where excluded.created_at > party_rooms.created_at
                or (excluded.created_at = party_rooms.created_at and excluded.version > party_rooms.version)`,
          )
          .bind(d.code, d.opener, d.seats.length, d.now && d.now.winners === null ? d.now.id : null, d.version, d.createdAt, d.updatedAt, d.endedAt ?? null),
      ]);
    } catch (error) {
      console.error('Party: saving to the database failed; trying again soon', error);
      const latest = this.load()!;
      const next = { ...latest, retryAt: this.deps.now().getTime() + RETRY_MS };
      this.save(next);
      this.schedule(next);
      return;
    }
    const latest = this.load()!;
    // Other changes may have landed while this wrote: drop only what was written.
    const unreported = latest.unreported.filter((r) => !rows.includes(r));
    if (latest.retryAt !== null || unreported.length !== latest.unreported.length) {
      const next = { ...latest, retryAt: null, unreported };
      this.save(next);
      this.schedule(next);
    }
  }

  private sendTo(socket: PartySocket, d: RoomData): void {
    const ctx = this.ctx(d);
    const runner = this.pickRunner(d);
    send(socket, { t: 'state', game: view(d, socket.who, { ...ctx, watching: this.watching(d), runner: socket === runner, runnerHere: runnerHere(d, runner) }) });
  }

  private watching(d: RoomData): number {
    return this.deps.sockets().filter((s) => !s.who.tv && !seatOf(d, s.who)).length;
  }

  /** Sends every page the room as it may see it, and keeps the game's runner and clock in step. */
  private broadcast(d: RoomData): void {
    // The host ended the party: every page is told it's over, and closes.
    if (isEnded(d)) {
      for (const s of this.deps.sockets()) send(s, { t: 'gone' });
      this.runner = null;
      return this.clock(d);
    }
    const runner = this.pickRunner(d);
    const ctx = { ...this.ctx(d), watching: this.watching(d), runnerHere: runnerHere(d, runner) };
    for (const s of this.deps.sockets()) send(s, { t: 'state', game: view(d, s.who, { ...ctx, runner: s === runner }) });
    this.clock(d);
  }
}

const runnerHere = (d: RoomData, runner: PartySocket | null) => !d.now || runsOnNow(ACTIVITIES[d.now.id], d.now.data) === 'server' || runner !== null;

function send(socket: PartySocket, message: ServerMessage): void {
  raw(socket, JSON.stringify(message));
}

function raw(socket: PartySocket, text: string): void {
  try {
    socket.send(text);
  } catch {
    // The page went away mid-send; it gets the latest when it reconnects.
  }
}
