/**
 * A search that plays a Sol & Nox level with the real physics, to check every level can be
 * finished: from the start, it tries short moves (walk, hop, full jump, either way, wait,
 * pull a lever) from every place it can stand, and keeps going from wherever it lands.
 * Plates count as held down (the partner's job), so gates wired to a plate are open; levers
 * are pulled for real, so the lever bits are part of where it is.
 */
import { readLevel, type Level, type LevelDef, type Role } from '../shared/solnox/level';
import { BODY_H, STEP, bodyRect, newBody, step, type Body, type Input } from '../shared/solnox/physics';
import { gemRect, inDoor, nearLever, newWorld, plateRect, syncDevices, type WorldState } from '../shared/solnox/world';
import { overlaps } from '../shared/solnox/level';

export interface Reach {
  door: boolean;
  /** Gem indexes this role touched. */
  gems: Set<number>;
  plates: Set<string>;
  levers: Set<string>;
  flags: Set<number>;
  states: number;
}

interface Node {
  body: Body;
  t: number;
  levers: Record<string, boolean>;
}

const NONE: Input = { left: false, right: false, jump: false };

export function solve(def: LevelDef | Level, role: Role, maxStates = 6000): Reach {
  const level = 'rows' in def ? readLevel(def) : def;
  const reach: Reach = { door: false, gems: new Set(), plates: new Set(), levers: new Set(), flags: new Set(), states: 0 };
  const worldFor = (levers: Record<string, boolean>, t: number, base?: WorldState): WorldState => {
    const w = base ?? newWorld(level);
    w.levers = { ...levers };
    for (const id of Object.keys(w.plates)) w.plates[id] = true;
    syncDevices(level, w, t);
    return w;
  };
  const s = level.starts[role];
  const start: Node = { body: newBody(s.x + 0.15, s.y + 1 - BODY_H), t: 0, levers: { ...newWorld(level).levers } };
  // Devices start as their switches say at time 0, already settled.
  const settled = (levers: Record<string, boolean>) => {
    const w = worldFor(levers, -10_000);
    return w;
  };
  const seen = new Set<string>();
  // Where each drifting platform is in its swing matters too: the same spot can lead somewhere new a moment later.
  const near = (b: Body, m: { x: number; y: number; w: number; to: [number, number] }) =>
    b.x > Math.min(m.x, m.x + m.to[0]) - 5 && b.x < Math.max(m.x, m.x + m.to[0]) + m.w + 5 && Math.abs(b.y - m.y) < 6;
  const phases = (n: Node) =>
    level.movers.map((m) => (near(n.body, m) ? Math.floor((((n.t / 1000) % m.period) / m.period) * 8) : '-')).join('');
  const key = (n: Node) => `${Math.round(n.body.x * 4)},${Math.round(n.body.y * 4)},${Object.values(n.levers).map(Number).join('')},${phases(n)}`;
  const queue: { node: Node; world: WorldState }[] = [{ node: start, world: settled(start.levers) }];
  seen.add(key(start));

  const touch = (b: Body) => {
    const r = bodyRect(b);
    level.gems.forEach((g, i) => {
      const reachBox = { x: r.x - 0.3, y: r.y - 0.3, w: r.w + 0.6, h: r.h + 0.6 };
      if (g.role === role && overlaps(reachBox, gemRect(g))) reach.gems.add(i);
    });
    level.flags.forEach((f, i) => overlaps(r, { x: f.x, y: f.y - 1, w: 1, h: 2 }) && reach.flags.add(i));
    for (const p of level.plates) if (overlaps(r, plateRect(p))) reach.plates.add(p.id);
    if (inDoor(level, role, r)) reach.door = true;
  };

  /** Runs inputs until it stands again (or gives up), from a copy. */
  const run = (from: Node, world: WorldState, plan: (t: number) => Input, minS: number, maxS = 2.2): Node | null => {
    const body = { ...from.body };
    let t = from.t;
    // Once it has landed, it lets go of everything and stops.
    let landed = false;
    for (let i = 0; i * STEP < maxS; i++) {
      t += STEP * 1000;
      if (i * STEP >= minS && body.ground) landed = true;
      const r = step(level, world, body, role, landed ? NONE : plan(i * STEP), t);
      if (r.died) return null;
      touch(body);
      if (i * STEP >= minS && body.ground && Math.abs(body.vx) < 0.5) return { body, t, levers: from.levers };
    }
    return body.ground ? { body, t, levers: from.levers } : null;
  };

  const mine = level.gems.filter((g) => g.role === role).length;
  const all = () =>
    reach.door && reach.gems.size === mine && reach.flags.size === level.flags.length && reach.plates.size === level.plates.length && reach.levers.size === level.levers.length;
  while (queue.length && reach.states < maxStates && !all()) {
    const { node, world } = queue.shift()!;
    reach.states++;
    if (process.env.SOLVER_DEBUG) console.log(`${node.body.x.toFixed(1)},${node.body.y.toFixed(1)}`);
    touch(node.body);
    const next: { n: Node | null; w: WorldState }[] = [];
    for (const dir of [-1, 1]) {
      const d = { left: dir < 0, right: dir > 0 };
      next.push({ n: run(node, world, (s) => ({ ...d, jump: false, ...(s < 0.12 ? {} : { left: false, right: false }) }), 0.12), w: world });
      for (const hold of [0.08, 0.35])
        next.push({ n: run(node, world, (s) => ({ ...d, jump: s < hold }), 0.05), w: world });
      // A jump straight up, then drifting across at the top.
      next.push({ n: run(node, world, (s) => ({ left: s > 0.2 && dir < 0, right: s > 0.2 && dir > 0, jump: s < 0.35 }), 0.05), w: world });
    }
    next.push({ n: run(node, world, (s) => ({ ...NONE, jump: s < 0.35 }), 0.05), w: world });
    next.push({ n: run(node, world, () => NONE, 0.5, 0.6), w: world });
    for (const lever of level.levers) {
      if (!nearLever(lever, bodyRect(node.body))) continue;
      reach.levers.add(lever.id);
      const levers = { ...node.levers, [lever.id]: !node.levers[lever.id] };
      const w = worldFor(levers, node.t, structuredClone(world));
      // Pull it, then wait for whatever it moves to get there.
      const n = run({ ...node, levers }, w, () => NONE, 2.5, 2.6);
      next.push({ n, w });
    }
    for (const { n, w } of next) {
      if (!n) continue;
      const k = key(n);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ node: n, world: w });
    }
  }
  return reach;
}
