/**
 * Copycat (docs/quest.md, "Minigames"): the TV lights four big marbles one at a time, each
 * with its own note, and everyone taps the same order back on their phone. The pattern
 * comes from the minigame's seed and grows each round (4, 6, 8, then 10 lights), the same
 * pattern a little longer each time.
 *
 * Points are how many you got right from the start before your first slip, a bonus for all
 * of it, and one more for all of it quickly (`copycatBreakdown`; the reveal shows where each
 * player's came from). The watch kit does the rest. The order is the
 * answer, so only TVs get it before the reveal (`playerClue`): phones get its length. No React.
 */
import { watchGame } from '../kits/watch';

/** How long each round's pattern is. */
export const COPYCAT_LENGTHS = [4, 6, 8, 10] as const;
export const COPYCAT_MAX = COPYCAT_LENGTHS[COPYCAT_LENGTHS.length - 1]!;
/** The four marbles. */
export const COPYCAT_PADS = 4;

/** The show: a moment to settle, then each light on for `LIGHT`, dark for `GAP`. Slow enough for a TV across the room. */
export const COPYCAT_LEAD_MS = 900;
export const COPYCAT_LIGHT_MS = 600;
export const COPYCAT_GAP_MS = 250;
export const COPYCAT_STEP_MS = COPYCAT_LIGHT_MS + COPYCAT_GAP_MS;
export const COPYCAT_TAIL_MS = 500;

/** The reveal plays the pattern again, quicker (under 3 lights a second), then holds. */
export const COPYCAT_REPLAY_LEAD_MS = 700;
export const COPYCAT_REPLAY_STEP_MS = 450;
export const COPYCAT_REPLAY_LIGHT_MS = 330;
export const COPYCAT_REPLAY_HOLD_MS = 3_600;

/** All of it right; all of it right quickly. */
export const COPYCAT_ALL_BONUS = 2;
export const COPYCAT_QUICK_BONUS = 1;

export interface CopycatQuestion {
  /** The pads to light, in order (0 to 3). */
  order: number[];
}

/** What phones get: how many to tap, not which. */
export interface CopycatPlayerClue {
  length: number;
}

export const copycatShowMs = (length: number) => COPYCAT_LEAD_MS + length * COPYCAT_STEP_MS + COPYCAT_TAIL_MS;
export const copycatRevealMs = (length: number) => COPYCAT_REPLAY_LEAD_MS + length * COPYCAT_REPLAY_STEP_MS + COPYCAT_REPLAY_HOLD_MS;
/** Time to tap it back: a few seconds, and one more a light. */
export const copycatAnswerMs = (length: number) => 5_000 + length * 1_000;
/** All of it this soon after answers open counts as quick (the phone sends the last tap a moment after it lands). */
export const copycatQuickMs = (length: number) => 1_800 + length * 450;

/** A small seeded generator (mulberry32): the same seed gives the same numbers. */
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

/** The whole pattern for a seed: never the same marble three times running. */
export function copycatPattern(seed: number): number[] {
  const rand = seeded(seed ^ 0xc0c0a7);
  const out: number[] = [];
  while (out.length < COPYCAT_MAX) {
    const pad = Math.floor(rand() * COPYCAT_PADS);
    const n = out.length;
    if (n >= 2 && out[n - 1] === pad && out[n - 2] === pad) continue;
    out.push(pad);
  }
  return out;
}

/** How many of `taps` match `order` from the start, before the first slip. */
export function copycatRun(order: readonly number[], taps: readonly number[]): number {
  let i = 0;
  while (i < order.length && i < taps.length && taps[i] === order[i]) i++;
  return i;
}

/** Where an answer's points come from: a point a light of the run, the bonus for all of it, and the one for quick. */
export interface CopycatBreakdown {
  run: number;
  all: number;
  quick: number;
}

export function copycatBreakdown(order: readonly number[], taps: readonly number[], ms: number): CopycatBreakdown {
  const run = copycatRun(order, taps);
  if (run < order.length) return { run, all: 0, quick: 0 };
  return { run, all: COPYCAT_ALL_BONUS, quick: ms <= copycatQuickMs(order.length) ? COPYCAT_QUICK_BONUS : 0 };
}

export function copycatPoints(order: readonly number[], taps: readonly number[], ms: number): number {
  const b = copycatBreakdown(order, taps, ms);
  return b.run + b.all + b.quick;
}

/**
 * The same breakdown from an answer's points, for the reveal (which has the taps and the
 * points, not the time): all of it right and more than the run and its bonus was quick.
 */
export function copycatSplit(order: readonly number[], taps: readonly number[], points: number): CopycatBreakdown {
  const run = copycatRun(order, taps);
  if (run < order.length) return { run, all: 0, quick: 0 };
  return { run, all: COPYCAT_ALL_BONUS, quick: points > run + COPYCAT_ALL_BONUS ? COPYCAT_QUICK_BONUS : 0 };
}

/** Taps: up to the longest pattern, each a pad. */
export function parseCopycat(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length > COPYCAT_MAX) return null;
  return raw.every((x) => Number.isInteger(x) && x >= 0 && x < COPYCAT_PADS) ? (raw as number[]) : null;
}

export const copycat = watchGame<CopycatQuestion, number[]>({
  id: 'copycat',
  name: 'Copycat',
  how: 'Watch the marbles light up, then tap them back in order: a point a light, +2 for all of it, +1 more for quick.',
  controls: 'Tap the four marbles in order',
  tips: [
    'The pattern grows each round: 4 lights, then 6, 8 and 10.',
    'It’s the same pattern each round, just longer. Remember the start.',
    'Only taps before your first slip count, so slow and right beats fast and wrong.',
    'Each marble has its own shape and note. Say them under your breath.',
  ],
  rounds: COPYCAT_LENGTHS.length,
  question: (seed, round) => ({ order: copycatPattern(seed).slice(0, COPYCAT_LENGTHS[Math.min(round, COPYCAT_LENGTHS.length - 1)]) }),
  showMs: (q) => copycatShowMs(q.order.length),
  answerMs: (q) => copycatAnswerMs(q.order.length),
  revealMs: (q) => copycatRevealMs(q.order.length),
  parseAnswer: parseCopycat,
  score: (q, taps, ms) => copycatPoints(q.order, taps, ms),
  truth: (q) => q.order,
  clue: (q) => q,
  playerClue: (q): CopycatPlayerClue => ({ length: q.order.length }),
});
