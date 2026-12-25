/**
 * Turkey Trot: Fred, a chubby turkey, runs right across an autumn farm that speeds up as he
 * goes, an endless runner. Jump the hay bales, fences and pumpkins (alone or in small
 * clusters); hawks come later at three heights: jump the low ones, duck or jump the middle
 * ones, run under the high ones. One hit ends the run, and the score is how far he got,
 * in metres. This file is the rules: Fred's running and
 * jumping, the course, collisions and the score. No React.
 *
 * The field is WORLD_W wide and WORLD_H tall, in its own units; the page scales it to the
 * screen. x grows to the right. Heights (`y`) are measured up from the ground, so Fred's
 * feet are at y = 0 when he's running. Time moves in small fixed steps (STEP_MS), so the
 * same presses at the same moments always play the same run.
 *
 * The course comes from the seed alone. Fred's speed goes by how far he's run, never by
 * what the player does, so everyone with the same seed meets the same obstacles at the same
 * speed. Each gap is long enough to land and jump again at the speed Fred will be going
 * there (`minGap`); tests/turkeytrot.test.ts has a bot clear many seeds to check.
 *
 * Before the run Fred stands and waits (`ready`). `start` (or the first press) sets him off
 * (`play`); hitting anything ends it (`over`).
 */
import { Dice } from './arcade';

export const WORLD_W = 480;
export const WORLD_H = 300;
/** The top of the ground: the dirt track Fred runs on. */
export const GROUND_Y = 246;

/** The middle of Fred's body, from the left. He stays here; the field moves. */
export const FRED_X = 74;
/** Fred's hitbox: a little smaller than he looks, so near misses feel fair. */
export const FRED_HW = 11;
export const FRED_H = 40;
export const DUCK_H = 23;

/** World units in a metre: the score is distance / UNITS_PER_METRE. */
export const UNITS_PER_METRE = 20;
/** How fast the field goes by, in units a second: from START_SPEED up to MAX_SPEED over RAMP units. */
export const START_SPEED = 280;
export const MAX_SPEED = 540;
export const RAMP = 36_000;

/**
 * Jumping, snappy rather than floaty: a full jump is a strong push and strong gravity.
 * Letting go early cuts it short: once he's MIN_JUMP up, his rise drops to CUT_SPEED.
 */
export const JUMP_SPEED = 700;
export const GRAVITY = 2600;
export const MIN_JUMP = 24;
export const CUT_SPEED = 300;
/** Down in the air drops him fast. */
export const DROP_GRAVITY = 6000;
/** A press this soon before landing jumps the moment he lands. */
const JUMP_BUFFER = 0.12;

/** The first obstacle starts this far along, so there's a moment to get going. */
const FIRST_AT = 640;
/** Obstacles appear this far past the right edge, ready to scroll in. */
const AHEAD = 140;
/** Hawks come once Fred is this far along. */
export const HAWK_FROM = 150 * UNITS_PER_METRE;
/**
 * A hawk flies at one of three heights (its hitbox's bottom off the ground): low, to jump;
 * middle, above a ducking Fred and below a standing one, to duck or jump; high, over a
 * standing Fred, to run under (a jump into it is a hit).
 */
export const HAWK_LIFTS = { low: 8, middle: 30, high: 46 } as const;
export type HawkHeight = keyof typeof HAWK_LIFTS;
export const HAWK_H = 18;

export const STEP_MS = 1000 / 120;

export type TrotPhase = 'ready' | 'play' | 'over';
export type ObstacleKind = 'bale' | 'stack' | 'fence' | 'pumpkins' | 'hawk';

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  /** Its left edge, along the course (Fred's own place along it is `dist + FRED_X`). */
  at: number;
  w: number;
  /** How tall it is. */
  h: number;
  /** How far its bottom is off the ground: 0, except a hawk. */
  lift: number;
  /** How many in a cluster: bales, fence sections or pumpkins side by side. */
  n: number;
  /** Fred is past it. */
  passed: boolean;
  /** A little variety in how it's drawn (0–3). */
  look: number;
}

export type TrotEvent =
  | { type: 'jump' }
  | { type: 'land' }
  | { type: 'cleared'; kind: ObstacleKind }
  | { type: 'milestone'; metres: number }
  | { type: 'hit'; kind: ObstacleKind };

