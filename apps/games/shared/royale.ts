/**
 * Goat Royale's rules (no React): 2 to 4 goats brawling on a floating island, in real time.
 *
 * Each goat runs where its stick points. Hold the butt button to wind up (the goat slows
 * right down; the longer, the harder, up to a full charge) and let go to charge the way it
 * faces. A charging goat that rams another sends it flying, and the dizzier a goat is the
 * further it flies (every hit makes it dizzier; it shows as a percent). Goats that just
 * bump shove each other. Charging into a rock bonks your own head.
 *
 * A goat whose middle leaves the island falls and loses one of its LIVES; the last goat to
 * ram it (within KO_WINDOW seconds) gets the knock-out. It comes back after a moment in the
 * middle, all clear-headed, and can't be hit for a little while. The island starts
 * crumbling after SHRINK_AFTER seconds. Now and then a golden clover sprouts: the goat that
 * eats it is big and heavy for a while (it hits harder and flies less).
 *
 * The last goat with lives left wins; goats out place by how long they lasted. At
 * TIME_LIMIT the most lives wins, then the most knock-outs, then the least dizzy. `step` moves the world on by `dt` seconds with each
 * goat's input, changing the state it's given, and lists what happened in `events` for
 * the page's sounds and sparks. The island is centered on 0,0.
 */

export const ARENA = 320;
export const ISLAND_START = 128;
export const ISLAND_END = 62;
export const SHRINK_AFTER = 40;
export const SHRINK_FOR = 50;
export const TIME_LIMIT = 150;
export const LIVES = 3;
export const GOAT_R = 11;
export const WALK = 95;
/** Seconds to a full charge. */
export const CHARGE_TIME = 0.7;
export const DASH_MIN = 170;
export const DASH_MAX = 340;
export const DASH_FOR = 0.24;
export const COOLDOWN = 0.35;
/** Knock-back: a base, and more for every percent of dizziness. */
export const KNOCK_BASE = 75;
export const KNOCK_GROW = 2.6;
export const FRICTION = 2.2;
export const KO_WINDOW = 5;
export const FALL_FOR = 0.9;
export const RESPAWN_AFTER = 1.4;
export const SAFE_FOR = 1.6;
export const CLOVER_EVERY = 9;
export const CLOVER_R = 7;
export const HEAVY_FOR = 6;
export const COUNTDOWN = 3;
export const MAX_GOATS = 4;

export type BotLevel = 'easy' | 'medium' | 'hard';

/** What a player is doing: the stick (each −1 to 1) and whether the button is held. */
export interface Input {
  x: number;
  y: number;
  b: boolean;
}
export const IDLE: Input = { x: 0, y: 0, b: false };

export interface Goat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where it faces, in radians (0 is along +x). */
  face: number;
  /** 0 to 1 while winding up. */
  charge: number;
  holding: boolean;
  cooldown: number;
  /** Seconds left in a charge (it rams while this lasts). */
  dash: number;
  power: number;
  /** Seconds left reeling from a hit: it barely steers. */
  stun: number;
  /** Dizziness in percent: the more, the further it flies. */
  daze: number;
  heavy: number;
  lives: number;
  kos: number;
  /** Seconds since it fell off, or null while on the island. */
  fall: number | null;
  /** Seconds left that it can't be hit (just back on the island). */
  safe: number;
  lastHit: { by: number; at: number } | null;
  /** When it lost its last life (seconds into the fight), or null. */
  outAt: number | null;
}

export interface Rock {
  x: number;
  y: number;
  r: number;
}

export type RoyaleEvent =
  | { k: 'dash'; goat: number; power: number }
  | { k: 'hit'; goat: number; by: number; x: number; y: number; force: number }
  | { k: 'clash'; x: number; y: number }
  | { k: 'bump'; x: number; y: number }
  | { k: 'bonk'; goat: number }
  | { k: 'fall'; goat: number; by: number | null }
  | { k: 'back'; goat: number }
  | { k: 'clover'; goat: number }
  | { k: 'sprout' }
  | { k: 'crumble' }
  | { k: 'go' }
  | { k: 'over' };

