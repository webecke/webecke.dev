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
 */
import { overlaps, tileAt, type Level, type Role } from '../shared/solnox/level';
import { BODY_H, STEP, bodyRect, newBody, step, type Body, type Input } from '../shared/solnox/physics';
import { GATE_SECONDS, LIFT_SPEED, flagRect, gemRect, inDoor, nearLever, newWorld, plateRect, spawnPoint, wantsOn, type WorldState } from '../shared/solnox/world';

const NONE: Input = { left: false, right: false, jump: false };

/** Somewhere a character can stand still, and what it touches there. */
interface Place {
  key: string;
  body: Body;
  t: number;
  gems: number[];
  flags: number[];
  /** Useful places to wait that this is: a plate `p:id`, a lever `l:id`, its door `door`, a flag `f:i`. */
  spots: string[];
  /** The gates and lifts it's near. */
  near: number[];
}
interface Move {
  to: Place;
  /** Touched on the way. */
  gems: number[];
  flags: number[];
}

/** What to press `s` seconds in; `up` is seconds since a spring threw it, or -1. */
type Plan = (s: number, up: number) => Input;

type Switches = { levers: Record<string, boolean>; plates: Record<string, boolean> };

class Moves {
  #level: Level;
  #role: Role;
  #places = new Map<string, Place>();
  #moves = new Map<string, Move[]>();
  #shifts = new Map<string, Move | null>();
  /** Places a move from which can kill. */
  readonly deadly = new Set<string>();

  constructor(level: Level, role: Role) {
    this.#level = level;
    this.#role = role;
  }

  /** The devices each set of switches has on, as a string of 0s and 1s. */
  bits = (s: Switches) => this.#level.devices.map((d) => (wantsOn({ ...s } as WorldState, d.by) ? '1' : '0')).join('');

