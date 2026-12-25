/**
 * A search that plays a Sol & Nox level as a pair, with the real physics, to check it can be
 * finished and that nobody can get stuck.
 *
 * One of them moves while the other waits somewhere useful: on a plate (which they can step
 * off and on), at a lever (which they can pull), or out of the way. Then they swap. So a
 * plate counts as held only while the partner really is standing on it, and a gate that shuts
 * behind someone really is shut.
 *
 * - `Moves` finds where one character can get to in one short move (walk, hop, jump, wait)
 *   from a place, by running physics.ts, and remembers it.
 * - `solvePair` searches over where both wait and how the levers are.
 *
 * It runs on every pull request, so it's built to be quick without checking any less: a move
 * is played again for another setting of the gates and lifts only if it went near one that
 * differs, and the search numbers its places and settings rather than spelling them out.
 */
import { overlaps, tileAt, type Level, type Rect, type Role } from '../shared/solnox/level';
import { BODY_H, BODY_W, STEP, bodyRect, newBody, step, type Body, type Input } from '../shared/solnox/physics';
import { GATE_SECONDS, LIFT_SPEED, PLATFORM_H, flagRect, gemRect, inDoor, nearLever, newWorld, plateRect, spawnPoint, wantsOn, type WorldState } from '../shared/solnox/world';

const NONE: Input = { left: false, right: false, jump: false };

/** Somewhere a character can stand still, and what it touches there. */
interface Place {
  key: string;
  body: Body;
  t: number;
  gems: number[];
  flags: number[];
  /** Useful places to wait that this is: a plate `p:id`, a lever `l:id`, its door `door`, a flag `f:i`. */
  spots: Spot[];
  /** The gates and lifts it's near. */
  near: number[];
  /** This place's number. */
  n: number;
  /** The furthest flag it touches, or -1. */
  flag: number;
  /** Where one move leads, by the number of the gates' and lifts' setting. */
  moves: Move[][];
  /** Standing still while one setting turns into another, by both their numbers. */
  shifts: Map<number, Move | null>;
  /** What was already played from here, by which move it was. */
  played: Map<string, Played[]>;
}
interface Spot {
  name: string;
  /** This spot's number. */
  n: number;
  /** The plate it's on or the lever it's at, by its place in the level's list, or -1. */
  plate: number;
  lever: number;
}
/** A move played once, and what the gates and lifts it went near were doing: with those the same, it goes the same way. */
interface Played {
  met: number[];
  how: string;
  move: Move | null;
}
interface Move {
  to: Place;
  /** Touched on the way. */
  gems: number[];
  flags: number[];
  /** The furthest flag touched on the way, or -1. */
  flag: number;
}

/** What to press `s` seconds in; `up` is seconds since a spring threw it, or -1. */
type Plan = (s: number, up: number) => Input;

/** How far from a gate or lift a move has to stay for it not to matter: well over what a body covers in a step. */
const CLEAR = 1;

const furthest = (flags: number[]) => Math.max(-1, ...flags);

class Moves {
  #level: Level;
  #role: Role;
  #places = new Map<string, Place>();
  #spots = new Map<string, Spot>();
  /** Everywhere each gate and lift can be, open, shut or on the way. */
  #sweeps: Rect[];
  /** What the last #run went through. */
  #path: Rect = { x: 0, y: 0, w: 0, h: 0 };
  /** Places a move from which can kill. */
  readonly deadly = new Set<Place>();

