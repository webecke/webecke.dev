/**
 * Follow the Box (docs/quest.md, "Minigames"): a shell game with Quest's own Box. On the
 * TV a marble drops under one of the Boxes, then they shuffle; phones pick the Box it's
 * under. Each round is faster, with more swaps, and the last has four Boxes. The watch kit
 * (`../kits/watch.ts`) does the rest.
 *
 * A round's question is where the marble starts and the swaps, from the seed; where it
 * ends up is worked out from them (`truth`). TVs get the start and the swaps to draw the
 * shuffle (`clue`); phones only pick, so they get how many Boxes (`playerClue`) and nothing
 * the answer could be followed from. No React.
 */
import { watchGame } from '../kits/watch';

/** Each round: how many Boxes, how many swaps and how long each takes. */
export const FOLLOW_ROUNDS = [
  { boxes: 3, swaps: 5, stepMs: 620 },
  { boxes: 3, swaps: 8, stepMs: 450 },
  { boxes: 3, swaps: 11, stepMs: 340 },
  { boxes: 4, swaps: 10, stepMs: 420 },
] as const;

/** The show: the marble drops in and its Box comes down (`FOLLOW_INTRO_MS`), the swaps, then a moment still. */
export const FOLLOW_INTRO_MS = 1_700;
export const FOLLOW_END_MS = 300;
export const FOLLOW_ANSWER_MS = 6_000;

/** Points for the right Box, and a little more for a quick one. */
export const FOLLOW_POINTS = 5;
export const FOLLOW_QUICK = [
  { ms: 1_500, bonus: 2 },
  { ms: 3_000, bonus: 1 },
] as const;

export interface FollowQuestion {
  boxes: number;
  /** The place (0 is the left) the marble drops into. */
  start: number;
  /** The swaps in order: the two places whose Boxes trade places. */
  swaps: [number, number][];
  stepMs: number;
}

/** Where the marble ends up, and how many Boxes there were (for the labels). */
export interface FollowTruth {
  slot: number;
  boxes: number;
}

/** What phones get: how many Boxes to pick from. */
export interface FollowPlayerClue {
  boxes: number;
}

/** A small seeded generator (mulberry32): the same seed, the same shuffle, on every page. */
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

/** Where the marble is after the first `n` swaps (all of them if left out). */
export function marbleAt(q: Pick<FollowQuestion, 'start' | 'swaps'>, n = q.swaps.length): number {
  let at = q.start;
  for (const [a, b] of q.swaps.slice(0, n)) at = at === a ? b : at === b ? a : at;
  return at;
}

export function followQuestion(seed: number, round: number): FollowQuestion {
  const plan = FOLLOW_ROUNDS[Math.min(round, FOLLOW_ROUNDS.length - 1)]!;
  const rand = seeded((seed ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0);
  const pick = (n: number) => Math.floor(rand() * n);
  const n = plan.boxes;
  const start = pick(n);
  // Swaps at random, never the same pair three times running; and the marble's Box moves in
  // at least half of them, so there's something to follow.
  for (let tries = 0; ; tries++) {
    const swaps: [number, number][] = [];
    let at = start;
    let moved = 0;
    while (swaps.length < plan.swaps) {
      const a = pick(n);
      const b = (a + 1 + pick(n - 1)) % n;
      const pair: [number, number] = a < b ? [a, b] : [b, a];
      const [p1, p2] = [swaps.at(-1), swaps.at(-2)];
      if (p1 && p2 && p1[0] === pair[0] && p1[1] === pair[1] && p2[0] === pair[0] && p2[1] === pair[1]) continue;
      swaps.push(pair);
      if (at === pair[0] || at === pair[1]) {
        moved++;
        at = at === pair[0] ? pair[1] : pair[0];
      }
    }
    if (moved * 2 >= plan.swaps || tries >= 20) return { boxes: n, start, swaps, stepMs: plan.stepMs };
  }
}

export const followShowMs = (q: Pick<FollowQuestion, 'swaps' | 'stepMs'>) => FOLLOW_INTRO_MS + q.swaps.length * q.stepMs + FOLLOW_END_MS;

export function followScore(q: FollowQuestion, answer: number, ms: number): number {
  if (answer !== marbleAt(q)) return 0;
  return FOLLOW_POINTS + (FOLLOW_QUICK.find((s) => ms <= s.ms)?.bonus ?? 0);
}

export const followbox = watchGame<FollowQuestion, number>({
  id: 'followbox',
  name: 'Follow the Box',
  how: 'A marble goes under a Box, then the Boxes shuffle. Which one is it under?',
  controls: 'Tap the Box it’s under',
  tips: [
    'Each round has more swaps, and they get faster. The last round has 4 Boxes.',
    'The right Box scores 5, plus 2 for a quick answer or 1 for a fairly quick one.',
    'Keep your eyes on one Box, not the marble.',
    'Most points after all the rounds wins.',
  ],
  rounds: FOLLOW_ROUNDS.length,
  question: followQuestion,
  showMs: followShowMs,
  answerMs: FOLLOW_ANSWER_MS,
  parseAnswer: (raw) => (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < 4 ? raw : null),
  score: followScore,
  truth: (q): FollowTruth => ({ slot: marbleAt(q), boxes: q.boxes }),
  // The start and the swaps, never where it ends up; and phones not even those.
  clue: (q): FollowQuestion => ({ boxes: q.boxes, start: q.start, swaps: q.swaps, stepMs: q.stepMs }),
  playerClue: (q): FollowPlayerClue => ({ boxes: q.boxes }),
});
