/**
 * Gatecrash's rules: a band of little archers marches up a road on its own. The player
 * only steers left and right: through the gate that grows the band most, round the
 * spikes and the swinging blade, in front of a crate to shoot it open. Bandits charge
 * and fight, and the Gatekeeper waits at the end of the road. No React, no DOM: the page
 * (src/games/gatecrash/) runs `step` on a fixed clock and draws what it leaves.
 *
 * The road runs along z (forward, in road units) and across x, from -ROAD to ROAD. The
 * band is a crowd of `band` archers around (x, z). Everything is decided by the band's
 * center and the crowd's shape (`bandLayout`), so the same level and the same steering
 * always end the same way.
 */

/** Half the road's width. */
export const ROAD = 3;
/** The rules' clock: `step` runs in ticks of this many seconds. */
export const TICK = 1 / 60;
/** The most archers a band can have. */
export const MAX_BAND = 999;
/** The most archers drawn (and used for the crowd's shape); past this the crowd just looks full. */
export const DRAW_MAX = 150;
/** How fast the band slides across the road, in units a second. */
export const SIDE_SPEED = 13;
/** How far an arrow flies. */
export const RANGE = 22;
/** Arrow speed. */
export const ARROW_SPEED = 42;
/** Seconds between volleys. */
export const VOLLEY = 0.35;
/** Damage each archer does a second, before bow upgrades. */
export const DPS_EACH = 0.2;
/** Arrows drawn in one volley, at most. */
export const VOLLEY_ARROWS = 6;
/** Arrow hits on a charging gate for each +1. */
export const HITS_PER_CHARGE = 3;
/** The most a charging gate can grow. */
export const CHARGE_CAP = 15;
/** How close bandits come before they charge. */
export const CHARGE_DIST = 9;
/** Bandits' charging speed. */
export const BANDIT_SPEED = 7;
/** How fast a fight goes: archers (and bandits) lost a second, at least. */
export const FIGHT_RATE = 14;

/** A gate: add (or take away) archers, multiply, or divide. */
export type GateOp = { op: 'add'; amount: number; charge?: boolean } | { op: 'mul'; factor: number } | { op: 'div'; divisor: number };

/** What a level holds, before it's played (levels.ts makes them). */
export type ThingSpec =
  | { kind: 'gates'; z: number; gates: GateOp[] }
  | { kind: 'bandits'; z: number; x: number; count: number }
  | { kind: 'spikes'; z: number; x0: number; x1: number }
  | { kind: 'blade'; z: number; cx: number; amp: number; period: number; phase: number }
  | { kind: 'crate'; z: number; x: number; hp: number; prize: { coins: number } | { recruits: number } };

export interface LevelPlan {
  level: number;
  /** Where the Gatekeeper stands. */
  length: number;
  /** Marching speed, units a second. */
  speed: number;
  things: ThingSpec[];
  /** The Gatekeeper's strength. */
  bossHp: number;
}

export interface GateState {
  spec: GateOp;
  /** Arrow hits taken (a charging gate grows by one every HITS_PER_CHARGE). */
  hits: number;
}

export type Thing =
  | { id: number; kind: 'gates'; z: number; gates: GateState[]; passed: number | null }
  | { id: number; kind: 'bandits'; z: number; x: number; count: number; start: number; wounds: number; charging: boolean }
  | { id: number; kind: 'spikes'; z: number; x0: number; x1: number; hit: number | null }
  | { id: number; kind: 'blade'; z: number; cx: number; amp: number; period: number; phase: number; hit: number | null }
  | { id: number; kind: 'crate'; z: number; x: number; hp: number; maxHp: number; prize: { coins: number } | { recruits: number }; open: boolean };

export interface Arrow {
  x: number;
  z: number;
  /** Where it was let go, so it falls once it has flown RANGE. */
  from: number;
  dmg: number;
}