export interface TrotState {
  seed: number;
  phase: TrotPhase;
  /** Time since the run started, in ms. */
  t: number;
  /** Time since the page opened, in ms, for the idle bob and the legs. */
  clock: number;
  /** How far the field has gone by. */
  dist: number;
  speed: number;
  /** Fred's feet, above the ground, and how fast he's going up. */
  y: number;
  vy: number;
  ground: boolean;
  /** The jump button is down. */
  held: boolean;
  /** Down is held: ducking on the ground, dropping in the air. */
  down: boolean;
  /** A press in the air, waiting for him to land (run time in ms), or null. */
  buffered: number | null;
  obstacles: Obstacle[];
  /** Where the last obstacle ends, along the course. */
  lastEnd: number;
  nextId: number;
  /** Metres run: the score. */
  score: number;
  /** Obstacles got past. */
  cleared: number;
  /** When he was hit (run time in ms), for the tumble. */
  hitAt: number | null;
  events: TrotEvent[];
  /** Leftover time not yet stepped. */
  acc: number;
}

/** How fast the field goes by once Fred has run `dist`. */
export function speedAt(dist: number): number {
  return Math.min(MAX_SPEED, START_SPEED + ((MAX_SPEED - START_SPEED) * Math.max(0, dist)) / RAMP);
}

/**
 * The shortest gap, edge to edge, before an obstacle met at speed `v`: a full jump
 * (about 0.54 seconds in the air) and then plenty, so there's always time to land and
 * take off again, even over a stack. The faster he runs, the further apart they are.
 */
export function minGap(v: number): number {
  return v * 0.85 + 40;
}

export function newRun(seed: number): TrotState {
  return {
    seed,
    phase: 'ready',
    t: 0,
    clock: 0,
    dist: 0,
    speed: START_SPEED,
    y: 0,
    vy: 0,
    ground: true,
    held: false,
    down: false,
    buffered: null,
    obstacles: [],
    lastEnd: 0,
    nextId: 1,
    score: 0,
    cleared: 0,
    hitAt: null,
    events: [],
    acc: 0,
  };
}

/** The next obstacle, from the seed: what it is, how big, and how far after the last. */
function addObstacle(s: TrotState) {
  const dice = new Dice(s);
  // Always the same number of rolls, so each obstacle takes the same share of the seed.
  const rKind = dice.next();
  const rCount = dice.next();
  const rGap = dice.next();
  const rHeight = dice.next();
  const look = dice.int(4);
  const first = s.obstacles.length === 0 && s.nextId === 1;
  const v = speedAt(s.lastEnd);
  const at = first ? FIRST_AT : s.lastEnd + minGap(v) + rGap * v * 0.9;
  const kind = kindFor(at, rKind);
  let w: number;
  let h: number;
  let lift = 0;
  let n = 1;
  if (kind === 'hawk') {
    [w, h] = [44, HAWK_H];
    lift = HAWK_LIFTS[rHeight < 0.36 ? 'middle' : rHeight < 0.7 ? 'low' : 'high'];
  } else if (kind === 'stack') [w, h] = [34, 54];
  else {
    // Small clusters, as wide as a full jump clears with room to spare at the speed he'll be going.
    const [one, gap, tall] = kind === 'bale' ? [36, 2, 28] : kind === 'fence' ? [40, 0, 36] : [26, 4, 26];
    const room = speedAt(at) * 0.46 - 50;
    const most = Math.max(1, Math.min(3, Math.floor((room + gap) / (one + gap)), at < 40 * UNITS_PER_METRE ? 1 : 3));
    n = 1 + Math.floor(rCount * most);
    [w, h] = [one * n + gap * (n - 1), tall];
  }
  s.obstacles.push({ id: s.nextId++, kind, at, w, h, lift, n, passed: false, look });
  s.lastEnd = at + w;
}

/** What comes next: small things first, then fences and stacks, then hawks. */
function kindFor(at: number, r: number): ObstacleKind {
  const m = at / UNITS_PER_METRE;
  const table: [ObstacleKind, number][] =
    m < 40
      ? [['bale', 0.6], ['pumpkins', 0.4]]
      : at < HAWK_FROM
        ? [['bale', 0.35], ['pumpkins', 0.3], ['fence', 0.25], ['stack', 0.1]]
        : [['bale', 0.24], ['pumpkins', 0.2], ['fence', 0.2], ['stack', 0.16], ['hawk', 0.2]];
  let sum = 0;
  for (const [kind, p] of table) {
    sum += p;
    if (r < sum) return kind;
  }
  return table[table.length - 1]![0];
}

/** Fill the course out past the right edge. */
function fill(s: TrotState) {
  while (s.lastEnd < s.dist + WORLD_W + AHEAD) addObstacle(s);
}

/** Sets Fred off. Does nothing once he's running. */
export function start(s: TrotState) {
  if (s.phase !== 'ready') return;
  s.phase = 'play';
  fill(s);
}

/** The jump button goes down: start the run, or jump (higher the longer it's held). */
export function press(s: TrotState) {
  if (s.phase === 'over') return;
  s.held = true;
  if (s.phase === 'ready') return start(s);
  if (s.ground) jump(s);
  else s.buffered = s.t;
}

/** The jump button comes up. */
export function release(s: TrotState) {
  s.held = false;
}

