/**
 * Star Slice's rules, without a browser (no React). Coordinates match a canvas: x grows right, y grows
 * down. The page draws whatever this state says; it does not run the rules itself.
 *
 * A seeded generator tosses stars (and sometimes a moon, a comet, or a rock) up from
 * the bottom. Gravity brings them back. A slice is a line segment or a tap against a
 * circle. Slicing a star counts toward the level. Slicing a rock, or letting a star
 * fall off the bottom, costs a heart.
 */
import { HEARTS, levelConfig, MAX_LEVEL, type LevelConfig } from './levels';

/** Play field in its own units. The canvas scales this to the screen. */
export const FIELD_W = 100;
export const FIELD_H = 160;

/** How high a toss climbs, in field units, before gravity wins. */
const RISE = 108;
export const SLICE_LIFE = 0.6;
const STAR_COLORS = 5;

export type Kind = 'star' | 'comet' | 'moon' | 'rock';
export type Phase = 'play' | 'paused' | 'won' | 'lost';

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Body {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Set when sliced. The halves show until SLICE_LIFE seconds have passed. */
  slicedAt: number | null;
  /** Angle of the cut, radians. */
  cut: number;
  /** Which star color to draw. Rocks ignore it. */
  color: number;
  /** How much this adds to the level target. Rocks are 0. */
  worth: number;
  /** Its own fall, from how hard it was thrown, when the sky speeds up while it flies (`ramp`). */
  g?: number;
}

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 1 when it appears, 0 when it is gone. */
  life: number;
  color: number;
}

export interface Speck {
  x: number;
  y: number;
  /** 0 to 1, used for size and brightness. */
  s: number;
}

export interface Game {
  level: number;
  rng: number;
  time: number;
  bodies: Body[];
  sparks: Spark[];
  nextId: number;
  hearts: number;
  /** Sum of worth of sliced stars, moons, and comets. */
  sliced: number;
  tossed: number;
  /** Seconds until the next toss is allowed. */
  spawnIn: number;
  phase: Phase;
  specks: Speck[];
  /** Set by `endless`: the target never ends the round, only the hearts running out. */
  endless?: true;
  /** Set by `steadySky`: the tosses' own generator, apart from `rng`. */
  skyRng?: number;
  /** Set by `ramp`: seconds for the sky to climb a level. */
  ramp?: number;
}

/** Ways to play a level other than to its target. Without them, a level plays as it always has. */
export interface GameOptions {
  /** Keep tossing past the target: the round ends only when the hearts run out. */
  endless?: boolean;
  /**
   * The tosses come from their own generator, so the sky is the same however you slice:
   * the same things come up in the same order, from the same places, as fast.
   */
  steadySky?: boolean;
  /** Hearts to start with, instead of HEARTS: 1 for sudden death. */
  hearts?: number;
  /**
   * The sky speeds up as the round goes on: every `ramp` seconds it plays like the next
   * level (faster throws, more at once, more rocks), one more stays in the air every 15
   * seconds, and the tosses come closer together, down to half the gap. It goes by the round's clock, so everyone's sky climbs together.
   */
  ramp?: number;
}

/** How a ramping sky's gaps shrink: to this share of the level's, at the most. */
const RAMP_GAP_MIN = 0.5;
/** Seconds for a ramping sky's gaps to get there. */
const RAMP_GAP_S = 60;

/** Seconds for a ramping sky to keep one more in the air, past what its level allows. */
const RAMP_MORE_S = 15;
/** The most a ramping sky keeps in the air at once. */
const RAMP_MAX_BATCH = 9;

/**
 * What the sky plays like now: the level's, or for a ramping sky, as far as it has climbed,
 * with one more in the air every RAMP_MORE_S seconds, so it keeps getting busier after
 * the levels' own numbers stop growing.
 */