export type Phase = 'countdown' | 'fight' | 'over';

export interface RoyaleState {
  phase: Phase;
  /** Seconds into this phase. */
  t: number;
  island: number;
  goats: Goat[];
  rocks: Rock[];
  clover: { x: number; y: number } | null;
  cloverIn: number;
  seed: number;
  events: RoyaleEvent[];
  /** Each goat's place at the end (1 is best; ties share), else null. */
  places: number[] | null;
}

/** A small seeded random number generator (mulberry32), kept in the state. */
function next(s: { seed: number }): number {
  let t = (s.seed = (s.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const len = (x: number, y: number) => Math.hypot(x, y);
export const radiusOf = (g: Goat) => GOAT_R * (g.heavy > 0 ? 1.3 : 1);
const massOf = (g: Goat) => (g.heavy > 0 ? 2 : 1);
export const onIsland = (g: Goat) => g.fall === null && g.lives > 0;

/** Where goat `i` of `n` starts: evenly round a circle, facing the middle. */
function spot(i: number, n: number) {
  const a = Math.PI / 2 + (i * Math.PI * 2) / n + (n === 2 ? 0 : Math.PI / 4);
  return { x: Math.cos(a) * 72, y: Math.sin(a) * 72, face: a + Math.PI };
}

function newGoat(i: number, n: number): Goat {
  const { x, y, face } = spot(i, n);
  return { x, y, vx: 0, vy: 0, face, charge: 0, holding: false, cooldown: 0, dash: 0, power: 0, stun: 0, daze: 0, heavy: 0, lives: LIVES, kos: 0, fall: null, safe: 0, lastHit: null, outAt: null };
}

export function newRoyale(goats: number, seed: number): RoyaleState {
  const s: RoyaleState = { phase: 'countdown', t: 0, island: ISLAND_START, goats: [], rocks: [], clover: null, cloverIn: CLOVER_EVERY / 2, seed, events: [], places: null };
  s.goats = Array.from({ length: goats }, (_, i) => newGoat(i, goats));
  // Three rocks, turned at random as a set, clear of where the goats start.
  const turn = next(s) * Math.PI * 2;
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * Math.PI * 2) / 3;
    const d = 40 + next(s) * 50;
    const r = 9 + next(s) * 6;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (s.goats.some((g) => len(g.x - x, g.y - y) < r + GOAT_R * 3)) continue;
    s.rocks.push({ x, y, r });
  }
  return s;
}

/** Moves the world on by `dt` seconds (call it with small steps: 1/120 is good). */
export function step(s: RoyaleState, inputs: Input[], dt: number): void {
  s.t += dt;
  if (s.phase === 'countdown') {
    if (s.t >= COUNTDOWN) {
      s.phase = 'fight';
      s.t = 0;
      s.events.push({ k: 'go' });
    }
    return;
  }
  if (s.phase === 'over') {
    // Goats still slide and fall after the end, for the show.
    for (const g of s.goats) move(s, g, IDLE, dt);
    return;
  }
  // The island crumbles.
  const before = s.island;
  s.island = ISLAND_START - (ISLAND_START - ISLAND_END) * Math.min(1, Math.max(0, (s.t - SHRINK_AFTER) / SHRINK_FOR));
  if (before === ISLAND_START && s.island < ISLAND_START) s.events.push({ k: 'crumble' });
  s.rocks = s.rocks.filter((r) => len(r.x, r.y) + r.r * 0.5 < s.island);

  s.goats.forEach((g, i) => control(s, g, i, inputs[i] ?? IDLE, dt));
  for (const g of s.goats) move(s, g, inputs[s.goats.indexOf(g)] ?? IDLE, dt);
  collide(s);
  clover(s, dt);
  falls(s, dt);
  finish(s);
}

function control(s: RoyaleState, g: Goat, i: number, input: Input, dt: number) {
  g.cooldown = Math.max(0, g.cooldown - dt);
  g.dash = Math.max(0, g.dash - dt);
  g.stun = Math.max(0, g.stun - dt);
  g.safe = Math.max(0, g.safe - dt);
  g.heavy = Math.max(0, g.heavy - dt);
  if (!onIsland(g)) {
    g.holding = false;
    g.charge = 0;
    return;
  }
  const mag = Math.min(1, len(input.x, input.y));
  if (mag > 0.25 && g.stun <= 0 && g.dash <= 0) g.face = Math.atan2(input.y, input.x);
  if (input.b && !g.holding && g.cooldown <= 0 && g.dash <= 0 && g.stun <= 0) {
    g.holding = true;
    g.charge = 0;
  }
  if (g.holding) {
    if (input.b) g.charge = Math.min(1, g.charge + dt / CHARGE_TIME);
    else {
      // Let go: charge!
      g.holding = false;
      g.power = 0.25 + 0.75 * g.charge;
      const speed = DASH_MIN + (DASH_MAX - DASH_MIN) * g.charge;
      g.vx = Math.cos(g.face) * speed;
      g.vy = Math.sin(g.face) * speed;
      g.dash = DASH_FOR;
      g.cooldown = COOLDOWN;
      g.charge = 0;
      s.events.push({ k: 'dash', goat: i, power: g.power });
    }
  }
}

function move(s: RoyaleState, g: Goat, input: Input, dt: number) {
  if (g.fall !== null || g.lives <= 0) {
    if (g.fall !== null) {
      // Falling: keeps drifting the way it went.
      g.x += g.vx * dt * 0.5;
      g.y += g.vy * dt * 0.5;
    }
    return;
  }
  const mag = Math.min(1, len(input.x, input.y));
  const want = s.phase === 'fight' && g.stun <= 0 && g.dash <= 0 ? WALK * (g.holding ? 0.25 : 1) : 0;
  const tx = mag > 0.15 ? (input.x / Math.max(mag, len(input.x, input.y))) * want * mag : 0;
  const ty = mag > 0.15 ? (input.y / Math.max(mag, len(input.x, input.y))) * want * mag : 0;
  // Running steers hard; a charge or a hit carries the goat, slowing with friction.
  if (g.dash > 0 || g.stun > 0 || (mag <= 0.15 && len(g.vx, g.vy) > WALK * 1.1)) {
    const f = Math.exp(-FRICTION * dt);
    g.vx *= f;
    g.vy *= f;
  } else {
    const k = Math.min(1, 10 * dt);
    g.vx += (tx - g.vx) * k;
    g.vy += (ty - g.vy) * k;
  }
  g.x += g.vx * dt;
  g.y += g.vy * dt;
  // Rocks: bounce off; charging into one bonks.
  for (const r of s.rocks) {
    const dx = g.x - r.x;
    const dy = g.y - r.y;
    const d = len(dx, dy) || 0.001;
    const min = r.r + radiusOf(g);
    if (d >= min) continue;
    const nx = dx / d;
    const ny = dy / d;
    g.x = r.x + nx * min;
    g.y = r.y + ny * min;
    const into = g.vx * nx + g.vy * ny;
    if (into < 0) {
      g.vx -= 1.7 * into * nx;
      g.vy -= 1.7 * into * ny;
    }
    if (g.dash > 0) {
      g.dash = 0;
      g.stun = 0.5;
      g.daze += 4;
      s.events.push({ k: 'bonk', goat: s.goats.indexOf(g) });
    }
  }
}

function collide(s: RoyaleState) {
  const n = s.goats.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const a = s.goats[i]!;
      const b = s.goats[j]!;
      if (!onIsland(a) || !onIsland(b)) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = len(dx, dy) || 0.001;
      const min = radiusOf(a) + radiusOf(b);
      if (d >= min) continue;
      const nx = dx / d;
      const ny = dy / d;
      // Pull them apart, the lighter one more.
      const push = (min - d) / (massOf(a) + massOf(b));
      a.x -= nx * push * massOf(b);
      a.y -= ny * push * massOf(b);
      b.x += nx * push * massOf(a);
      b.y += ny * push * massOf(a);
      const ramA = a.dash > 0 && b.safe <= 0;
      const ramB = b.dash > 0 && a.safe <= 0;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      if (ramA && ramB) {
        // Head to head: both reel back.
        for (const [g, sx] of [
          [a, -1],
          [b, 1],
        ] as const) {
          g.vx = nx * sx * KNOCK_BASE * 0.8;
          g.vy = ny * sx * KNOCK_BASE * 0.8;
          g.dash = 0;
          g.stun = 0.3;
          g.daze += 5;
        }
        s.events.push({ k: 'clash', x: mx, y: my });
      } else if (ramA || ramB) {
        const [h, w, hi, wi, sx] = ramA ? [a, b, i, j, 1] : [b, a, j, i, -1];
        ram(s, h, w, hi, wi, nx * sx, ny * sx);
      } else {
        // A bump: swap the push along the line between them.
        const ma = massOf(a);
        const mb = massOf(b);
        const va = a.vx * nx + a.vy * ny;
        const vb = b.vx * nx + b.vy * ny;
        if (va - vb <= 0) continue;
        const pa = ((ma - mb) * va + 2 * mb * vb) / (ma + mb);
        const pb = ((mb - ma) * vb + 2 * ma * va) / (ma + mb);
        a.vx += (pa - va) * nx;
        a.vy += (pa - va) * ny;
        b.vx += (pb - vb) * nx;
        b.vy += (pb - vb) * ny;
        if (va - vb > 60) s.events.push({ k: 'bump', x: mx, y: my });
      }
    }
}

