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
 */
import { HOST_AWAY_MS, ROOM_FOR_MS, type ServerMessage, type WhoPlays } from '../../shared/party/online';
import { applyMessage, createRoom, deadline, parseMessage, presence, seatOf, timeout, view, type RoomCtx, type RoomData, type Who } from '../../shared/party/room';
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
  whoPlays: WhoPlays;
}

export class PartyHost {
  constructor(private readonly deps: Omit<HostDeps<RoomData>, 'sockets'> & { sockets(): PartySocket[] }) {}

  /** Who's here: the seats with a page open, and the TVs. */
  private ctx(d: RoomData): RoomCtx {
    const sockets = this.deps.sockets();
    const online = new Set(sockets.flatMap((s) => seatOf(d, s.who)?.key ?? []));
    return { now: this.deps.now(), rand: () => this.deps.rand(), online, tvs: sockets.filter((s) => s.who.tv).length };
  }

  /** Opens a room under this code. False if the code's last room was used too recently. */
  async create(input: OpenRoom): Promise<boolean> {
    const old = this.deps.load();
    if (old && this.deps.now().getTime() - Date.parse(old.updatedAt) < ROOM_FOR_MS) return false;
    const d = createRoom(input, { now: this.deps.now(), rand: () => this.deps.rand() });
    this.deps.save(d);
    this.schedule(d);
    await this.report();
    return true;
  }

  welcome(socket: PartySocket): void {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    this.settlePresence(d);
  }

  left(): void {
    const d = this.deps.load();
    if (d) this.settlePresence(d);
  }

  /** Pages came or went: note whether the host is here, and tell everyone who's online. */
  private settlePresence(d: RoomData): void {
    const moved = presence(d, this.ctx(d));
    if (moved) {
      this.deps.save(moved);
      this.schedule(moved);
    }
    this.broadcast(moved ?? d);
  }

  async message(socket: PartySocket, raw: string | ArrayBuffer): Promise<void> {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    const msg = parseMessage(typeof raw === 'string' ? raw : null);
    if (msg === null) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    const change = applyMessage(d, socket.who, msg, this.ctx(d));
    if ('error' in change) {
      send(socket, { t: 'error', message: change.error });
      this.sendTo(socket, d);
      return;
    }
    if (change.data === d) return this.sendTo(socket, d);
    // A page that just took a seat is now online as it.
    const after = presence(change.data, this.ctx(change.data)) ?? change.data;
    await this.apply(after);
  }

  /** The alarm: the game's clock ran out, the host has been away long enough, or the database needs another try. */
  async tick(): Promise<void> {
    const d = this.deps.load();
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
    this.deps.save(after);
    this.broadcast(after);
    this.schedule(after);
    await this.report();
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
    const d = this.deps.load();
    if (!d) return;
    const db = this.deps.db;
    try {
      await db.batch([
        db
          .prepare(
            `insert into party_rooms (code, opener_id, seats, activity, version, created_at, updated_at)
             values (?, ?, ?, ?, ?, ?, ?)
             on conflict (code) do update set opener_id = excluded.opener_id, seats = excluded.seats, activity = excluded.activity,
               version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at
             where excluded.created_at > party_rooms.created_at
                or (excluded.created_at = party_rooms.created_at and excluded.version > party_rooms.version)`,
          )
          .bind(d.code, d.opener, d.seats.length, d.now && d.now.winners === null ? d.now.id : null, d.version, d.createdAt, d.updatedAt),
      ]);
    } catch (error) {
      console.error('Party: saving to the database failed; trying again soon', error);
      const latest = this.deps.load()!;
      const next = { ...latest, retryAt: this.deps.now().getTime() + RETRY_MS };
      this.deps.save(next);
      this.schedule(next);
      return;
    }
    const latest = this.deps.load()!;
    if (latest.retryAt !== null) {
      const next = { ...latest, retryAt: null };
      this.deps.save(next);
      this.schedule(next);
    }
  }

  private sendTo(socket: PartySocket, d: RoomData): void {
    const ctx = this.ctx(d);
    send(socket, { t: 'state', game: view(d, socket.who, { ...ctx, watching: this.watching(d) }) });
  }

  private watching(d: RoomData): number {
    return this.deps.sockets().filter((s) => !s.who.tv && !seatOf(d, s.who)).length;
  }

  /** Sends every page the room as it may see it. */
  private broadcast(d: RoomData): void {
    const ctx = { ...this.ctx(d), watching: this.watching(d) };
    for (const s of this.deps.sockets()) send(s, { t: 'state', game: view(d, s.who, ctx) });
  }
}

function send(socket: PartySocket, message: ServerMessage): void {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // The page went away mid-send; it gets the latest when it reconnects.
  }
}
