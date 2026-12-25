// Star Slice's rules (shared/starslice/): the levels, slicing, hearts, tosses and seeds.
import { describe, expect, it } from 'vitest';
import { HEARTS, LEVEL_COUNT, LEVELS, LEVELS_AHEAD, LEVELS_SHOWN, isLevelNumber, levelConfig, levelsListed } from '../shared/starslice/levels';
import { isLevelsDone } from '../shared/starslice/board';
import { nextLevel } from '../src/games/starslice/storage';
import {
  FIELD_H,
  SLICE_LIFE,
  createGame,
  cut,
  nextToss,
  place,
  pointHitsCircle,
  segmentHitsCircle,
  setPaused,
  sliceHalf,
  step,
  type Kind,
} from '../shared/starslice/game';

describe('levels', () => {
  it('is a modest list that gets a bit harder', () => {
    expect(LEVELS).toHaveLength(12);
    expect(LEVEL_COUNT).toBe(12);
    expect(HEARTS).toBe(3);
    for (let i = 0; i < LEVELS.length; i++) {
      const level = LEVELS[i]!;
      expect(level.level).toBe(i + 1);
      expect(level.target).toBeGreaterThanOrEqual(4);
      expect(level.target).toBeLessThanOrEqual(24);
      expect(level.batch).toBeGreaterThanOrEqual(1);
      expect(level.batch).toBeLessThanOrEqual(4);
      expect(level.speed).toBeGreaterThan(0);
      expect(level.rockChance).toBeGreaterThanOrEqual(0);
      expect(level.rockChance).toBeLessThan(0.6);
      expect(levelConfig(level.level)).toBe(level);
    }
    expect(LEVELS[0]!.rockChance).toBe(0);
    for (let i = 1; i < LEVELS.length; i++) {
      expect(LEVELS[i]!.speed).toBeGreaterThanOrEqual(LEVELS[i - 1]!.speed);
      expect(LEVELS[i]!.target).toBeGreaterThanOrEqual(LEVELS[i - 1]!.target);
      expect(LEVELS[i]!.rockChance).toBeGreaterThanOrEqual(LEVELS[i - 1]!.rockChance);
      expect(LEVELS[i]!.batch).toBeGreaterThanOrEqual(LEVELS[i - 1]!.batch);
    }
    expect(levelConfig(0)).toBeUndefined();
    expect(levelConfig(LEVEL_COUNT + 1)).toBeDefined();
  });

  it('keeps the first 12 levels, then makes more from the number, with no last level', () => {
    for (let n = 1; n <= LEVEL_COUNT; n++) expect(levelConfig(n)).toBe(LEVELS[n - 1]);
    for (const n of [13, 150, 300, 1000]) {
      const cfg = levelConfig(n)!;
      expect(cfg.level).toBe(n);
      expect(cfg.target).toBeGreaterThanOrEqual(18);
      expect(cfg.target).toBeLessThanOrEqual(28);
      expect(cfg.batch).toBeGreaterThanOrEqual(4);
      expect(cfg.batch).toBeLessThanOrEqual(5);
      expect(cfg.speed).toBeGreaterThanOrEqual(192);
      expect(cfg.speed).toBeLessThanOrEqual(220);
      expect(cfg.rockChance).toBeGreaterThanOrEqual(0.4);
      expect(cfg.rockChance).toBeLessThan(0.5);
      expect(levelConfig(n)).toEqual(cfg);
    }
    expect(levelConfig(1.5)).toBeUndefined();
    expect(levelConfig(1_000_000)).toBeUndefined();
    expect(isLevelNumber(1000)).toBe(true);
  });

  it('has no last level: after 12, and after 150, the next level is the one after', () => {
    expect(nextLevel(12)).toBe(13);
    expect(nextLevel(150)).toBe(151);
    expect(LEVELS_SHOWN).toBeGreaterThanOrEqual(24);
    expect(LEVELS_AHEAD).toBeGreaterThan(1);
    expect(levelsListed(1)).toBeGreaterThanOrEqual(LEVELS_SHOWN);
    expect(levelsListed(21)).toBeGreaterThan(levelsListed(20));
    expect(levelsListed(151)).toBeGreaterThan(levelsListed(150));
  });

  it('keeps saved progress past the old cap, and still rejects nonsense', () => {
    expect(isLevelsDone(13)).toBe(true);
    expect(isLevelsDone(150)).toBe(true);
    expect(isLevelsDone(1000)).toBe(true);
    expect(isLevelsDone(-1)).toBe(false);
    expect(isLevelsDone(1.5)).toBe(false);
    expect(isLevelsDone(1_000_000)).toBe(false);
  });
});

