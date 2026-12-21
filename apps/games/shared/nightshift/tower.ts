/**
 * Night Shift's towers, made from a seed: how many floors, where the elevator shafts run,
 * the doors (plain ones, where watchbots come out, and the lit ones with blueprints),
 * the lamps, and the street door you leave by. No React, no DOM.
 *
 * Floors count down from the roof (floor 0) to the street (the last floor). x runs across
 * the tower from 0 to WIDTH. A shaft runs from its top floor to its bottom floor; the
 * shafts form a chain from the roof to the street, each one overlapping the next by at
 * least a floor, so every tower can be finished. A few extra shafts add short cuts.
 */

/** The tower's inside width, in units. */
export const WIDTH = 12;
/** Half a shaft's width. */
export const SHAFT_HALF = 0.7;
/** Where shafts can stand, across the tower. */
export const SHAFT_SPOTS = [2.4, 4.8, 7.2, 9.6] as const;
/** How far apart doors stand, at least. */
const DOOR_GAP = 1.7;
/** How far a door or lamp stays from a shaft's middle, at least. */
const SHAFT_CLEAR = SHAFT_HALF + 0.75;

export interface ShaftSpec {
  x: number;
  /** The highest floor it reaches (the smaller number). */
  top: number;
  /** The lowest floor it reaches. */
  bottom: number;
  /** The floor its car starts at. */
  start: number;
}

export interface DoorSpec {
  floor: number;
  x: number;
  /** A lit door with a blueprint behind it. */
  file: boolean;
}

export interface LampSpec {
  floor: number;
  x: number;
}

export interface TowerPlan {
  tower: number;
  seed: number;
  floors: number;
  shafts: ShaftSpec[];
  doors: DoorSpec[];
  lamps: LampSpec[];
  /** The street door, on the last floor. */
  exitX: number;
  /** Where the fox lands on the roof. */
  startX: number;
  /** The look: which of the night palettes (draw.ts). */
  palette: number;
}

/** A small seeded random number generator (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Floors in a tower, roof and street included: taller each time, up to 26. */
export const floorsFor = (tower: number) => Math.min(26, 8 + 2 * tower);
/** Blueprints in a tower. */
export const filesFor = (tower: number) => Math.min(7, 2 + tower);

