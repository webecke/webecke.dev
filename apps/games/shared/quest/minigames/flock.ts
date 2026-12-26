/**
 * Count the Flock (docs/quest.md, "Minigames"): goats run across a meadow on the TV, some
 * left to right, some right to left, at different speeds, some in little clumps; then
 * everyone types how many on their phone. Closest scores most. 3 rounds, a bigger flock
 * each time, and from round 2 a few sheep (and in round 3 a dog) run too: they don't count.
 *
 * The whole flock comes from the round's seed, so the TV draws the same one everywhere and
 * the server knows the count. TVs get the runners' paths (`clue`), never the total; phones,
 * which only ask, get just which kinds ran (`playerClue`), so the count can't be worked out
 * from what reaches them. The watch kit (`../kits/watch.ts`) does the rest. No React.
 */
import { watchGame } from '../kits/watch';

/** The meadow, in stage units: the TV scales it to fit. */
export const STAGE_W = 1600;
export const STAGE_H = 800;
/** A runner's box at full size (z = 1), feet at the bottom middle. */
export const RUNNER_W = 160;
export const RUNNER_H = 130;
/** Before the first runner: the TV says what to count. */
export const FLOCK_LEAD_MS = 900;
/** After the last runner is off the meadow. */
export const FLOCK_TAIL_MS = 300;
export const FLOCK_ANSWER_MS = 15_000;
export const FLOCK_REVEAL_MS = 8_000;
/** The biggest answer a phone can send. */
export const FLOCK_MAX = 199;

export type RunnerKind = 'goat' | 'sheep' | 'dog';

export interface Runner {
  kind: RunnerKind;
  /** Which coat (goats: one of `GOAT_COATS` on the TV). */
  coat: number;
  /** 1: left to right; -1: right to left. */
  dir: 1 | -1;
  /** Where its feet run, down the stage, and its size (smaller further back). */
  y: number;
  z: number;
  /** When it sets off (ms into the show) and how long it takes to cross. */
  start: number;
  dur: number;
  /** A bound (big leaps) or a trot (little quick hops). */
  gait: 'bound' | 'trot';
  /** How high and how often it hops (stage units, ms), and where in its hop it starts (0–1). */
  hop: number;
  every: number;
  phase: number;
}

export interface Flock {
  round: number;
  showMs: number;
  runners: Runner[];
  /** How many goats: the answer. Never sent to a page before the reveal. */
  count: number;
}

/** What TVs get to draw the show with: the flock without its count. */
export type FlockClue = Omit<Flock, 'count'>;

/** What phones get: which kinds ran (for "Not the sheep!"), not the runners. */
export interface FlockPlayerClue {
  kinds: RunnerKind[];
}

interface RoundPlan {
  goats: [number, number];
  sheep: [number, number];
  dogs: number;
  lanes: number;
  showMs: number;
  /** How long a crossing takes, quickest and slowest. */
  dur: [number, number];
  /** The biggest clump. */
  clump: number;
}

export const FLOCK_ROUNDS: RoundPlan[] = [
  { goats: [7, 9], sheep: [0, 0], dogs: 0, lanes: 4, showMs: 6_500, dur: [2_000, 3_200], clump: 2 },
  { goats: [13, 16], sheep: [2, 3], dogs: 0, lanes: 5, showMs: 7_000, dur: [1_900, 3_000], clump: 3 },
  { goats: [22, 26], sheep: [3, 4], dogs: 1, lanes: 6, showMs: 7_500, dur: [1_800, 2_900], clump: 4 },
];

/** Where the lanes run: the furthest back first. */
const LANE_TOP = 385;
const LANE_BOTTOM = 770;
const Z_BACK = 0.62;

