import { describe, expect, it } from 'vitest';
import { readLevel, type Level, type LevelDef, type Role } from '../shared/solnox/level';
import { LEVELS, LEVEL_DEFS } from '../shared/solnox/levels';
import { SLOTS, TEAM_COLORS, colorOf, parsePos } from '../shared/solnox/online';
import { BODY_H, BODY_W, STEP, hazard, newBody, step, type Body, type Input } from '../shared/solnox/physics';
import { GATE_SECONDS, checkDone, crawlerAt, deviceRect, gemsOf, newWorld, pressPlates, pullLever, reachFlag, spawnPoint, takeGem, wantsOn } from '../shared/solnox/world';
import { solve } from './solnox-solver';

/** A little test room: two starts, both doors, a pool of each, brambles, and each bridge. */
const ROOM: LevelDef = {
  name: 'Test room',
  blurb: '',
  rows: ['##############', '#............#', '#............#', '#............#', '#............#', '#12..*+.F.A.B#', '###snxLN######', '##############'],
  things: [
    { kind: 'lever', id: 'a', x: 1, y: 4 },
    { kind: 'lever', id: 'b', x: 9, y: 4 },
    { kind: 'plate', id: 'p', x: 8, y: 5 },
    { kind: 'gate', x: 12, y: 1, w: 1, h: 3, by: ['a', 'b'] },
    { kind: 'gate', x: 11, y: 1, w: 1, h: 3, by: ['p'] },
  ],
};
const room = readLevel(ROOM);
const NONE: Input = { left: false, right: false, jump: false };
const JUMP: Input = { left: false, right: false, jump: true };
/** A body standing on the floor of the tile at column x, row y (its feet in that tile). */
const standing = (x: number, y: number) => ({ x: x + 0.15, y: y + 1 - BODY_H, w: BODY_W, h: BODY_H });

/** Steps a body for `seconds`, with the same input each step. */
function run(level: Level, body: Body, role: Role, input: Input, seconds: number, onStep?: (b: Body) => void) {
  const world = newWorld(level);
  for (let t = 0; t < seconds; t += STEP) {
    step(level, world, body, role, input, t * 1000);
    onStep?.(body);
  }
}