function skyConfig(game: Game): LevelConfig {
  if (!game.ramp) return levelConfig(game.level)!;
  const cfg = levelConfig(Math.min(MAX_LEVEL, game.level + Math.floor(game.time / game.ramp)))!;
  return { ...cfg, batch: Math.min(RAMP_MAX_BATCH, cfg.batch + Math.floor(game.time / RAMP_MORE_S)) };
}

/** The gap before the next toss, shrinking as a ramping sky goes on. */
function gapNow(game: Game, cfg: LevelConfig): number {
  const gap = spawnGap(cfg);
  return game.ramp ? gap * Math.max(RAMP_GAP_MIN, 1 - game.time / RAMP_GAP_S) : gap;
}

const RADIUS: Record<Kind, number> = { star: 6.2, comet: 6, moon: 8.2, rock: 7 };

/** One mulberry32 step. `value` is in [0, 1). */
export function nextRandom(state: number): { value: number; state: number } {
  let a = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: a >>> 0 };
}

/**
 * What the next toss is. `index` counts from 0. A rock roll happens first, so a
 * bonus never replaces a rock. Level 1 is stars only.
 */
export function nextToss(
  cfg: LevelConfig,
  rng: number,
  index: number,
): { kind: Kind; worth: number; color: number; rng: number } {
  const rock = nextRandom(rng);
  if (rock.value < cfg.rockChance) return { kind: 'rock', worth: 0, color: -1, rng: rock.state };
  if (cfg.level >= 4 && index % 12 === 11) return { kind: 'moon', worth: 3, color: 0, rng: rock.state };
  if (cfg.level >= 2 && index % 7 === 6) return { kind: 'comet', worth: 2, color: 1, rng: rock.state };
  const color = nextRandom(rock.state);
  return { kind: 'star', worth: 1, color: Math.floor(color.value * STAR_COLORS) % STAR_COLORS, rng: color.state };
}

/** True when the segment comes within `r` of the circle's center, endpoints included. */
export function segmentHitsCircle(x1: number, y1: number, x2: number, y2: number, cx: number, cy: number, r: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let px: number;
  let py: number;
  if (len2 === 0) {
    px = cx - x1;
    py = cy - y1;
  } else {
    const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / len2));
    px = cx - (x1 + t * dx);
    py = cy - (y1 + t * dy);
  }
  return px * px + py * py <= r * r;
}