/** Something that just happened, for the page to show (a number popping up, a hit). */
export type GameEvent =
  | { kind: 'gate'; x: number; z: number; before: number; after: number; label: string }
  | { kind: 'loss'; x: number; z: number; lost: number; cause: 'spikes' | 'blade' }
  | { kind: 'crate'; x: number; z: number; prize: { coins: number } | { recruits: number } }
  | { kind: 'bandits-down'; x: number; z: number }
  | { kind: 'fight' }
  | { kind: 'won' }
  | { kind: 'lost' };

export type Phase = 'ready' | 'run' | 'fight' | 'boss' | 'won' | 'lost';

export interface Game {
  plan: LevelPlan;
  phase: Phase;
  /** Seconds since the start. */
  t: number;
  /** Ticks run. */
  ticks: number;
  x: number;
  z: number;
  /** Where the player is steering to. */
  target: number;
  band: number;
  /** The most the band has been. */
  peak: number;
  things: Thing[];
  arrows: Arrow[];
  boss: { z: number; hp: number; maxHp: number; wounds: number };
  /** The bandits being fought, by id. */
  fighting: number | null;
  /** Losses owed in a fight, a little each tick. */
  fightDebt: number;
  nextVolley: number;
  /** Arrow damage multiplier (bow upgrades). */
  power: number;
  /** Coins picked up on the road this run (crates, bandits beaten). */
  coins: number;
  /** Bandits beaten, by arrows or in a fight. */
  felled: number;
  /** Archers left when the Gatekeeper fell. */
  leftover: number;
  events: GameEvent[];
  rand: () => number;
}

/** A small seeded random number generator (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What a gate does to a band of `n`, with `bonus` from arrows on a charging gate. */
export function applyGate(gate: GateOp, n: number, bonus = 0): number {
  let next: number;
  if (gate.op === 'add') next = n + gate.amount + (gate.charge ? bonus : 0);
  else if (gate.op === 'mul') next = n * gate.factor;
  else next = Math.ceil(n / gate.divisor);
  return Math.max(0, Math.min(MAX_BAND, Math.floor(next)));
}

/** What arrows have added to a charging gate. */
export const chargeBonus = (g: GateState) => (g.spec.op === 'add' && g.spec.charge ? Math.min(CHARGE_CAP, Math.floor(g.hits / HITS_PER_CHARGE)) : 0);

/** A gate's sign as it stands now: "+12", "−5", "×2", "÷3". */
export function gateLabel(spec: GateOp, bonus = 0): string {
  if (spec.op === 'mul') return `×${spec.factor}`;
  if (spec.op === 'div') return `÷${spec.divisor}`;
  const n = spec.amount + (spec.charge ? bonus : 0);
  return n >= 0 ? `+${n}` : `−${-n}`;
}

/** Whether a gate would grow a band of `n`: good, bad or neither. */
export function gateMood(spec: GateOp, n: number, bonus = 0): 'good' | 'bad' | 'same' {
  const after = applyGate(spec, n, bonus);
  return after > n ? 'good' : after < n ? 'bad' : 'same';
}

/** Which of a row's `count` gates covers x. */
export function gateAt(x: number, count: number): number {
  const i = Math.floor(((x + ROAD) / (2 * ROAD)) * count);
  return Math.max(0, Math.min(count - 1, i));
}

/** The middle of a row's gate i. */
export const gateCenter = (i: number, count: number) => -ROAD + ((i + 0.5) * 2 * ROAD) / count;

const layouts = new Map<number, { dx: number; dz: number }[]>();

/**
 * Where each archer stands around the band's center: a sunflower spiral, packed tighter
 * as the band grows so even a big crowd fits through one gate.
 */
export function bandLayout(n: number): { dx: number; dz: number }[] {
  const k = Math.max(1, Math.min(DRAW_MAX, Math.floor(n)));
  const cached = layouts.get(k);
  if (cached) return cached;
  const spacing = Math.min(0.3, 1.25 / Math.sqrt(k));
  const out: { dx: number; dz: number }[] = [];
  for (let i = 0; i < k; i++) {
    const r = spacing * Math.sqrt(i);
    const a = i * 2.399963;
    out.push({ dx: r * Math.cos(a), dz: r * Math.sin(a) * 0.8 });
  }
  layouts.set(k, out);
  return out;
}

