/**
 * Everything one online game's Durable Object does, written against small interfaces
 * (saved data, open sockets, the database) so tests can run it with fakes. The Durable
 * Object (object.ts) plugs Cloudflare's versions in.
 *
 * After every change it saves the game, sends everyone connected the new state, and
 * writes the lobby's copy, everyone's seats and any finished rounds' records to the database. If that
 * write fails, the game keeps the records and tries again a minute later.
 */
import { EmoteLimit } from '../../shared/emotes';
import type { SeatPhase } from '../../shared/seats';
import type { ServerMessage, Status } from '../../shared/tack/online';
import { parseClientMessage } from '../../shared/tack/online';
import { seatStatements } from '../seats';
import { cancel, createGame, join, move, react, refreshSeat, rematch, resign, turnOf, view, type Change, type GameData, type Seat } from './game';
import type { Variant } from '../../shared/tack/rules';
import { turnNotices, type TurnNotices, type TurnTable } from '../turns';

/** A game's status as a seat's phase (shared/seats.ts). A finished round waits for a rematch, but isn't anyone's move. */
const SEAT_PHASE: Record<Status, SeatPhase> = { waiting: 'waiting', active: 'playing', finished: 'over', cancelled: 'cancelled' };

/** A connected page: who it is (null for someone not signed in) and how to reach it. */
export interface Socket {
  user: Seat | null;
  send(message: string): void;
}

export interface HostDeps {
  load(): GameData | null;
  save(data: GameData): void;
  /** Every open socket, the one that just closed excluded. The same socket is the same object each time. */
  sockets(): Socket[];
  db: D1Database;
  /** Run report() again at this time (the object's alarm). */
  retryAt(when: number): void;
  now(): Date;
  /** Sends the game's turn notifications (worker/turns.ts). Never throws. Left out: none are sent. */
  notify?(n: TurnNotices): Promise<void>;
}

export const RETRY_MS = 60_000;

export class TackHost {
  private readonly emotes = new EmoteLimit();

  constructor(private readonly deps: HostDeps) {}

  get data(): GameData | null {
    return this.deps.load();
  }

  /** Starts the game. False if this object already holds one. */
  async create(input: { id: string; variant: Variant; host: Seat; hostPlaysX: boolean; guest?: Seat }): Promise<boolean> {
    if (this.deps.load()) return false;
    const d = createGame({ ...input, now: this.deps.now() });
    this.deps.save(d);
    await this.report();
    // Started with someone invited: tell them.
    if (input.guest && this.deps.notify) {
      const notices = turnNotices({ game: 'tack', before: null, after: turnTable(d), mover: input.host.name, startedBy: input.host.id, online: new Set() });
      if (notices.length) await this.deps.notify({ game: 'tack', ref: d.id, notices });
    }
    return true;
  }

  /** A page connected: send it the game, or say there isn't one. */
  welcome(socket: Socket): void {
    let d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    const fresh = socket.user && refreshSeat(d, socket.user);
    if (fresh) this.deps.save((d = fresh));
    const watching = this.watching(d);
    send(socket, { t: 'state', game: view(d, socket.user?.id ?? null, watching) });
    // Everyone else's watcher count changed too.
    this.broadcast(d, socket);
  }

  /** A page went away: the others' watcher count changed. */
  left(): void {
    const d = this.deps.load();
    if (d) this.broadcast(d);
  }

  async message(socket: Socket, raw: string | ArrayBuffer): Promise<void> {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    const msg = parseClientMessage(typeof raw === 'string' ? raw : null);
    if (!msg) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    const now = this.deps.now();
    const who = socket.user;
    if (msg.t === 'emote') {
      const r = react(d, who, msg.emote);
      // Late, a watcher's, or too many too fast: dropped without a word.
      if (!r || !this.emotes.take(who!.id, now.getTime())) return;
      for (const s of this.deps.sockets()) if (s !== socket) send(s, { t: 'emote', from: r.from, emote: msg.emote });
      if (r.data === d) return;
      this.deps.save(r.data);
      return this.broadcast(r.data);
    }
    const change: Change =
      msg.t === 'join'
        ? join(d, who, now)
        : msg.t === 'move'
          ? move(d, who, msg.cell, msg.ply, now)
          : msg.t === 'resign'
            ? resign(d, who, now)
            : msg.t === 'rematch'
              ? rematch(d, who, now)
              : cancel(d, who, now);
    if ('error' in change) {
      send(socket, { t: 'error', message: change.error });
      // A stale board is the usual reason: send the latest along with it.
      send(socket, { t: 'state', game: view(d, who?.id ?? null, this.watching(d)) });
      return;
    }
    if (change.data === d) return;
    this.deps.save(change.data);
    this.broadcast(change.data);
    await this.report();
    if (!this.deps.notify) return;
    const online = new Set(this.deps.sockets().flatMap((s) => (s.user ? [s.user.id] : [])));
    const notices = turnNotices({ game: 'tack', before: turnTable(d), after: turnTable(change.data), mover: who?.name ?? null, online });
    if (notices.length) await this.deps.notify({ game: 'tack', ref: d.id, notices });
  }