  /** Which gates and lifts one move from here could meet: only these matter, so far-off ones don't multiply the work. */
  #nearby(b: Body): number[] {
    return this.#level.devices.flatMap((d, i) => {
      const far = d.kind === 'gate' ? 0 : d.to[0];
      const [x0, x1] = [Math.min(d.x, d.x + far) - 11, Math.max(d.x, d.x + far) + d.w + 11];
      return b.x > x0 && b.x < x1 ? [i] : [];
    });
  }

  #bitsNear(place: Place, bits: string): string {
    let near = '';
    for (const i of place.near) near += bits[i];
    return near;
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
    const place: Place = { key, body: { ...body }, t, spots, near: this.#nearby(body), ...this.#touch(body) };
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
    for (let s = -wait; s < minS + 3; s += STEP) {
      t += STEP * 1000;
      if (s >= minS && body.ground) landed = true;
      const res = step(level, world, body, this.#role, landed || s < 0 ? NONE : plan(s, sprang < 0 ? -1 : s - sprang), t);
      if (res.died) {
        this.deadly.add(from.key);
        return null;
      }
      if (res.sprang && sprang < 0) sprang = s;
      // Often enough to notice anything it passes, at any speed.
      if (s > 0 && ++n % 3 === 0) {
        const on = this.#touch(body);
        on.gems.forEach((g) => gems.add(g));
        on.flags.forEach((f) => flags.add(f));
      }
      if (s >= minS && body.ground && Math.abs(body.vx) < 0.5) return { to: this.#place(body, t), gems: [...gems], flags: [...flags] };
    }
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

  /** Everywhere one move leads from here, with the gates and lifts as these bits say. */
  from(place: Place, bits: string): Move[] {
    const id = `${place.key}|${this.#bitsNear(place, bits)}`;
    const had = this.#moves.get(id);
    if (had) return had;
    const w = this.#local(place.body, bits);
    const out = new Map<string, Move>();
    const beetle = this.#level.crawlers.find((c) => Math.abs(place.body.x - (c.x + c.to / 2)) < Math.abs(c.to) / 2 + 7 && Math.abs(place.body.y - c.y) < 7);
    // Near a beetle, the same move a moment later may be the one that lives.
    // Standing in its way is a way to go.
    if (beetle && Math.abs(place.body.x - (beetle.x + beetle.to / 2)) < Math.abs(beetle.to) / 2 && Math.abs(place.body.y + BODY_H - beetle.y - 1) < 0.2) this.deadly.add(place.key);
    const waits = beetle ? [0, 0.25, 0.5, 0.75].map((k) => k * beetle.period) : [0];
    const add = (plan: Plan, minS: number) => {
      for (const wait of waits) {
        const m = this.#run(place, w, wait, plan, minS);
        if (!m) continue;
        if (m.to === place && !m.gems.length) return;
        const was = out.get(m.to.key);
        if (was) {
          was.gems = [...new Set([...was.gems, ...m.gems])];
          was.flags = [...new Set([...was.flags, ...m.flags])];
        } else out.set(m.to.key, m);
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
      const m = this.#run(place, w, 0, () => NONE, 0.4);
      if (m) out.set(m.to.key, m);
    }
    const list = [...out.values()];
    this.#moves.set(id, list);
    return list;
  }

  /** Stands still while the gates and lifts go from one setting to another (riding one, maybe). Null if that kills it. */
  shift(place: Place, was: string, now: string): Move | null {
    if (was === now) return { to: place, gems: [], flags: [] };
    const [a, b] = [this.#bitsNear(place, was), this.#bitsNear(place, now)];
    if (a === b) return { to: place, gems: [], flags: [] };
    const id = `${place.key}|${a}>${b}`;
    if (this.#shifts.has(id)) return this.#shifts.get(id)!;
    const w = this.#local(place.body, was);
    let settle = 0;
    w.near.forEach((i, at) => {
      if (was[i] === now[i]) return;
      w.world.devices[at] = { on: now[i] === '1', at: place.t, p0: was[i] === '1' ? 1 : 0 };
      const d = this.#level.devices[i]!;
      settle = Math.max(settle, d.kind === 'gate' ? GATE_SECONDS : Math.hypot(...d.to) / LIFT_SPEED);
    });
    const move = this.#run(place, w, 0, () => NONE, settle + 0.1);
    this.#shifts.set(id, move);
    return move;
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
  levers: string;
  flag: number;
}

export function solvePair(level: Level): PairReach {
  const moves: [Moves, Moves] = [new Moves(level, 0), new Moves(level, 1)];
  const reach: PairReach = { done: false, gems: new Set(), flags: new Set(), plates: new Set(), levers: new Set(), stuck: [], states: 0 };
  const ids = level.levers.map((l) => l.id);
  const leversOf = (s: string) => Object.fromEntries(ids.map((id, i) => [id, s[i] === '1']));
  const flip = (s: string, id: string) => [...s].map((c, i) => (ids[i] === id ? (c === '1' ? '0' : '1') : c)).join('');
  const wired = new Map<string, string>();
  const bitsFor = (levers: string, plate: string | null) => {
    const k = `${levers}|${plate}`;
    let bits = wired.get(k);
    if (bits === undefined) wired.set(k, (bits = moves[0].bits({ levers: leversOf(levers), plates: Object.fromEntries(level.plates.map((p) => [p.id, p.id === plate])) })));
    return bits;
  };

  interface End {
    spot: string;
    place: Place;
    levers: string;
    flag: number;
  }
  const explored = new Map<string, { ends: End[]; dies: boolean }>();
  /** Everywhere `role` can go and wait, while the other waits at `other`. */
  const explore = (role: Role, from: Place, levers: string, other: string): { ends: End[]; dies: boolean } => {
    const plate = other.startsWith('p:') ? other.slice(2) : null;
    const pull = other.startsWith('l:') ? other.slice(2) : null;
    const id = `${role}|${from.key}|${levers}|${plate || pull ? other : '-'}`;
    const had = explored.get(id);
    if (had) return had;
    const ends = new Map<string, End>();
    const seen = new Map<string, number>();
    /** For each step of the queue, the steps that lead to it. */
    const into: number[][] = [];
    let at = -1;
    const queue: { place: Place; levers: string; held: boolean; flag: number }[] = [];
    let dies = false;
    const push = (move: Move | null, levers: string, held: boolean, flagBefore: number) => {
      if (!move) {
        dies = true;
        return;
      }
      const place = move.to;
      const flag = Math.max(flagBefore, ...move.flags);
      for (const g of move.gems) reach.gems.add(g);
      for (const f of move.flags) reach.flags.add(f);
      const k = `${place.key}|${levers}|${held}`;
      const had = seen.get(k);
      if (had !== undefined) return void into[had]!.push(at);
      seen.set(k, queue.length);
      into.push(at < 0 ? [] : [at]);
      queue.push({ place, levers, held, flag });
    };
    push({ to: from, gems: [], flags: [] }, levers, true, -1);
    for (at = 0; at < queue.length; at++) {
      const n = queue[at]!;
      const bits = bitsFor(n.levers, n.held ? plate : null);
      for (const g of n.place.gems) reach.gems.add(g);
      for (const spot of n.place.spots) {
        if (spot.startsWith('p:')) reach.plates.add(spot.slice(2));
        if (spot.startsWith('l:')) reach.levers.add(spot.slice(2));
        if (n.held || !plate) {
          const k = `${spot}|${n.levers}`;
          if (!ends.has(k)) ends.set(k, { spot, place: n.place, levers: n.levers, flag: Math.max(n.flag, ...n.place.flags) });
        }
        if (spot.startsWith('l:')) {
          const next = flip(n.levers, spot.slice(2));
          push(moves[role].shift(n.place, bits, bitsFor(next, n.held ? plate : null)), next, n.held, n.flag);
        }
      }
      // The one waiting steps off their plate or back on, or pulls their lever.
      if (plate) push(moves[role].shift(n.place, bits, bitsFor(n.levers, n.held ? null : plate)), n.levers, !n.held, n.flag);
      if (pull) push(moves[role].shift(n.place, bits, bitsFor(flip(n.levers, pull), null)), flip(n.levers, pull), n.held, n.flag);
      for (const m of moves[role].from(n.place, bits)) push(m, n.levers, n.held, n.flag);
      dies ||= moves[role].deadly.has(n.place.key);
    }
    // Somewhere with no way on to anywhere useful is a place to end up too (a pit, a shut room).
    const covered = new Set<number>();
    const cover = (from: number[]) => {
      const todo = [...from];
      while (todo.length) {
        const i = todo.pop()!;
        if (covered.has(i)) continue;
        covered.add(i);
        todo.push(...into[i]!);
      }
    };
    const settled = (i: number) => queue[i]!.held || !plate;
    cover(queue.flatMap((n, i) => (settled(i) && n.place.spots.length ? [i] : [])));
    for (let i = queue.length - 1; i >= 0; i--) {
      if (covered.has(i) || !settled(i)) continue;
      const n = queue[i]!;
      const spot = `lost:${n.place.key}`;
      ends.set(`${spot}|${n.levers}`, { spot, place: n.place, levers: n.levers, flag: n.flag });
      cover([i]);
    }
    const list = { ends: [...ends.values()], dies };
    explored.set(id, list);
    return list;
  };

  const keyOf = (s: State) => `${s.at.join(' ')} [${s.levers}] ${s.flag}`;
  const starts = ([0, 1] as Role[]).map((r) => {
    const p = spawnPoint(level, newWorld(level), 0, r, BODY_H);
    return moves[r].at(p.x, p.y);
  }) as [Place, Place];
  const first: State = { at: ['start', 'start'], places: starts, levers: '0'.repeat(ids.length), flag: -1 };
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