/** How wide the crowd is, from its center to its edge. */
export function bandRadius(n: number): number {
  const k = Math.max(1, Math.min(DRAW_MAX, Math.floor(n)));
  return Math.min(0.3, 1.25 / Math.sqrt(k)) * Math.sqrt(k - 1) + 0.22;
}

/** How wide a group of bandits is. */
export const banditRadius = (count: number) => Math.min(ROAD, bandRadius(count) + 0.1);

/** How far across the band's center can go, so the crowd stays on the road. */
export const sideLimit = (n: number) => Math.max(0, ROAD - 0.15 - bandRadius(n) * 0.85);

/** Where a swinging blade is at time t: back and forth, evenly (no trig, so every phone agrees). */
export function bladeX(b: { cx: number; amp: number; period: number; phase: number }, t: number): number {
  const u = (((t / b.period + b.phase) % 1) + 1) % 1;
  const tri = u < 0.5 ? u * 4 - 1 : 3 - u * 4;
  return b.cx + b.amp * tri;
}

/** The blade's half width. */
export const BLADE_HALF = 0.75;
/** A crate's half width. */
export const CRATE_HALF = 0.6;

/** How many of a band of n stand within [x0, x1] when its center is at x. */
export function caughtIn(n: number, x: number, x0: number, x1: number): number {
  const layout = bandLayout(n);
  let inside = 0;
  for (const p of layout) {
    const px = x + p.dx;
    if (px > x0 - 0.12 && px < x1 + 0.12) inside++;
  }
  if (inside === 0) return 0;
  return Math.max(1, Math.round((n * inside) / layout.length));
}

export interface Start {
  /** Archers at the start (the band upgrade adds to it). */
  band: number;
  /** Arrow damage multiplier (the bow upgrade). */
  power: number;
  /** Seeds the arrows' spread. */
  seed?: number;
}

export function createGame(plan: LevelPlan, start: Start): Game {
  let id = 0;
  const things: Thing[] = plan.things.map((s): Thing => {
    id++;
    switch (s.kind) {
      case 'gates':
        return { id, kind: 'gates', z: s.z, gates: s.gates.map((spec) => ({ spec, hits: 0 })), passed: null };
      case 'bandits':
        return { id, kind: 'bandits', z: s.z, x: s.x, count: s.count, start: s.count, wounds: 0, charging: false };
      case 'spikes':
        return { id, kind: 'spikes', z: s.z, x0: s.x0, x1: s.x1, hit: null };
      case 'blade':
        return { id, kind: 'blade', z: s.z, cx: s.cx, amp: s.amp, period: s.period, phase: s.phase, hit: null };
      case 'crate':
        return { id, kind: 'crate', z: s.z, x: s.x, hp: s.hp, maxHp: s.hp, prize: s.prize, open: false };
    }
  });
  const band = Math.max(1, Math.min(MAX_BAND, Math.floor(start.band)));
  return {
    plan,
    phase: 'ready',
    t: 0,
    ticks: 0,
    x: 0,
    z: 0,
    target: 0,
    band,
    peak: band,
    things,
    arrows: [],
    boss: { z: plan.length, hp: plan.bossHp, maxHp: plan.bossHp, wounds: 0 },
    fighting: null,
    fightDebt: 0,
    nextVolley: 0.2,
    power: start.power,
    coins: 0,
    felled: 0,
    leftover: 0,
    events: [],
    rand: makeRng(start.seed ?? plan.level * 7919 + 13),
  };
}

/** Starts the march (the first drag, tap or key). */
export function begin(g: Game) {
  if (g.phase === 'ready') g.phase = 'run';
}

