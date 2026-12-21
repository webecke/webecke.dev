/**
 * Beacon's campaign: the first 20 levels in four chapters, each a set number of waves
 * with its own mix of shades. Later levels are made from the level number so every
 * phone gets the same fight, and there is no last level. Endless is a separate mode
 * and stays as it is. Clear the last wave to win; stars for how much light is left.
 * Levels open one after another, and clearing them opens new gear in the Armory.
 *
 * The rules play a level through `newRun(…, { level })`; this file is only the data and
 * the small sums for stars and rewards.
 */
import type { GearId } from './gear';
import type { Kind } from './rules';

export interface Level {
  /** 1 to 20. */
  n: number;
  name: string;
  chapter: number;
  /** How tough its first wave is, as an Endless wave number; each wave after is one more. */
  tier: number;
  waves: number;
  /** Times an Endless wave's count of shades. */
  count: number;
  /** How often each kind comes, by weight. */
  mix: Partial<Record<Kind, number>>;
  /** A big one in the middle of the last wave. */
  boss?: 'boss' | 'maw';
  /** Sparks for three stars; each new star pays a third. */
  reward: number;
  /** A word on what's coming. */
  brief: string;
  /** Gear that suits it. */
  tips: GearId[];
}

export const CHAPTERS = ['The Shoals', 'The Reef', 'The Fog Banks', 'The Deep'] as const;

/** The first stretch of campaign levels, kept exactly as they shipped. */
export const FIRST_LEVELS = 20;
/** The highest campaign level a link or a save will accept. */
export const MAX_LEVEL = 100_000;
/** How many levels the campaign list shows at least, locked ones included. */
export const LEVELS_SHOWN = 24;
/** How many locked levels ahead the list always shows. */
export const LEVELS_AHEAD = 8;

/** A campaign level number the generator and the pages will accept. */
export const isLevelNumber = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= MAX_LEVEL;

const LATER_NAMES = ['Night Water', 'Cold Current', 'Far Beacon', 'Black Swell', 'Last Lantern', 'Open Sea', 'Salt Wind', 'Deep Watch'] as const;
const later = new Map<number, Level>();

/** Chapter name for a campaign level, cycling the four shipped chapters after them. */
export function chapterName(chapter: number): string {
  if (chapter >= 1 && chapter <= CHAPTERS.length) return CHAPTERS[chapter - 1]!;
  const i = Math.max(0, chapter - 1);
  return `${CHAPTERS[i % CHAPTERS.length]} ${Math.floor(i / CHAPTERS.length) + 1}`;
}

/**
 * The last level number the campaign list shows: every level up through the next one
 * you can play, then locked ones ahead, and at least LEVELS_SHOWN.
 */
export function levelsListed(next: number): number {
  const n = isLevelNumber(next) ? next : 1;
  return Math.min(MAX_LEVEL, Math.max(LEVELS_SHOWN, n + LEVELS_AHEAD));
}

/** A later campaign level, from its number. Difficulty rises slowly and then holds. */
function laterLevel(n: number): Level {
  const hit = later.get(n);
  if (hit) return hit;
  const extra = n - FIRST_LEVELS;
  const chapter = Math.floor((n - 1) / 5) + 1;
  const boss: Level['boss'] = n % 10 === 0 ? 'maw' : n % 5 === 0 ? 'boss' : undefined;
  const level: Level = {
    n,
    name: LATER_NAMES[(n - 1) % LATER_NAMES.length]!,
    chapter,
    tier: Math.min(48, 36 + Math.floor(extra * 0.25)),
    waves: Math.min(10, 8 + (n % 3)),
    count: 1,
    mix: { wisp: 3, dart: 3, brute: 2, spitter: 2, swarm: 2, husk: 2, warden: 1, splitter: 2 },
    ...(boss ? { boss } : {}),
    reward: Math.min(4000, 1800 + extra * 20),
    brief: boss === 'maw' ? 'The Maw rises again, spilling swarms as it comes.' : boss === 'boss' ? 'A Leviathan rises on the last wave.' : 'The sea keeps sending shades. Hold the light.',
    tips: ['storm', 'spire', 'seawall'],
  };
  later.set(n, level);
  return level;
}

const all = { wisp: 3, dart: 3, brute: 2, spitter: 2, swarm: 2, husk: 2, warden: 1, splitter: 2 };