describe('slice test', () => {
  it('hits a circle the segment crosses, including an endpoint, and misses the rest', () => {
    expect(segmentHitsCircle(-5, 0, 5, 0, 0, 0, 1)).toBe(true);
    expect(segmentHitsCircle(0.5, -5, 0.5, 5, 0, 0, 1)).toBe(true);
    expect(segmentHitsCircle(2, 2, 4, 2, 0, 0, 1)).toBe(false);
    // The infinite line x = 0.5 would hit, but the segment stops short.
    expect(segmentHitsCircle(0.5, 2, 0.5, 4, 0, 0, 1)).toBe(false);
    expect(segmentHitsCircle(0.9, 0, 0.9, 0, 0, 0, 1)).toBe(true);
    expect(segmentHitsCircle(2, 0, 2, 0, 0, 0, 1)).toBe(false);
    expect(pointHitsCircle(0.5, 0.5, 0, 0, 1)).toBe(true);
    expect(pointHitsCircle(2, 2, 0, 0, 1)).toBe(false);
  });

  it('slices a star a swipe crosses, and leaves one the swipe misses', () => {
    const game = createGame(1, 1);
    place(game, { kind: 'star', x: 50, y: 50 });
    place(game, { kind: 'star', x: 20, y: 20 });
    cut(game, { swipe: { x1: 50, y1: 0, x2: 50, y2: 100 } });
    expect(game.bodies[0]!.slicedAt).not.toBeNull();
    expect(game.bodies[1]!.slicedAt).toBeNull();
    expect(game.sliced).toBe(1);
    cut(game, { swipe: { x1: 0, y1: 0, x2: 8, y2: 0 } });
    expect(game.bodies[1]!.slicedAt).toBeNull();
    expect(game.sliced).toBe(1);
  });

  it('slices a star on a tap, and a second tap does not count it again', () => {
    const game = createGame(1, 1);
    place(game, { kind: 'star', x: 40, y: 40 });
    cut(game, { tap: { x: 70, y: 70 } });
    expect(game.sliced).toBe(0);
    cut(game, { tap: { x: 41, y: 39 } });
    expect(game.sliced).toBe(1);
    cut(game, { tap: { x: 40, y: 40 } });
    expect(game.sliced).toBe(1);
  });
});

