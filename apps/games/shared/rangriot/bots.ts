/**
 * Rang Riot's computer critters (no React). Each has a brain that looks around a few
 * times a second (harder ones more often) and turns what it sees into an Input:
 *
 * - dodge: a throw or shot about to hit it makes it dash or step aside (harder ones see
 *   it coming more often, and swat it back when it's right in front);
 * - fetch: a dropped boomerang of its own, or a power-up nearby;
 * - fight: with its boomerang in hand and a clear line to someone, it winds up (longer
 *   for further) and throws where they're going; up close it swipes; with a sling or
 *   bolts it shoots; it drops traps when someone's near;
 * - otherwise it walks the shortest way to the nearest critter, portals included, and
 *   keeps off pits, armed traps and floor about to fall.
 */
import { TILE, isFloor, isPortal } from './maps';
import { CHARGE_TIME, R, RANG_SPEED_MAX, RANG_SPEED_MIN, TAP, centerOf, clearLine, indexAt, nextRing, random, type BotLevel, type Input, type RiotState } from './rules';
import { ringOf } from './maps';

interface Skill {
  /** Seconds between looks. */
  think: number;
  /** Chance to notice a throw coming. */
  dodge: number;
  /** How far off its aim can be, in radians. */
  aim: number;
  range: number;
  swat: number;
}

const SKILL: Record<BotLevel, Skill> = {
  easy: { think: 0.32, dodge: 0.25, aim: 0.4, range: 300, swat: 0 },
  medium: { think: 0.18, dodge: 0.6, aim: 0.18, range: 380, swat: 0.25 },
  hard: { think: 0.09, dodge: 0.88, aim: 0.07, range: 460, swat: 0.6 },
};

export interface Brain {
  level: BotLevel;
  rng: number;
  next: number;
  /** Seconds left holding RANG (a wind-up), and then a step with it let go. */
  hold: number;
  release: boolean;
  dash: boolean;
  fire: boolean;
  recall: boolean;
  /** Where to push the stick, and how far (0 to 1). */
  mx: number;
  my: number;
  strafe: number;
}

export function newBrain(level: BotLevel, seed: number): Brain {
  return { level, rng: seed | 0, next: 0, hold: 0, release: false, dash: false, fire: false, recall: false, mx: 0, my: 0, strafe: 1 };
}

/**
 * Steps from every tile to the nearest goal tile, walking (and through portals), keeping
 * off pits, walls, crates and `avoid`ed tiles. -1 where there's no way.
 */
export function fieldTo(s: RiotState, goals: number[], avoid: Set<number>): Int32Array {
  const g = s.grid;
  const dist = new Int32Array(g.w * g.h).fill(-1);
  const q: number[] = [];
  for (const i of goals) if (dist[i] === -1) (dist[i] = 0), q.push(i);
  // Portal tiles that lead to each tile.
  const into = new Map<number, number[]>();
  for (const [a, b] of s.portals) if (isPortal(g.tiles[a] ?? '')) into.set(b, [...(into.get(b) ?? []), a]);
  for (let h = 0; h < q.length; h++) {
    const u = q[h]!;
    const x = u % g.w;
    const near = [x > 0 ? u - 1 : -1, x < g.w - 1 ? u + 1 : -1, u - g.w, u + g.w, ...(into.get(u) ?? [])];
    for (const v of near) {
      if (v < 0 || v >= dist.length || dist[v] !== -1) continue;
      if (!isFloor(g.tiles[v]) || avoid.has(v)) continue;
      dist[v] = dist[u]! + 1;
      q.push(v);
    }
  }
  return dist;
}

/** Which way to push the stick to follow a field down from where the critter stands. */
function downhill(s: RiotState, field: Int32Array, x: number, y: number): { x: number; y: number } | null {
  const g = s.grid;
  const here = indexAt(g, x, y);
  const d0 = field[here] ?? -1;
  if (d0 === 0) return null;
  const tx = here % g.w;
  let best = -1;
  let bestD = d0 < 0 ? Infinity : d0;
  const cands = [tx > 0 ? here - 1 : -1, tx < g.w - 1 ? here + 1 : -1, here - g.w, here + g.w];
  for (const v of cands) {
    if (v < 0 || v >= field.length) continue;
    const d = field[v]!;
    if (d >= 0 && d < bestD) (bestD = d), (best = v);
  }
  if (best < 0) return null;
  const c = centerOf(g, best);
  // Aim for the next tile's middle, but cut toward it from the middle of this one so it
  // doesn't scrape corners.
  const hc = centerOf(g, here);
  const ox = x - hc.x;
  const oy = y - hc.y;
  let dx = c.x - x;
  let dy = c.y - y;
  if (c.x === hc.x) dx -= ox * 0.6;
  if (c.y === hc.y) dy -= oy * 0.6;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d };
}