  constructor(level: Level, role: Role) {
    this.#level = level;
    this.#role = role;
    this.#sweeps = level.devices.map((d) => {
      if (d.kind === 'gate') return { x: d.x, y: d.y, w: d.w, h: d.h };
      return { x: Math.min(d.x, d.x + d.to[0]), y: Math.min(d.y, d.y + d.to[1]), w: d.w + Math.abs(d.to[0]), h: PLATFORM_H + Math.abs(d.to[1]) };
    });
  }

  /** How many places it has found. */
  get size(): number {
    return this.#places.size;
  }

  /** Which gates and lifts one move from here could meet: only these matter, so far-off ones don't multiply the work. */
  #nearby(b: Body): number[] {
    return this.#level.devices.flatMap((d, i) => {
      const far = d.kind === 'gate' ? 0 : d.to[0];
      const [x0, x1] = [Math.min(d.x, d.x + far) - 11, Math.max(d.x, d.x + far) + d.w + 11];
      return b.x > x0 && b.x < x1 ? [i] : [];
    });
  }

  /** What some of the gates and lifts are doing in a setting, as 0s and 1s. */
  #bitsOf(some: number[], bits: string): string {
    let out = '';
    for (const i of some) out += bits[i];
    return out;
  }

  /** Plays a move, unless it was played before with every gate and lift it went near doing the same (`how` says what, for some of them). */
  #once(place: Place, id: string, how: (some: number[]) => string, play: () => Move | null): Move | null {
    let list = place.played.get(id);
    if (!list) place.played.set(id, (list = []));
    for (const p of list) if (p.how === how(p.met)) return p.move;
    const move = play();
    const { x, y, w, h } = this.#path;
    const path = { x: x - CLEAR, y: y - CLEAR, w: w + 2 * CLEAR, h: h + 2 * CLEAR };
    const met = place.near.filter((i) => overlaps(path, this.#sweeps[i]!));
    list.push({ met, how: how(met), move });
    return move;
  }

  #spot(name: string): Spot {
    let spot = this.#spots.get(name);
    if (!spot) {
      const [kind, id] = [name.slice(0, 2), name.slice(2)];
      const at = (list: { id: string }[]) => list.findIndex((t) => t.id === id);
      spot = { name, n: this.#spots.size, plate: kind === 'p:' ? at(this.#level.plates) : -1, lever: kind === 'l:' ? at(this.#level.levers) : -1 };
      this.#spots.set(name, spot);
    }
    return spot;
  }

  /** The level round here alone (what physics.ts looks through each step), with its gates and lifts where these bits say, long settled. */
  #local(b: Body, bits: string): { level: Level; world: WorldState; near: number[] } {
    const near = this.#nearby(b);
    const swings = (x: number, to: number, w: number) => b.x > Math.min(x, x + to) - 12 && b.x < Math.max(x, x + to) + w + 12;
    const level: Level = {
      ...this.#level,
      devices: near.map((i) => this.#level.devices[i]!),
      movers: this.#level.movers.filter((m) => swings(m.x, m.to[0], m.w)),
      crawlers: this.#level.crawlers.filter((c) => swings(c.x, c.to, 1)),
    };
    return { level, world: { ...newWorld(level), devices: near.map((i) => ({ on: bits[i] === '1', at: -1e6, p0: 0 })) }, near };
  }

  #place(body: Body, t: number): Place {
    const level = this.#level;
    // Where a drifting platform is in its swing is part of where you are, near one.
    const phases = level.movers
      .map((m) => {
        const near = body.x > Math.min(m.x, m.x + m.to[0]) - 5 && body.x < Math.max(m.x, m.x + m.to[0]) + m.w + 5 && Math.abs(body.y - m.y) < 7;
        return near ? Math.floor((((t / 1000) % m.period) / m.period) * 8) : '-';
      })
      .join('');
    const key = `${Math.round(body.x * 3)},${Math.round(body.y * 3)},${phases}`;
    const had = this.#places.get(key);
    if (had) return had;
    const r = bodyRect(body);
    const spots: string[] = [];
    for (const p of level.plates) if (overlaps(r, plateRect(p))) spots.push(`p:${p.id}`);
    for (const l of level.levers) if (nearLever(l, r)) spots.push(`l:${l.id}`);
    level.flags.forEach((f, i) => overlaps(r, flagRect(f)) && spots.push(`f:${i}`));
    if (inDoor(level, this.#role, r)) spots.push('door');
    const touch = this.#touch(body);
    const place: Place = {
      key,
      body: { ...body },
      t,
      spots: spots.map((name) => this.#spot(name)),
      near: this.#nearby(body),
      ...touch,
      n: this.#places.size,
      flag: furthest(touch.flags),
      moves: [],
      shifts: new Map(),
      played: new Map(),
    };
    this.#places.set(key, place);
    return place;
  }

  #touch(b: Body): { gems: number[]; flags: number[] } {
    const r = bodyRect(b);
    const reach = { x: r.x - 0.3, y: r.y - 0.3, w: r.w + 0.6, h: r.h + 0.6 };
    return {
      gems: this.#level.gems.flatMap((g, i) => (g.role === this.#role && overlaps(reach, gemRect(g)) ? [i] : [])),
      flags: this.#level.flags.flatMap((f, i) => (overlaps(r, flagRect(f)) ? [i] : [])),
    };
  }

  /** Waits `wait` seconds, then plays `plan` until it stands still again. Null if it dies or never lands. */
  #run(from: Place, { level, world }: { level: Level; world: WorldState }, wait: number, plan: Plan, minS: number): Move | null {
    const body = { ...from.body };
    let t = from.t;
    let landed = false;
    let sprang = -1;
    let n = 0;
    const gems = new Set<number>();
    const flags = new Set<number>();
    let [x0, y0, x1, y1] = [body.x, body.y, body.x, body.y];
    const passed = () => (this.#path = { x: x0, y: y0, w: x1 - x0 + BODY_W, h: y1 - y0 + BODY_H });
    for (let s = -wait; s < minS + 3; s += STEP) {
      t += STEP * 1000;
      if (s >= minS && body.ground) landed = true;
      const res = step(level, world, body, this.#role, landed || s < 0 ? NONE : plan(s, sprang < 0 ? -1 : s - sprang), t);
      if (body.x < x0) x0 = body.x;
      else if (body.x > x1) x1 = body.x;
      if (body.y < y0) y0 = body.y;
      else if (body.y > y1) y1 = body.y;
      if (res.died) {
        passed();
        this.deadly.add(from);
        return null;
      }
      if (res.sprang && sprang < 0) sprang = s;
      // Often enough to notice anything it passes, at any speed.
      if (s > 0 && ++n % 3 === 0) {
        const on = this.#touch(body);
        on.gems.forEach((g) => gems.add(g));
        on.flags.forEach((f) => flags.add(f));
      }
      if (s >= minS && body.ground && Math.abs(body.vx) < 0.5) {
        passed();
        return { to: this.#place(body, t), gems: [...gems], flags: [...flags], flag: furthest([...flags]) };
      }
    }
    passed();
    return null;
  }

  #spring(b: Body): boolean {
    const y = Math.floor(b.y + BODY_H - 0.1);
    for (let x = Math.floor(b.x) - 2; x <= Math.floor(b.x) + 3; x++) if (tileAt(this.#level, x, y) === 'j') return true;
    return false;
  }

  at(x: number, y: number): Place {
    return this.#place(newBody(x, y), 0);
  }

  /** Everywhere one move leads from here, with the gates and lifts in this setting. */
  from(place: Place, { n, bits }: Setting): Move[] {
    const had = place.moves[n];
    if (had) return had;
    const how = (some: number[]) => this.#bitsOf(some, bits);
    const w = this.#local(place.body, bits);
    const out = new Map<string, Move>();
    const beetle = this.#level.crawlers.find((c) => Math.abs(place.body.x - (c.x + c.to / 2)) < Math.abs(c.to) / 2 + 7 && Math.abs(place.body.y - c.y) < 7);
    // Near a beetle, the same move a moment later may be the one that lives.
    // Standing in its way is a way to go.
    if (beetle && Math.abs(place.body.x - (beetle.x + beetle.to / 2)) < Math.abs(beetle.to) / 2 && Math.abs(place.body.y + BODY_H - beetle.y - 1) < 0.2) this.deadly.add(place);
    const waits = beetle ? [0, 0.25, 0.5, 0.75].map((k) => k * beetle.period) : [0];
    let plans = 0;
    const add = (plan: Plan, minS: number) => {
      const id = plans++;
      for (const wait of waits) {
        const m = this.#once(place, `${id},${wait}`, how, () => this.#run(place, w, wait, plan, minS));
        if (!m) continue;
        if (m.to === place && !m.gems.length) return;
        const was = out.get(m.to.key);
        if (was) {
          was.gems = [...new Set([...was.gems, ...m.gems])];
          was.flags = [...new Set([...was.flags, ...m.flags])];
          was.flag = furthest(was.flags);
        } else out.set(m.to.key, { ...m });
        return;
      }
    };
    for (const dir of [-1, 1]) {
      const d = { left: dir < 0, right: dir > 0 };
      add((s) => (s < 0.12 ? { ...d, jump: false } : NONE), 0.12);
      for (const hold of [0.08, 0.35]) add((s) => ({ ...d, jump: s < hold }), 0.05);
      // Straight up, then across at the top.
      add((s) => ({ left: s > 0.2 && dir < 0, right: s > 0.2 && dir > 0, jump: s < 0.35 }), 0.05);
      // A shorter hop across: lets go halfway.
      add((s) => ({ left: s < 0.3 && dir < 0, right: s < 0.3 && dir > 0, jump: s < 0.35 }), 0.05);
    }
    add((s) => ({ ...NONE, jump: s < 0.35 }), 0.05);
    // A hop onto a spring from beside it, then across on the way up, a little way or far.
    if (this.#spring(place.body))
      for (const on of [-1, 0, 1])
        for (const off of [-1, 1])
          for (const far of [0.3, 0.6]) {
            const way = (dir: number): Input => ({ left: dir < 0, right: dir > 0, jump: false });
            add((s, up) => (up < 0 ? { ...(s < 0.2 ? way(on) : NONE), jump: s < 0.1 } : up > 0.15 && up < 0.15 + far ? way(off) : NONE), 0.5);
          }
    if (this.#level.movers.length) {
      const m = this.#once(place, 'wait', how, () => this.#run(place, w, 0, () => NONE, 0.4));
      if (m) out.set(m.to.key, m);
    }
    const list = [...out.values()];
    place.moves[n] = list;
    return list;
  }

  /** Stands still while the gates and lifts go from one setting to another (riding one, maybe). Null if that kills it. */
  shift(place: Place, was: Setting, now: Setting): Move | null {
    const id = was.n * SETTINGS + now.n;
    const had = place.shifts.get(id);
    if (had !== undefined) return had;
    const turned = place.near.filter((i) => was.bits[i] !== now.bits[i]);
    let move: Move | null = { to: place, gems: [], flags: [], flag: -1 };
    if (turned.length) {
      const seconds = turned.map((i) => {
        const d = this.#level.devices[i]!;
        return d.kind === 'gate' ? GATE_SECONDS : Math.hypot(...d.to) / LIFT_SPEED;
      });
      const settle = Math.max(...seconds);
      const how = (some: number[]) => `${this.#bitsOf(some, was.bits)}>${this.#bitsOf(some, now.bits)}`;
      move = this.#once(place, `shift ${settle}`, how, () => {
        const w = this.#local(place.body, was.bits);
        w.near.forEach((i, at) => {
          if (turned.includes(i)) w.world.devices[at] = { on: now.bits[i] === '1', at: place.t, p0: was.bits[i] === '1' ? 1 : 0 };
        });
        return this.#run(place, w, 0, () => NONE, settle + 0.1);
      });
    }
    place.shifts.set(id, move);
    return move;
  }
}

/** One way every gate and lift can be set: on or off each, as a string of 0s and 1s, and its number. */
interface Setting {
  n: number;
  bits: string;
}
/** More settings than any level has, to number pairs of them. */
const SETTINGS = 1 << 16;

/** A list of whole numbers that grows, kept from one use to the next so it isn't made again each time. */
class Numbers {
  list = new Int32Array(1 << 12);

  /** Makes room for `n` of them. New ones are 0. */
  fit(n: number): Int32Array {
    if (n > this.list.length) {
      const was = this.list;
      this.list = new Int32Array(Math.max(n, was.length * 2));
      this.list.set(was);
    }
    return this.list;
  }
}

export interface PairReach {
  /** Both can stand in their doors at once, without anyone dying on the way. */
  done: boolean;
  gems: Set<number>;
  flags: Set<number>;
  plates: Set<string>;
  levers: Set<string>;
  /** Ways things can be left from which the pair can't finish any more, even by falling and coming back at a flag. */
  stuck: string[];
  states: number;
}

/** Where the two wait and how the levers are. */
interface State {
  at: [string, string];
  places: [Place, Place];
  /** Which levers are pulled: a bit each, in the level's order. */
  levers: number;
  flag: number;
}

export function solvePair(level: Level): PairReach {
  const moves: [Moves, Moves] = [new Moves(level, 0), new Moves(level, 1)];
  const reach: PairReach = { done: false, gems: new Set(), flags: new Set(), plates: new Set(), levers: new Set(), stuck: [], states: 0 };
  const pulls = 1 << level.levers.length;
  const spell = (levers: number) => level.levers.map((_, i) => (levers & (1 << i) ? '1' : '0')).join('');
  const settings = new Map<string, Setting>();
  /** The gates' and lifts' setting for each way the levers can be, with nobody on a plate and then with each plate held. */
  const wired = Array.from({ length: pulls }, (_, levers) =>
    [-1, ...level.plates.keys()].map((held) => {
      const world = {
        ...newWorld(level),
        levers: Object.fromEntries(level.levers.map((l, i) => [l.id, !!(levers & (1 << i))])),
        plates: Object.fromEntries(level.plates.map((p, i) => [p.id, i === held])),
      };
      const bits = level.devices.map((d) => (wantsOn(world, d.by) ? '1' : '0')).join('');
      let setting = settings.get(bits);
      if (!setting) settings.set(bits, (setting = { n: settings.size, bits }));
      return setting;
    }),
  );
  if (settings.size > SETTINGS) throw new Error(`${level.name}: too many ways to set its gates and lifts`);

  interface End {
    spot: string;
    place: Place;
    levers: number;
    flag: number;
  }
  const explored = new Map<string, { ends: End[]; dies: boolean }>();
  // The queue of one `explore`: each step's place, levers, whether the plate is held (0 or 1) and flag.
  const places: Place[] = [];
  const [leversAt, heldAt, flagAt] = [new Numbers(), new Numbers(), new Numbers()];
  // For each step of the queue, the steps that lead to it, as linked lists: a step's first link, and each link's step and next link.
  const [firstLink, linkFrom, linkNext] = [new Numbers(), new Numbers(), new Numbers()];
  // Which step has each place, levers and held, plus `base`, which goes up by a queue's length each time so older entries don't count.
  const seen = new Numbers();
  let base = 1;
  const covered = new Numbers();

  /** Everywhere `role` can go and wait, while the other waits at `other`. */
  const explore = (role: Role, from: Place, levers: number, other: string): { ends: End[]; dies: boolean } => {
    const plate = other.startsWith('p:') ? level.plates.findIndex((p) => p.id === other.slice(2)) : -1;
    const pull = other.startsWith('l:') ? level.levers.findIndex((l) => l.id === other.slice(2)) : -1;
    const id = `${role}|${from.n}|${levers}|${plate >= 0 || pull >= 0 ? other : '-'}`;
    const had = explored.get(id);
    if (had) return had;
    const mine = moves[role];
    const ends = new Map<number | string, End>();
    let length = 0;
    let links = 1;
    let at = -1;
    let dies = false;
    const push = (move: Move | null, levers: number, held: number, flagBefore: number) => {
      if (!move) {
        dies = true;
        return;
      }
      const place = move.to;
      const k = (place.n * pulls + levers) * 2 + held;
      const table = seen.fit((mine.size * pulls + pulls) * 2);
      let i = table[k]! - base;
      if (i < 0) {
        i = length++;
        table[k] = base + i;
        places[i] = place;
        leversAt.fit(length)[i] = levers;
        heldAt.fit(length)[i] = held;
        flagAt.fit(length)[i] = Math.max(flagBefore, move.flag);
        firstLink.fit(length)[i] = 0;
      }
      for (const g of move.gems) reach.gems.add(g);
      for (const f of move.flags) reach.flags.add(f);
      if (at < 0) return;
      linkFrom.fit(links + 1)[links] = at;
      linkNext.fit(links + 1)[links] = firstLink.list[i]!;
      firstLink.list[i] = links++;
    };
    push({ to: from, gems: [], flags: [], flag: -1 }, levers, 1, -1);
    for (at = 0; at < length; at++) {
      const place = places[at]!;
      const [levers, held, flag] = [leversAt.list[at]!, heldAt.list[at]!, flagAt.list[at]!];
      const now = wired[levers]![held ? plate + 1 : 0]!;
      for (const g of place.gems) reach.gems.add(g);
      for (const spot of place.spots) {
        if (spot.plate >= 0) reach.plates.add(level.plates[spot.plate]!.id);
        if (spot.lever >= 0) reach.levers.add(level.levers[spot.lever]!.id);
        if (held || plate < 0) {
          const k = spot.n * pulls + levers;
          if (!ends.has(k)) ends.set(k, { spot: spot.name, place, levers, flag: Math.max(flag, place.flag) });
        }
        if (spot.lever >= 0) {
          const next = levers ^ (1 << spot.lever);
          push(mine.shift(place, now, wired[next]![held ? plate + 1 : 0]!), next, held, flag);
        }
      }
      // The one waiting steps off their plate or back on, or pulls their lever.
      if (plate >= 0) push(mine.shift(place, now, wired[levers]![held ? 0 : plate + 1]!), levers, 1 - held, flag);
      if (pull >= 0) push(mine.shift(place, now, wired[levers ^ (1 << pull)]![0]!), levers ^ (1 << pull), held, flag);
      for (const m of mine.from(place, now)) push(m, levers, held, flag);
      dies ||= mine.deadly.has(place);
    }
    // Somewhere with no way on to anywhere useful is a place to end up too (a pit, a shut room).
    const done = covered.fit(length).fill(0, 0, length);
    const todo: number[] = [];
    const cover = (i: number) => {
      todo.push(i);
      while (todo.length) {
        const i = todo.pop()!;
        if (done[i]) continue;
        done[i] = 1;
        for (let l = firstLink.list[i]!; l; l = linkNext.list[l]!) if (!done[linkFrom.list[l]!]) todo.push(linkFrom.list[l]!);
      }
    };
    const settled = (i: number) => heldAt.list[i] || plate < 0;
    for (let i = 0; i < length; i++) if (settled(i) && places[i]!.spots.length) cover(i);
    for (let i = length - 1; i >= 0; i--) {
      if (done[i] || !settled(i)) continue;
      const spot = `lost:${places[i]!.key}`;
      const levers = leversAt.list[i]!;
      ends.set(`${spot}|${levers}`, { spot, place: places[i]!, levers, flag: flagAt.list[i]! });
      cover(i);
    }
    base += length;
    if (base > 2 ** 30) {
      seen.list.fill(0);
      base = 1;
    }
    const list = { ends: [...ends.values()], dies };
    explored.set(id, list);
    return list;
  };

  const keyOf = (s: State) => `${s.at.join(' ')} [${spell(s.levers)}] ${s.flag}`;
  const starts = ([0, 1] as Role[]).map((r) => {
    const p = spawnPoint(level, newWorld(level), 0, r, BODY_H);
    return moves[r].at(p.x, p.y);
  }) as [Place, Place];
  const first: State = { at: ['start', 'start'], places: starts, levers: 0, flag: -1 };
  const states = new Map<string, State>([[keyOf(first), first]]);
  const back = new Map<string, string[]>();
  const search = (falls: boolean) => {
    for (const s of states.values()) {
      const me = keyOf(s);
      const go = (to: State) => {
        const k = keyOf(to);
        const list = back.get(k);
        if (list) list.push(me);
        else back.set(k, [me]);
        if (!states.has(k)) states.set(k, to);
      };
      for (const role of [0, 1] as Role[]) {
        const other = s.at[1 - role]!;
        const put = <T>(pair: [T, T], v: T): [T, T] => (role === 0 ? [v, pair[1]] : [pair[0], v]);
        const { ends, dies } = explore(role, s.places[role], s.levers, other);
        for (const e of ends) go({ at: put(s.at, e.spot), places: put(s.places, e.place), levers: e.levers, flag: Math.max(s.flag, e.flag) });
        if (falls && dies) {
          const w = newWorld(level);
          w.flags[0] = s.flag;
          const p = spawnPoint(level, w, 0, role, BODY_H);
          const spot = s.flag < 0 ? 'start' : `f:${s.flag}`;
          go({ ...s, at: put(s.at, spot), places: put(s.places, moves[role].at(p.x, p.y)) });
        }
      }
    }
  };
  const won = () => [...states].filter(([, s]) => s.at[0] === 'door' && s.at[1] === 'door').map(([k]) => k);
  search(false);
  reach.done = won().length > 0;
  // Every way things can be, falls included, still has to lead to the doors.
  back.clear();
  search(true);
  const good = new Set(won());
  for (const k of good) for (const b of back.get(k) ?? []) good.add(b);
  reach.stuck = [...states.keys()].filter((k) => !good.has(k));
  reach.states = states.size;
  return reach;
}

/** What a level asks for that the pair can't do, in words; empty when it's fine. */
export function problems(level: Level, r = solvePair(level)): string[] {
  const out: string[] = [];
  if (!r.done) out.push('can’t be finished');
  level.gems.forEach((g, i) => !r.gems.has(i) && out.push(`${g.role ? 'Nox' : 'Sol'}’s gem at ${g.x},${g.y} is out of reach`));
  level.flags.forEach((f, i) => !r.flags.has(i) && out.push(`flag at ${f.x},${f.y} is out of reach`));
  for (const p of level.plates) if (!r.plates.has(p.id)) out.push(`plate ${p.id} is out of reach`);
  for (const l of level.levers) if (!r.levers.has(l.id)) out.push(`lever ${l.id} is out of reach`);
  if (r.stuck.length) out.push(`${r.stuck.length} of ${r.states} ways to get stuck, such as ${r.stuck[0]}`);
  return out;
}
