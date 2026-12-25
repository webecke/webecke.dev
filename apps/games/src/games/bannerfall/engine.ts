/**
 * Where a battle runs, for the battle screen (Battle.tsx), no React:
 *
 * - `LocalEngine`: here, on this page (against the computer, or friends on one device).
 *   The host's page in an online game runs one too, and sends snaps (online.ts).
 * - `RemoteEngine`: someone else's page runs it; this page draws the snaps the host sends,
 *   gliding troops between them, and sends its asks.
 */
import { TICK, apply, createGame, step, type Game, type GameEvent, type Setup } from '../../../shared/bannerfall/game';
import { mapById, type BattleMap } from '../../../shared/bannerfall/maps';
import { SNAP_MS, freshBuildings, sceneFromSnap, toSnap, type Ask, type Scene, type Snap } from '../../../shared/bannerfall/online';

export interface Engine {
  map: BattleMap;
  /** The battle as it looks now (page clock, ms). */
  scene(now: number): Scene;
  /** Real seconds passed (not while paused). */
  advance(dt: number): void;
  /** A player on this page asks for something. */
  ask(player: number, a: Ask): void;
  /** What happened since the last call. */
  drain(): GameEvent[];
}

export function command(player: number, a: Ask) {
  if (a.kind === 'order') return { kind: 'order' as const, player, unit: a.unit, order: a.order, x: a.x, y: a.y };
  return a.kind === 'send' ? { kind: 'send' as const, player, troop: a.troop, x: a.x, y: a.y } : a.kind === 'catapult' ? { kind: 'catapult' as const, player, x: a.x, y: a.y } : { kind: 'rally' as const, player };
}

export class LocalEngine implements Engine {
  readonly game: Game;
  readonly map: BattleMap;
  #acc = 0;
  #events: GameEvent[] = [];
  /** Every event since the last snap (the host's page sends them). */
  #snapEvents: GameEvent[] = [];
  #sinceSnap = 0;

  constructor(
    setup: Setup,
    private readonly onSnap?: (snap: Snap) => void,
  ) {
    this.game = createGame(setup);
    this.map = this.game.map;
  }

  scene(): Scene {
    return this.game;
  }

  advance(dt: number): void {
    this.#acc += dt;
    while (this.#acc >= TICK) {
      step(this.game);
      this.#acc -= TICK;
      this.#take();
    }
    if (this.onSnap) {
      this.#sinceSnap += dt * 1000;
      if (this.#sinceSnap >= SNAP_MS || this.game.winner !== null) {
        this.#sinceSnap = 0;
        this.onSnap(toSnap(this.game, this.#snapEvents));
        this.#snapEvents = [];
      }
    }
  }

  ask(player: number, a: Ask): void {
    apply(this.game, command(player, a));
    this.#take();
  }

  #take() {
    if (!this.game.events.length) return;
    this.#events.push(...this.game.events);
    if (this.onSnap) this.#snapEvents.push(...this.game.events);
    this.game.events.length = 0;
  }

  drain(): GameEvent[] {
    const out = this.#events;
    this.#events = [];
    return out;
  }
}

export class RemoteEngine implements Engine {
  readonly map: BattleMap;
  #cur: Scene | null = null;
  #at = 0;
  #from = new Map<number, { x: number; y: number }>();
  #events: GameEvent[] = [];
  readonly #base;

  constructor(
    mapId: string,
    teams: boolean,
    private readonly send: (a: Ask) => void,
  ) {
    this.map = mapById(mapId);
    this.#base = freshBuildings(this.map, teams);
  }

  /** A snap came: troops glide from where they're drawn now to where it says. */
  take(snap: Snap, now: number): void {
    if (snap.map !== this.map.id) return;
    const before = this.#cur ? this.scene(now) : null;
    this.#from = new Map((before?.units ?? []).map((u) => [u.id, { x: u.x, y: u.y }]));
    this.#cur = sceneFromSnap(snap, this.map, this.#cur?.buildings ?? this.#base);
    this.#at = now;
    this.#events.push(...snap.events);
  }

  get ready(): boolean {
    return this.#cur !== null;
  }

  scene(now: number): Scene {
    const cur = this.#cur;
    if (!cur) return { t: 0, map: this.map, players: [], buildings: this.#base, units: [], stones: [], sides: [0, 1].map(() => ({ cd: { catapult: 0, rally: 0 }, rally: 0, sent: 0, lost: 0, felled: 0 })), winner: null };
    const k = Math.min(1, (now - this.#at) / SNAP_MS);
    return {
      ...cur,
      t: cur.t + Math.min(0.3, (now - this.#at) / 1000),
      units: cur.units.map((u) => {
        const f = this.#from.get(u.id);
        return f && k < 1 ? { ...u, x: f.x + (u.x - f.x) * k, y: f.y + (u.y - f.y) * k } : u;
      }),
    };
  }

  advance(): void {}

  ask(_player: number, a: Ask): void {
    this.send(a);
  }

  drain(): GameEvent[] {
    const out = this.#events;
    this.#events = [];
    return out;
  }
}
