/** Which board each level and day gets. A level's board comes from its name, so it's the same for everyone. */
import { makePuzzle, seedFrom, type Puzzle } from '../../../shared/waddle';

/** Levels get bigger as you go: 5×5 to start, 9×9 from level 66 on. */
export function sizeForLevel(level: number): number {
  if (level <= 5) return 5;
  if (level <= 15) return 6;
  if (level <= 35) return 7;
  if (level <= 65) return 8;
  return 9;
}

export const DAILY_SIZE = 8;

/** Today on this phone, as 2026-12-13. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export interface Round {
  /** Where its progress is kept: "level:12" or "daily:2026-12-13". */
  key: string;
  title: string;
  size: number;
  level?: number;
}

export function levelRound(level: number): Round {
  return { key: `level:${level}`, title: `Level ${level}`, size: sizeForLevel(level), level };
}

export function dailyRound(day = today()): Round {
  return { key: `daily:${day}`, title: 'Today’s puzzle', size: DAILY_SIZE };
}

export function puzzleFor(round: Round): Puzzle {
  return makePuzzle(round.size, seedFrom(round.key));
}
