/**
 * Goat Sumo's rules (no React): two goats in a shrinking ring, on one phone laid flat
 * between two players (or one player against the computer).
 *
 * Each goat has an arrow that keeps turning. Hold your button and the arrow stops while
 * the goat winds up (the longer, the harder, up to a full charge); let go and it charges
 * the way the arrow points. Goats bounce off each other, the heavier and faster one
 * shoving harder. A goat whose middle leaves the ring falls out, and the other wins the
 * round; if both fall at once nobody does. The ring starts shrinking a few seconds in. Now
 * and then a golden clover sprouts: the goat that eats it is heavy (and big) for a while.
 * First to 3 rounds wins the match.
 *
 * `step` moves the world on by `dt` seconds with whether each player is holding their
 * button. It changes the state it's given (like the arcade games) and lists what happened
 * in `events`, for the page's sounds and sparks. The arena is ARENA units across, centered
 * on 0,0.
 */

export const ARENA = 240;
export const RING_START = 100;
export const RING_END = 52;
/** When the ring starts to shrink, and how long it takes to get to its smallest. */
export const SHRINK_AFTER = 5;
export const SHRINK_FOR = 30;
export const GOAT_R = 12;
/** The arrow's turn, in radians a second. */
export const SPIN = 2.8;
/** Seconds to a full charge. */
export const CHARGE_TIME = 0.8;
export const DASH_MIN = 70;
export const DASH_MAX = 230;
/** How fast goats slow down: speed is multiplied by e^(−FRICTION·seconds). */
export const FRICTION = 1.7;
export const BOUNCE = 0.95;
export const CLOVER_EVERY = 7;
export const CLOVER_R = 7;
export const HEAVY_FOR = 6;
export const HEAVY_MASS = 2;
export const COUNTDOWN = 2.4;
/** The pause after a round, before the next. */
export const BREATHER = 2;
export const TO_WIN = 3;

export interface Goat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where the arrow points, in radians (0 is along +x). */
  aim: number;
  /** Which way the arrow turns: 1 or −1. It flips after every charge. */
  spin: 1 | -1;
  /** 0 to 1 while winding up. */
  charge: number;
  holding: boolean;
  /** Seconds left being heavy from a clover. */
  heavy: number;
  out: boolean;
}

export type SumoEvent =
  | { k: 'dash'; goat: number; power: number }
  | { k: 'bump'; x: number; y: number; force: number }
  | { k: 'clover'; goat: number }
  | { k: 'sprout' }
  | { k: 'out'; goat: number }
  | { k: 'round'; winner: number | null }
  | { k: 'match'; winner: number }
  | { k: 'go' };

export type Phase = 'countdown' | 'fight' | 'point' | 'over';

export interface SumoState {
  phase: Phase;
  /** Seconds into this phase. */
  t: number;
  /** Seconds into this round's fight (the ring shrinks by it). */
  fight: number;
  round: number;
  ring: number;
  goats: [Goat, Goat];
  clover: { x: number; y: number } | null;
  /** Seconds to the next clover. */
  cloverIn: number;
  scores: [number, number];
  /** Who won the last round (null: both fell). */
  lastWinner: number | null;
  winner: number | null;
  seed: number;
  events: SumoEvent[];
}