/** Steers toward x (kept on the road). */
export function steerTo(g: Game, x: number) {
  const lim = sideLimit(g.band);
  g.target = Math.max(-lim, Math.min(lim, x));
}

/** Runs one tick of the rules. */
export function step(g: Game) {
  if (g.phase === 'ready' || g.phase === 'won' || g.phase === 'lost') return;
  const dt = TICK;
  g.t += dt;
  g.ticks++;

  // Slide across toward the target.
  const lim = sideLimit(g.band);
  g.target = Math.max(-lim, Math.min(lim, g.target));
  const dx = g.target - g.x;
  const move = SIDE_SPEED * dt;
  g.x = Math.abs(dx) <= move ? g.target : g.x + Math.sign(dx) * move;

  shoot(g, dt);

  if (g.phase === 'fight') {
    fight(g, dt);
    return;
  }
  if (g.phase === 'boss') {
    fightBoss(g, dt);
    return;
  }

  // March.
  const z0 = g.z;
  g.z = Math.min(g.boss.z - 1.4, g.z + g.plan.speed * dt);
  for (const th of g.things) cross(g, th, z0);
  if (g.phase !== 'run') return;
  if (g.z >= g.boss.z - 1.4) {
    g.phase = 'boss';
    g.fightDebt = 0;
    g.events.push({ kind: 'fight' });
  }
}

function cross(g: Game, th: Thing, z0: number) {
  if (th.kind === 'bandits') {
    if (th.count <= 0) return;
    const gap = th.z - g.z;
    if (gap < CHARGE_DIST) {
      th.charging = true;
      th.z = Math.max(g.z + 0.9, th.z - BANDIT_SPEED * TICK);
      th.x += Math.max(-BANDIT_SPEED * TICK, Math.min(BANDIT_SPEED * TICK, g.x - th.x));
    }
    if (th.z - g.z <= 1.0 + bandRadius(g.band) * 0.6 + banditRadius(th.count) * 0.5 && g.phase === 'run') {
      g.phase = 'fight';
      g.fighting = th.id;
      g.fightDebt = 0;
      g.events.push({ kind: 'fight' });
    }
    return;
  }
  if (!(z0 < th.z && g.z >= th.z)) return;
  if (th.kind === 'gates') {
    if (th.passed !== null) return;
    const i = gateAt(g.x, th.gates.length);
    const gate = th.gates[i]!;
    const before = g.band;
    const after = applyGate(gate.spec, before, chargeBonus(gate));
    th.passed = i;
    g.events.push({ kind: 'gate', x: gateCenter(i, th.gates.length), z: th.z, before, after, label: gateLabel(gate.spec, chargeBonus(gate)) });
    setBand(g, after);
  } else if (th.kind === 'spikes') {
    const lost = caughtIn(g.band, g.x, th.x0, th.x1);
    th.hit = lost;
    if (lost > 0) {
      g.events.push({ kind: 'loss', x: g.x, z: th.z, lost, cause: 'spikes' });
      setBand(g, g.band - lost);
    }
  } else if (th.kind === 'blade') {
    const bx = bladeX(th, g.t);
    const lost = caughtIn(g.band, g.x, bx - BLADE_HALF, bx + BLADE_HALF);
    th.hit = lost;
    if (lost > 0) {
      g.events.push({ kind: 'loss', x: g.x, z: th.z, lost, cause: 'blade' });
      setBand(g, g.band - lost);
    }
  }
  // A crate you walk past unopened is just left behind.
}

function setBand(g: Game, n: number) {
  g.band = Math.max(0, Math.min(MAX_BAND, Math.floor(n)));
  g.peak = Math.max(g.peak, g.band);
  if (g.band <= 0) lose(g);
}

function lose(g: Game) {
  if (g.phase === 'lost' || g.phase === 'won') return;
  g.phase = 'lost';
  g.arrows = [];
  g.events.push({ kind: 'lost' });
}

