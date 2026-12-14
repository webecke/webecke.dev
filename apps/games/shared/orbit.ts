/**
 * Orbit Artillery's rules (no React): 2 to 4 gunners on little moons, with planets
 * between them whose gravity bends every shot.
 *
 * Each turn every gunner still standing secretly sets an angle and a power; when the last
 * is in, every shot flies at once. A shot that hits a moon does DIRECT damage to that
 * gunner (your own included); one that hits a planet near a moon splashes it, less the
 * further away; one that flies off the field is lost. Each moon has 100 shields. Last
 * gunner standing wins; gunners knocked out in the same turn share their place. After
 * MAX_TURNS turns, whoever has the most shields left wins (ties share).
 *
 * The field is W × H units, y down. Everything is worked out the same way everywhere
 * (`fly` steps a fixed clock), so the page draws exactly the paths the table decided.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

export const W = 600;
export const H = 800;
export const MOON_R = 18;
export const SHOT_R = 3;
export const MAX_HP = 100;
export const DIRECT = 34;
export const SPLASH = 16;
export const SPLASH_R = 70;
/** The fastest a shot leaves its moon, in units a second. */
export const V_MAX = 260;
/** A planet's pull at its surface, in units a second²; it falls off with the square of the distance. */
export const G = 300;
const DT = 1 / 60;
/** The longest a shot flies, in steps. */
const MAX_STEPS = 60 * 9;
/** A path keeps every this-many steps' point, for drawing. */
const KEEP = 3;
export const MAX_TURNS = 20;
/** How far a shot may stray off the field before it's lost (gravity may bring it back). */
const MARGIN = 160;

export interface Planet {
  x: number;
  y: number;
  r: number;
  /** For the page: which look it gets. */
  kind: number;
}

export interface Gunner {
  x: number;
  y: number;
  hp: number;
  /** The turn they were knocked out in, or null. */
  fell: number | null;
}

export interface Aim {
  /** Degrees, 0 along +x, turning toward +y (down the screen). */
  angle: number;
  /** 0.1 to 1. */
  power: number;
}

export interface Shot {
  from: number;
  /** Points along the way, for drawing: [x, y, x, y, …], rounded to whole units. */
  path: number[];
  end: { k: 'moon'; who: number; x: number; y: number } | { k: 'planet'; x: number; y: number } | { k: 'lost' };
}

export interface TurnLog {
  turn: number;
  aims: (Aim | null)[];
  shots: Shot[];
  /** Damage each gunner took. */
  damage: number[];
  fell: number[];
}

export interface Options {
  /** Seconds to aim each turn online; 0 for none. */
  clock: 0 | 30 | 60;
}
export const CLOCKS = [0, 30, 60] as const;

export interface State {
  turn: number;
  planets: Planet[];
  gunners: Gunner[];
  aims: (Aim | null)[];
  log: TurnLog[];
  deadline: number | null;
  clock: Options['clock'];
  places: number[] | null;
}

export interface View {
  turn: number;
  planets: Planet[];
  gunners: (Gunner & { aimed: boolean })[];
  yourAim: Aim | null;
  log: TurnLog[];
  timeLeft: number | null;
  places: number[] | null;
}

/** Where the moons sit for this many gunners: across from each other, or in the corners. */
export function moonSpots(n: number): { x: number; y: number }[] {
  if (n === 2) return [{ x: W / 2, y: H - 70 }, { x: W / 2, y: 70 }];
  if (n === 3) return [{ x: W / 2, y: H - 70 }, { x: 90, y: 110 }, { x: W - 90, y: 110 }];
  return [{ x: 90, y: H - 90 }, { x: W - 90, y: 90 }, { x: 90, y: 90 }, { x: W - 90, y: H - 90 }];
}

/** Deals a field: 2 to 4 planets placed clear of the moons and each other. */
export function newGame(seats: number, options: Options = { clock: 0 }, rand: () => number = Math.random, now = 0): State {
  const moons = moonSpots(seats);
  const planets: Planet[] = [];
  const want = 2 + Math.floor(rand() * 3);
  for (let tries = 0; planets.length < want && tries < 400; tries++) {
    const r = 28 + rand() * 42;
    const p = { x: 70 + rand() * (W - 140), y: 170 + rand() * (H - 340), r: Math.round(r), kind: Math.floor(rand() * 4) };
    if (moons.some((m) => Math.hypot(m.x - p.x, m.y - p.y) < p.r + 110)) continue;
    if (planets.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < p.r + q.r + 50)) continue;
    planets.push({ ...p, x: Math.round(p.x), y: Math.round(p.y) });
  }
  return {
    turn: 1,
    planets,
    gunners: moons.map((m) => ({ ...m, hp: MAX_HP, fell: null })),
    aims: Array.from({ length: seats }, () => null),
    log: [],
    deadline: options.clock ? now + options.clock * 1000 : null,
    clock: options.clock,
    places: null,
  };
}