const int = (rand: () => number, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = <T,>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;

/** Whether a shaft at x already runs through any of floors top..bottom. */
function shaftClash(shafts: ShaftSpec[], x: number, top: number, bottom: number) {
  return shafts.some((s) => s.x === x && s.top <= bottom + 1 && s.bottom >= top - 1);
}

/** The tower for a run's n-th building, from a seed. The same two always make the same tower. */
export function makeTower(tower: number, seed: number): TowerPlan {
  const rand = makeRng(seed ^ Math.imul(tower, 0x9e3779b1));
  const floors = floorsFor(tower);
  const street = floors - 1;

  // The chain: from the roof down to the street, each shaft overlapping the one before.
  const shafts: ShaftSpec[] = [];
  let top = 0;
  let lastX: number | null = null;
  for (let guard = 0; guard < 50; guard++) {
    // The longest span (up to a random one) that still leaves a free spot.
    let bottom = Math.min(street, top + int(rand, 3, 6));
    let spots = SHAFT_SPOTS.filter((x) => x !== lastX && !shaftClash(shafts, x, top, bottom));
    while (!spots.length && bottom > top + 1) {
      bottom--;
      spots = SHAFT_SPOTS.filter((x) => x !== lastX && !shaftClash(shafts, x, top, bottom));
    }
    if (!spots.length) {
      // Boxed in: start this one a floor lower on the shaft before, and try again.
      const prev = shafts[shafts.length - 1]!;
      if (top < prev.bottom) top++;
      else prev.bottom = Math.min(street, prev.bottom + 1);
      continue;
    }
    const x = pick(rand, spots);
    shafts.push({ x, top, bottom, start: top === 0 ? 0 : int(rand, top, bottom) });
    lastX = x;
    if (bottom >= street) break;
    // The next starts somewhere on this one's lower half, never at its top.
    top = int(rand, Math.max(top + 1, bottom - 2), bottom);
  }
  // A couple of short cuts.
  const extras = int(rand, 0, Math.min(3, Math.floor(floors / 8)));
  for (let i = 0; i < extras; i++) {
    const t = int(rand, 1, street - 2);
    const b = Math.min(street, t + int(rand, 2, 4));
    const spots = SHAFT_SPOTS.filter((x) => !shaftClash(shafts, x, t, b));
    if (spots.length) shafts.push({ x: pick(rand, spots), top: t, bottom: b, start: int(rand, t, b) });
  }

  const shaftsOn = (floor: number) => shafts.filter((s) => s.top <= floor && s.bottom >= floor);
  const clearOfShafts = (floor: number, x: number) => shaftsOn(floor).every((s) => Math.abs(s.x - x) >= SHAFT_CLEAR);

  const startX = (() => {
    const first = shafts[0]!.x;
    const side = first > WIDTH / 2 ? -1 : 1;
    return first + side * 2;
  })();
  const exitX = shafts[shafts.length - 1]!.x > WIDTH / 2 ? 0.9 : WIDTH - 0.9;

  // Doors: two or three on each floor, clear of the shafts, the exit and each other.
  const doors: DoorSpec[] = [];
  for (let floor = 0; floor <= street; floor++) {
    const want = floor === 0 ? 1 : floor === street ? 2 : int(rand, 2, 3);
    const here: number[] = [];
    for (let tries = 0; tries < 40 && here.length < want; tries++) {
      const x = Math.round((0.9 + rand() * (WIDTH - 1.8)) * 10) / 10;
      if (!clearOfShafts(floor, x)) continue;
      if (here.some((d) => Math.abs(d - x) < DOOR_GAP)) continue;
      if (floor === street && Math.abs(x - exitX) < DOOR_GAP) continue;
      if (floor === 0 && Math.abs(x - startX) < 1.5) continue;
      here.push(x);
    }
    for (const x of here.sort((a, b) => a - b)) doors.push({ floor, x, file: false });
  }

  // Blueprints: behind one door on each of several floors, spread down the tower.
  const middle = doors.filter((d) => d.floor > 0 && d.floor < street);
  const floorsWithDoors = [...new Set(middle.map((d) => d.floor))];
  const count = Math.min(filesFor(tower), floorsWithDoors.length);
  // Split the floors into `count` bands and take one from each, so they spread out.
  for (let i = 0; i < count; i++) {
    const band = floorsWithDoors.slice(Math.floor((i * floorsWithDoors.length) / count), Math.floor(((i + 1) * floorsWithDoors.length) / count));
    const floor = pick(rand, band);
    pick(rand, middle.filter((d) => d.floor === floor)).file = true;
  }

  // Lamps: one or two hanging on each floor below the roof, clear of the shafts.
  const lamps: LampSpec[] = [];
  for (let floor = 1; floor <= street; floor++) {
    const want = int(rand, 1, 2);
    const here: number[] = [];
    for (let tries = 0; tries < 30 && here.length < want; tries++) {
      const x = Math.round((1 + rand() * (WIDTH - 2)) * 10) / 10;
      if (!clearOfShafts(floor, x) || here.some((l) => Math.abs(l - x) < 3)) continue;
      here.push(x);
    }
    for (const x of here) lamps.push({ floor, x });
  }

  return { tower, seed, floors, shafts, doors, lamps, exitX, startX, palette: (tower - 1) % 4 };
}

/**
 * Whether the street can be reached from the roof by the shafts: each shaft joins the
 * floors it runs through, and walking joins everything on one floor.
 */
export function streetReachable(plan: TowerPlan): boolean {
  const seen = new Set<number>([0]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of plan.shafts) {
      let touches = false;
      for (let f = s.top; f <= s.bottom; f++) if (seen.has(f)) touches = true;
      if (!touches) continue;
      for (let f = s.top; f <= s.bottom; f++) {
        if (!seen.has(f)) {
          seen.add(f);
          grew = true;
        }
      }
    }
  }
  return seen.has(plan.floors - 1) && seen.size === plan.floors;
}
