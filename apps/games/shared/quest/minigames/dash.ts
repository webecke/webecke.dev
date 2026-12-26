/**
 * Dungeon Dash as a score race (docs/quest.md, "Minigames"): everyone dives from the same
 * first floor for up to 45 seconds, scoring as Dungeon Dash does (gold, from the floor and
 * from monsters, and 100 a floor: it only goes up). Monsters move only when you do, so
 * lasting longest says nothing: places go by score, in or out (`byScore`), and the last one
 * in plays on until they've passed the rest. There's
 * no boon pick: going down fills your hearts, and each floor comes from the race's seed and
 * its depth, so floor 3 is the same for everyone however they got there.
 */
import { choose, newRun, type DashState } from '../../dash';
import { scoreRace } from '../kits/race';

export const DASH_RUN_MS = 45_000;

/** The race's first floor, the same for everyone. */
export const dashRaceRun = (seed: number): DashState => newRun(seed);

/** Down the stairs in a race: Patch up for everyone (hearts full), and the next floor from the race's seed. */
export function dashDown(s: DashState, seed: number): DashState {
  if (s.phase !== 'boon') return s;
  return choose({ ...s, seed: (seed ^ Math.imul(s.depth, 0x9e3779b1)) | 0, offer: ['heal'] }, 'heal');
}

/**
 * Floor `depth` of the race as it starts, the same for everyone: its walls, stairs and where
 * you land on it. The TV draws the floors everyone's on with it.
 */
export function dashFloor(seed: number, depth: number): DashState {
  const first = dashRaceRun(seed);
  return depth <= 1 ? first : dashDown({ ...first, depth, phase: 'boon' }, seed);
}

/**
 * Every pile of gold and every monster on the first 20 floors, and their stairs, comes to
 * about 5,500. Nobody gets that deep in 45 seconds at one damage a hit: bots moving 10
 * times a second score about 1,000 at best (tests/quest-races.test.ts).
 */
export const DASH_MAX_SCORE = 5_500;

export const dash = scoreRace({
  id: 'dash',
  name: 'Dash Race',
  how: 'Find the stairs, grab the gold, mind the monsters. Out of hearts and you’re out. The most points wins: if you’re the last one in, keep going until you’ve scored more than anyone else.',
  controls: 'Swipe or use the pad; tap the hourglass to wait',
  tips: [
    'Every floor down fills your hearts again, so the stairs are your best friend.',
    'Gold scores, and so does every floor down: 100 each.',
    'Everyone gets the same floors, so the quickest diver usually wins.',
    'It’s points that count, not staying alive. Standing still scores nothing, and it all stops at 45 seconds.',
  ],
  runMs: DASH_RUN_MS,
  maxScore: DASH_MAX_SCORE,
  byScore: true,
});
