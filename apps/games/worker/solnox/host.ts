/**
 * Everything one Sol & Nox room's venue does, written against small interfaces (saved data
 * and open sockets) so tests can run it with fakes. The Durable Object
 * (worker/venue/object.ts) plugs Cloudflare's versions in.
 *
 * The person who opened the room is its host: only their pages pick the level, start it
 * and go back to the lobby. Every page has its own made-up id and may sit in one seat,
 * keeping it across reconnects; sitting beside someone makes you their partner.
 *
 * During a level, each page sends where its own character is. The venue passes that
 * straight to everyone else and keeps the latest in memory (never saved), presses plates
 * from it, and checks levers, gems and flags against it. It's the only one that changes
 * the world, and it saves the world and sends it to everyone whenever it does.
 */
import { LEVELS } from '../../shared/solnox/levels';
import { DEAD, GAME_FOR_MS, NEW_LOBBY, SLOTS, cantStart, parseClientMessage, roleOf, slotOf, teamOf, teamsReady, type Lobby, type Pos, type RoomView, type ServerMessage } from '../../shared/solnox/online';
import { BODY_H, BODY_W } from '../../shared/solnox/physics';
import { checkDone, newWorld, pressPlates, pullLever, reachFlag, takeGem, type WorldState } from '../../shared/solnox/world';
import type { Rect } from '../../shared/solnox/level';

export interface Person {
  id: string;
  name: string;
  picture: string | null;
}

export interface Socket {
  /** The page's own id. */
  page: string;
  person: Person | null;
  /** Signed in as whoever opened the room. */
  host: boolean;
  send(message: string): void;
}

export interface Seat {
  page: string;
  name: string;
  picture: string | null;
  host: boolean;
}

export interface SolnoxData {
  code: string;
  hostId: string;
  createdAt: number;
  seats: (Seat | null)[];
  lobby: Lobby;
  /** The level being played, or null in the lobby. */
  world: WorldState | null;
}

export interface HostDeps {
  load(): SolnoxData | null;
  save(data: SolnoxData): void;
  /** Every open socket. The same socket is the same object each time. */
  sockets(): Socket[];
  now(): number;
}

const send = (s: Socket, m: ServerMessage) => s.send(JSON.stringify(m));
const rectOf = (p: Pos): Rect => ({ x: p[0], y: p[1], w: BODY_W, h: BODY_H });

export class SolnoxHost {
  /** Where each slot's character last was, while the venue is awake. */
  readonly #pos = new Map<number, Pos>();

  constructor(private readonly deps: HostDeps) {}

  /** Opens a room under this code. False if it's still in use (opened less than a day ago). */
  create(input: { code: string; hostId: string }): boolean {
    const old = this.deps.load();
    if (old && this.deps.now() - old.createdAt < GAME_FOR_MS) return false;
    this.#pos.clear();
    this.deps.save({ code: input.code, hostId: input.hostId, createdAt: this.deps.now(), seats: Array.from({ length: SLOTS }, () => null), lobby: NEW_LOBBY, world: null });
    return true;
  }

  isHost(person: Person | null): boolean {
    const d = this.deps.load();
    return !!d && !!person && person.id === d.hostId;
  }

  exists(): boolean {
    return this.deps.load() !== null;
  }

  welcome(socket: Socket): void {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    this.broadcast(d);
    if (d.world && d.lobby.phase !== 'lobby') send(socket, { t: 'world', round: d.lobby.round, w: d.world, now: this.deps.now() });
  }

