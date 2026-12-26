/**
 * Stop the Clock (docs/quest.md, "Minigames"): the TV's stopwatch counts up toward a target
 * (7 to 13 seconds, longer each round), then its digits vanish. Everyone holds a button on
 * their phone and lets go when they think the clock says the target. Closest scores most.
 * The watch kit (`../kits/watch.ts`), answered during the show.
 *
 * Each phone times its own hold from when the show started on its own clock, which is
 * closer than when the answer reaches the server, and the rules take its time as it comes
 * (within the show). No React.
 */
import { watchGame } from '../kits/watch';

/** The digits show for this long, then vanish. */
export const CLOCK_FADE_MS = 3_000;
/** The show runs this long past the target, for anyone letting go late. */
export const CLOCK_LATE_MS = 3_000;
/** Each round's target is one of these, in seconds: longer each round. */
export const CLOCK_TARGETS = [
  [7, 8],
  [9, 10, 11],
  [12, 13],
] as const;
/** No show runs longer than this; an answer past it is clamped. */
export const CLOCK_MAX_MS = Math.max(...CLOCK_TARGETS.flat()) * 1000 + CLOCK_LATE_MS;

/** Points for letting go within this many ms of the target, best first. */
export const CLOCK_POINTS: readonly (readonly [number, number])[] = [
  [100, 5],
  [300, 3],
  [600, 2],
  [1_000, 1],
];

export interface ClockQuestion {
  /** The target, in ms after the show starts. */
  target: number;
  /** When the digits vanish, in ms after the show starts. */
  fadeAt: number;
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
  how: 'The clock counts up, then vanishes. Let go of your button right on the target.',
  controls: 'Hold the button, let go on the target',
  tips: [
    'The digits vanish after 3 seconds. Count in your head from there.',
    'Within a tenth of a second scores 5, then 3, 2 and 1 out to a second.',
    'The target gets longer each round, so count steady.',
    'Most points after all the rounds wins.',
  ],
  rounds: 3,
  question: (seed, round) => ({
    target: clockTarget(seed, round),
    fadeAt: CLOCK_FADE_MS,
  }),
  showMs: (q) => q.target + CLOCK_LATE_MS,
  answerMs: 0,
  answerDuring: true,
  parseAnswer: parseClockMs,
  // The phone's own time, not when it got here.
  score: (q, ms) => clockPoints(q.target, ms),
  truth: (q) => q.target,
});
