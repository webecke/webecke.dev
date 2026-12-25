/**
 * Where a Sol & Nox level runs on the page (no React): the characters this page moves, and
 * the world they're in. Two kinds:
 *
 * - `LocalSession`: two people on one keyboard, or one on a phone, switching. The page runs everything itself, with the
 *   same rules the venue uses (shared/solnox/world.ts).
 * - `PartySession` (party.ts): in a party room, whose rules own the world. It uses the
 *   clock and the others (`ServerClock`, `Others`) here: everyone else is drawn a moment
 *   in the past (`SHOW_BEHIND_MS`) so their moves between messages look smooth.
 *
 * `tick` moves this page's characters one step either way.
 */
import { type Level, type Role } from '../../../shared/solnox/level';
import { DEAD, FACE_LEFT, GROUND, SHOW_BEHIND_MS, colorOf, roleOf, teamOf, type Pos } from '../../../shared/solnox/online';
import { BODY_H, STEP, bodyRect, newBody, step, type Body, type Input } from '../../../shared/solnox/physics';
import { checkDone, flagRect, gemRect, nearLever, newWorld, pressPlates, pullLever, reachFlag, spawnPoint, takeGem, type WorldState } from '../../../shared/solnox/world';
import { overlaps } from '../../../shared/solnox/level';

/** A character to draw: where its body is (tiles), which way it faces, and how it looks. */
export interface Figure {
  x: number;
  y: number;
  vx: number;
  face: 1 | -1;
  ground: boolean;
  role: Role;
  color: string;
  name: string;
  /** Someone else's (drawn a little lighter, with a name over them). */
  other: boolean;
  /** Seconds since it died, while it waits to come back; null when alive. */
  dead: number | null;
}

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

/** What a phone's stick and buttons (touch.tsx) are doing now. */
export interface Touch {
  /** The slot the stick moves; the first character here until someone switches. */
  who: number | null;
  dir: -1 | 0 | 1;
  /** Jump is held down. */
  jump: boolean;
  /** Jump was pressed since the last step (so a tap between two steps still jumps). */
  tapped: boolean;
  /** Lever was pressed since the last step. */
  pull: boolean;
}

export const newTouch = (): Touch => ({ who: null, dir: 0, jump: false, tapped: false, pull: false });

/** The character the stick moves. */
export function touched(s: Session, touch: Touch): Player | undefined {
  const p = s.players.find((p) => p.slot === touch.who) ?? s.players[0];
  touch.who = p?.slot ?? null;
  return p;
}

/** Hands the stick to this page's other character. */
export function switchTouch(s: Session, touch: Touch): void {
  const now = touched(s, touch);
  touch.who = s.players.find((p) => p !== now)?.slot ?? touch.who;
  // A jump still held stays with the one who jumped.
  touch.jump = false;
  touch.tapped = false;
}

/** How far a thumb moves before it walks, in CSS pixels. */
const STICK_DEAD = 8;

/**
 * A thumb at `at` on a stick whose middle is `x`: which way it walks, how far the knob
 * goes, and the stick's middle now. A thumb past `reach` drags the stick along, so turning
 * round takes a small move from wherever it is.
 */
export function stickTo(x: number, at: number, reach: number): { x: number; dx: number; dir: -1 | 0 | 1 } {
  const far = at - x;
  const dx = Math.max(-reach, Math.min(reach, far));
  return { x: x + (far - dx), dx, dir: dx > STICK_DEAD ? 1 : dx < -STICK_DEAD ? -1 : 0 };
}

const pressed = (held: Set<string>, keys: string[]) => keys.some((k) => held.has(k));

/** Moves this page's characters one step (by keys, and one of them by touch), and acts on what they touch. */
export function tick(s: Session, held: Set<string>, touch: Touch | null = null): void {
  const world = s.world();
  const t = s.now();
  const byTouch = touch && touched(s, touch);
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
    const pad = p === byTouch ? touch : null;
    const input: Input = {
      left: pressed(held, p.keys.left) || pad?.dir === -1,
      right: pressed(held, p.keys.right) || pad?.dir === 1,
      jump: pressed(held, p.keys.jump) || !!pad?.jump || !!pad?.tapped,
    };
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
    const down = pressed(held, p.keys.down) || !!pad?.pull;
    if (down && !p.downHeld) {
      const lever = s.level.levers.find((l) => nearLever(l, box));
      if (lever) s.lever(p, lever.id);
    }
    p.downHeld = down;
  }
  if (touch) {
    touch.tapped = false;
    touch.pull = false;
  }
  s.stepped();
}

/** The lever a player could pull now, for the ↓ hint and the Lever button. */
export function leverNear(s: Session, players: Player[] = s.players): string | null {
  for (const p of players) {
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

// ---------- on this page alone ----------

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

const round = (n: number) => Math.round(n * 1000) / 1000;