/** Goat `h` rams goat `w`; (nx, ny) points from h to w. */
function ram(s: RoyaleState, h: Goat, w: Goat, hi: number, wi: number, nx: number, ny: number) {
  const power = h.power * (h.heavy > 0 ? 1.4 : 1);
  const force = (KNOCK_BASE + w.daze * KNOCK_GROW) * (0.45 + power) * (w.heavy > 0 ? 0.6 : 1);
  w.vx = nx * force;
  w.vy = ny * force;
  w.stun = 0.25 + Math.min(0.5, w.daze / 250);
  w.daze = Math.min(300, w.daze + 7 + 15 * power);
  w.holding = false;
  w.charge = 0;
  w.dash = 0;
  w.lastHit = { by: hi, at: s.t };
  h.vx *= 0.25;
  h.vy *= 0.25;
  h.dash = 0;
  s.events.push({ k: 'hit', goat: wi, by: hi, x: (h.x + w.x) / 2, y: (h.y + w.y) / 2, force });
}

function clover(s: RoyaleState, dt: number) {
  if (s.clover) {
    for (const [i, g] of s.goats.entries()) {
      if (!onIsland(g) || len(g.x - s.clover.x, g.y - s.clover.y) > radiusOf(g) + CLOVER_R) continue;
      g.heavy = HEAVY_FOR;
      s.clover = null;
      s.cloverIn = CLOVER_EVERY;
      s.events.push({ k: 'clover', goat: i });
      break;
    }
    return;
  }
  s.cloverIn -= dt;
  if (s.cloverIn > 0) return;
  for (let tries = 0; tries < 12; tries++) {
    const a = next(s) * Math.PI * 2;
    const d = next(s) * s.island * 0.6;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (s.rocks.some((r) => len(r.x - x, r.y - y) < r.r + CLOVER_R + 4)) continue;
    if (s.goats.some((g) => onIsland(g) && len(g.x - x, g.y - y) < radiusOf(g) + CLOVER_R + 6)) continue;
    s.clover = { x, y };
    s.events.push({ k: 'sprout' });
    return;
  }
  s.cloverIn = 1;
}

