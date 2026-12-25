/**
 * Buzzy Bee: a chubby little bee flies through a meadow, flapping between tree trunks
 * covered in flowers. Tap to flap; each pair of trunks you fly through is one point.
 * This file is the rules: the bee's flight, the trunks, collisions and the score. No React.
 *
 * The meadow is WORLD_H tall and WORLD_W wide, in its own units; the page scales it to
 * the screen. x grows to the right, y grows downward. Time moves in small fixed steps
 * (STEP_MS), so the same taps at the same moments always play the same run.
 *
 * Before the first flap the bee bobs gently in place (`ready`). A tap starts the run
 * (`play`); hitting a trunk, the ground or (gently) the top ends it (`over`).
 *
 * `ramp` (Quest's race only, never the game's own page): from trunk RAMP_FROM the meadow
 * scrolls a little faster and the trunks come a little closer together, up to RAMP_SPEED
 * and RAMP_SPACING by trunk RAMP_TO. It goes by trunks passed, so the same seed still gives
 * every bee, and a TV's `glide`, the same meadow.
 */
import { Dice } from './arcade';

export const WORLD_W = 360;
export const WORLD_H = 560;
/** The grass along the bottom. */
export const GROUND_H = 64;
export const GROUND_Y = WORLD_H - GROUND_H;

export const BEE_X = 104;
/** The bee's body, as drawn (half width and half height). */
export const BEE_RX = 17;
export const BEE_RY = 14;
/** The bee's hitbox: a little smaller than it looks, so near misses feel fair. */
export const HIT_RX = 12.5;
export const HIT_RY = 10.5;

export const GRAVITY = 1500;
export const FLAP_SPEED = -430;
export const MAX_FALL = 640;

export const TRUNK_W = 66;
/** How far apart the trunks come, center to center. */
export const TRUNK_GAP_X = 215;
/** How fast the meadow scrolls past, in units a second. */
export const SCROLL_SPEED = 132;
/** The first trunk starts this far to the right, so there's a moment to get going. */
const FIRST_TRUNK_X = WORLD_W + 60;
/** How far one gap's middle can be from the last one's. */
const REACH = 150;

/** The ramp (`BeeOptions.ramp`): from this many trunks… */
export const RAMP_FROM = 25;
/** …to this many, where it stops getting harder… */
export const RAMP_TO = 60;
/** …the meadow speeding up to this many times as fast, and the trunks this much as far apart. */
export const RAMP_SPEED = 1.35;
export const RAMP_SPACING = 0.8;

export const STEP_MS = 1000 / 120;

export type BeePhase = 'ready' | 'play' | 'over';

export interface Trunk {
  id: number;
  /** Left edge. */
  x: number;
  /** The middle of the gap. */
  gapY: number;
  /** Half the gap's height. */
  gapHalf: number;
  /** Whether the bee has flown past it. */
  passed: boolean;
  /** Which flowers grow on it (0–3), for drawing. */
  look: number;
}

export type BeeEvent =
  | { type: 'flap' }
  | { type: 'score'; score: number; x: number; y: number }
  | { type: 'bonk'; what: 'trunk' | 'ground' | 'sky' };

export interface BeeOptions {
  /** Faster and closer from trunk RAMP_FROM (Quest's race). */
  ramp?: boolean;
}

export interface BeeState {
  seed: number;
  /** See `BeeOptions.ramp`. */
  ramp: boolean;
  phase: BeePhase;
  /** Time since the run started, in ms. */
  t: number;
  /** Time since the page opened, for the ready bob and the wings. */
  clock: number;
  y: number;
  vy: number;
  /** Tilt, in radians, for drawing. */
  angle: number;
  trunks: Trunk[];
  nextId: number;
  score: number;
  /** How far the meadow has scrolled, for the parallax background. */
  scrolled: number;
  /** Where the bee hit, for the bonk. */
  bonkAt: number | null;
  events: BeeEvent[];
  /** Leftover time not yet stepped. */
  acc: number;
}

/** The gap's half height: roomy at first, a touch tighter later, never mean. */
export function gapHalfFor(score: number): number {
  return Math.max(76, 88 - Math.max(0, score - 5) * 0.8);
}

/** How far along the ramp the meadow is, 0 to 1: always 0 without one. */
function rampOf(s: Pick<BeeState, 'ramp' | 'score'>): number {
  if (!s.ramp) return 0;
  return Math.min(1, Math.max(0, (s.score - RAMP_FROM) / (RAMP_TO - RAMP_FROM)));
}

/** How fast the meadow scrolls past now, in units a second. */
export function scrollSpeed(s: Pick<BeeState, 'ramp' | 'score'>): number {
  const r = rampOf(s);
  return r === 0 ? SCROLL_SPEED : SCROLL_SPEED * (1 + (RAMP_SPEED - 1) * r);
}

/** How far apart the trunks come now, center to center. */
export function trunkSpacing(s: Pick<BeeState, 'ramp' | 'score'>): number {
  const r = rampOf(s);
  return r === 0 ? TRUNK_GAP_X : TRUNK_GAP_X * (1 - (1 - RAMP_SPACING) * r);
}

export function newRun(seed: number, options: BeeOptions = {}): BeeState {
  return {
    seed,
    ramp: options.ramp === true,
    phase: 'ready',
    t: 0,
    clock: 0,
    y: WORLD_H * 0.44,
    vy: 0,
    angle: 0,
    trunks: [],
    nextId: 1,
    score: 0,
    scrolled: 0,
    bonkAt: null,
    events: [],
    acc: 0,
  };
}