describe('round', () => {
  it('wins when the target is sliced, and a moon counts extra', () => {
    const game = createGame(1, 1);
    for (let i = 0; i < 5; i++) {
      const x = 18 + i * 14;
      place(game, { kind: 'star', x, y: 40 });
      cut(game, { tap: { x, y: 40 } });
    }
    expect(game.sliced).toBe(5);
    expect(game.phase).toBe('won');
    expect(game.hearts).toBe(HEARTS);

    const bonus = createGame(4, 2);
    bonus.sliced = 5;
    place(bonus, { kind: 'moon', x: 50, y: 40 });
    cut(bonus, { tap: { x: 50, y: 40 } });
    expect(bonus.sliced).toBe(8);
    expect(bonus.phase).toBe('won');
  });

  it('loses a heart for a sliced rock or a fallen star, and not for a fallen rock', () => {
    const rocks = createGame(1, 1);
    rocks.spawnIn = 999;
    for (let i = 0; i < 3; i++) {
      const x = 25 + i * 20;
      place(rocks, { kind: 'rock', x, y: 50 });
      cut(rocks, { tap: { x, y: 50 } });
    }
    expect(rocks.hearts).toBe(0);
    expect(rocks.sliced).toBe(0);
    expect(rocks.phase).toBe('lost');

    const falls = createGame(2, 1);
    falls.spawnIn = 999;
    place(falls, { kind: 'star', x: 40, y: FIELD_H - 1, vy: 80, r: 4 });
    step(falls, 0.25);
    expect(falls.hearts).toBe(2);
    expect(falls.phase).toBe('play');
    place(falls, { kind: 'comet', x: 50, y: FIELD_H - 1, vy: 80, r: 4 });
    step(falls, 0.25);
    expect(falls.hearts).toBe(1);
    place(falls, { kind: 'rock', x: 60, y: FIELD_H - 1, vy: 80, r: 4 });
    step(falls, 0.25);
    expect(falls.hearts).toBe(1);
    place(falls, { kind: 'star', x: 70, y: FIELD_H - 1, vy: 80, r: 4 });
    step(falls, 0.25);
    expect(falls.hearts).toBe(0);
    expect(falls.phase).toBe('lost');
  });

  it('does not charge a heart for a star that was sliced', () => {
    const game = createGame(1, 1);
    game.spawnIn = 999;
    place(game, { kind: 'star', x: 50, y: 40, vy: 40 });
    cut(game, { tap: { x: 50, y: 40 } });
    step(game, 1);
    expect(game.hearts).toBe(HEARTS);
    expect(game.phase).toBe('play');
  });

  it('prefers a win when the last star and a rock are sliced together', () => {
    const game = createGame(1, 1);
    for (let i = 0; i < 4; i++) {
      const x = 16 + i * 12;
      place(game, { kind: 'star', x, y: 30 });
      cut(game, { tap: { x, y: 30 } });
    }
    expect(game.phase).toBe('play');
    place(game, { kind: 'rock', x: 30, y: 70 });
    place(game, { kind: 'star', x: 70, y: 70 });
    cut(game, { swipe: { x1: 0, y1: 70, x2: 100, y2: 70 } });
    expect(game.sliced).toBe(5);
    expect(game.phase).toBe('won');
  });

  it('freezes while paused and ignores cuts', () => {
    const game = createGame(1, 1);
    const star = place(game, { kind: 'star', x: 50, y: 40, vy: 20 });
    setPaused(game, true);
    step(game, 1);
    cut(game, { tap: { x: 50, y: 40 } });
    expect(star.y).toBe(40);
    expect(game.sliced).toBe(0);
    expect(game.phase).toBe('paused');
    setPaused(game, false);
    step(game, 0.1);
    expect(star.y).not.toBe(40);
  });

  it('does not toss more than the level allows, and level 1 is stars only', () => {
    const game = createGame(1, 8);
    const kinds = new Set<Kind>();
    let crowded = 0;
    for (let i = 0; i < 400 && game.phase === 'play'; i++) {
      const alive = game.bodies.filter((body) => body.slicedAt === null).length;
      if (alive > LEVELS[0]!.batch) crowded += 1;
      for (const body of game.bodies) kinds.add(body.kind);
      step(game, 1 / 60);
    }
    expect(game.tossed).toBeGreaterThan(0);
    expect(crowded).toBe(0);
    expect(kinds.has('star')).toBe(true);
    expect(kinds.has('rock')).toBe(false);
    expect(kinds.has('moon')).toBe(false);
    expect(kinds.has('comet')).toBe(false);
  });

  it('tosses a star up into the sky', () => {
    const game = createGame(1, 5);
    let peak = FIELD_H;
    for (let i = 0; i < 200 && game.phase === 'play'; i++) {
      step(game, 1 / 60);
      for (const body of game.bodies) peak = Math.min(peak, body.y);
    }
    expect(game.tossed).toBeGreaterThan(0);
    expect(peak).toBeLessThan(FIELD_H * 0.55);
  });
});