function falls(s: RoyaleState, dt: number) {
  for (const [i, g] of s.goats.entries()) {
    if (g.fall === null) {
      if (g.lives <= 0) continue;
      if (len(g.x, g.y) <= s.island) continue;
      g.fall = 0;
      g.lives--;
      if (g.lives === 0) g.outAt = s.t;
      g.holding = false;
      g.charge = 0;
      const by = g.lastHit && s.t - g.lastHit.at <= KO_WINDOW ? g.lastHit.by : null;
      if (by !== null && by !== i) s.goats[by]!.kos++;
      s.events.push({ k: 'fall', goat: i, by });
      continue;
    }
    g.fall += dt;
    if (g.lives > 0 && g.fall >= FALL_FOR + RESPAWN_AFTER) {
      // Back in the middle, clear of everyone else.
      let best = { x: 0, y: 0, room: -1 };
      for (let k = 0; k < 10; k++) {
        const a = next(s) * Math.PI * 2;
        const d = next(s) * s.island * 0.35;
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d;
        const room = Math.min(99, ...s.goats.filter((o) => o !== g && onIsland(o)).map((o) => len(o.x - x, o.y - y)), ...s.rocks.map((r) => len(r.x - x, r.y - y) - r.r));
        if (room > best.room) best = { x, y, room };
      }
      Object.assign(g, { x: best.x, y: best.y, vx: 0, vy: 0, fall: null, daze: 0, stun: 0, dash: 0, safe: SAFE_FOR, lastHit: null, face: Math.atan2(-best.y, -best.x || 1) });
      s.events.push({ k: 'back', goat: i });
    }
  }
}