/** Flies one shot from gunner `from` with this aim, through the planets' pull. */
export function fly(s: Pick<State, 'planets' | 'gunners'>, from: number, aim: Aim, steps = MAX_STEPS): Shot {
  const me = s.gunners[from]!;
  const a = (aim.angle * Math.PI) / 180;
  let x = me.x + Math.cos(a) * (MOON_R + SHOT_R + 1);
  let y = me.y + Math.sin(a) * (MOON_R + SHOT_R + 1);
  let vx = Math.cos(a) * V_MAX * aim.power;
  let vy = Math.sin(a) * V_MAX * aim.power;
  const path = [Math.round(x), Math.round(y)];
  for (let i = 1; i <= steps; i++) {
    for (const p of s.planets) {
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2);
      const f = (G * p.r * p.r) / Math.max(d2, p.r * p.r);
      vx += (dx / d) * f * DT;
      vy += (dy / d) * f * DT;
    }
    x += vx * DT;
    y += vy * DT;
    if (i % KEEP === 0) path.push(Math.round(x), Math.round(y));
    const hit = s.gunners.findIndex((g) => g.fell === null && Math.hypot(g.x - x, g.y - y) < MOON_R + SHOT_R);
    if (hit >= 0) {
      path.push(Math.round(x), Math.round(y));
      return { from, path, end: { k: 'moon', who: hit, x: Math.round(x), y: Math.round(y) } };
    }
    const planet = s.planets.find((p) => Math.hypot(p.x - x, p.y - y) < p.r + SHOT_R);
    if (planet) {
      path.push(Math.round(x), Math.round(y));
      return { from, path, end: { k: 'planet', x: Math.round(x), y: Math.round(y) } };
    }
    if (x < -MARGIN || x > W + MARGIN || y < -MARGIN || y > H + MARGIN) break;
  }
  return { from, path, end: { k: 'lost' } };
}

export const standing = (s: State) => s.gunners.flatMap((g, i) => (g.fell === null ? [i] : []));

export function checkAim(s: State, seat: number, aim: Aim): string | null {
  const g = s.gunners[seat];
  if (!g || g.fell !== null) return 'You’re out of this one.';
  if (!(aim.angle >= 0 && aim.angle < 360) || !(aim.power >= 0.1 && aim.power <= 1)) return 'That aim is off the dial.';
  return null;
}

export function aimAt(s: State, seat: number, aim: Aim, now = 0): State | { error: string } {
  if (s.places) return { error: 'The battle is over.' };
  const err = checkAim(s, seat, aim);
  if (err) return { error: err };
  if (s.aims[seat]) return { error: 'You’ve fired this turn already.' };
  const aims = s.aims.map((x, i) => (i === seat ? aim : x));
  const next = { ...s, aims };
  return standing(next).every((i) => aims[i]) ? resolve(next, now) : next;
}

/** Every shot flies at once (anyone who didn't aim holds fire). */
export function resolve(s: State, now = 0): State {
  const n = s.gunners.length;
  const shots = s.aims.flatMap((a, i) => (a && s.gunners[i]!.fell === null ? [fly(s, i, a)] : []));
  const damage = Array.from({ length: n }, () => 0);
  for (const shot of shots) {
    if (shot.end.k === 'moon') damage[shot.end.who]! += DIRECT;
    else if (shot.end.k === 'planet') {
      const { x, y } = shot.end;
      s.gunners.forEach((g, i) => {
        if (g.fell !== null) return;
        const d = Math.hypot(g.x - x, g.y - y) - MOON_R;
        if (d < SPLASH_R) damage[i]! += Math.round(SPLASH * (1 - Math.max(0, d) / SPLASH_R));
      });
    }
  }
  const fell: number[] = [];
  const gunners = s.gunners.map((g, i): Gunner => {
    if (g.fell !== null) return g;
    const hp = Math.max(0, g.hp - damage[i]!);
    if (hp === 0) fell.push(i);
    return { ...g, hp, fell: hp === 0 ? s.turn : null };
  });
  const next: State = {
    ...s,
    turn: s.turn + 1,
    gunners,
    aims: Array.from({ length: n }, () => null),
    log: [...s.log, { turn: s.turn, aims: s.aims, shots, damage, fell }],
    deadline: s.clock ? now + s.clock * 1000 : null,
  };
  return { ...next, places: placesOf(next) };
}

function placesOf(s: State): number[] | null {
  const up = standing(s);
  if (up.length > 1 && s.turn <= MAX_TURNS) return null;
  // Rank by when each fell (never is best), then by shields left.
  const score = s.gunners.map((g) => (g.fell === null ? 10_000 + g.hp : g.fell));
  return score.map((x) => 1 + score.filter((y) => y > x).length);
}