describe('spawning', () => {
  it('is the same every time for one seed, and different for another', () => {
    const signature = (seed: number) => {
      const game = createGame(6, seed);
      for (let i = 0; i < 180; i++) step(game, 1 / 60);
      return JSON.stringify({
        tossed: game.tossed,
        rng: game.rng,
        hearts: game.hearts,
        phase: game.phase,
        bodies: game.bodies.map((body) => ({
          kind: body.kind,
          x: Math.round(body.x * 1000) / 1000,
          y: Math.round(body.y * 1000) / 1000,
        })),
      });
    };
    const a = signature(123456);
    expect(signature(123456)).toBe(a);
    expect(signature(654321)).not.toBe(a);
    expect(JSON.parse(a).tossed).toBeGreaterThan(0);
  });

  it('picks rocks, comets, and moons the same way every time', () => {
    const level = levelConfig(6)!;
    expect(nextToss(level, 99, 3)).toEqual(nextToss(level, 99, 3));
    expect(nextToss({ ...level, rockChance: 1 }, 99, 6).kind).toBe('rock');
    expect(nextToss({ ...LEVELS[0]!, rockChance: 0 }, 1, 6)).toMatchObject({ kind: 'star', worth: 1 });
    expect(nextToss({ ...LEVELS[1]!, rockChance: 0 }, 1, 6)).toMatchObject({ kind: 'comet', worth: 2 });
    expect(nextToss({ ...LEVELS[3]!, rockChance: 0 }, 1, 11)).toMatchObject({ kind: 'moon', worth: 3 });
    const calm = { ...level, rockChance: 0 };
    const kinds = new Set<Kind>();
    for (let i = 0; i < 40; i++) kinds.add(nextToss(calm, 7, i).kind);
    expect(kinds.has('rock')).toBe(false);
  });

  it('refuses a level that is not on the list', () => {
    expect(() => createGame(0, 1)).toThrow(/No level/);
    expect(createGame(13, 1).level).toBe(13);
  });
});

describe('sliced halves', () => {
  it('clips each half to its own side of the cut line and moves them apart', () => {
    const top = sliceHalf(0.2, 8, -1);
    const bottom = sliceHalf(0.2, 8, 1);

    // Clipping rects meet cleanly at y = 0 in each half's local frame and never overlap.
    expect(top.clipRect.y + top.clipRect.h).toBe(0);
    expect(bottom.clipRect.y).toBe(0);
    expect(top.clipRect.h).toBeGreaterThan(8 * 2);
    expect(bottom.clipRect.h).toBeGreaterThan(8 * 2);

    // Halves separate and tilt in opposite directions.
    expect(top.offsetY).toBeLessThan(0);
    expect(bottom.offsetY).toBeGreaterThan(0);
    expect(top.offsetY).toBe(-bottom.offsetY);
    expect(top.tilt).toBeLessThan(0);
    expect(bottom.tilt).toBeGreaterThan(0);

    // Halves fade as they age toward SLICE_LIFE.
    const start = sliceHalf(0, 8, 1);
    const end = sliceHalf(SLICE_LIFE, 8, 1);
    expect(start.alpha).toBe(1);
    expect(end.alpha).toBeLessThan(start.alpha);
    expect(end.alpha).toBeGreaterThanOrEqual(0);
  });
});