export function botInput(s: RiotState, i: number, b: Brain, dt: number): Input {
  const me = s.critters[i]!;
  if (!me.alive || s.phase === 'over') return { x: 0, y: 0, rang: false, dash: false, fire: false };
  const k = SKILL[b.level];
  b.next -= dt;
  if (b.next <= 0 && b.hold <= 0 && !b.release) {
    b.next = k.think * (0.75 + random(b) * 0.5);
    think(s, i, b, k);
  }
  let rang = false;
  if (b.hold > 0) {
    b.hold -= dt;
    rang = true;
    if (b.hold <= 0) b.release = true;
  } else if (b.release) b.release = false;
  else if (b.recall) {
    rang = true;
    b.recall = false;
  }
  // Keep holding through the countdown? No: nothing to throw at yet.
  if (s.phase !== 'fight') rang = false;
  const out = { x: b.mx, y: b.my, rang, dash: b.dash, fire: b.fire };
  b.dash = false;
  b.fire = false;
  return out;
}

function think(s: RiotState, i: number, b: Brain, k: Skill) {
  const me = s.critters[i]!;
  const g = s.grid;
  b.mx = 0;
  b.my = 0;
  if (s.phase !== 'fight') return;

  // Tiles to keep off: armed traps, and floor about to fall.
  const avoid = new Set<number>();
  for (const t of s.traps) if (t.owner !== i || t.t > 0.5) avoid.add(indexAt(g, t.x, t.y));
  const ring = nextRing(s);
  if (ring !== null) g.tiles.forEach((_, idx) => ringOf(g, idx) <= ring && avoid.add(idx));
  avoid.delete(indexAt(g, me.x, me.y));

  // 1. Dodge.
  const threat = incoming(s, i);
  if (threat && random(b) < k.dodge) {
    // Step (or dash) across its path, to whichever side is open.
    const a = Math.atan2(threat.vy, threat.vx);
    const side = (threat.ox * Math.sin(a) - threat.oy * Math.cos(a) > 0 ? 1 : -1) * -1;
    const px = Math.cos(a + (side * Math.PI) / 2);
    const py = Math.sin(a + (side * Math.PI) / 2);
    const swatting = me.has && threat.front && random(b) < k.swat;
    if (swatting) {
      b.mx = -Math.cos(a) * 0.3;
      b.my = -Math.sin(a) * 0.3;
      b.hold = 0.04;
      return;
    }
    b.mx = px;
    b.my = py;
    if (me.dashCd <= 0 && threat.time < 0.3) b.dash = true;
    return;
  }

  // Who to go after: the nearest by walking distance.
  const fromMe = fieldTo(s, [indexAt(g, me.x, me.y)], new Set());
  let foe = -1;
  let foeSteps = Infinity;
  s.critters.forEach((o, j) => {
    if (j === i || !o.alive) return;
    const d = fromMe[indexAt(g, o.x, o.y)]!;
    const steps = d >= 0 ? d : 999 + Math.hypot(o.x - me.x, o.y - me.y) / TILE;
    if (steps < foeSteps) (foeSteps = steps), (foe = j);
  });

  // 2. Fetch a dropped boomerang.
  const mine = s.rangs.find((r) => r.owner === i && !r.ghost);
  if (!me.has && mine?.phase === 'down') {
    if (random(b) < 0.3) b.recall = true;
    return walkTo(s, b, [indexAt(g, mine.x, mine.y)], avoid, me);
  }

  if (foe < 0) return;
  const o = s.critters[foe]!;
  const dx = o.x - me.x;
  const dy = o.y - me.y;
  const dist = Math.hypot(dx, dy);
  const sight = clearLine(g, me.x, me.y, o.x, o.y);

  // 3. A power-up closer than the fight.
  let power = -1;
  let powerSteps = Infinity;
  for (const p of s.powers) {
    const d = fromMe[indexAt(g, p.x, p.y)]!;
    if (d >= 0 && d < powerSteps) (powerSteps = d), (power = indexAt(g, p.x, p.y));
  }
  const wantPower = power >= 0 && powerSteps <= 6 && (powerSteps * 2 < foeSteps || !sight);

  // 4. Fight.
  if (me.ammo && sight && dist < 520 && me.ammo.kind !== 'trap') {
    const a = aim(s, b, me, o, me.ammo.kind === 'sling' ? 680 : 760, k);
    b.mx = Math.cos(a) * 0.25;
    b.my = Math.sin(a) * 0.25;
    // It turns first, then shoots next look.
    if (Math.abs(angleTo(me.face, a)) < 0.3) b.fire = true;
    return;
  }
  if (me.ammo?.kind === 'trap' && dist < 160 && random(b) < 0.5) b.fire = true;
  if (me.has && dist < R * 2 + 34 && sight) {
    b.mx = dx / dist;
    b.my = dy / dist;
    if (Math.abs(angleTo(me.face, Math.atan2(dy, dx))) < 0.9) b.hold = 0.04;
    return;
  }
  if (me.has && sight && dist < k.range && !wantPower) {
    const charge = Math.min(1, Math.max(0.2, dist / k.range));
    const speed = RANG_SPEED_MIN + (RANG_SPEED_MAX - RANG_SPEED_MIN) * (0.25 + 0.75 * charge);
    const a = aim(s, b, me, o, speed, k);
    b.mx = Math.cos(a) * 0.3;
    b.my = Math.sin(a) * 0.3;
    b.hold = TAP + 0.02 + CHARGE_TIME * charge;
    return;
  }
  if (wantPower) return walkTo(s, b, [power], avoid, me);
  if (!me.has) {
    // Waiting for it to come back: keep some room, side to side.
    if (dist < 140 && sight) {
      b.strafe = random(b) < 0.1 ? -b.strafe : b.strafe;
      const a = Math.atan2(dy, dx) + Math.PI + b.strafe * 0.9;
      b.mx = Math.cos(a);
      b.my = Math.sin(a);
      if (dist < 70 && me.dashCd <= 0 && random(b) < 0.3) b.dash = true;
      return;
    }
    if (mine && mine.phase === 'out' && mine.t > 0.15 && random(b) < 0.15) b.recall = true;
  }
  walkTo(s, b, [indexAt(g, o.x, o.y)], avoid, me);
}

