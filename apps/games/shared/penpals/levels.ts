/** Pen Pals' three levels, apart from the words themselves (words.ts), which only the Worker loads. */
export const LEVELS = [1, 2, 3] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_NAMES: Record<Level, string> = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };

/** A word as it's shown: its first name, without the other answers that count. */
export const shown = (word: string) => word.split('|')[0]!;
