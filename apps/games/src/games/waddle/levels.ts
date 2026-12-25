/** Which board each level and day gets. A level's board comes from its name, so it's the same for everyone. */
import { today } from '../../../shared/boards';
import { makePuzzle, seededRandom, seedFrom, type Puzzle } from '../../../shared/waddle';
import { COUNTING, GUESSING, grade } from '../../../shared/waddle-grade';

/**
 * From this level on, boards are made the newer way: sizes mix, every fifth level is
 * hard, and every board is checked to need no guessing. Levels before it, and every
 * day's puzzle, are as they always were (a test holds them to it).
 */
export const MIXED_FROM = 50;

/** The sizes ordinary levels from MIXED_FROM are dealt from. */
export const MIXED_SIZES = [8, 9, 10] as const;
/** The sizes hard levels are dealt from. */
export const HARD_SIZES = [9, 10, 11] as const;
/** Every this many levels from MIXED_FROM is hard. */
export const HARD_EVERY = 5;

/** Hard levels: 50, 55, 60… No floe smaller than three squares, and they need counting or a what-if (shared/waddle-grade.ts). */
export function isHardLevel(level: number): boolean {
  return level >= MIXED_FROM && (level - MIXED_FROM) % HARD_EVERY === 0;
}

/**
 * Deals sizes like a shuffled hand of cards: each run of as many levels as there are
 * sizes gets one of each, in an order that comes from the run's number. So everyone gets
 * the same, and no size comes up more than twice in a row.
 */
function dealt(sizes: readonly number[], deck: string, index: number): number {
  const rand = seededRandom(seedFrom(`${deck}:${Math.floor(index / sizes.length)}`));
  const hand = [...sizes];
  for (let i = hand.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [hand[i], hand[j]] = [hand[j]!, hand[i]!];
  }
  return hand[index % sizes.length]!;
}

/**
 * Levels get bigger as you go: 5×5 to start, up to 8×8 by level 36. From level 50,
 * ordinary levels are dealt 8×8, 9×9 and 10×10, and hard levels (their own hand) 9×9,
 * 10×10 and 11×11.
 */
export function sizeForLevel(level: number): number {
  if (level <= 5) return 5;
  if (level <= 15) return 6;
  if (level <= 35) return 7;
  if (level < MIXED_FROM) return 8;
  const step = level - MIXED_FROM;
  if (isHardLevel(level)) return dealt(HARD_SIZES, 'hard-sizes', step / HARD_EVERY);
  // Which ordinary level this is, counting from MIXED_FROM: hard ones don't count.
  return dealt(MIXED_SIZES, 'sizes', step - Math.ceil(step / HARD_EVERY));
}

export const DAILY_SIZE = 8;

export interface Round {
  /** Where its progress is kept: "level:12" or "daily:2026-12-13". */
  key: string;
  title: string;
  size: number;
  level?: number;
  /** A hard level: no floe smaller than three squares, and it needs counting or a what-if. */
  hard?: boolean;
}

export function levelRound(level: number): Round {
  return { key: `level:${level}`, title: `Level ${level}`, size: sizeForLevel(level), level, ...(isHardLevel(level) && { hard: true }) };
}

export function dailyRound(day = today()): Round {
  return { key: `daily:${day}`, title: 'Today’s puzzle', size: DAILY_SIZE };
}

/**
 * The board for a round. From MIXED_FROM, a board is kept only if it can be solved without
 * guessing, and a hard one only if it needs counting or a what-if; otherwise the maker
 * deals again from the same seed, so it's still the same board for everyone.
 */
/**
 * Boards already made, by round key: a big hard board can take a moment, so the next
 * level's is made while you look at the one you've just solved (`makeAhead`). Each is the
 * same board every time, so keeping it changes nothing but the wait.
 */
const made = new Map<string, Puzzle>();
const KEEP = 6;

/** The board for a round: the same one for everyone. Don't change what it returns. */
export function puzzleFor(round: Round): Puzzle {
  const had = made.get(round.key);
  if (had && had.size === round.size) return had;
  const puzzle = makeFor(round);
  made.set(round.key, puzzle);
  if (made.size > KEEP) made.delete(made.keys().next().value!);
  return puzzle;
}

/**
 * Makes a round's board when the browser has nothing else to do, so it's ready when
 * the round opens. Returns a function that calls it off.
 */
export function makeAhead(round: Round): () => void {
  if (made.has(round.key)) return () => {};
  const run = () => void puzzleFor(round);
  // Not every browser has it (Safari added it late), and the Worker's types don't.
  const idle = globalThis as { requestIdleCallback?: (f: () => void, o: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  if (idle.requestIdleCallback && idle.cancelIdleCallback) {
    const id = idle.requestIdleCallback(run, { timeout: 2000 });
    return () => idle.cancelIdleCallback!(id);
  }
  const id = setTimeout(run, 200);
  return () => clearTimeout(id);
}

function makeFor(round: Round): Puzzle {
  const seed = seedFrom(round.key);
  if (round.level === undefined || round.level < MIXED_FROM) return makePuzzle(round.size, seed);
  const hard = round.hard === true;
  return makePuzzle(round.size, seed, {
    carving: true,
    hard,
    accept: (p) => {
      const g = grade(p);
      return g !== GUESSING && (!hard || g >= COUNTING);
    },
  });
}