export function viewFor(s: State, seat: number | null, now: number): View {
  const over = !!s.places;
  return {
    turn: s.turn,
    planets: s.planets,
    gunners: s.gunners.map((g, i) => ({ ...g, aimed: !!s.aims[i] })),
    yourAim: seat !== null && !over ? (s.aims[seat] ?? null) : null,
    log: s.log,
    timeLeft: s.deadline !== null && !over ? Math.max(0, s.deadline - now) : null,
    places: s.places,
  };
}

// ---------------------------------------------------------------------------------------
// The computer gunners.

/** How close a shot passes to a moon (0 for a hit), and whether it hits the shooter. */
function miss(s: State, shot: Shot, target: number, from: number): number {
  if (shot.end.k === 'moon') return shot.end.who === target ? 0 : shot.end.who === from ? 9999 : 400;
  const g = s.gunners[target]!;
  let best = Infinity;
  for (let i = 0; i < shot.path.length; i += 2) best = Math.min(best, Math.hypot(shot.path[i]! - g.x, shot.path[i + 1]! - g.y));
  // A planet hit near the target still splashes.
  if (shot.end.k === 'planet') best = Math.min(best, Math.hypot(shot.end.x - g.x, shot.end.y - g.y) * 0.8);
  return best;
}

/**
 * Tries many aims and keeps the one that comes closest to a foe (the weakest one, in a
 * melee). The easier the level, the fewer it tries and the more its hand shakes.
 */
export function botAim(s: State, seat: number, level: BotLevel, rand: () => number): Aim {
  const foes = standing(s).filter((i) => i !== seat);
  // The weakest foe, or any of the weakest at random, so computer gunners don't all pile on one.
  const low = Math.min(...foes.map((f) => s.gunners[f]!.hp));
  const weakest = foes.filter((f) => s.gunners[f]!.hp === low);
  const target = rand() < 0.7 ? weakest[Math.floor(rand() * weakest.length)]! : foes[Math.floor(rand() * foes.length)]!;
  const step = level === 'hard' ? 2 : level === 'medium' ? 4 : 8;
  const powers = level === 'hard' ? [0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95] : [0.45, 0.65, 0.85];
  let best: Aim = { angle: 270, power: 0.6 };
  let bestMiss = Infinity;
  const start = rand() * step;
  for (let angle = start; angle < 360; angle += step) {
    for (const power of powers) {
      const m = miss(s, fly(s, seat, { angle, power }, 360), target, seat);
      if (m < bestMiss) {
        bestMiss = m;
        best = { angle, power };
      }
    }
  }
  const shake = level === 'hard' ? 1 : level === 'medium' ? 3 : 8;
  return {
    angle: (((best.angle + (rand() - 0.5) * 2 * shake) % 360) + 360) % 360,
    power: Math.min(1, Math.max(0.1, best.power + (rand() - 0.5) * (level === 'hard' ? 0.01 : 0.06))),
  };
}

// ---------------------------------------------------------------------------------------
// As a table game.

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const clock = (raw as { clock?: unknown }).clock;
  return CLOCKS.includes(clock as Options['clock']) ? { clock: clock as Options['clock'] } : null;
}

export function parseAim(raw: unknown): Aim | null {
  if (!raw || typeof raw !== 'object') return null;
  const { angle, power } = raw as Record<string, unknown>;
  if (typeof angle !== 'number' || typeof power !== 'number' || !Number.isFinite(angle) || !Number.isFinite(power)) return null;
  return { angle, power };
}

export const orbit: TableRules<State, Aim, View, Options> = {
  id: 'orbit',
  minSeats: 2,
  maxSeats: 4,
  defaultOptions: { clock: 0 },
  parseOptions,
  parseMove: parseAim,
  start: (seats, options, ctx: Ctx) => newGame(seats, options, ctx.rand, ctx.now),
  move: (s, seat, aim, ctx) => aimAt(s, seat, aim, ctx.now),
  view: viewFor,
  toAct: (s) => (s.places ? [] : standing(s).filter((i) => !s.aims[i])),
  result: (s) => s.places,
  deadline: (s) => (s.places ? null : s.deadline),
  timeout: (s, ctx) => (s.places || s.deadline === null || ctx.now < s.deadline ? null : resolve(s, ctx.now)),
  bot: botAim,
  resign: (s, seat, ctx) => {
    const gunners = s.gunners.map((g, i) => (i === seat && g.fell === null ? { ...g, hp: 0, fell: s.turn } : g));
    const aims = s.aims.map((a, i) => (i === seat ? null : a));
    const next: State = { ...s, gunners, aims };
    if (standing(next).length <= 1) return { ...next, places: placesOf({ ...next, turn: MAX_TURNS + 1 }) };
    return standing(next).every((i) => aims[i]) ? resolve(next, ctx.now) : next;
  },
};