describe('other ways to play a level', () => {
  /** What was tossed, in order: what it is, where and how fast. */
  const tosses = (game: ReturnType<typeof createGame>, seen: Map<number, string>) => {
    for (const b of game.bodies) if (!seen.has(b.id)) seen.set(b.id, `${b.kind} ${b.x.toFixed(3)} ${b.vx.toFixed(3)} ${b.vy.toFixed(3)}`);
  };

  it('plays a level as it always has without them', () => {
    const plain = createGame(6, 77);
    expect(createGame(6, 77, {})).toEqual(plain);
    expect('endless' in plain || 'skyRng' in plain || 'ramp' in plain).toBe(false);
    expect(plain.hearts).toBe(HEARTS);
  });

  it('hearts: one heart is sudden death, a dropped star ends it', () => {
    const game = createGame(1, 5, { endless: true, hearts: 1 });
    expect(game.hearts).toBe(1);
    for (let i = 0; i < 400 && game.phase === 'play'; i++) step(game, 0.05);
    expect(game.phase).toBe('lost');
    expect(game.hearts).toBe(0);
    // Nonsense falls back to the usual hearts.
    expect(createGame(1, 5, { hearts: 0 }).hearts).toBe(HEARTS);
  });

  it('ramp: the sky throws faster, more at once, and more often as the round goes on', () => {
    const game = createGame(4, 21, { endless: true, steadySky: true, ramp: 4 });
    const seen = new Map<number, { at: number; vy: number }>();
    let busiest = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
      step(game, 1 / 60);
      for (const b of game.bodies) if (!seen.has(b.id)) seen.set(b.id, { at: game.time, vy: -b.vy });
      busiest = Math.max(busiest, game.bodies.filter((b) => b.slicedAt === null && b.y < FIELD_H).length);
      for (const b of game.bodies) if (b.slicedAt === null && b.kind !== 'rock' && b.y < FIELD_H) cut(game, { tap: { x: b.x, y: b.y } });
    }
    expect(game.phase).toBe('play');
    const during = (from: number, to: number) => [...seen.values()].filter((s) => s.at >= from && s.at < to);
    const early = during(0, 10);
    const late = during(50, 60);
    expect(late.length).toBeGreaterThan(early.length * 2);
    const speed = (list: { vy: number }[]) => list.reduce((sum, s) => sum + s.vy, 0) / list.length;
    expect(speed(late)).toBeGreaterThan(speed(early) * 1.3);
    expect(busiest).toBeGreaterThanOrEqual(4);
  });

  it('endless: keeps going past the target, and ends only when the hearts run out', () => {
    const game = createGame(1, 5, { endless: true });
    for (let i = 0; i < 400 && game.sliced < 12; i++) {
      step(game, 0.05);
      for (const b of game.bodies) if (b.slicedAt === null && b.kind !== 'rock' && b.y < FIELD_H) cut(game, { tap: { x: b.x, y: b.y } });
    }
    expect(game.sliced).toBeGreaterThan(levelConfig(1)!.target);
    expect(game.phase).toBe('play');
    for (let i = 0; i < 2000 && game.phase === 'play'; i++) step(game, 0.05);
    expect(game.phase).toBe('lost');
  });

  it('a steady sky: the same tosses in the same order however you slice', () => {
    // One slices each star the moment it shows, the other waits until it's falling.
    const play = (options: { steadySky?: boolean }) => {
      const games = [createGame(6, 99, { endless: true, ...options }), createGame(6, 99, { endless: true, ...options })] as const;
      const seen = [new Map<number, string>(), new Map<number, string>()] as const;
      for (let i = 0; i < 400; i++) {
        games.forEach((game, k) => {
          step(game, 0.05);
          tosses(game, seen[k]);
          for (const body of game.bodies) if (body.slicedAt === null && body.kind !== 'rock' && body.y < FIELD_H - 10 && (k === 0 || body.vy > 0)) cut(game, { tap: { x: body.x, y: body.y } });
        });
      }
      const n = Math.min(seen[0].size, seen[1].size);
      expect(n).toBeGreaterThan(15);
      return [[...seen[0].values()].slice(0, n), [...seen[1].values()].slice(0, n)];
    };
    const [a, b] = play({ steadySky: true });
    expect(a).toEqual(b);
    // Without it, slicing changes what comes next.
    const [c, d] = play({});
    expect(c).not.toEqual(d);
  });
});
