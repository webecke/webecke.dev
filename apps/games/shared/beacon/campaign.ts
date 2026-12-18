/**
 * Beacon's campaign: 20 levels in four chapters, each a set number of waves with its own
 * mix of shades. Clear the last wave to win; stars for how much light is left. Levels
 * open one after another, and clearing them opens new gear in the Armory.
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

const all = { wisp: 3, dart: 3, brute: 2, spitter: 2, swarm: 2, husk: 2, warden: 1, splitter: 2 };

export const LEVELS: Level[] = [
  { n: 1, name: 'First Light', chapter: 1, tier: 1, waves: 3, count: 0.7, mix: { wisp: 1 }, reward: 30, brief: 'A few wisps drift in. Let the light do its work.', tips: ['bolt', 'flare'] },
  { n: 2, name: 'Quick Water', chapter: 1, tier: 2, waves: 4, count: 0.8, mix: { wisp: 6, dart: 4 }, reward: 45, brief: 'Darts are quick but frail.', tips: ['flare', 'net'] },
  { n: 3, name: 'Rising Tide', chapter: 1, tier: 3, waves: 5, count: 0.9, mix: { wisp: 5, dart: 3, brute: 1 }, reward: 60, brief: 'The first brutes: slow, tough, and they bite hard.', tips: ['chain', 'flare'] },
  { n: 4, name: 'The Narrows', chapter: 1, tier: 4, waves: 5, count: 1, mix: { dart: 5, wisp: 3, swarm: 2 }, reward: 80, brief: 'Swarms come five at a time. Lightning leaps between them.', tips: ['chain', 'net', 'kindle'] },
  { n: 5, name: 'Old Bones', chapter: 1, tier: 5, waves: 6, count: 1, mix: { brute: 4, wisp: 4, dart: 2 }, reward: 110, brief: 'A wall of brutes. Slow them down, or hit them hard.', tips: ['frost', 'lodestone', 'flare'] },

  { n: 6, name: 'Coral Teeth', chapter: 2, tier: 7, waves: 6, count: 1, mix: { brute: 3, wisp: 3, dart: 3, spitter: 1 }, reward: 140, brief: 'A spitter or two, stopping out of reach.', tips: ['eagle', 'storm'] },
  { n: 7, name: 'Shell Divers', chapter: 2, tier: 9, waves: 6, count: 1, mix: { husk: 4, wisp: 4, dart: 2 }, reward: 175, brief: 'Husks: armored shells that shrug off bolts. Burns and Storm go through.', tips: ['storm', 'frost'] },
  { n: 8, name: 'Spit and Foam', chapter: 2, tier: 10, waves: 6, count: 1, mix: { spitter: 4, wisp: 3, dart: 3 }, reward: 210, brief: 'Spitters, lots of them.', tips: ['eagle', 'storm', 'ward'] },
  { n: 9, name: 'Hard Going', chapter: 2, tier: 12, waves: 7, count: 1, mix: { husk: 3, brute: 3, wisp: 3, swarm: 1 }, reward: 260, brief: 'Husks and brutes together.', tips: ['ember', 'hunter'] },
  { n: 10, name: 'The Leviathan', chapter: 2, tier: 14, waves: 6, count: 0.9, mix: { wisp: 4, dart: 3, brute: 2, husk: 1 }, boss: 'boss', reward: 330, brief: 'A Leviathan rises on the last wave.', tips: ['storm', 'hunter', 'kindle'] },

  { n: 11, name: 'Fogbound', chapter: 3, tier: 16, waves: 7, count: 1, mix: { warden: 2, wisp: 4, dart: 3, spitter: 2 }, reward: 400, brief: 'Wardens wait in the fog and shield every shade near them.', tips: ['eagle', 'storm', 'lance'] },
  { n: 12, name: 'Far Voices', chapter: 3, tier: 18, waves: 7, count: 1, mix: { spitter: 5, warden: 2, dart: 3 }, reward: 470, brief: 'Spitters behind wardens.', tips: ['mirror', 'ward', 'storm'] },
  { n: 13, name: 'Needle Rain', chapter: 3, tier: 20, waves: 7, count: 1, mix: { dart: 6, swarm: 3, wisp: 2 }, reward: 540, brief: 'Darts and swarms, fast and many.', tips: ['chain', 'net', 'tide'] },
  { n: 14, name: 'Grey Wall', chapter: 3, tier: 22, waves: 8, count: 1, mix: { husk: 4, warden: 2, brute: 3, wisp: 2 }, reward: 640, brief: 'Armor everywhere, and wardens behind it.', tips: ['lance', 'ember', 'hunter'] },
  { n: 15, name: 'The Long Night', chapter: 3, tier: 24, waves: 8, count: 1, mix: all, boss: 'boss', reward: 760, brief: 'A bit of everything, and a Leviathan at the end.', tips: ['storm', 'ward', 'kindle'] },

  { n: 16, name: 'Breaking Point', chapter: 4, tier: 27, waves: 8, count: 1, mix: { splitter: 5, wisp: 3, dart: 2 }, reward: 880, brief: 'Splitters burst into quick shards when they go out.', tips: ['cinder', 'net', 'chain'] },
  { n: 17, name: 'Shoal of Knives', chapter: 4, tier: 29, waves: 8, count: 1, mix: { swarm: 5, splitter: 3, dart: 3 }, reward: 1000, brief: 'Swarms and shards from every side.', tips: ['tide', 'chain', 'cinder'] },
  { n: 18, name: 'Iron Tide', chapter: 4, tier: 31, waves: 9, count: 1, mix: { husk: 4, brute: 3, warden: 2, splitter: 2 }, reward: 1150, brief: 'The heaviest shades in the sea.', tips: ['lance', 'hunter', 'surge'] },
  { n: 19, name: 'The Gathering', chapter: 4, tier: 33, waves: 9, count: 1, mix: all, boss: 'boss', reward: 1300, brief: 'Everything at once, and a Leviathan.', tips: ['surge', 'storm', 'secondwind'] },
  { n: 20, name: 'The Maw', chapter: 4, tier: 36, waves: 10, count: 1, mix: all, boss: 'maw', reward: 1800, brief: 'The Maw rises from the deep, spilling swarms as it comes.', tips: ['storm', 'tide', 'secondwind'] },
];

export const levelAt = (n: number): Level | null => LEVELS[n - 1] ?? null;

/** Stars for a cleared level, by the share of health left: one for a clear, two at half, three at 85%. */
export const starsFor = (hpShare: number) => (hpShare >= 0.85 ? 3 : hpShare >= 0.5 ? 2 : 1);

/** Sparks for stars you didn't have before: a third of the reward each. */
export const starReward = (level: Level, before: number, after: number) => Math.round((level.reward * Math.max(0, after - before)) / 3);

/** How many levels are cleared (they open in order, so that's the furthest one). */
export const clearedCount = (stars: readonly number[]) => {
  let n = 0;
  while (n < LEVELS.length && (stars[n] ?? 0) > 0) n++;
  return n;
};

/** Whether a level can be played: the first, or the one after a cleared one. */
export const levelOpen = (n: number, stars: readonly number[]) => n >= 1 && n <= LEVELS.length && (n === 1 || (stars[n - 2] ?? 0) > 0);
