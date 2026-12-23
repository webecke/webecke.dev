/**
 * Where a Sol & Nox level runs on the page (no React): the characters this page moves, and
 * the world they're in. Two kinds:
 *
 * - `LocalSession`: two people on one keyboard. The page runs everything itself, with the
 *   same rules the venue uses (shared/solnox/world.ts).
 * - `OnlineSession`: one character here; the venue owns the world. This page sends where
 *   its character is (`POS_MS`) and what it touches, and draws everyone else a moment in
 *   the past (`SHOW_BEHIND_MS`) so their moves between messages look smooth.
 *
 * `tick` moves this page's characters one step either way.
 */
import { type Level, type Role } from '../../../shared/solnox/level';
import { DEAD, FACE_LEFT, GROUND, POS_MS, SHOW_BEHIND_MS, colorOf, roleOf, teamOf, type ClientMessage, type Pos } from '../../../shared/solnox/online';
import { BODY_H, STEP, bodyRect, newBody, step, type Body, type Input } from '../../../shared/solnox/physics';
import { checkDone, flagRect, gemRect, nearLever, newWorld, pressPlates, pullLever, reachFlag, spawnPoint, takeGem, type WorldState } from '../../../shared/solnox/world';
import { overlaps } from '../../../shared/solnox/level';
import type { Figure } from './draw';

/** How long a character is gone after dying, in seconds. */
export const RESPAWN_S = 0.9;

export interface Keys {
  left: string[];
  right: string[];
  jump: string[];
  down: string[];
}

/** Both sets of keys, for one person online. */
export const ONE_PLAYER_KEYS: Keys = { left: ['a', 'arrowleft'], right: ['d', 'arrowright'], jump: ['w', 'arrowup', ' '], down: ['s', 'arrowdown'] };
/** Sol's and Nox's keys on one keyboard. */
export const SHARED_KEYS: [Keys, Keys] = [
  { left: ['a'], right: ['d'], jump: ['w'], down: ['s'] },
  { left: ['arrowleft'], right: ['arrowright'], jump: ['arrowup'], down: ['arrowdown'] },
];

export interface Player {
  slot: number;
  team: number;
  role: Role;
  name: string;
  body: Body;
  keys: Keys;
  /** Seconds since dying, while waiting to come back; null when alive. */
  dead: number | null;
  /** The lever key was down last step (a lever moves once a press). */
  downHeld: boolean;
}

export interface Session {
  level: Level;
  /** World time now, ms. */
  now(): number;
  world(): WorldState;
  /** The characters this page moves. */
  players: Player[];
  /** Gems picked up here that the venue hasn't confirmed yet. */
  taking: Set<number>;
  /** Everyone else, to draw. */
  others(): Figure[];
  lever(p: Player, id: string): void;
  gem(p: Player, i: number): void;
  flag(p: Player, i: number): void;
  died(p: Player): void;
  /** Called after each step, with every player here moved. */
  stepped(): void;
}

export function newPlayer(level: Level, world: WorldState, slot: number, name: string, keys: Keys): Player {
  const team = teamOf(slot);
  const role = roleOf(slot);
  const at = spawnPoint(level, world, team, role, BODY_H);
  return { slot, team, role, name, body: newBody(at.x, at.y), keys, dead: null, downHeld: false };
}

const pressed = (held: Set<string>, keys: string[]) => keys.some((k) => held.has(k));

/** Moves this page's characters one step, and acts on what they touch. */
export function tick(s: Session, held: Set<string>): void {
  const world = s.world();
  const t = s.now();
  for (const p of s.players) {
    if (world.done[p.team] !== null) continue;
    if (p.dead !== null) {
      p.dead += STEP;
      if (p.dead >= RESPAWN_S) {
        const at = spawnPoint(s.level, world, p.team, p.role, BODY_H);
        p.body = newBody(at.x, at.y);
        p.dead = null;
      }
      continue;
    }
    const input: Input = { left: pressed(held, p.keys.left), right: pressed(held, p.keys.right), jump: pressed(held, p.keys.jump) };
    const res = step(s.level, world, p.body, p.role, input, t);
    if (res.died) {
      p.dead = 0;
      s.died(p);
      continue;
    }
    const box = bodyRect(p.body);
    const reach = { x: box.x - 0.3, y: box.y - 0.3, w: box.w + 0.6, h: box.h + 0.6 };
    s.level.gems.forEach((g, i) => {
      if (g.role === p.role && world.gems[i] === -1 && !s.taking.has(i) && overlaps(reach, gemRect(g))) s.gem(p, i);
    });
    s.level.flags.forEach((f, i) => {
      if (i > world.flags[p.team]! && overlaps(box, flagRect(f))) s.flag(p, i);
    });
    const down = pressed(held, p.keys.down);
    if (down && !p.downHeld) {
      const lever = s.level.levers.find((l) => nearLever(l, box));
      if (lever) s.lever(p, lever.id);
    }
    p.downHeld = down;
  }
  s.stepped();
}