  /**
   * Writes the lobby's copy of the game and any unreported records. Safe to run twice:
   * an older version never overwrites a newer one, and a record is written once.
   */
  async report(): Promise<void> {
    const d = this.deps.load();
    if (!d) return;
    const x = d.seats[d.xSeat];
    const o = d.seats[1 - d.xSeat];
    const db = this.deps.db;
    const statements = [
      db
        .prepare(
          `insert into tack_games (id, variant, status, host_id, x_id, x_name, x_picture, o_id, o_name, o_picture, turn, moves, round, version, created_at, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           on conflict (id) do update set status = excluded.status, x_id = excluded.x_id, x_name = excluded.x_name, x_picture = excluded.x_picture,
             o_id = excluded.o_id, o_name = excluded.o_name, o_picture = excluded.o_picture, turn = excluded.turn, moves = excluded.moves,
             round = excluded.round, version = excluded.version, updated_at = excluded.updated_at
           where excluded.version > tack_games.version`,
        )
        .bind(d.id, d.variant, d.status, d.seats[0].id, x?.id ?? null, x?.name ?? null, x?.picture ?? null, o?.id ?? null, o?.name ?? null, o?.picture ?? null,
          turnOf(d), d.moves.length, d.round, d.version, d.createdAt, d.updatedAt),
      // Who's in it and whose move it is, for "Your games" (worker/seats.ts).
      ...seatStatements(db, {
        game: 'tack',
        ref: d.id,
        phase: SEAT_PHASE[d.status],
        version: d.version,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        players: d.seats.length,
        seats: d.seats.map((s, i) => ({ userId: s.id, yourMove: d.status === 'active' && turnOf(d) === (i === d.xSeat ? 'X' : 'O') })),
      }),
      ...d.unreported.map((r) =>
        db
          .prepare(
            `insert or ignore into tack_records (game, user_id, kind, variant, level, opponent_id, outcome, mark, moves, finished_at)
             values (?, ?, 'online', ?, null, ?, ?, ?, ?, ?)`,
          )
          .bind(r.game, r.userId, r.variant, r.opponentId, r.outcome, r.mark, r.moves, r.finishedAt),
      ),
    ];
    try {
      await db.batch(statements);
    } catch (error) {
      console.error('Tack: saving to the database failed; trying again soon', error);
      this.deps.retryAt(this.deps.now().getTime() + RETRY_MS);
      return;
    }
    if (d.unreported.length === 0) return;
    // Other changes may have landed while this wrote: drop only what was written.
    const written = new Set(d.unreported.map((r) => `${r.game} ${r.userId}`));
    const latest = this.deps.load()!;
    this.deps.save({ ...latest, unreported: latest.unreported.filter((r) => !written.has(`${r.game} ${r.userId}`)) });
  }

  /** People connected who aren't playing. */
  private watching(d: GameData): number {
    return this.deps.sockets().filter((s) => !s.user || !d.seats.some((seat) => seat.id === s.user!.id)).length;
  }

  /** Sends everyone (but `skip`) the game as they see it. */
  private broadcast(d: GameData, skip?: Socket): void {
    const watching = this.watching(d);
    for (const s of this.deps.sockets()) if (s !== skip) send(s, { t: 'state', game: view(d, s.user?.id ?? null, watching) });
  }
}

/** A Tack game as its turn notifications see it (worker/turns.ts): a win is first place, a draw shares it. */
function turnTable(d: GameData): TurnTable {
  const turn = turnOf(d);
  const winner = d.status === 'finished' && d.ending && d.ending.winner !== 'draw' ? d.ending.winner : null;
  return {
    phase: SEAT_PHASE[d.status],
    seats: d.seats.map((s, i) => {
      const mark = i === d.xSeat ? 'X' : 'O';
      return {
        userId: s.id,
        name: s.name,
        toAct: turn === mark,
        place: d.status !== 'finished' ? null : winner === null ? 1 : winner === mark ? 1 : 2,
      };
    }),
    again: d.rematch.map((seat) => d.seats[seat]!.id),
  };
}

function send(socket: Socket, message: ServerMessage): void {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // The page went away mid-send; it gets the latest when it reconnects.
  }
}