function addTrunk(s: BeeState, x: number) {
  const dice = new Dice(s);
  const half = gapHalfFor(s.score);
  const margin = 70;
  const lo = margin + half;
  const hi = GROUND_Y - margin - half;
  const prev = s.trunks[s.trunks.length - 1];
  let gapY = lo + dice.next() * (hi - lo);
  // Don't jump too far from the last gap, so every gap can be reached.
  if (prev) {
    // With trunks coming quicker, a little less far, so the bee still has time to get there.
    const r = rampOf(s);
    const reach = r === 0 ? REACH : REACH * Math.sqrt((trunkSpacing(s) / scrollSpeed(s)) / (TRUNK_GAP_X / SCROLL_SPEED));
    gapY = Math.max(prev.gapY - reach, Math.min(prev.gapY + reach, gapY));
    gapY = Math.max(lo, Math.min(hi, gapY));
  }
  s.trunks.push({ id: s.nextId++, x, gapY, gapHalf: half, passed: false, look: dice.int(4) });
}

/** Tap: flap up. The first flap starts the run. Does nothing once it's over. */
export function flap(s: BeeState) {
  if (s.phase === 'over') return;
  if (s.phase === 'ready') {
    s.phase = 'play';
    addTrunk(s, FIRST_TRUNK_X);
  }
  s.vy = FLAP_SPEED;
  s.events.push({ type: 'flap' });
}

/** Moves the game on by `ms` milliseconds, in fixed steps. */
export function step(s: BeeState, ms: number) {
  s.acc += Math.max(0, Math.min(100, ms));
  while (s.acc >= STEP_MS) {
    s.acc -= STEP_MS;
    tick(s, STEP_MS / 1000);
  }
}

function tick(s: BeeState, dt: number) {
  s.clock += dt * 1000;
  if (s.phase === 'ready') {
    s.y = WORLD_H * 0.44 + Math.sin(s.clock / 260) * 9;
    s.angle = Math.sin(s.clock / 260) * 0.08;
    s.scrolled += dt * SCROLL_SPEED * 0.35;
    return;
  }
  if (s.phase === 'over') {
    // The bee tumbles down to the grass.
    if (s.y + BEE_RY < GROUND_Y) {
      s.vy = Math.min(MAX_FALL, s.vy + GRAVITY * dt);
      s.y = Math.min(GROUND_Y - BEE_RY, s.y + s.vy * dt);
      s.angle = Math.min(Math.PI / 2, s.angle + dt * 5);
    }
    return;
  }

  s.t += dt * 1000;
  s.vy = Math.min(MAX_FALL, s.vy + GRAVITY * dt);
  s.y += s.vy * dt;
  const target = s.vy < 0 ? -0.35 : Math.min(1.2, (s.vy / MAX_FALL) * 1.3);
  s.angle += (target - s.angle) * Math.min(1, dt * 9);

  // The top of the sky: bump, don't die.
  if (s.y - HIT_RY < 0) {
    s.y = HIT_RY;
    if (s.vy < 0) s.vy = 0;
  }

  scroll(s, dt);

  if (s.y + HIT_RY >= GROUND_Y) {
    s.y = GROUND_Y - HIT_RY;
    return bonk(s, 'ground');
  }
  for (const p of s.trunks) {
    if (hitsTrunk(s.y, p)) return bonk(s, 'trunk');
  }
}

/** The meadow moves on under the bee: trunks slide past, new ones come, and those she's past count. */
function scroll(s: BeeState, dt: number) {
  const dx = scrollSpeed(s) * dt;
  s.scrolled += dx;
  for (const p of s.trunks) p.x -= dx;
  s.trunks = s.trunks.filter((p) => p.x + TRUNK_W > -40);
  const last = s.trunks[s.trunks.length - 1];
  const spacing = trunkSpacing(s);
  if (!last || last.x <= WORLD_W + 60 - spacing) addTrunk(s, (last ? last.x : WORLD_W) + spacing);

  for (const p of s.trunks) {
    if (!p.passed && p.x + TRUNK_W < BEE_X - HIT_RX) {
      p.passed = true;
      s.score += 1;
      s.events.push({ type: 'score', score: s.score, x: p.x + TRUNK_W, y: p.gapY });
    }
  }
}

/**
 * Only the meadow, `ms` into a run: the trunks as a bee who never bumps would see them,
 * and the trunks she'd have passed as the score. The same seed and time give every page
 * the same meadow (a TV drawing everyone's bees in one). Call it with a run that's
 * started (`flap` once) and growing times; it steps as `step` does.
 */
export function glide(s: BeeState, ms: number) {
  while (s.t + STEP_MS <= ms) {
    s.t += STEP_MS;
    scroll(s, STEP_MS / 1000);
  }
}

function bonk(s: BeeState, what: 'trunk' | 'ground') {
  s.phase = 'over';
  s.bonkAt = s.t;
  s.vy = what === 'trunk' ? -160 : 0;
  s.events.push({ type: 'bonk', what });
}

/** Whether the bee's hitbox (an ellipse) touches a trunk's top or bottom part, or the flowers on their ends. */
export function hitsTrunk(y: number, p: Pick<Trunk, 'x' | 'gapY' | 'gapHalf'>): boolean {
  if (BEE_X + HIT_RX <= p.x || BEE_X - HIT_RX >= p.x + TRUNK_W) return false;
  // Nearest point of the trunk's x-range to the bee, to round the corners a little.
  const nx = Math.max(p.x, Math.min(p.x + TRUNK_W, BEE_X));
  const ddx = (BEE_X - nx) / HIT_RX;
  const slack = Math.sqrt(Math.max(0, 1 - ddx * ddx));
  const top = y - HIT_RY * slack;
  const bottom = y + HIT_RY * slack;
  return top < p.gapY - p.gapHalf || bottom > p.gapY + p.gapHalf;
}

/** How long the run lasted, in seconds. */
export const runSeconds = (s: BeeState) => s.t / 1000;
