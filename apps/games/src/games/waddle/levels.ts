/** Which board each level and day gets. A level's board comes from its name, so it's the same for everyone. */
import { today } from '../../../shared/boards';
import { makePuzzle, seededRandom, seedFrom, type Puzzle } from '../../../shared/waddle';

/** From this level on, sizes mix and some levels are hard. Levels before it never change. */
export const MIXED_FROM = 250;

/** The sizes levels from MIXED_FROM on are dealt from. */
export const MIXED_SIZES = [8, 9, 10] as const;

/**
 * Levels get bigger as you go: 5×5 to start, 9×9 from level 66. From level 250 the sizes
 * mix: each run of three levels (250–252, 253–255, …) has one 8×8, one 9×9 and one 10×10,
 * dealt in an order that comes from the run's number, like a shuffled hand of three cards.
 * So it's the same for everyone, and no size comes up more than twice in a row.
 */
export function sizeForLevel(level: number): number {
  if (level <= 5) return 5;
  if (level <= 15) return 6;
  if (level <= 35) return 7;
  if (level <= 65) return 8;
  if (level < MIXED_FROM) return 9;
  const step = level - MIXED_FROM;
  const run = Math.floor(step / MIXED_SIZES.length);
  const rand = seededRandom(seedFrom(`sizes:${run}`));
  const hand: number[] = [...MIXED_SIZES];
  for (let i = hand.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [hand[i], hand[j]] = [hand[j]!, hand[i]!];
  }
  return hand[step % MIXED_SIZES.length]!;
}

/** Hard levels: every fifth level from 250 (250, 255, 260…). Their floes are never smaller than three squares. */
export function isHardLevel(level: number): boolean {
  return level >= MIXED_FROM && level % 5 === 0;
}

export const DAILY_SIZE = 8;

export interface Round {
  /** Where its progress is kept: "level:12" or "daily:2026-12-13". */
  key: string;
  title: string;
  size: number;
  level?: number;
  /** A hard level: no floe smaller than three squares. */
  hard?: boolean;
}

export function levelRound(level: number): Round {
  return { key: `level:${level}`, title: `Level ${level}`, size: sizeForLevel(level), level, ...(isHardLevel(level) && { hard: true }) };
}

export function dailyRound(day = today()): Round {
  return { key: `daily:${day}`, title: 'Today’s puzzle', size: DAILY_SIZE };
}

export function puzzleFor(round: Round): Puzzle {
  return makePuzzle(round.size, seedFrom(round.key), { hard: round.hard === true });
}