function finish(s: RoyaleState) {
  const standing = s.goats.filter((g) => g.lives > 0);
  if (standing.length > 1 && s.t < TIME_LIMIT) return;
  // Wait for the last fall to finish before calling it.
  if (s.goats.some((g) => g.fall !== null && g.fall < FALL_FOR && g.lives <= 0)) return;
  s.phase = 'over';
  s.t = 0;
  // Goats still in: most lives, then knock-outs, then the least dizzy. Goats out: the last out first.
  const score = s.goats.map((g) => (g.lives > 0 ? 1e6 + g.lives * 10000 + g.kos * 100 - Math.min(99, g.daze / 3) : (g.outAt ?? -1)));
  s.places = score.map((x) => 1 + score.filter((y) => y > x).length);
  s.events.push({ k: 'over' });
}

/** Seconds of the fight left (for the clock). */
export const timeLeft = (s: RoyaleState) => (s.phase === 'fight' ? Math.max(0, TIME_LIMIT - s.t) : s.phase === 'countdown' ? TIME_LIMIT : 0);

// ---------------------------------------------------------------------------------------
// Computer goats: get between a goat and the middle, then ram it toward the edge.

export interface Brain {
  level: BotLevel;
  seed: number;
  /** Seconds until it thinks again (a slower goat reacts later). */
  think: number;
  target: number | null;
  /** How long to wind up this time. */
  windUp: number;
  last: Input;
}

export const newBrain = (level: BotLevel, seed: number): Brain => ({ level, seed, think: 0, target: null, windUp: 0.5, last: IDLE });

const REACT: Record<BotLevel, number> = { easy: 0.28, medium: 0.14, hard: 0.06 };

export function botInput(s: RoyaleState, i: number, brain: Brain, dt: number): Input {
  const me = s.goats[i]!;
  if (!onIsland(me) || s.phase !== 'fight') return IDLE;
  brain.think -= dt;
  // Mid wind-up it keeps its plan, only checking when to let go.
  if (me.holding) {
    const t = brain.target !== null ? s.goats[brain.target] : undefined;
    const far = !t || !onIsland(t) || len(t.x - me.x, t.y - me.y) > 120;
    const aim = t ? Math.atan2(t.y - me.y, t.x - me.x) : me.face;
    // Hard lets go early if someone is about to ram it.
    const threat = brain.level === 'hard' && s.goats.some((o) => o !== me && onIsland(o) && o.dash > 0 && len(o.x - me.x, o.y - me.y) < 60);
    if (me.charge * CHARGE_TIME >= brain.windUp || far || threat) return { x: Math.cos(aim) * 0.3, y: Math.sin(aim) * 0.3, b: false };
    return { x: Math.cos(aim) * 0.3, y: Math.sin(aim) * 0.3, b: true };
  }
  if (brain.think > 0) return brain.last;
  brain.think = REACT[brain.level] * (0.6 + next(brain) * 0.8);
  const out = decide(s, i, brain);
  brain.last = out;
  return out;
}

