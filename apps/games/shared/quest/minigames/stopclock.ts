/**
 * Stop the Clock (docs/quest.md, "Minigames"): each round's show opens with a get-ready
 * ("Hold your button!", then Ready, Set, Go), and on Go the TV's stopwatch starts counting
 * up toward a target (7 to 13 seconds, longer each round); then its digits vanish. Everyone
 * holds a button on their phone and lets go when they think the clock says the target.
 * Closest scores most. The watch kit (`../kits/watch.ts`), answered during the show.
 *
 * The get-ready is part of the show, so every page works out Ready, Set and Go from the
 * show's start alone (`clockStage`). Each phone times its own hold from Go on its own
 * clock, which is closer than when the answer reaches the server, and the rules take its
 * time as it comes (from Go, within the show). Letting go before Go, or while the digits
 * still show, doesn't count: you hold again (`clockLetGo`). Not holding at Go is fine: press
 * when you like, and your time still counts from Go. No React.
 */
import { watchGame } from '../kits/watch';

/** "Round 2 of 3" before each show, short: the show opens with its own get-ready. */
export const CLOCK_READY_MS = 1_500;
/** "Hold your button!" opens each round's show, before the count. */
export const CLOCK_HOLD_MS = 3_000;
/** Ready, then Set, a beat each; Go comes after them. */
export const CLOCK_BEAT_MS = 1_000;
/** The get-ready: Go, when the stopwatch starts at 0.00, comes this long into the show. */
export const CLOCK_LEAD_MS = CLOCK_HOLD_MS + 2 * CLOCK_BEAT_MS;
/** "Go!" stays up this long once the stopwatch starts. */
export const CLOCK_GO_MS = 800;
/** The digits show for this long after Go, then vanish. */
export const CLOCK_FADE_MS = 3_000;
/** The show runs this long past the target, for anyone letting go late. */
export const CLOCK_LATE_MS = 3_000;
/** Each round's target is one of these, in seconds: longer each round. */
export const CLOCK_TARGETS = [
  [7, 8],
  [9, 10, 11],
  [12, 13],
] as const;
/** No hold counts longer than this, from Go; an answer past it is clamped. */
export const CLOCK_MAX_MS = Math.max(...CLOCK_TARGETS.flat()) * 1000 + CLOCK_LATE_MS;

/** Points for letting go within this many ms of the target, best first. */
export const CLOCK_POINTS: readonly (readonly [number, number])[] = [
  [100, 5],
  [300, 3],
  [600, 2],
  [1_000, 1],
];

export interface ClockQuestion {
  /** The target, in ms after Go. */
  target: number;
  /** When the digits vanish, in ms after Go. */
  fadeAt: number;
  /** When Go comes (the stopwatch starts), in ms after the show starts. */
  goAt: number;
}

/** Where the show is: the get-ready (`hold`, `ready`, `set`), "Go!" just after, then the run. */
export type ClockStage = 'hold' | 'ready' | 'set' | 'go' | 'run';

/** The stage `ms` into the show: the same on every page, from the show's start. */
export function clockStage(q: Pick<ClockQuestion, 'goAt'>, ms: number): ClockStage {
  const toGo = q.goAt - ms;
  if (toGo > 2 * CLOCK_BEAT_MS) return 'hold';
  if (toGo > CLOCK_BEAT_MS) return 'ready';
  if (toGo > 0) return 'set';
  return -toGo < CLOCK_GO_MS ? 'go' : 'run';
}

/**
 * Letting go `ms` after Go (less than 0: before it): `wait` before Go and `soon` while the
 * digits still show (nobody means it then; either way you hold again), otherwise your time.
 */
export function clockLetGo(q: Pick<ClockQuestion, 'fadeAt'>, ms: number): 'wait' | 'soon' | number {
  if (ms < 0) return 'wait';
  if (ms < q.fadeAt) return 'soon';
  return Math.round(ms);
}

/** The round's target, from the seed: the same on every page. */
export function clockTarget(seed: number, round: number): number {
  const pick = CLOCK_TARGETS[Math.min(round, CLOCK_TARGETS.length - 1)]!;
  // A different pick each round, from one seed.
  const h = Math.imul((seed ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0;
  return pick[(h >>> 7) % pick.length]! * 1000;
}

/**
 * How far from the target a hold let go, in ms, from its time to the hundredth as the
 * screens show it (9.876 s shows 9.87, 0.13 early), so the gap shown and the points agree.
 */
export function clockGap(target: number, ms: number): number {
  return Math.floor(Math.min(Math.max(ms, 0), target + CLOCK_LATE_MS) / 10) * 10 - target;
}

/** A hold's points: how close it came to the target. */
export function clockPoints(target: number, ms: number): number {
  const off = Math.abs(clockGap(target, ms));
  return CLOCK_POINTS.find(([within]) => off <= within)?.[1] ?? 0;
}

/** A phone's time, in whole ms within the longest show, or null if it isn't one. */
export function parseClockMs(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  return Math.round(Math.min(Math.max(raw, 0), CLOCK_MAX_MS));
}

export const stopclock = watchGame<ClockQuestion, number>({
  id: 'stopclock',
  name: 'Stop the Clock',
  how: 'Start holding your button before Go. On Go the clock counts up, then vanishes. Let go right on the target.',
  controls: 'Hold the button before Go, let go on the target',
  tips: [
    'Start holding your button before Go: Ready, Set, Go, and the clock starts.',
    'The digits vanish 3 seconds after Go. Count in your head from there.',
    'Within a tenth of a second scores 5, then 3, 2 and 1 out to a second.',
    'The target gets longer each round, so count steady.',
    'Most points after all the rounds wins.',
  ],
  rounds: 3,
  // "Round 2 of 3", briefly: the show's own get-ready follows.
  readyMs: CLOCK_READY_MS,
  question: (seed, round) => ({
    target: clockTarget(seed, round),
    fadeAt: CLOCK_FADE_MS,
    goAt: CLOCK_LEAD_MS,
  }),
  // The get-ready, then the run up to the target and past it.
  showMs: (q) => q.goAt + q.target + CLOCK_LATE_MS,
  answerMs: 0,
  answerDuring: true,
  parseAnswer: parseClockMs,
  // The phone's own time from Go, not when it got here.
  score: (q, ms) => clockPoints(q.target, ms),
  truth: (q) => q.target,
});
