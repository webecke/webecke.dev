/**
 * Bannerfall's campaign: twelve battles against Red, the Ashen Banner, across the
 * kingdom. No React. Each battle has its map, how good Red's commander is, the troops
 * Red brings, and the troop it unlocks for you. Stars: one for winning, one for winning
 * with at least half your keep standing, and one for winning within the time.
 */
import type { BotLevel } from './ai';
import type { MapId } from './maps';
import { FIGHTERS, type Fighter } from './troops';

export interface Battle {
  n: number;
  name: string;
  /** A line of story, before the battle. */
  story: string;
  map: MapId;
  bot: BotLevel;
  /** What Red brings. */
  enemy: Fighter[];
  /** Red's extra: starting gold and income (0.1 is a tenth more). */
  edge?: { gold: number; income: number };
  /** The troop you unlock by winning it, if any. */
  unlocks?: Fighter;
  /** Win within this many seconds for the third star. */
  par: number;
}

export const BATTLES: Battle[] = [
  { n: 1, name: 'The Ford', story: 'Red riders were seen at the river. Hold the bridges with squires and archers.', map: 'greenford', bot: 'easy', enemy: ['squire', 'archer'], unlocks: 'pikeman', par: 240 },
  { n: 2, name: 'Hoofbeats', story: 'Red sends knights now. Your new pikemen hurt riders three times over.', map: 'greenford', bot: 'easy', enemy: ['squire', 'archer', 'knight'], unlocks: 'knight', par: 240 },
  { n: 3, name: 'Market Square', story: 'One great bridge, with the market on it. Your own knights ride for the first time.', map: 'crossroads', bot: 'normal', enemy: ['squire', 'archer', 'pikeman', 'knight'], unlocks: 'friar', par: 270 },
  { n: 4, name: 'Mill Road', story: 'Three bridges over the millstream. Friars keep your line standing.', map: 'millrun', bot: 'normal', enemy: ['squire', 'archer', 'pikeman', 'knight', 'friar'], unlocks: 'sapper', par: 270 },
  { n: 5, name: 'Broken Towers', story: 'Sappers run past the fighting to blow up a tower. Red will try it too.', map: 'crossroads', bot: 'normal', enemy: ['squire', 'archer', 'knight', 'sapper', 'friar'], par: 270 },
  { n: 6, name: 'Thin Ice', story: 'The lake froze overnight. Crossing it is short, but slow going.', map: 'frostmere', bot: 'normal', enemy: ['squire', 'archer', 'pikeman', 'knight', 'sapper'], edge: { gold: 40, income: 0.05 }, unlocks: 'mangonel', par: 300 },
  { n: 7, name: 'The Gorge', story: 'Two bridges over the gorge, and spikes on both. Mangonels throw stones from far back.', map: 'twingorge', bot: 'normal', enemy: ['squire', 'archer', 'pikeman', 'knight', 'mangonel'], edge: { gold: 60, income: 0.1 }, par: 300 },
  { n: 8, name: 'Harvest', story: 'Red is short of grain. Keep your farmhands safe and outlast them.', map: 'millrun', bot: 'hard', enemy: ['squire', 'archer', 'pikeman', 'friar', 'mangonel'], par: 300 },
  { n: 9, name: 'Whiteout', story: 'Snow on the lake and Red at full strength. Watch the bridges at the edges.', map: 'frostmere', bot: 'hard', enemy: ['archer', 'pikeman', 'knight', 'friar', 'sapper'], edge: { gold: 40, income: 0.05 }, unlocks: 'champion', par: 330 },
  { n: 10, name: 'Ember Bridge', story: 'One wide bridge over the chasm. Champions shrug off the spikes.', map: 'emberpass', bot: 'hard', enemy: ['squire', 'archer', 'pikeman', 'knight', 'champion'], edge: { gold: 60, income: 0.1 }, par: 330 },
  { n: 11, name: 'Crossing Paths', story: 'Back to the gorge, where the bridges are close. Red’s best captains wait there.', map: 'twingorge', bot: 'hard', enemy: ['archer', 'pikeman', 'knight', 'mangonel', 'champion'], edge: { gold: 80, income: 0.15 }, par: 360 },
  { n: 12, name: 'Bannerfall', story: 'The Ashen Banner’s own warlord holds the pass. Bring it down.', map: 'emberpass', bot: 'lord', enemy: ['pikeman', 'knight', 'friar', 'mangonel', 'champion'], edge: { gold: 100, income: 0.15 }, par: 390 },
];

/** What you can take into battle at first. */
export const STARTING_TROOPS: Fighter[] = ['squire', 'archer'];

/** The fighters unlocked once these battles are won (by battle number, 1 to 12). */
export function unlockedTroops(won: (n: number) => boolean): Fighter[] {
  const have = new Set<Fighter>(STARTING_TROOPS);
  for (const b of BATTLES) if (b.unlocks && won(b.n)) have.add(b.unlocks);
  return FIGHTERS.filter((f) => have.has(f));
}

/** Stars for a won battle: winning, half the keep left, and within the time. */
export function starsFor(b: Battle, end: { won: boolean; keepShare: number; seconds: number }): number {
  if (!end.won) return 0;
  return 1 + (end.keepShare >= 0.5 ? 1 : 0) + (end.seconds <= b.par ? 1 : 0);
}

/** Honor for each star, the first time it's earned. Spent at the forge. */
export const HONOR_PER_STAR = 2;