function shoot(g: Game, dt: number) {
  // Let a volley go.
  if (g.t >= g.nextVolley && g.band > 0) {
    g.nextVolley = g.t + VOLLEY;
    const layout = bandLayout(g.band);
    const k = Math.min(VOLLEY_ARROWS, g.band);
    const total = g.band * DPS_EACH * g.power * VOLLEY;
    for (let i = 0; i < k; i++) {
      const p = layout[Math.floor(g.rand() * Math.min(layout.length, 40))]!;
      const z = g.z + p.dz + 0.3;
      g.arrows.push({ x: g.x + p.dx, z, from: z, dmg: total / k });
    }
  }
  // Fly them, and see what they hit.
  const kept: Arrow[] = [];
  for (const a of g.arrows) {
    const z0 = a.z;
    a.z += ARROW_SPEED * dt;
    if (!hit(g, a, z0) && a.z - a.from < RANGE) kept.push(a);
  }
  g.arrows = kept;
}

/** Whether an arrow that flew from z0 to a.z struck something (and does the damage). */
function hit(g: Game, a: Arrow, z0: number): boolean {
  // The nearest thing it crossed takes it.
  let best: Thing | null = null;
  for (const th of g.things) {
    if (th.z <= z0 - 1 || th.z > a.z) continue;
    if (best && th.z >= best.z) continue;
    if (th.kind === 'gates') {
      if (th.passed !== null) continue;
      const gate = th.gates[gateAt(a.x, th.gates.length)]!;
      if (gate.spec.op === 'add' && gate.spec.charge && chargeBonus(gate) < CHARGE_CAP) best = th;
    } else if (th.kind === 'bandits') {
      if (th.count > 0 && Math.abs(a.x - th.x) <= banditRadius(th.count)) best = th;
    } else if (th.kind === 'crate') {
      if (!th.open && th.z > g.z && Math.abs(a.x - th.x) <= CRATE_HALF) best = th;
    }
  }
  if (best) {
    if (best.kind === 'gates') best.gates[gateAt(a.x, best.gates.length)]!.hits++;
    else if (best.kind === 'bandits') {
      best.wounds += a.dmg;
      while (best.wounds >= 1 && best.count > 0) {
        best.wounds -= 1;
        best.count--;
        g.felled++;
      }
      if (best.count <= 0) {
        g.coins += Math.ceil(best.start / 3);
        g.events.push({ kind: 'bandits-down', x: best.x, z: best.z });
        if (g.fighting === best.id) endFight(g);
      }
    } else if (best.kind === 'crate') {
      best.hp -= a.dmg;
      if (best.hp <= 0) {
        best.open = true;
        g.events.push({ kind: 'crate', x: best.x, z: best.z, prize: best.prize });
        if ('coins' in best.prize) g.coins += best.prize.coins;
        else setBand(g, g.band + best.prize.recruits);
      }
    }
    return true;
  }
  // Or the Gatekeeper, across the whole road.
  if (g.boss.hp > 0 && g.boss.z > z0 && g.boss.z <= a.z) {
    g.boss.wounds += a.dmg;
    while (g.boss.wounds >= 1 && g.boss.hp > 0) {
      g.boss.wounds -= 1;
      g.boss.hp--;
    }
    if (g.boss.hp <= 0) win(g);
    return true;
  }
  return false;
}

function endFight(g: Game) {
  g.fighting = null;
  if (g.phase === 'fight') g.phase = 'run';
}

/** Archers and bandits fall one for one, quickly, until one side is gone. */
function fight(g: Game, dt: number) {
  const th = g.things.find((t) => t.id === g.fighting);
  if (!th || th.kind !== 'bandits' || th.count <= 0) {
    endFight(g);
    return;
  }
  th.z = Math.max(g.z + 0.9, th.z - BANDIT_SPEED * dt);
  g.fightDebt += Math.max(FIGHT_RATE, (g.band + th.count) * 1.2) * dt;
  while (g.fightDebt >= 1 && g.band > 0 && th.count > 0) {
    g.fightDebt -= 1;
    th.count--;
    g.felled++;
    setBand(g, g.band - 1);
  }
  if (g.phase === 'lost') return;
  if (th.count <= 0) {
    g.coins += Math.ceil(th.start / 3);
    g.events.push({ kind: 'bandits-down', x: th.x, z: th.z });
    endFight(g);
  }
}