  left(): void {
    const d = this.deps.load();
    if (!d) return;
    // A player whose page closed stops standing on plates.
    const online = new Set(this.deps.sockets().map((s) => s.page));
    let gone = false;
    d.seats.forEach((seat, slot) => {
      if (seat && !online.has(seat.page) && this.#pos.delete(slot)) gone = true;
    });
    if (gone && d.world && d.lobby.phase === 'play' && pressPlates(LEVELS[d.lobby.level - 1]!, d.world, this.#standing(d), this.#t(d))) this.#world(d);
    this.broadcast(d);
  }

  message(socket: Socket, raw: string | ArrayBuffer): void {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    const m = parseClientMessage(typeof raw === 'string' ? raw : null);
    if (!m) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    const mine = d.seats.findIndex((s) => s?.page === socket.page);
    const playing = d.lobby.phase === 'play' && d.world !== null && mine >= 0 && d.lobby.teams.includes(teamOf(mine)) && d.world.done[teamOf(mine)] === null;

    switch (m.t) {
      case 'pos': {
        if (!playing) return;
        this.#pos.set(mine, m.s);
        const text = JSON.stringify({ t: 'p', i: mine, s: m.s, now: this.deps.now() } satisfies ServerMessage);
        for (const s of this.deps.sockets()) if (s.page !== socket.page) s.send(text);
        const level = LEVELS[d.lobby.level - 1]!;
        const t = this.#t(d);
        let changed = pressPlates(level, d.world!, this.#standing(d), t);
        const team = teamOf(mine);
        const sol = this.#pos.get(slotOf(team, 0));
        const nox = this.#pos.get(slotOf(team, 1));
        if (sol && nox && !(sol[4] & DEAD) && !(nox[4] & DEAD) && checkDone(level, d.world!, team, rectOf(sol), rectOf(nox), t)) {
          changed = true;
          this.#pos.delete(slotOf(team, 0));
          this.#pos.delete(slotOf(team, 1));
          pressPlates(level, d.world!, this.#standing(d), t);
          if (d.lobby.teams.every((x) => d.world!.done[x] !== null)) {
            d.lobby = { ...d.lobby, phase: 'results' };
            this.#world(d);
            return this.broadcast(d);
          }
        }
        if (changed) this.#world(d);
        return;
      }
      case 'lever':
      case 'gem':
      case 'flag':
      case 'died': {
        if (!playing) return;
        const level = LEVELS[d.lobby.level - 1]!;
        const p = this.#pos.get(mine);
        const team = teamOf(mine);
        let changed = false;
        if (m.t === 'died') {
          d.world!.deaths[team]!++;
          changed = true;
        } else if (p && !(p[4] & DEAD)) {
          const body = rectOf(p);
          if (m.t === 'lever') changed = pullLever(level, d.world!, m.id, body, this.#t(d));
          else if (m.t === 'gem') changed = takeGem(level, d.world!, m.i, team, roleOf(mine), body);
          else changed = reachFlag(level, d.world!, m.i, team, body);
        }
        // Said no: send the world again, so the page puts back what it guessed.
        if (changed) this.#world(d);
        else send(socket, { t: 'world', round: d.lobby.round, w: d.world!, now: this.deps.now() });
        return;
      }
      case 'sit': {
        if (d.lobby.phase === 'play') return send(socket, { t: 'error', message: 'Wait for this level to end.' });
        if (d.seats[m.slot]) return send(socket, { t: 'error', message: 'That seat is taken.' });
        const p = socket.person;
        const seat: Seat = { page: socket.page, name: p?.name ?? '', picture: p?.picture ?? null, host: socket.host };
        return this.update({ ...d, seats: d.seats.map((s, i) => (i === m.slot ? seat : i === mine ? null : s)) });
      }
      case 'stand':
        if (d.lobby.phase === 'play') return send(socket, { t: 'error', message: 'Wait for this level to end.' });
        if (mine < 0) return;
        return this.update({ ...d, seats: d.seats.map((s, i) => (i === mine ? null : s)) });
    }

    // The host's.
    if (!socket.host) return send(socket, { t: 'error', message: 'Only the host can do that.' });
    if (m.t === 'level') {
      if (d.lobby.phase === 'play') return;
      return this.update({ ...d, lobby: { ...d.lobby, level: m.level } });
    }
    if (m.t === 'lobby') {
      this.#pos.clear();
      return this.update({ ...d, lobby: { ...d.lobby, phase: 'lobby' }, world: null });
    }
    // Start.
    if (d.lobby.phase === 'play') return;
    const filled = d.seats.map((s) => s !== null);
    const why = cantStart(filled);
    if (why) return send(socket, { t: 'error', message: why });
    this.#pos.clear();
    const now = this.deps.now();
    const next: SolnoxData = {
      ...d,
      lobby: { ...d.lobby, phase: 'play', round: d.lobby.round + 1, startedAt: now, teams: teamsReady(filled) },
      world: newWorld(LEVELS[d.lobby.level - 1]!),
    };
    this.update(next);
    this.#world(next);
  }

  /** World time now: ms since the level started. */
  #t(d: SolnoxData): number {
    return this.deps.now() - d.lobby.startedAt;
  }

  /** Everyone still in the level and alive, where they stand. */
  #standing(d: SolnoxData): Rect[] {
    return [...this.#pos.entries()].filter(([slot, p]) => !(p[4] & DEAD) && d.world!.done[teamOf(slot)] === null).map(([, p]) => rectOf(p));
  }

  /** Saves the world and sends it to everyone. */
  #world(d: SolnoxData) {
    this.deps.save(d);
    const text = JSON.stringify({ t: 'world', round: d.lobby.round, w: d.world!, now: this.deps.now() } satisfies ServerMessage);
    for (const s of this.deps.sockets()) s.send(text);
  }

  private update(d: SolnoxData) {
    this.deps.save(d);
    this.broadcast(d);
  }

  private broadcast(d: SolnoxData) {
    const sockets = this.deps.sockets();
    const online = new Set(sockets.map((s) => s.page));
    const seats = d.seats.map((s) => (s ? { name: s.name, picture: s.picture, online: online.has(s.page), host: s.host } : null));
    const hostOnline = sockets.some((s) => s.host);
    for (const s of sockets) {
      const you = d.seats.findIndex((x) => x?.page === s.page);
      const view: RoomView = { code: d.code, seats, lobby: d.lobby, you: you >= 0 ? you : null, host: s.host, hostOnline };
      send(s, { t: 'state', game: view });
    }
  }
}
