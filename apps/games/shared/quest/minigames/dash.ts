/**
 * Dungeon Dash as a score race (docs/quest.md, "Minigames"): everyone dives from the same
 * first floor for up to 45 seconds, scoring as Dungeon Dash does (gold, from the floor and
 * from monsters, and 100 a floor: it only goes up). Monsters move only when you do, so
 * lasting longest says nothing: places go by score, in or out (`byScore`), and the last one
 * in plays on until they've passed the rest. There's
 * no boon pick: going down fills your hearts, and each floor comes from the race's seed and
 * its depth, so floor 3 is the same for everyone however they got there.
 */
import { H, W, choose, newRun, type DashState, type Enemy, type Item } from '../../dash';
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
 * Floor `depth` of the race as it starts, the same for everyone: its walls, stairs, monsters,
 * gold and where you land on it. The TV draws the floors everyone's on with it.
 */
export function dashFloor(seed: number, depth: number): DashState {
  const first = dashRaceRun(seed);
  return depth <= 1 ? first : dashDown({ ...first, depth, phase: 'boon' }, seed);
}

/**
 * What's left on someone's floor, small enough to stream after every move: a number for each
 * monster the floor starts with (0 once it's dead, else its square and whether it's resting),
 * and a bit for each of its gold and potions still there. The kinds come from the floor.
 */
export type DashLeft = [monsters: number[], items: number];

type Things = Pick<DashState, 'enemies' | 'items'>;

/** `floor` is `dashFloor` of the run's own depth. */
export function packLeft(s: DashState, floor: DashState): DashLeft {
  // A run's ids carry on from floor to floor: monsters first, then items, in the floor's order.
  const first = s.nextId - floor.enemies.length - floor.items.length;
  const monsters = floor.enemies.map((_, i) => {
    const e = s.enemies.find((m) => m.id === first + i);
    return e ? 1 + (e.y * W + e.x) * 2 + (e.resting ? 1 : 0) : 0;
  });
  const items = floor.items.reduce((bits, _, i) => (s.items.some((it) => it.id === first + floor.enemies.length + i) ? bits | (1 << i) : bits), 0);
  return [monsters, items];
}

/** The monsters and items `packLeft` packed, or null if it isn't one for this floor. */
export function unpackLeft(raw: unknown, floor: DashState): Things | null {
  if (!Array.isArray(raw)) return null;
  const [monsters, items] = raw as [unknown, unknown];
  if (!Array.isArray(monsters) || monsters.length !== floor.enemies.length || !Number.isInteger(items)) return null;
  if (!monsters.every((n) => Number.isInteger(n) && n >= 0 && n <= W * H * 2)) return null;
  return {
    enemies: floor.enemies.flatMap((e, i) => {
      const n = (monsters as number[])[i]! - 1;
      const square = n >> 1;
      return n < 0 ? [] : [{ ...e, x: square % W, y: Math.floor(square / W), resting: (n & 1) === 1 }];
    }),
    items: floor.items.filter((_, i) => ((items as number) >> i) & 1),
  };
}

/** A floor's monsters and items as the TV shows them, with whose runs each is in. */
export interface DashSeen {
  enemies: { enemy: Enemy; whose: string[] }[];
  items: { item: Item; whose: string[] }[];
}

/**
 * Everyone fights their own monsters and picks up their own gold, so one floor on the TV
 * shows them all: a monster once wherever it's in the same place for several people, at
 * most one to a square, and an item until everyone there has taken it.
 */
export function dashSeen(runs: ({ key: string } & Things)[]): DashSeen {
  const enemies = new Map<number, DashSeen['enemies'][number]>();
  const items = new Map<number, DashSeen['items'][number]>();
  for (const { key, ...run } of runs) {
    for (const enemy of run.enemies) {
      const square = enemy.y * W + enemy.x;
      const there = enemies.get(square);
      if (there) there.whose.push(key);
      else enemies.set(square, { enemy, whose: [key] });
    }
    for (const item of run.items) {
      const there = items.get(item.id);
      if (there) there.whose.push(key);
      else items.set(item.id, { item, whose: [key] });
    }
  }
  return { enemies: [...enemies.values()], items: [...items.values()] };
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