/** A small seeded random number generator (mulberry32), kept in the state. */
function next(s: SumoState): number {
  let t = (s.seed = (s.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function startGoat(i: number): Goat {
  // Player 0 at the bottom (nearest the phone's bottom edge), 1 at the top.
  const y = i === 0 ? 45 : -45;
  return { x: 0, y, vx: 0, vy: 0, aim: i === 0 ? -Math.PI / 2 : Math.PI / 2, spin: i === 0 ? 1 : -1, charge: 0, holding: false, heavy: 0, out: false };
}

export function newMatch(seed: number): SumoState {
  return {
    phase: 'countdown',
    t: 0,
    fight: 0,
    round: 1,
    ring: RING_START,
    goats: [startGoat(0), startGoat(1)],
    clover: null,
    cloverIn: CLOVER_EVERY,
    scores: [0, 0],
    lastWinner: null,
    winner: null,
    seed,
    events: [],
  };
}

function newRound(s: SumoState): void {
  s.phase = 'countdown';
  s.t = 0;
  s.fight = 0;
  s.round++;
  s.ring = RING_START;
  s.goats = [startGoat(0), startGoat(1)];
  s.clover = null;
  s.cloverIn = CLOVER_EVERY;
}

export const massOf = (g: Goat) => (g.heavy > 0 ? HEAVY_MASS : 1);
export const radiusOf = (g: Goat) => (g.heavy > 0 ? GOAT_R * 1.35 : GOAT_R);

export function ringAt(fight: number): number {
  const k = Math.min(1, Math.max(0, (fight - SHRINK_AFTER) / SHRINK_FOR));
  return RING_START + (RING_END - RING_START) * k;
}

/** Moves the world on by `dt` seconds (keep it small: the page steps at most 1/30 s at a time). */
export function step(s: SumoState, dt: number, held: [boolean, boolean]): SumoState {
  s.events = [];
  s.t += dt;
  if (s.phase === 'over') return s;
  if (s.phase === 'countdown') {
    // Arrows turn during the countdown, so players can get a feel for them.
    for (const g of s.goats) g.aim = wrap(g.aim + g.spin * SPIN * dt);
    if (s.t >= COUNTDOWN) {
      s.phase = 'fight';
      s.t = 0;
      s.events.push({ k: 'go' });
    }
    return s;
  }
  if (s.phase === 'point') {
    // The goats slide on a little after the round, then the next begins.
    move(s, dt);
    if (s.t >= BREATHER) {
      if (s.winner !== null) s.phase = 'over';
      else newRound(s);
    }
    return s;
  }

  s.fight += dt;
  s.ring = ringAt(s.fight);
  s.goats.forEach((g, i) => {
    const hold = held[i]!;
    if (hold) {
      g.holding = true;
      g.charge = Math.min(1, g.charge + dt / CHARGE_TIME);
    } else if (g.holding) {
      // Let go: charge.
      const power = Math.max(0.15, g.charge);
      const speed = DASH_MIN + (DASH_MAX - DASH_MIN) * power;
      g.vx += Math.cos(g.aim) * speed;
      g.vy += Math.sin(g.aim) * speed;
      g.holding = false;
      g.charge = 0;
      g.spin = g.spin === 1 ? -1 : 1;
      s.events.push({ k: 'dash', goat: i, power });
    } else {
      g.aim = wrap(g.aim + g.spin * SPIN * dt);
    }
    if (g.heavy > 0) g.heavy = Math.max(0, g.heavy - dt);
  });
  move(s, dt);

  // The clover.
  s.cloverIn -= dt;
  if (!s.clover && s.cloverIn <= 0) {
    const a = next(s) * Math.PI * 2;
    const r = next(s) * s.ring * 0.55;
    s.clover = { x: Math.cos(a) * r, y: Math.sin(a) * r };
    s.events.push({ k: 'sprout' });
  }
  if (s.clover) {
    const c = s.clover;
    const eater = s.goats.findIndex((g) => Math.hypot(g.x - c.x, g.y - c.y) < radiusOf(g) + CLOVER_R);
    if (eater >= 0) {
      s.goats[eater]!.heavy = HEAVY_FOR;
      s.clover = null;
      s.cloverIn = CLOVER_EVERY;
      s.events.push({ k: 'clover', goat: eater });
    }
  }

  // Out of the ring?
  const out = s.goats.map((g) => Math.hypot(g.x, g.y) > s.ring);
  if (out[0] || out[1]) {
    s.goats.forEach((g, i) => {
      if (out[i]) {
        g.out = true;
        s.events.push({ k: 'out', goat: i });
      }
    });
    const winner = out[0] && out[1] ? null : out[0] ? 1 : 0;
    s.lastWinner = winner;
    if (winner !== null) s.scores[winner]++;
    s.events.push({ k: 'round', winner });
    if (winner !== null && s.scores[winner] >= TO_WIN) {
      s.winner = winner;
      s.events.push({ k: 'match', winner });
    }
    s.phase = 'point';
    s.t = 0;
    for (const g of s.goats) {
      g.holding = false;
      g.charge = 0;
    }
  }
  return s;
}

function move(s: SumoState, dt: number): void {
  const slow = Math.exp(-FRICTION * dt);
  for (const g of s.goats) {
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.vx *= slow;
    g.vy *= slow;
  }
  // Two goats meet: they bounce apart along the line between them.
  const [a, b] = s.goats;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const reach = radiusOf(a) + radiusOf(b);
  if (dist < reach) {
    const nx = dx / dist;
    const ny = dy / dist;
    const ma = massOf(a);
    const mb = massOf(b);
    // Push them apart so they don't overlap.
    const overlap = reach - dist;
    a.x -= nx * overlap * (mb / (ma + mb));
    a.y -= ny * overlap * (mb / (ma + mb));
    b.x += nx * overlap * (ma / (ma + mb));
    b.y += ny * overlap * (ma / (ma + mb));
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing > 0) {
      const j = ((1 + BOUNCE) * closing) / (1 / ma + 1 / mb);
      a.vx -= (j / ma) * nx;
      a.vy -= (j / ma) * ny;
      b.vx += (j / mb) * nx;
      b.vy += (j / mb) * ny;
      s.events.push({ k: 'bump', x: a.x + nx * radiusOf(a), y: a.y + ny * radiusOf(a), force: j });
    }
  }
}

const wrap = (a: number) => {
  const t = Math.PI * 2;
  return ((a % t) + t) % t;
};

/** The smallest turn from angle a to angle b, in radians (−π to π). */
export function turn(a: number, b: number): number {
  const d = wrap(b - a);
  return d > Math.PI ? d - Math.PI * 2 : d;
}

// ---------------------------------------------------------------------------------------
// The computer goat.

export type SumoLevel = 'easy' | 'medium' | 'hard';

/** What the computer's goat wants to do: where it would like to charge, and how hard. */
interface Plan {
  /** Where it wants the arrow to point. */
  want: number;
  /** How far off it may be and still go. */
  slack: number;
  /** How full a charge to wind up before letting go. */
  power: number;
}

function plan(s: SumoState, i: number, level: SumoLevel): Plan {
  const me = s.goats[i]!;
  const foe = s.goats[1 - i]!;
  const fromCenter = Math.hypot(me.x, me.y);
  const toCenter = Math.atan2(-me.y, -me.x);
  // Near the edge and drifting out: get back in.
  const danger = fromCenter > s.ring - GOAT_R * (level === 'hard' ? 3.2 : 2.2);
  if (danger) return { want: toCenter, slack: level === 'easy' ? 0.7 : 0.45, power: 0.55 };
  // Go for the clover if it's nearer than the foe.
  if (s.clover && level !== 'easy') {
    const dc = Math.hypot(s.clover.x - me.x, s.clover.y - me.y);
    if (dc < Math.hypot(foe.x - me.x, foe.y - me.y) * 0.8) return { want: Math.atan2(s.clover.y - me.y, s.clover.x - me.x), slack: 0.3, power: Math.min(1, dc / 140) };
  }
  // Ram the foe; a hard goat leads them, aiming a little outward to push them off.
  let tx = foe.x;
  let ty = foe.y;
  if (level === 'hard') {
    tx += foe.vx * 0.25;
    ty += foe.vy * 0.25;
  }
  return { want: Math.atan2(ty - me.y, tx - me.x), slack: level === 'easy' ? 0.55 : level === 'medium' ? 0.32 : 0.2, power: level === 'easy' ? 0.5 : 1 };
}

/**
 * Whether the computer's goat holds its button this frame. `rand` adds a little
 * hesitation for the easier levels.
 */
export function botHolds(s: SumoState, i: number, level: SumoLevel, rand: () => number): boolean {
  if (s.phase !== 'fight') return false;
  const me = s.goats[i]!;
  const p = plan(s, i, level);
  if (me.holding) return me.charge < p.power;
  // Still moving fast: wait for it to settle, unless in danger.
  const speed = Math.hypot(me.vx, me.vy);
  if (speed > (level === 'hard' ? 70 : 45) && Math.hypot(me.x, me.y) < s.ring - GOAT_R * 3) return false;
  const off = Math.abs(turn(me.aim, p.want));
  if (off > p.slack) return false;
  const hesitate = level === 'easy' ? 0.06 : level === 'medium' ? 0.25 : 0.9;
  return rand() < hesitate;
}