/** A small seeded random (mulberry32): the same seed gives the same numbers. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GOAT_COAT_COUNT = 6;

/** The round's flock, from the minigame's seed: the same on every page and the server. */
export function makeFlock(seed: number, round: number): Flock {
  const plan = FLOCK_ROUNDS[Math.min(round, FLOCK_ROUNDS.length - 1)]!;
  const rand = seeded((seed ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0);
  const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

  // The lanes: each its own depth, direction and speed, so runners in a lane never bump.
  const lanes = Array.from({ length: plan.lanes }, (_, i) => {
    const y = plan.lanes === 1 ? LANE_BOTTOM : LANE_TOP + ((LANE_BOTTOM - LANE_TOP) * i) / (plan.lanes - 1);
    const z = Z_BACK + ((1 - Z_BACK) * (y - LANE_TOP)) / (LANE_BOTTOM - LANE_TOP);
    const dur = Math.round(plan.dur[0] + rand() * (plan.dur[1] - plan.dur[0]));
    const w = RUNNER_W * z;
    // The time between two runners' starts so the second is a nose behind the first.
    const gap = Math.ceil((w * 1.08 * dur) / (STAGE_W + w));
    return { y: Math.round(y), z: Math.round(z * 100) / 100, dur, gap, dir: (rand() < 0.5 ? 1 : -1) as 1 | -1, starts: [] as number[] };
  });

  const kinds: RunnerKind[] = [
    ...Array<RunnerKind>(between(...plan.goats)).fill('goat'),
    ...Array<RunnerKind>(between(...plan.sheep)).fill('sheep'),
    ...Array<RunnerKind>(plan.dogs).fill('dog'),
  ];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
  }

  // Clumps of 1 to `clump`, nose to tail in one lane.
  const clumps: RunnerKind[][] = [];
  for (let i = 0; i < kinds.length; ) {
    const n = Math.min(kinds.length - i, 1 + Math.floor(rand() * plan.clump));
    clumps.push(kinds.slice(i, i + n));
    i += n;
  }

  const runEnd = plan.showMs - FLOCK_TAIL_MS;
  const fits = (lane: (typeof lanes)[number], s: number, n: number) => {
    if (s < FLOCK_LEAD_MS || s + (n - 1) * lane.gap + lane.dur > runEnd) return false;
    for (let k = 0; k < n; k++) if (lane.starts.some((t) => Math.abs(t - (s + k * lane.gap)) < lane.gap)) return false;
    return true;
  };
  const runners: Runner[] = [];
  const place = (lane: (typeof lanes)[number], s: number, group: RunnerKind[]) =>
    group.forEach((kind, k) => {
      const start = s + k * lane.gap;
      lane.starts.push(start);
      const bound = kind === 'dog' ? true : rand() < 0.6;
      runners.push({
        kind,
        coat: kind === 'goat' ? Math.floor(rand() * GOAT_COAT_COUNT) : 0,
        dir: lane.dir,
        y: lane.y,
        z: lane.z,
        start,
        dur: lane.dur,
        gait: bound ? 'bound' : 'trot',
        hop: Math.round(bound ? 46 + rand() * 30 : 10 + rand() * 8),
        every: Math.round(bound ? 460 + rand() * 140 : 230 + rand() * 70),
        phase: Math.round(rand() * 100) / 100,
      });
    });

  for (const group of clumps) {
    let placed = false;
    for (let tries = 0; tries < 40 && !placed; tries++) {
      const lane = lanes[Math.floor(rand() * lanes.length)]!;
      const latest = runEnd - lane.dur - (group.length - 1) * lane.gap;
      const s = Math.round(FLOCK_LEAD_MS + rand() * Math.max(0, latest - FLOCK_LEAD_MS));
      if (fits(lane, s, group.length)) {
        place(lane, s, group);
        placed = true;
      }
    }
    if (placed) continue;
    // Crowded: one at a time, in the first free spot of any lane.
    for (const kind of group) {
      search: for (const lane of lanes) {
        for (let s = FLOCK_LEAD_MS; s + lane.dur <= runEnd; s += 20) {
          if (fits(lane, s, 1)) {
            place(lane, s, [kind]);
            break search;
          }
        }
      }
    }
  }

  // Drawn back to front.
  runners.sort((a, b) => a.y - b.y || a.start - b.start);
  return { round, showMs: plan.showMs, runners, count: runners.filter((r) => r.kind === 'goat').length };
}

/** How far into its hop a runner is (0–1), and how high off the ground (stage units). */
export function hopAt(r: Runner, t: number): { f: number; lift: number } {
  const f = (((t - r.start) / r.every + r.phase) % 1 + 1) % 1;
  // In the air for most of a bound, a little of a trot; then a moment on the ground.
  const air = r.gait === 'bound' ? 0.72 : 0.6;
  const lift = f < air ? r.hop * r.z * 4 * (f / air) * (1 - f / air) : 0;
  return { f, lift };
}

/** Where a runner is `t` ms into the show: its box on the stage (feet at `y`). */
export function runnerAt(r: Runner, t: number): { x: number; y: number; w: number; h: number; on: boolean } {
  const w = RUNNER_W * r.z;
  const h = RUNNER_H * r.z;
  const p = Math.min(1, Math.max(0, (t - r.start) / r.dur));
  const across = -w / 2 + p * (STAGE_W + w);
  const x = r.dir === 1 ? across : STAGE_W - across;
  return { x, y: r.y - hopAt(r, t).lift, w, h, on: t >= r.start && t <= r.start + r.dur };
}

/** How close counts: one step is about a tenth of the flock (at least 1). */
export function flockStep(count: number) {
  return Math.max(1, Math.round(count / 10));
}

/** Exact 5; within a step 3, two steps 2, three steps 1. */
export function flockPoints(count: number, answer: number) {
  const off = Math.abs(answer - count);
  if (off === 0) return 5;
  const steps = Math.ceil(off / flockStep(count));
  return Math.max(0, 4 - steps);
}

export function parseFlockAnswer(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= FLOCK_MAX ? raw : null;
}

export const flock = watchGame<Flock, number>({
  id: 'flock',
  name: 'Count the Flock',
  how: 'Goats run across the TV. Count them! Closest guess scores most.',
  controls: 'Type how many goats, then Lock in',
  tips: [
    'From round 2, sheep run too, and in round 3 a dog. Only count the goats!',
    'Exact scores 5. Close still scores: 3, 2 or 1.',
    'Count in groups of two or three as they run past.',
    'Goats come from both sides. Watch the whole meadow.',
  ],
  rounds: FLOCK_ROUNDS.length,
  question: makeFlock,
  showMs: (q) => q.showMs,
  answerMs: FLOCK_ANSWER_MS,
  revealMs: FLOCK_REVEAL_MS,
  parseAnswer: parseFlockAnswer,
  score: (q, a) => flockPoints(q.count, a),
  truth: (q) => q.count,
  clue: ({ count: _count, ...rest }): FlockClue => rest,
  playerClue: (q): FlockPlayerClue => ({ kinds: (['goat', 'sheep', 'dog'] as const).filter((k) => q.runners.some((r) => r.kind === k)) }),
});