function decide(s: RoyaleState, i: number, brain: Brain): Input {
  const me = s.goats[i]!;
  const fromMid = len(me.x, me.y);
  // Near the edge: back to the middle first.
  const margin = brain.level === 'easy' ? 18 : 30;
  if (fromMid > s.island - margin) return { x: -me.x / fromMid, y: -me.y / fromMid, b: false };
  // Dodge a goat charging at us (medium sometimes, hard always).
  if (brain.level !== 'easy')
    for (const o of s.goats) {
      if (o === me || !onIsland(o) || !(o.dash > 0 || (o.holding && o.charge > 0.5))) continue;
      const dx = me.x - o.x;
      const dy = me.y - o.y;
      const d = len(dx, dy);
      const toward = (Math.cos(o.face) * dx + Math.sin(o.face) * dy) / (d || 1);
      if (d < 90 && toward > 0.85 && (brain.level === 'hard' || next(brain) < 0.4)) {
        // Step aside, toward the middle's side.
        let px = -Math.sin(o.face);
        let py = Math.cos(o.face);
        if (px * -me.x + py * -me.y < 0) (px = -px), (py = -py);
        return { x: px, y: py, b: false };
      }
    }
  // Pick a target now and then: the nearest, or (hard) the one nearest the edge.
  const others = s.goats.map((g, k) => ({ g, k })).filter(({ g, k }) => k !== i && onIsland(g) && g.safe <= 0);
  if (!others.length) return { x: -me.x / (fromMid || 1) * 0.3, y: -me.y / (fromMid || 1) * 0.3, b: false };
  if (brain.target === null || !others.some((o) => o.k === brain.target) || next(brain) < 0.08) {
    // A little noise, so goats starting the same distance apart don't all pick the same one.
    const rank = ({ g }: { g: Goat }) => len(g.x - me.x, g.y - me.y) - (brain.level === 'hard' ? len(g.x, g.y) * 0.9 + g.daze * 0.3 : 0) + next(brain) * 25;
    brain.target = others.reduce((a, b) => (rank(b) < rank(a) ? b : a)).k;
  }
  const t = s.goats[brain.target]!;
  const tMid = len(t.x, t.y) || 1;
  const outX = t.x / tMid;
  const outY = t.y / tMid;
  // Where to stand: between the target and the middle.
  const back = radiusOf(t) + radiusOf(me) + 22;
  const sx = t.x - outX * back;
  const sy = t.y - outY * back;
  const toT = { x: t.x - me.x, y: t.y - me.y };
  const dT = len(toT.x, toT.y);
  const lined = (toT.x * outX + toT.y * outY) / (dT || 1);
  const ready = me.cooldown <= 0 && me.dash <= 0 && me.stun <= 0;
  const want = brain.level === 'easy' ? 0.2 : brain.level === 'medium' ? 0.4 : 0.5;
  if (ready && dT < 85 && (lined > want || dT < 34)) {
    // Just enough wind-up to reach it (a long wind-up leaves a goat open); easy guesses.
    const needed = Math.min(1, Math.max(0, (dT * 3.4 - DASH_MIN) / (DASH_MAX - DASH_MIN))) * CHARGE_TIME;
    brain.windUp = brain.level === 'easy' ? 0.1 + next(brain) * 0.3 : brain.level === 'medium' ? needed + next(brain) * 0.25 : needed + 0.04 + Math.min(0.15, t.daze / 600);
    return { x: toT.x / (dT || 1) * 0.3, y: toT.y / (dT || 1) * 0.3, b: true };
  }
  const gx = sx - me.x;
  const gy = sy - me.y;
  const g = len(gx, gy) || 1;
  // Don't walk off the island on the way round.
  let mx = gx / g;
  let my = gy / g;
  const ahead = len(me.x + mx * 25, me.y + my * 25);
  if (ahead > s.island - 20) {
    mx -= me.x / fromMid;
    my -= me.y / fromMid;
  }
  if (brain.level === 'easy') {
    mx += (next(brain) - 0.5) * 0.8;
    my += (next(brain) - 0.5) * 0.8;
  }
  const m = len(mx, my) || 1;
  return { x: mx / m, y: my / m, b: false };
}