/** Down goes down or up: duck on the ground, drop fast in the air. */
export function setDown(s: TrotState, on: boolean) {
  s.down = on;
  if (on && !s.ground && s.phase === 'play' && s.vy > -200) s.vy = Math.min(s.vy, -200);
}

function jump(s: TrotState) {
  s.ground = false;
  s.vy = JUMP_SPEED;
  s.buffered = null;
  s.events.push({ type: 'jump' });
}

/** Whether Fred is ducking right now. */
export const ducking = (s: Pick<TrotState, 'ground' | 'down' | 'phase'>) => s.ground && s.down && s.phase !== 'over';

/** Moves the game on by `ms` milliseconds, in fixed steps. */
export function step(s: TrotState, ms: number) {
  s.acc += Math.max(0, Math.min(100, ms));
  while (s.acc >= STEP_MS) {
    s.acc -= STEP_MS;
    tick(s, STEP_MS / 1000);
  }
}

function tick(s: TrotState, dt: number) {
  s.clock += dt * 1000;
  if (s.phase === 'ready') return;
  if (s.phase === 'over') {
    // He tumbles back down to the track.
    if (!s.ground) {
      s.vy -= GRAVITY * dt;
      s.y += s.vy * dt;
      if (s.y <= 0) [s.y, s.vy, s.ground] = [0, 0, true];
    }
    return;
  }

  s.t += dt * 1000;

  // Up and down.
  if (!s.ground) {
    // Let go early, and the jump is cut short.
    if (!s.held && s.vy > CUT_SPEED && s.y >= MIN_JUMP) s.vy = CUT_SPEED;
    s.vy -= (s.down ? DROP_GRAVITY : GRAVITY) * dt;
    s.y += s.vy * dt;
    if (s.y <= 0) {
      [s.y, s.vy, s.ground] = [0, 0, true];
      s.events.push({ type: 'land' });
      if (s.buffered !== null && s.t - s.buffered <= JUMP_BUFFER * 1000 && s.held) jump(s);
      s.buffered = null;
    }
  }

  along(s, dt);
  for (const o of s.obstacles) {
    if (hits(s, o)) return hit(s, o);
  }
}

/** The field going by: Fred's speed, the distance and score, and the course filled out ahead. */
function along(s: TrotState, dt: number) {
  s.speed = speedAt(s.dist);
  s.dist += s.speed * dt;
  const metres = Math.floor(s.dist / UNITS_PER_METRE);
  if (metres !== s.score) {
    if (Math.floor(metres / 100) > Math.floor(s.score / 100)) s.events.push({ type: 'milestone', metres: Math.floor(metres / 100) * 100 });
    s.score = metres;
  }
  fill(s);
  s.obstacles = s.obstacles.filter((o) => o.at + o.w > s.dist - 60);
  for (const o of s.obstacles) {
    if (!o.passed && o.at + o.w - s.dist < FRED_X - FRED_HW) {
      o.passed = true;
      s.cleared += 1;
      s.events.push({ type: 'cleared', kind: o.kind });
    }
  }
}

/**
 * Moves only the farm on, to `ms` into the run, in the same steps a run takes, as if
 * Fred cleared everything: so a TV can draw the course everyone's running from the seed
 * and the time since they set off. Its distance and obstacles match any run still going
 * at that time. Events are dropped.
 */
export function glide(s: TrotState, ms: number) {
  start(s);
  while (s.t + STEP_MS <= ms) {
    s.clock += STEP_MS;
    s.t += STEP_MS;
    along(s, STEP_MS / 1000);
  }
  s.events.length = 0;
}

function hit(s: TrotState, o: Obstacle) {
  s.phase = 'over';
  s.hitAt = s.t;
  s.held = false;
  s.down = false;
  // A little hop back, then down.
  s.vy = 260;
  s.ground = false;
  s.events.push({ type: 'hit', kind: o.kind });
}

/** Whether Fred's hitbox touches an obstacle's (each a little smaller than drawn). */
export function hits(s: Pick<TrotState, 'dist' | 'y' | 'ground' | 'down' | 'phase'>, o: Pick<Obstacle, 'at' | 'w' | 'h' | 'lift' | 'kind'>): boolean {
  const inset = o.kind === 'hawk' ? 4 : 3;
  const left = o.at - s.dist + inset;
  const right = o.at + o.w - s.dist - inset;
  if (right <= FRED_X - FRED_HW || left >= FRED_X + FRED_HW) return false;
  const bottom = o.lift + (o.kind === 'hawk' ? 2 : 0);
  const top = o.lift + o.h - inset;
  const fredTop = s.y + (ducking(s) ? DUCK_H : FRED_H);
  return s.y < top && fredTop > bottom;
}

/** How long the run lasted, in seconds. */
export const runSeconds = (s: TrotState) => s.t / 1000;