function fightBoss(g: Game, dt: number) {
  g.fightDebt += Math.max(FIGHT_RATE, (g.band + g.boss.hp) * 0.9) * dt;
  while (g.fightDebt >= 1 && g.band > 0 && g.boss.hp > 0) {
    g.fightDebt -= 1;
    g.boss.hp--;
    setBand(g, g.band - 1);
    if (g.boss.hp <= 0 && g.band > 0) win(g);
  }
  // A band that hits as its last archer falls still loses.
}

function win(g: Game) {
  if (g.phase === 'won' || g.phase === 'lost') return;
  g.phase = 'won';
  g.leftover = g.band;
  g.arrows = [];
  g.events.push({ kind: 'won' });
}

/** How far along the road the band is, 0 to 1. */
export const progress = (g: Game) => Math.max(0, Math.min(1, g.z / Math.max(1, g.boss.z - 1.4)));

/** The things ahead of the band that a player (or the computer) steers for, nearest first. */
export function ahead(g: Game, within: number): Thing[] {
  return g.things.filter((t) => t.z > g.z && t.z - g.z <= within).sort((a, b) => a.z - b.z);
}

/**
 * A computer player, for making and testing levels: it steers into the gate that leaves
 * the biggest band (or the smallest, with `worst`), round spikes and blades, and in
 * front of crates with recruits. It never waits for a charging gate to grow.
 */
export function autopilot(g: Game, worst = false): number {
  for (const th of ahead(g, 30)) {
    if (th.kind === 'gates' && th.passed === null) {
      let pick = 0;
      let pickN = worst ? Infinity : -Infinity;
      th.gates.forEach((gate, i) => {
        const n = applyGate(gate.spec, g.band, chargeBonus(gate));
        if (worst ? n < pickN : n > pickN) {
          pick = i;
          pickN = n;
        }
      });
      return gateCenter(pick, th.gates.length);
    }
    if (th.kind === 'spikes' && th.z - g.z < 16) return safeFrom(g, th.x0, th.x1);
    if (th.kind === 'blade' && th.z - g.z < 16) {
      const when = g.t + (th.z - g.z) / g.plan.speed;
      const bx = bladeX(th, when);
      return safeFrom(g, bx - BLADE_HALF - 0.4, bx + BLADE_HALF + 0.4);
    }
    if (th.kind === 'crate' && !th.open && 'recruits' in th.prize && th.z - g.z < 24) return th.x;
  }
  return g.target;
}

/** The place across the road that keeps the most of the band clear of [x0, x1]. */
function safeFrom(g: Game, x0: number, x1: number): number {
  const lim = sideLimit(g.band);
  let best = g.x;
  let bestLost = Infinity;
  for (let i = 0; i <= 24; i++) {
    const x = -lim + (2 * lim * i) / 24;
    const lost = caughtIn(g.band, x, x0, x1) * 10 + Math.abs(x - g.x) * 0.01;
    if (lost < bestLost) {
      bestLost = lost;
      best = x;
    }
  }
  return best;
}

/** Plays a level to the end with the autopilot (for levels.ts and the tests). */
export function autoplay(plan: LevelPlan, start: Start, opts: { worst?: boolean; stopAtBoss?: boolean } = {}): Game {
  const g = createGame(plan, start);
  begin(g);
  for (let i = 0; i < 60 * 600 && g.phase !== 'won' && g.phase !== 'lost'; i++) {
    if (opts.stopAtBoss && g.phase === 'boss') break;
    steerTo(g, autopilot(g, opts.worst));
    step(g);
    g.events.length = 0;
  }
  return g;
}