/** The lever a player could pull now, for the ↓ hint. */
export function leverNear(s: Session): string | null {
  for (const p of s.players) {
    if (p.dead !== null) continue;
    const l = s.level.levers.find((l) => nearLever(l, bodyRect(p.body)));
    if (l) return l.id;
  }
  return null;
}

export const figureOf = (p: Player, other = false): Figure => ({
  x: p.body.x,
  y: p.body.y,
  vx: p.body.vx,
  face: p.body.face,
  ground: p.body.ground,
  role: p.role,
  color: colorOf(p.team, p.role),
  name: p.name,
  other,
  dead: p.dead,
});

// ---------- one keyboard ----------

export class LocalSession implements Session {
  readonly players: Player[];
  readonly taking = new Set<number>();
  #world: WorldState;
  #t = 0;

  constructor(readonly level: Level) {
    this.#world = newWorld(level);
    this.players = [newPlayer(level, this.#world, 0, 'Sol', SHARED_KEYS[0]), newPlayer(level, this.#world, 1, 'Nox', SHARED_KEYS[1])];
  }

  now = () => this.#t;
  world = () => this.#world;
  others = () => [];
  /** Moves the clock on one step (the page calls this before `tick`). */
  advance() {
    this.#t += STEP * 1000;
  }
  lever(p: Player, id: string) {
    pullLever(this.level, this.#world, id, bodyRect(p.body), this.#t);
  }
  gem(p: Player, i: number) {
    takeGem(this.level, this.#world, i, p.team, p.role, bodyRect(p.body));
  }
  flag(p: Player, i: number) {
    reachFlag(this.level, this.#world, i, p.team, bodyRect(p.body));
  }
  died(p: Player) {
    this.#world.deaths[p.team]!++;
  }
  stepped() {
    const alive = this.players.filter((p) => p.dead === null);
    pressPlates(
      this.level,
      this.#world,
      alive.map((p) => bodyRect(p.body)),
      this.#t,
    );
    const [sol, nox] = this.players;
    checkDone(this.level, this.#world, 0, sol!.dead === null ? bodyRect(sol!.body) : null, nox!.dead === null ? bodyRect(nox!.body) : null, this.#t);
  }
}

// ---------- online ----------

interface Seen {
  at: number;
  s: Pos;
}

/** The venue's clock, worked out from the times its messages carry. */
export class ServerClock {
  /** Server time = Date.now() + offset. Each message's time sets a floor under it. */
  #offset: number | null = null;
  #samples: number[] = [];

  /** The venue's clock now (ms since 1970). */
  now(): number {
    return Date.now() + (this.#offset ?? 0);
  }

  /**
   * A message's time is the venue's clock when it left, so it's at most now: the most any
   * recent message says is the best guess (network delay only makes them look early).
   */
  sample(now: number) {
    this.#samples.push(now - Date.now());
    if (this.#samples.length > 40) this.#samples.shift();
    this.#offset = Math.max(...this.#samples);
  }

  /** Forget what came before: the clock was moved (a party's pause), and now is `now`. */
  restart(now: number) {
    this.#samples = [];
    this.sample(now);
  }
}

/** Everyone else's characters, from where their pages said they were, drawn `SHOW_BEHIND_MS` in the past. */
export class Others {
  #seen = new Map<number, Seen[]>();

  /** Where someone else is, at `at` on the venue's clock. */
  take(slot: number, s: Pos, at: number) {
    const list = this.#seen.get(slot) ?? [];
    list.push({ at, s });
    while (list.length > 30) list.shift();
    this.#seen.set(slot, list);
  }

  forget(slot: number) {
    this.#seen.delete(slot);
  }

  /** `now`: the venue's clock. `stale`: leave out anyone not heard from for this long. */
  figures(now: number, world: WorldState, names: (slot: number) => string, stale = Infinity): Figure[] {
    const at = now - SHOW_BEHIND_MS;
    const out: Figure[] = [];
    for (const [slot, list] of this.#seen) {
      const team = teamOf(slot);
      if (world.done[team] !== null || !list.length || now - list.at(-1)!.at > stale) continue;
      // Between the two messages either side of `at`, or the newest if it's behind.
      let a = list[0]!;
      let b = list[0]!;
      for (const e of list) {
        if (e.at <= at) a = e;
        if (e.at >= at) {
          b = e;
          break;
        }
        b = e;
      }
      const k = b.at > a.at ? Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at))) : 1;
      const jump = Math.abs(b.s[0] - a.s[0]) + Math.abs(b.s[1] - a.s[1]) > 3;
      const x = jump ? b.s[0] : a.s[0] + (b.s[0] - a.s[0]) * k;
      const y = jump ? b.s[1] : a.s[1] + (b.s[1] - a.s[1]) * k;
      const flags = b.s[4];
      // How long ago this death began: the oldest of the newest run of dead messages.
      let since = list.length - 1;
      while (since > 0 && list[since - 1]!.s[4] & DEAD) since--;
      const deadSince = flags & DEAD ? (now - list[since]!.at) / 1000 : null;
      out.push({
        x,
        y,
        vx: b.s[2],
        face: flags & FACE_LEFT ? -1 : 1,
        ground: !!(flags & GROUND),
        role: roleOf(slot),
        color: colorOf(team, roleOf(slot)),
        name: names(slot),
        other: true,
        dead: deadSince,
      });
    }
    return out;
  }
}

/** Where a character is, as it's sent: x, y, vx, vy and its flags. */
export function posOf(p: Player): Pos {
  const b = p.body;
  const flags = (b.face < 0 ? FACE_LEFT : 0) | (b.ground ? GROUND : 0) | (p.dead !== null ? DEAD : 0);
  return [round(b.x), round(b.y), round(b.vx), round(b.vy), flags];
}

export class OnlineSession implements Session {
  readonly players: Player[];
  readonly taking = new Set<number>();
  #world: WorldState;
  #clock = new ServerClock();
  #lastSent = -Infinity;
  #others = new Others();
  #flagAsked = -1;

  constructor(
    readonly level: Level,
    world: WorldState,
    private readonly startedAt: number,
    me: { slot: number; name: string } | null,
    private readonly names: (slot: number) => string,
    private readonly send: (m: ClientMessage) => void,
  ) {
    this.#world = world;
    this.players = me ? [newPlayer(level, world, me.slot, me.name, ONE_PLAYER_KEYS)] : [];
  }

  /** The venue's clock now (ms since 1970). */
  serverNow(): number {
    return this.#clock.now();
  }

  now = () => this.serverNow() - this.startedAt;
  world = () => this.#world;

  /** The venue's world, whenever it changes. */
  takeWorld(w: WorldState, now: number) {
    this.#clock.sample(now);
    this.#world = w;
    // Whatever it said about the gems asked for, it's said.
    this.taking.clear();
    if (this.#flagAsked <= (w.flags[this.players[0]?.team ?? 0] ?? -1)) this.#flagAsked = -1;
  }

  /** Where someone else is. */
  takePos(slot: number, s: Pos, now: number) {
    this.#clock.sample(now);
    this.#others.take(slot, s, now);
  }

  others(): Figure[] {
    return this.#others.figures(this.serverNow(), this.#world, this.names);
  }

  /** Someone left their seat: stop drawing them. */
  forget(slot: number) {
    this.#others.forget(slot);
  }

  #sendPos(p: Player) {
    this.send({ t: 'pos', s: posOf(p) });
    this.#lastSent = Date.now();
  }

  lever(p: Player, id: string) {
    this.#sendPos(p);
    this.send({ t: 'lever', id });
  }
  gem(p: Player, i: number) {
    this.taking.add(i);
    this.#sendPos(p);
    this.send({ t: 'gem', i });
  }
  flag(p: Player, i: number) {
    if (this.#flagAsked >= i) return;
    this.#flagAsked = i;
    this.#sendPos(p);
    this.send({ t: 'flag', i });
  }
  died(p: Player) {
    this.#sendPos(p);
    this.send({ t: 'died' });
  }
  stepped() {
    const p = this.players[0];
    if (!p || this.#world.done[p.team] !== null) return;
    if (Date.now() - this.#lastSent >= POS_MS) this.#sendPos(p);
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000;