function walkTo(s: RiotState, b: Brain, goals: number[], avoid: Set<number>, me: { x: number; y: number }) {
  const field = fieldTo(s, goals, avoid);
  const d = downhill(s, field, me.x, me.y);
  if (d) {
    b.mx = d.x;
    b.my = d.y;
  } else {
    const c = centerOf(s.grid, goals[0]!);
    const dx = c.x - me.x;
    const dy = c.y - me.y;
    const n = Math.hypot(dx, dy) || 1;
    b.mx = dx / n;
    b.my = dy / n;
  }
}

const angleTo = (a: number, b: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/** Where to throw to meet a moving critter, give or take the brain's aim. */
function aim(s: RiotState, b: Brain, me: { x: number; y: number }, o: { x: number; y: number; vx: number; vy: number }, speed: number, k: Skill) {
  const d = Math.hypot(o.x - me.x, o.y - me.y);
  const t = d / speed;
  const lead = b.level === 'easy' ? 0.2 : b.level === 'medium' ? 0.6 : 0.9;
  const ax = o.x + o.vx * t * lead;
  const ay = o.y + o.vy * t * lead;
  void s;
  return Math.atan2(ay - me.y, ax - me.x) + (random(b) - 0.5) * 2 * k.aim;
}

/** The nearest throw or shot about to hit this critter in the next moment, if any. */
function incoming(s: RiotState, i: number) {
  const me = s.critters[i]!;
  let best: { vx: number; vy: number; ox: number; oy: number; time: number; front: boolean } | null = null;
  const look = (x: number, y: number, vx: number, vy: number, r: number) => {
    for (let t = 0; t <= 0.45; t += 0.05) {
      const px = x + vx * t - me.x;
      const py = y + vy * t - me.y;
      if (Math.hypot(px, py) < R + r + 6) {
        if (!best || t < best.time) {
          const front = Math.abs(angleTo(me.face, Math.atan2(y - me.y, x - me.x))) < 0.9;
          best = { vx, vy, ox: x - me.x, oy: y - me.y, time: t, front };
        }
        return;
      }
    }
  };
  for (const r of s.rangs) if (r.owner !== i && r.phase !== 'down') look(r.x, r.y, r.vx, r.vy, r.r);
  for (const sh of s.shots) if (sh.owner !== i || sh.bounces > 0) look(sh.x, sh.y, sh.vx, sh.vy, 5);
  return best as { vx: number; vy: number; ox: number; oy: number; time: number; front: boolean } | null;
}