export function pointHitsCircle(x: number, y: number, cx: number, cy: number, r: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

export function createGame(level: number, seed: number, options: GameOptions = {}): Game {
  const cfg = levelConfig(level);
  if (!cfg) throw new Error(`No level ${level}`);
  let rng = seed >>> 0;
  const specks: Speck[] = [];
  for (let i = 0; i < 36; i++) {
    const x = nextRandom(rng);
    const y = nextRandom(x.state);
    const s = nextRandom(y.state);
    rng = s.state;
    specks.push({ x: x.value * FIELD_W, y: y.value * FIELD_H * 0.92, s: s.value });
  }
  const game: Game = {
    level,
    rng,
    time: 0,
    bodies: [],
    sparks: [],
    nextId: 1,
    hearts: options.hearts !== undefined && options.hearts >= 1 ? Math.floor(options.hearts) : HEARTS,
    sliced: 0,
    tossed: 0,
    spawnIn: 0.22,
    phase: 'play',
    specks,
  };
  if (options.endless) game.endless = true;
  // Its own seed, from the level's: the same level and seed give the same sky.
  if (options.steadySky) game.skyRng = nextRandom(rng ^ 0x5bd1e995).state;
  if (options.ramp !== undefined && options.ramp > 0) game.ramp = options.ramp;
  return game;
}

/** Drop a body in by hand. Tests use this; a normal game uses spawning. */
export function place(
  game: Game,
  spec: { kind: Kind; x: number; y: number; vx?: number; vy?: number; r?: number; worth?: number },
): Body {
  const body: Body = {
    id: game.nextId++,
    kind: spec.kind,
    x: spec.x,
    y: spec.y,
    vx: spec.vx ?? 0,
    vy: spec.vy ?? 0,
    r: spec.r ?? RADIUS[spec.kind],
    slicedAt: null,
    cut: 0,
    color: spec.kind === 'rock' ? -1 : 0,
    worth: spec.worth ?? worthOf(spec.kind),
  };
  game.bodies.push(body);
  return body;
}

export function setPaused(game: Game, paused: boolean): void {
  if (game.phase === 'won' || game.phase === 'lost') return;
  game.phase = paused ? 'paused' : 'play';
}

/**
 * Slice whatever a swipe crosses, and the topmost body under a tap. No effect unless
 * the round is being played.
 */
export function cut(game: Game, input: { swipe?: Segment; tap?: Point }): void {
  if (game.phase !== 'play') return;
  if (input.swipe) {
    const swipe = input.swipe;
    for (const body of game.bodies) {
      if (body.slicedAt !== null) continue;
      if (segmentHitsCircle(swipe.x1, swipe.y1, swipe.x2, swipe.y2, body.x, body.y, body.r)) slice(game, body, swipe);
    }
  }
  if (input.tap) {
    let hit: Body | null = null;
    for (const body of game.bodies) {
      if (body.slicedAt !== null) continue;
      if (pointHitsCircle(input.tap.x, input.tap.y, body.x, body.y, body.r)) hit = body;
    }
    if (hit) slice(game, hit, null);
  }
  settle(game);
}

/** Advance the round. Large gaps are split so a hidden tab cannot tunnel through. */
export function step(game: Game, dt: number): void {
  if (!(dt > 0) || game.phase === 'paused') return;
  let left = dt;
  while (left > 0) {
    const sliceDt = Math.min(left, 0.05);
    if (game.phase === 'play') tick(game, sliceDt);
    else finale(game, sliceDt);
    left -= sliceDt;
  }
}

function worthOf(kind: Kind): number {
  if (kind === 'moon') return 3;
  if (kind === 'comet') return 2;
  if (kind === 'rock') return 0;
  return 1;
}

function gravity(speed: number): number {
  return (speed * speed) / (2 * RISE);
}

function spawnGap(cfg: LevelConfig): number {
  return Math.max(0.32, 1.2 - (cfg.batch - 1) * 0.22);
}

function settle(game: Game): void {
  if (game.phase !== 'play') return;
  const target = levelConfig(game.level)!.target;
  if (game.sliced >= target && !game.endless) game.phase = 'won';
  else if (game.hearts <= 0) game.phase = 'lost';
}

function slice(game: Game, body: Body, swipe: Segment | null): void {
  body.slicedAt = game.time;
  if (swipe) {
    const dx = swipe.x2 - swipe.x1;
    const dy = swipe.y2 - swipe.y1;
    body.cut = dx * dx + dy * dy < 1e-8 ? 0 : Math.atan2(dy, dx);
  } else {
    const roll = nextRandom(game.rng);
    game.rng = roll.state;
    body.cut = roll.value * Math.PI;
  }
  if (body.kind === 'rock') game.hearts = Math.max(0, game.hearts - 1);
  else game.sliced += body.worth;
  burst(game, body);
}

function burst(game: Game, body: Body): void {
  for (let i = 0; i < 8; i++) {
    const ang = nextRandom(game.rng);
    const spd = nextRandom(ang.state);
    game.rng = spd.state;
    const a = ang.value * Math.PI * 2;
    const speed = 12 + spd.value * 30;
    game.sparks.push({
      x: body.x,
      y: body.y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: 1,
      color: body.color,
    });
  }
  if (game.sparks.length > 80) game.sparks.splice(0, game.sparks.length - 80);
}

function tick(game: Game, dt: number): void {
  game.time += dt;
  const cfg = skyConfig(game);
  const g = gravity(cfg.speed);
  for (const body of game.bodies) {
    if (body.slicedAt !== null) continue;
    body.vy += (body.g ?? g) * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    if (body.x < body.r) {
      body.x = body.r;
      body.vx = Math.abs(body.vx);
    } else if (body.x > FIELD_W - body.r) {
      body.x = FIELD_W - body.r;
      body.vx = -Math.abs(body.vx);
    }
  }
  game.bodies = game.bodies.filter((body) => {
    if (body.slicedAt !== null) return game.time - body.slicedAt < SLICE_LIFE;
    // Fully past the bottom, and on the way down. A toss starts below the edge
    // with vy still upward, and that must not cost a heart.
    if (body.y - body.r > FIELD_H && body.vy > 0) {
      if (body.kind !== 'rock') game.hearts = Math.max(0, game.hearts - 1);
      return false;
    }
    return true;
  });
  fadeSparks(game, dt);
  settle(game);
  if (game.phase !== 'play') return;
  game.spawnIn = Math.max(-0.05, game.spawnIn - dt);
  const alive = game.bodies.filter((body) => body.slicedAt === null).length;
  if (alive < cfg.batch && game.spawnIn <= 0) {
    spawn(game, cfg);
    game.spawnIn = gapNow(game, cfg);
  }
}

function finale(game: Game, dt: number): void {
  game.time += dt;
  fadeSparks(game, dt);
  game.bodies = game.bodies.filter((body) => body.slicedAt === null || game.time - body.slicedAt < SLICE_LIFE);
}

function fadeSparks(game: Game, dt: number): void {
  for (const spark of game.sparks) {
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.life -= dt * 1.8;
  }
  game.sparks = game.sparks.filter((spark) => spark.life > 0);
}

function spawn(game: Game, cfg: LevelConfig): void {
  const toss = nextToss(cfg, game.skyRng ?? game.rng, game.tossed);
  const xRoll = nextRandom(toss.rng);
  const vxRoll = nextRandom(xRoll.state);
  const jit = nextRandom(vxRoll.state);
  if (game.skyRng !== undefined) game.skyRng = jit.state;
  else game.rng = jit.state;
  const r = RADIUS[toss.kind];
  const margin = r + 6;
  game.bodies.push({
    id: game.nextId++,
    kind: toss.kind,
    x: margin + xRoll.value * (FIELD_W - margin * 2),
    y: FIELD_H + r + 1,
    vx: (vxRoll.value * 2 - 1) * 18,
    vy: -cfg.speed * (0.94 + jit.value * 0.12),
    r,
    slicedAt: null,
    cut: 0,
    color: toss.color,
    worth: toss.worth,
    ...(game.ramp ? { g: gravity(cfg.speed) } : {}),
  });
  game.tossed += 1;
}

export interface SliceHalf {
  /** Shift along the cut line, in field units. */
  offsetX: number;
  /** Shift perpendicular to the cut line, in field units. */
  offsetY: number;
  /** Outward tilt in radians as the piece falls away. */
  tilt: number;
  /** Opacity, fading out over SLICE_LIFE. */
  alpha: number;
  /** Clipping rectangle in the half's own frame, meeting the cut line at y = 0. */
  clipRect: { x: number; y: number; w: number; h: number };
}

/**
 * Placement, clip, and fade for one half of a sliced body in the cut's coordinate frame
 * (x along the swipe, y perpendicular to it). Clipping in the half's own frame ensures
 * each piece is a genuine half of the shape rather than a whole copy.
 */
export function sliceHalf(age: number, r: number, side: -1 | 1): SliceHalf {
  const clampedAge = Math.max(0, age);
  const progress = Math.min(1, clampedAge / SLICE_LIFE);
  const gap = Math.min(Math.max(r * 1.05, 6), clampedAge * 18);
  const clipExtent = Math.max(40, r * 5);
  return {
    offsetX: side * gap * 0.14,
    offsetY: side * gap,
    tilt: side * progress * 0.38,
    alpha: Math.max(0, 1 - progress * 0.85),
    clipRect: {
      x: -clipExtent,
      y: side < 0 ? -clipExtent : 0,
      w: clipExtent * 2,
      h: clipExtent,
    },
  };
}