describe('Sol & Nox’s levels', () => {
  it('all read, with both doors, starts and some gems for each', () => {
    expect(LEVELS.length).toBe(LEVEL_DEFS.length);
    for (const level of LEVELS) {
      expect(
        level.gems.some((g) => g.role === 0),
        level.name,
      ).toBe(true);
      expect(
        level.gems.some((g) => g.role === 1),
        level.name,
      ).toBe(true);
      expect(level.flags.length, level.name).toBeGreaterThan(0);
    }
  });

  it('says what’s wrong with a level that doesn’t read', () => {
    expect(() => readLevel({ ...ROOM, rows: ROOM.rows.map((r) => r.replace('A', '.')) })).toThrow(/both doors/);
    expect(() => readLevel({ ...ROOM, rows: [...ROOM.rows.slice(0, -1), '###'] })).toThrow(/wide/);
    expect(() => readLevel({ ...ROOM, things: [{ kind: 'gate', x: 1, y: 1, w: 1, h: 1, by: ['zz'] }] })).toThrow(/isn't there/);
  });

  // The search plays each level with the real physics; plates count as held by the partner.
  it.each(LEVELS.map((level, i) => [i + 1, level] as const))(
    'level %i can be finished by both, with every gem, flag, plate and lever reachable',
    (_, level) => {
      const sol = solve(level, 0);
      const nox = solve(level, 1);
      expect(sol.door, 'Sol reaches the door').toBe(true);
      expect(nox.door, 'Nox reaches the door').toBe(true);
      level.gems.forEach((g, i) => expect((g.role === 0 ? sol : nox).gems.has(i), `gem at ${g.x},${g.y}`).toBe(true));
      level.flags.forEach((f, i) => expect(sol.flags.has(i) || nox.flags.has(i), `flag at ${f.x},${f.y}`).toBe(true));
      for (const p of level.plates) expect(sol.plates.has(p.id) || nox.plates.has(p.id), `plate ${p.id}`).toBe(true);
      for (const l of level.levers) expect(sol.levers.has(l.id) || nox.levers.has(l.id), `lever ${l.id}`).toBe(true);
    },
    60_000,
  );
});

describe('moving', () => {
  it('jumps about three tiles high, and lands back where it started', () => {
    const b = newBody(standing(1, 5).x, standing(1, 5).y);
    run(room, b, 0, NONE, 0.2);
    expect(b.ground).toBe(true);
    const floor = b.y;
    let top = floor;
    run(room, b, 0, JUMP, 1.2, (x) => (top = Math.min(top, x.y)));
    expect(floor - top).toBeGreaterThan(2.6);
    expect(floor - top).toBeLessThan(3.2);
    expect(b.y).toBeCloseTo(floor, 5);
  });

  it('lets each one stand on their own bridge and fall through the other’s', () => {
    const drop = (x: number, role: Role) => {
      const b = newBody(x + 0.15, 2);
      run(room, b, role, NONE, 1);
      return b.y + BODY_H;
    };
    expect(drop(6, 0)).toBeCloseTo(6, 3); // Sol on the light bridge
    expect(drop(6, 1)).toBeCloseTo(7, 3); // Nox through it
    expect(drop(7, 1)).toBeCloseTo(6, 3);
    expect(drop(7, 0)).toBeCloseTo(7, 3);
  });

  it('can’t walk through ground', () => {
    const b = newBody(standing(1, 5).x, standing(1, 5).y);
    run(room, b, 0, { left: true, right: false, jump: false }, 1);
    expect(b.x).toBeCloseTo(1, 5);
  });

  it('burns Nox in sunlight, swallows Sol in shadow, and brambles and beetles get both', () => {
    const inPool = (x: number) => ({ x: x + 0.15, y: 7 - BODY_H, w: BODY_W, h: BODY_H });
    expect(hazard(room, 0, inPool(3), 0)).toBeNull();
    expect(hazard(room, 1, inPool(3), 0)).toBe('sun');
    expect(hazard(room, 0, inPool(4), 0)).toBe('shadow');
    expect(hazard(room, 1, inPool(4), 0)).toBeNull();
    expect(hazard(room, 0, inPool(5), 0)).toBe('bramble');
    expect(hazard(room, 1, inPool(5), 0)).toBe('bramble');
    expect(hazard(room, 0, { ...inPool(1), y: room.h + 2 }, 0)).toBe('fall');
    const beetles = LEVELS.find((l) => l.crawlers.length)!;
    const c = crawlerAt(beetles.crawlers[0]!, 1234);
    expect(hazard(beetles, 0, { x: c.x, y: c.y + c.h - BODY_H, w: BODY_W, h: BODY_H }, 1234)).toBe('beetle');
  });
});

describe('the world’s rules', () => {
  it('flips a gate with either of its levers, like a stairwell light, and only from beside one', () => {
    const w = newWorld(room);
    expect(pullLever(room, w, 'a', standing(6, 5), 0)).toBe(false); // too far
    expect(pullLever(room, w, 'a', standing(1, 5), 0)).toBe(true);
    expect(wantsOn(w, ['a', 'b'])).toBe(true);
    expect(pullLever(room, w, 'b', standing(9, 5), 100)).toBe(true);
    expect(wantsOn(w, ['a', 'b'])).toBe(false);
    expect(pullLever(room, w, 'a', standing(1, 5), 200)).toBe(true);
    expect(deviceRect(room, w, 0, 200).h).toBe(3);
    expect(deviceRect(room, w, 0, 200 + GATE_SECONDS * 500).h).toBeCloseTo(1.5);
    expect(deviceRect(room, w, 0, 200 + GATE_SECONDS * 1000).h).toBe(0);
  });

  it('holds a gate open while someone stands on its plate', () => {
    const w = newWorld(room);
    expect(pressPlates(room, w, [standing(1, 5)], 0)).toBe(false);
    expect(pressPlates(room, w, [standing(1, 5), standing(8, 5)], 0)).toBe(true);
    expect(w.plates.p).toBe(true);
    expect(w.devices[1]!.on).toBe(true);
    expect(pressPlates(room, w, [standing(1, 5)], 1000)).toBe(true);
    expect(w.devices[1]!.on).toBe(false);
  });

  it('gives each gem once, to its own color only', () => {
    const w = newWorld(room);
    const sun = room.gems.findIndex((g) => g.role === 0);
    const moon = room.gems.findIndex((g) => g.role === 1);
    expect(takeGem(room, w, sun, 2, 1, standing(5, 5))).toBe(false); // Nox can't take Sol's
    expect(takeGem(room, w, sun, 2, 0, standing(1, 5))).toBe(false); // too far
    expect(takeGem(room, w, sun, 2, 0, standing(5, 5))).toBe(true);
    expect(takeGem(room, w, sun, 3, 0, standing(5, 5))).toBe(false); // gone
    expect(takeGem(room, w, moon, 3, 1, standing(6, 5))).toBe(true);
    expect(gemsOf(w, 2)).toBe(1);
    expect(gemsOf(w, 3)).toBe(1);
  });

  it('moves a team’s checkpoint forward only, and brings them back there', () => {
    const w = newWorld(room);
    expect(spawnPoint(room, w, 0, 0, BODY_H).x).toBeCloseTo(1.15);
    expect(reachFlag(room, w, 0, 0, standing(1, 5))).toBe(false);
    expect(reachFlag(room, w, 0, 0, standing(8, 5))).toBe(true);
    expect(reachFlag(room, w, 0, 0, standing(8, 5))).toBe(false);
    expect(w.flags).toEqual([0, -1, -1, -1]);
    const back = spawnPoint(room, w, 0, 1, BODY_H);
    expect(back.x).toBeGreaterThan(8);
    expect(back.y + BODY_H).toBeCloseTo(6);
  });

  it('finishes a team only when both stand in their own doors', () => {
    const w = newWorld(room);
    expect(checkDone(room, w, 1, standing(10, 5), standing(10, 5), 500)).toBe(false);
    expect(checkDone(room, w, 1, standing(12, 5), standing(10, 5), 500)).toBe(false);
    expect(checkDone(room, w, 1, standing(10, 5), standing(12, 5), 500)).toBe(true);
    expect(w.done).toEqual([null, 500, null, null]);
    expect(checkDone(room, w, 1, standing(10, 5), standing(12, 5), 900)).toBe(false);
  });
});

describe('Sol & Nox’s positions and teams', () => {
  it('reads a position as a page streams it, and nothing else', () => {
    expect(parsePos([1.23456, 2, 3, 4, 2])).toEqual([1.235, 2, 3, 4, 2]);
    expect(parsePos([1, 2, 3, 4])).toBeNull();
    expect(parsePos([1, 2, 3, 4, 1.5])).toBeNull();
    expect(parsePos([1e9, 2, 3, 4, 0])).toBeNull();
    expect(parsePos('nope')).toBeNull();
  });

  it('gives every team its own shade of day and night', () => {
    expect(TEAM_COLORS.map((c) => c.sol.name)).toEqual(['Sunflower', 'Bumblebee', 'Marigold', 'Lemon']);
    expect(new Set(TEAM_COLORS.flatMap((_, t) => [colorOf(t, 0), colorOf(t, 1)])).size).toBe(SLOTS);
  });
});
