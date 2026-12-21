/**
 * Everything one Rang Riot party mode game's venue does, written against small interfaces
 * (saved data and open sockets) so tests can run it with fakes. The Durable Object
 * (worker/venue/object.ts) plugs Cloudflare's versions in. It works like Goat Royale's
 * (worker/royale/host.ts), with six slots and three buttons.
 *
 * A game has a TV (only the person who opened it may be the TV) and up to six phones,
 * each in a slot. A phone keeps its slot by its own made-up id, so it gets it back after a
 * reconnect. Phones' controls go straight to the TV and are never saved; anything else
 * that changes (who's in, what the TV shows) is saved and sent to everyone.
 */
import { MAX_CRITTERS } from '../../shared/rangriot/rules';
import { GAME_FOR_MS, NO_SHOW, parsePadMessage, parseTvMessage, type RiotView, type ServerMessage, type Show } from '../../shared/rangriot/online';

export interface Person {
  id: string;
  name: string;
  picture: string | null;
}

export interface Socket {
  role: 'tv' | 'pad';
  /** A phone's own id. */
  pad: string | null;
  person: Person | null;
  send(message: string): void;
}

export interface Slot {
  pad: string;
  name: string;
  picture: string | null;
}

export interface RiotData {
  code: string;
  hostId: string;
  createdAt: number;
  slots: (Slot | null)[];
  show: Show;
}

export interface HostDeps {
  load(): RiotData | null;
  save(data: RiotData): void;
  /** Every open socket. The same socket is the same object each time. */
  sockets(): Socket[];
  now(): number;
}

const send = (s: Socket, m: ServerMessage) => s.send(JSON.stringify(m));

export class RiotHost {
  constructor(private readonly deps: HostDeps) {}

  /** Opens a game under this code. False if it's still in use (opened less than a day ago). */
  create(input: { code: string; hostId: string }): boolean {
    const old = this.deps.load();
    if (old && this.deps.now() - old.createdAt < GAME_FOR_MS) return false;
    this.deps.save({ code: input.code, hostId: input.hostId, createdAt: this.deps.now(), slots: Array.from({ length: MAX_CRITTERS }, () => null), show: NO_SHOW });
    return true;
  }

  /** Who may connect: whoever opened it as its TV, anyone as a phone. */
  allows(role: 'tv' | 'pad', person: Person | null): boolean {
    const d = this.deps.load();
    if (!d) return false;
    return role === 'pad' || person?.id === d.hostId;
  }

  /** A page connected: a phone takes a slot (its old one, or the first free one). */
  welcome(socket: Socket): void {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    if (socket.role === 'pad') this.join(d, socket);
    else this.broadcast(d);
  }

  /** A page went away: the others' "online" dots changed. */
  left(): void {
    const d = this.deps.load();
    if (d) this.broadcast(d);
  }

  message(socket: Socket, raw: string | ArrayBuffer): void {
    const d = this.deps.load();
    if (!d) return send(socket, { t: 'gone' });
    const text = typeof raw === 'string' ? raw : null;
    if (socket.role === 'tv') {
      const m = parseTvMessage(text);
      if (!m) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
      const next = { ...d, show: m.show };
      this.deps.save(next);
      this.broadcast(next, 'pad');
      return;
    }
    const m = parsePadMessage(text);
    if (!m) return send(socket, { t: 'error', message: 'That message didn’t make sense.' });
    const slot = d.slots.findIndex((s) => s?.pad === socket.pad);
    if (m.t === 'join') return this.join(d, socket);
    if (slot < 0) return send(socket, { t: 'error', message: 'This game is full. Wait for a free spot.' });
    if (m.t === 'in') return this.toTv({ t: 'in', slot, x: m.x, y: m.y, r: m.r, d: m.d, f: m.f });
    if (m.t === 'start') return this.toTv({ t: 'start', slot });
    // Leaving frees the slot for someone else.
    const next = { ...d, slots: d.slots.map((s, i) => (i === slot ? null : s)) };
    this.deps.save(next);
    this.broadcast(next);
  }

  private join(d: RiotData, socket: Socket) {
    if (!socket.pad) return this.broadcast(d);
    let slot = d.slots.findIndex((s) => s?.pad === socket.pad);
    if (slot < 0) {
      slot = d.slots.findIndex((s) => s === null);
      if (slot >= 0) {
        const p = socket.person;
        const next = { ...d, slots: d.slots.map((s, i) => (i === slot ? { pad: socket.pad!, name: p?.name ?? '', picture: p?.picture ?? null } : s)) };
        this.deps.save(next);
        return this.broadcast(next);
      }
    }
    this.broadcast(d);
  }

  private toTv(m: ServerMessage) {
    const text = JSON.stringify(m);
    for (const s of this.deps.sockets()) if (s.role === 'tv') s.send(text);
  }

  private broadcast(d: RiotData, only?: 'tv' | 'pad') {
    const sockets = this.deps.sockets();
    const online = new Set(sockets.flatMap((s) => (s.role === 'pad' && s.pad ? [s.pad] : [])));
    const slots = d.slots.map((s) => (s ? { name: s.name, picture: s.picture, online: online.has(s.pad) } : null));
    const tv = sockets.some((s) => s.role === 'tv');
    for (const s of sockets) {
      if (only && s.role !== only) continue;
      const you = s.role === 'pad' ? d.slots.findIndex((x) => x?.pad === s.pad) : -1;
      const view: RiotView = { code: d.code, slots, show: d.show, you: you >= 0 ? you : null, tv };
      send(s, { t: 'view', view });
    }
  }
}