export const LEVELS: Level[] = [
  { n: 1, name: 'First Light', chapter: 1, tier: 1, waves: 3, count: 0.7, mix: { wisp: 1 }, reward: 30, brief: 'A few wisps drift in. Let the light do its work.', tips: ['bolt', 'flare'] },
  { n: 2, name: 'Quick Water', chapter: 1, tier: 2, waves: 4, count: 0.8, mix: { wisp: 6, dart: 4 }, reward: 45, brief: 'Darts are quick but frail.', tips: ['flare', 'sentry'] },
  { n: 3, name: 'Rising Tide', chapter: 1, tier: 3, waves: 5, count: 0.9, mix: { wisp: 5, dart: 3, brute: 1 }, reward: 60, brief: 'The first brutes: slow, tough, and they bite hard.', tips: ['chain', 'flare'] },
  { n: 4, name: 'The Narrows', chapter: 1, tier: 4, waves: 5, count: 1, mix: { dart: 5, wisp: 3, swarm: 2 }, reward: 80, brief: 'Swarms come five at a time. Lightning leaps between them.', tips: ['chain', 'sentry', 'kindle'] },
  { n: 5, name: 'Old Bones', chapter: 1, tier: 5, waves: 6, count: 1, mix: { brute: 4, wisp: 4, dart: 2 }, reward: 110, brief: 'A wall of brutes. Slow them down, or hit them hard.', tips: ['frost', 'thorns', 'flare'] },

  { n: 6, name: 'Coral Teeth', chapter: 2, tier: 7, waves: 6, count: 1, mix: { brute: 3, wisp: 3, dart: 3, spitter: 1 }, reward: 140, brief: 'A spitter or two, stopping out of reach.', tips: ['sentry', 'storm'] },
  { n: 7, name: 'Shell Divers', chapter: 2, tier: 9, waves: 6, count: 1, mix: { husk: 4, wisp: 4, dart: 2 }, reward: 175, brief: 'Husks: armored shells that shrug off bolts. Burns and Storm go through.', tips: ['storm', 'frost'] },
  { n: 8, name: 'Spit and Foam', chapter: 2, tier: 10, waves: 6, count: 1, mix: { spitter: 4, wisp: 3, dart: 3 }, reward: 210, brief: 'Spitters, lots of them.', tips: ['kite', 'storm', 'sentry'] },
  { n: 9, name: 'Hard Going', chapter: 2, tier: 12, waves: 7, count: 1, mix: { husk: 3, brute: 3, wisp: 3, swarm: 1 }, reward: 260, brief: 'Husks and brutes together.', tips: ['ember', 'thorns'] },
  { n: 10, name: 'The Leviathan', chapter: 2, tier: 14, waves: 6, count: 0.9, mix: { wisp: 4, dart: 3, brute: 2, husk: 1 }, boss: 'boss', reward: 330, brief: 'A Leviathan rises on the last wave.', tips: ['storm', 'kite', 'kindle'] },

  { n: 11, name: 'Fogbound', chapter: 3, tier: 16, waves: 7, count: 1, mix: { warden: 2, wisp: 4, dart: 3, spitter: 2 }, reward: 400, brief: 'Wardens wait in the fog and shield every shade near them.', tips: ['kite', 'storm', 'ember'] },
  { n: 12, name: 'Far Voices', chapter: 3, tier: 18, waves: 7, count: 1, mix: { spitter: 5, warden: 2, dart: 3 }, reward: 470, brief: 'Spitters behind wardens.', tips: ['kite', 'ward', 'storm'] },
  { n: 13, name: 'Needle Rain', chapter: 3, tier: 20, waves: 7, count: 1, mix: { dart: 6, swarm: 3, wisp: 2 }, reward: 540, brief: 'Darts and swarms, fast and many.', tips: ['chain', 'halo', 'tide'] },
  { n: 14, name: 'Grey Wall', chapter: 3, tier: 22, waves: 8, count: 1, mix: { husk: 4, warden: 2, brute: 3, wisp: 2 }, reward: 640, brief: 'Armor everywhere, and wardens behind it.', tips: ['lance', 'ember', 'seawall'] },
  { n: 15, name: 'The Long Night', chapter: 3, tier: 24, waves: 8, count: 1, mix: all, boss: 'boss', reward: 760, brief: 'A bit of everything, and a Leviathan at the end.', tips: ['storm', 'ward', 'kindle'] },

  { n: 16, name: 'Breaking Point', chapter: 4, tier: 27, waves: 8, count: 1, mix: { splitter: 5, wisp: 3, dart: 2 }, reward: 880, brief: 'Splitters burst into quick shards when they go out.', tips: ['mines', 'halo', 'chain'] },
  { n: 17, name: 'Shoal of Knives', chapter: 4, tier: 29, waves: 8, count: 1, mix: { swarm: 5, splitter: 3, dart: 3 }, reward: 1000, brief: 'Swarms and shards from every side.', tips: ['tide', 'chain', 'mortar'] },
  { n: 18, name: 'Iron Tide', chapter: 4, tier: 31, waves: 9, count: 1, mix: { husk: 4, brute: 3, warden: 2, splitter: 2 }, reward: 1150, brief: 'The heaviest shades in the sea.', tips: ['lance', 'mines', 'surge'] },
  { n: 19, name: 'The Gathering', chapter: 4, tier: 33, waves: 9, count: 1, mix: all, boss: 'boss', reward: 1300, brief: 'Everything at once, and a Leviathan.', tips: ['surge', 'storm', 'spire'] },
  { n: 20, name: 'The Maw', chapter: 4, tier: 36, waves: 10, count: 1, mix: all, boss: 'maw', reward: 1800, brief: 'The Maw rises from the deep, spilling swarms as it comes.', tips: ['storm', 'spire', 'seawall'] },
];

export function levelAt(n: number): Level | null {
  if (!isLevelNumber(n)) return null;
  return LEVELS[n - 1] ?? laterLevel(n);
}

/** Stars for a cleared level, by the share of health left: one for a clear, two at half, three at 85%. */
export const starsFor = (hpShare: number) => (hpShare >= 0.85 ? 3 : hpShare >= 0.5 ? 2 : 1);

/** Sparks for stars you didn't have before: a third of the reward each. */
export const starReward = (level: Level, before: number, after: number) => Math.round((level.reward * Math.max(0, after - before)) / 3);

/** How many levels are cleared (they open in order, so that's the furthest one). */
export const clearedCount = (stars: readonly number[]) => {
  let n = 0;
  while (n < MAX_LEVEL && (stars[n] ?? 0) > 0) n++;
  return n;
};

/** Whether a level can be played: the first, or the one after a cleared one. */
export const levelOpen = (n: number, stars: readonly number[]) => isLevelNumber(n) && (n === 1 || (stars[n - 2] ?? 0) > 0);
