/**
 * Everything one Bannerfall online game's venue does, written against small interfaces
 * (saved data and open sockets) so tests can run it with fakes. The Durable Object
 * (worker/venue/object.ts) plugs Cloudflare's versions in.
 *
 * The person who opened the game is its host: only their pages may change the lobby and
 * send snaps of the battle, which their page runs. Every page (the host's too) has its own
 * made-up id and may sit in a seat, keeping it across reconnects. A player's asks (send a
 * troop, use a power) go straight to the host's pages with their seat, and the host's
 * snaps straight to everyone else; neither is saved. Seats and the lobby are saved and sent
 * to everyone when they change.
 */
import { NEW_LOBBY, GAME_FOR_MS, SEATS, parseClientMessage, seatsInPlay, type BannerView, type Lobby, type ServerMessage } from '../../shared/bannerfall/online';
import { DEFAULT_LOADOUT, type Fighter } from '../../shared/bannerfall/troops';

export interface Person {
  id: string;
  name: string;
  picture: string | null;
}

export interface Socket {
  /** The page's own id. */
  page: string;
  person: Person | null;
  /** Signed in as whoever opened the game. */
  host: boolean;
  send(message: string): void;
}

export interface Seat {
  page: string;
  name: string;
  picture: string | null;
  host: boolean;
  loadout: Fighter[];
}

export interface BannerData {
  code: string;
  hostId: string;
  createdAt: number;
  seats: (Seat | null)[];
  lobby: Lobby;
}

export interface HostDeps {
  load(): BannerData | null;
  save(data: BannerData): void;
  /** Every open socket. The same socket is the same object each time. */
  sockets(): Socket[];
  now(): number;
}

const send = (s: Socket, m: ServerMessage) => s.send(JSON.stringify(m));

export class BannerHost {
  constructor(private readonly deps: HostDeps) {}

  /** Opens a game under this code. False if it's still in use (opened less than a day ago). */
  create(input: { code: string; hostId: string }): boolean {
    const old = this.deps.load();
    if (old && this.deps.now() - old.createdAt < GAME_FOR_MS) return false;
    this.deps.save({ code: input.code, hostId: input.hostId, createdAt: this.deps.now(), seats: Array.from({ length: SEATS }, () => null), lobby: NEW_LOBBY });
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
  }

  left(): void {
    const d = this.deps.load();
    if (d) this.broadcast(d);
  }

  message(socket: Socket, raw: string | ArrayBuffer): void {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    const m = parseClientMessage(typeof raw === 'string' ? raw : null);
    if (!m) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    const mine = d.seats.findIndex((s) => s?.page === socket.page);

    if (m.t === 'snap') {
      if (!socket.host) return;
      const text = JSON.stringify({ t: 'snap', snap: m.snap } satisfies ServerMessage);
      for (const s of this.deps.sockets()) if (!s.host) s.send(text);
      return;
    }
    if (m.t === 'lobby') {
      if (!socket.host) return send(socket, { t: 'error', message: 'Only the host can change that.' });
      // Leaving teams frees the seats one against one doesn't use.
      const inPlay = seatsInPlay(m.lobby.teams);
      const seats = d.seats.map((s, i) => (inPlay.includes(i) ? s : null));
      return this.update({ ...d, lobby: m.lobby, seats });
    }
    if (m.t === 'ask') {
      if (mine < 0 || d.lobby.phase !== 'battle') return;
      const text = JSON.stringify({ t: 'ask', seat: mine, ask: m.ask } satisfies ServerMessage);
      for (const s of this.deps.sockets()) if (s.host) s.send(text);
      return;
    }
    if (d.lobby.phase === 'battle') return send(socket, { t: 'error', message: 'Wait for this battle to end.' });
    if (m.t === 'stand') {
      if (mine < 0) return;
      return this.update({ ...d, seats: d.seats.map((s, i) => (i === mine ? null : s)) });
    }
    if (m.t === 'loadout') {
      if (mine < 0) return;
      return this.update({ ...d, seats: d.seats.map((s, i) => (i === mine && s ? { ...s, loadout: m.troops } : s)) });
    }
    // Sit: in a free seat that's in play.
    if (!seatsInPlay(d.lobby.teams).includes(m.seat) || d.seats[m.seat]) return send(socket, { t: 'error', message: 'That seat is taken.' });
    const p = socket.person;
    const seat: Seat = { page: socket.page, name: p?.name ?? '', picture: p?.picture ?? null, host: socket.host, loadout: mine >= 0 ? d.seats[mine]!.loadout : [...DEFAULT_LOADOUT] };
    this.update({ ...d, seats: d.seats.map((s, i) => (i === m.seat ? seat : i === mine ? null : s)) });
  }

  private update(d: BannerData) {
    this.deps.save(d);
    this.broadcast(d);
  }

  private broadcast(d: BannerData) {
    const sockets = this.deps.sockets();
    const online = new Set(sockets.map((s) => s.page));
    const seats = d.seats.map((s) => (s ? { name: s.name, picture: s.picture, online: online.has(s.page), host: s.host, loadout: s.loadout } : null));
    const hostOnline = sockets.some((s) => s.host);
    for (const s of sockets) {
      const you = d.seats.findIndex((x) => x?.page === s.page);
      const view: BannerView = { code: d.code, seats, lobby: d.lobby, you: you >= 0 ? you : null, host: s.host, hostOnline };
      send(s, { t: 'view', view });
    }
  }
}
