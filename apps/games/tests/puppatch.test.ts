// Puppy Patch: the meadow, the puppies, the baskets, the levels and the waves (shared/puppatch.ts).
import { describe, expect, it } from 'vitest';
import { plausible } from '../shared/arcade';
import {
  BASE_HP,
  MAX_SPOT_GAP,
  MIN_SPOT_GAP,
  PATH_HALF,
  SPOT_R,
  WORLD_H,
  WORLD_W,
  basketAt,
  callPuppy,
  createGame,
  emptySpots,
  focusBasket,
  gameLayout,
  gameSpots,
  isLevelNumber,
  layoutOf,
  levelInfo,
  movePuppy,
  pathPoint,
  puppyAt,
  puppyDamage,
  puppyRange,
  spotPathGap,
  starsFor,
  startRun,
  step,
  summonCost,
  type Game,
} from '../shared/puppatch';
import type { WebeckeUser } from '@webecke/sdk';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { testDb } from './d1';

function play(seed = 7, level = 1): Game {
  const g = createGame(seed, level);
  startRun(g);
  return g;
}

function run(g: Game, seconds: number) {
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) step(g, 0.05);
}

function mergeAll(g: Game) {
  let merged = true;
  while (merged) {
    merged = false;
    const pups = g.puppies.slice();
    outer: for (let i = 0; i < pups.length; i++) {
      for (let j = i + 1; j < pups.length; j++) {
        const a = pups[i]!;
        const b = pups[j]!;
        if (a.breed === b.breed && a.level === b.level && a.level < 6) {
          if (movePuppy(g, a.spot, b.spot) || movePuppy(g, b.spot, a.spot)) {
            merged = true;
            break outer;
          }
        }
      }
    }
  }
}

function summonAll(g: Game) {
  while (g.treats >= summonCost(g.summons) && emptySpots(g).length) {
    if (!callPuppy(g)) break;
  }
}

function uncoveredGain(g: Game, spotId: number, ignoreSpot?: number): number {
  const spots = gameSpots(g);
  const s = spots[spotId]!;
  const layout = gameLayout(g);
  let gain = 0;
  for (let d = 30; d < layout.pathLen - 20; d += 40) {
    const p = pathPoint(g, d);
    if (Math.hypot(s.x - p.x, s.y - p.y) > 88) continue;
    const covered = g.puppies.some((pup) => {
      if (ignoreSpot != null && pup.spot === ignoreSpot) return false;
      const q = spots[pup.spot]!;
      return Math.hypot(q.x - p.x, q.y - p.y) <= puppyRange(pup.breed, pup.level);
    });
    if (!covered) gain += 1 + d / layout.pathLen;
  }
  return gain;
}

function reposition(g: Game) {
  const pups = g.puppies.slice().sort((a, b) => a.level - b.level);
  for (const pup of pups) {
    const open = emptySpots(g);
    if (!open.length) break;
    let best = open[0]!;
    let bestGain = uncoveredGain(g, best.id, pup.spot);
    for (const s of open) {
      const gain = uncoveredGain(g, s.id, pup.spot);
      if (gain > bestGain) {
        bestGain = gain;
        best = s;
      }
    }
    const current = uncoveredGain(g, pup.spot, pup.spot);
    if (bestGain > current + (pup.level >= 4 ? 2.4 : 1)) movePuppy(g, pup.spot, best.id);
  }
}

function rescue(g: Game) {
  if (!g.baskets.length) {
    g.focusBasket = null;
    return;
  }
  const target = g.baskets.slice().sort((a, b) => a.hp - b.hp)[0]!;
  focusBasket(g, target.spot);
}

function act(g: Game) {
  summonAll(g);
  mergeAll(g);
  if (g.spawnLeft <= 0 && g.enemies.length === 0) {
    rescue(g);
    reposition(g);
    mergeAll(g);
  } else if (g.baskets.some((b) => b.hp <= 10)) {
    rescue(g);
  }
}

function playUntilDone(g: Game, active: boolean, maxSeconds = 720) {
  const steps = Math.ceil(maxSeconds / 0.05);
  for (let i = 0; i < steps && g.phase === 'play'; i++) {
    if (active && i % 4 === 0) act(g);
    step(g, 0.05);
  }
  return g;
}

describe('Puppy Patch', () => {
  it('starts with two Pip pups, locked baskets, and a full doghouse', () => {
    const g = createGame(1, 1);
    const spots = gameSpots(g);
    const layout = gameLayout(g);
    expect(g.phase).toBe('ready');
    expect(g.level).toBe(1);
    expect(g.waves).toBe(4);
    expect(g.baseHp).toBe(BASE_HP);
    expect(g.wave).toBe(0);
    expect(g.puppies).toHaveLength(2);
    expect(g.puppies.every((p) => p.breed === 'pip' && p.level === 1)).toBe(true);
    expect(g.unlocked).toEqual(['pip']);
    expect(g.baskets).toHaveLength(4);
    expect(g.baskets.map((b) => b.hp).sort((a, b) => a - b)).toEqual([6, 30, 85, 175]);
    expect(g.baskets.find((b) => b.hp === 6)?.breed).toBe('pip');
    expect(g.baskets.find((b) => b.breed === 'mochi')?.unlock).toBe(true);
    expect(g.baskets.find((b) => b.breed === 'ember')?.hp).toBe(85);
    expect(g.baskets.find((b) => b.breed === 'clover')?.hp).toBe(175);
    expect(spots.length).toBeGreaterThanOrEqual(20);
    expect(emptySpots(g).length).toBe(spots.length - 2 - 4);
    expect(pathPoint(g, 0)).toEqual(layout.path[0]);
    expect(layout.pathLen).toBeGreaterThan(400);
    expect(levelInfo(1)?.name).toBe('Sunny Yard');
    expect(levelInfo(2)?.waves).toBe(5);
    expect(levelInfo(3)?.waves).toBe(6);
    expect(levelInfo(3)?.boss).toBe(true);
    expect(isLevelNumber(1)).toBe(true);
    expect(isLevelNumber(0)).toBe(false);
  });

  it('keeps every level layout snug: spots beside the path, inside the meadow, and apart', () => {
    const layouts = new Set<string>();
    for (let level = 1; level <= 18; level++) {
      const info = levelInfo(level)!;
      const layout = info.layout;
      layouts.add(layout.id);
      expect(layout.path.length, `level ${level} path`).toBeGreaterThanOrEqual(4);
      expect(layout.spots.length, `level ${level} spots`).toBeGreaterThanOrEqual(20);
      const ys = layout.spots.map((s) => s.y);
      expect(Math.min(...ys), `level ${level} top`).toBeLessThan(WORLD_H * 0.22);
      expect(Math.max(...ys), `level ${level} bottom`).toBeGreaterThan(WORLD_H * 0.78);
      for (const s of layout.spots) {
        expect(s.x - SPOT_R, `level ${level} spot ${s.id} left`).toBeGreaterThanOrEqual(0);
        expect(s.y - SPOT_R, `level ${level} spot ${s.id} top`).toBeGreaterThanOrEqual(0);
        expect(s.x + SPOT_R, `level ${level} spot ${s.id} right`).toBeLessThanOrEqual(WORLD_W);
        expect(s.y + SPOT_R, `level ${level} spot ${s.id} bottom`).toBeLessThanOrEqual(WORLD_H);
        const gap = spotPathGap(layout, s);
        expect(gap, `level ${level} spot ${s.id} overlaps path`).toBeGreaterThanOrEqual(MIN_SPOT_GAP);
        expect(gap, `level ${level} spot ${s.id} gap`).toBeLessThanOrEqual(MAX_SPOT_GAP);
      }
      for (let i = 0; i < layout.spots.length; i++) {
        for (let j = i + 1; j < layout.spots.length; j++) {
          const a = layout.spots[i]!;
          const b = layout.spots[j]!;
          expect(Math.hypot(a.x - b.x, a.y - b.y), `level ${level} spots ${a.id} and ${b.id}`).toBeGreaterThanOrEqual(SPOT_R * 2);
        }
      }
      for (const p of layout.path) {
        expect(p.x).toBeGreaterThanOrEqual(PATH_HALF);
        expect(p.y).toBeGreaterThanOrEqual(PATH_HALF);
        expect(p.x).toBeLessThanOrEqual(WORLD_W - PATH_HALF);
        expect(p.y).toBeLessThanOrEqual(WORLD_H - PATH_HALF);
      }
    }
    expect(layouts.size).toBeGreaterThanOrEqual(6);
    expect(layoutOf(1).id).not.toBe(layoutOf(2).id);
    expect(starsFor(100)).toBe(3);
    expect(starsFor(80)).toBe(3);
    expect(starsFor(50)).toBe(2);
    expect(starsFor(10)).toBe(1);
  });

  it('moves a puppy onto an empty spot', () => {
    const g = createGame(2);
    const from = g.puppies[0]!.spot;
    const to = emptySpots(g)[0]!.id;
    expect(movePuppy(g, from, to)).toBe(true);
    expect(puppyAt(g, from)).toBeUndefined();
    expect(puppyAt(g, to)?.breed).toBe('pip');
    expect(movePuppy(g, to, g.baskets[0]!.spot)).toBe(false);
  });

  it('merges the same breed and level, raising level and damage', () => {
    const g = createGame(3);
    const a = g.puppies[0]!;
    const b = g.puppies[1]!;
    const before = puppyDamage('pip', 1);
    expect(movePuppy(g, a.spot, b.spot)).toBe(true);
    expect(g.puppies).toHaveLength(1);
    expect(g.puppies[0]!.level).toBe(2);
    expect(g.highestLevel).toBe(2);
    expect(puppyDamage('pip', 2)).toBeGreaterThan(before * 2);
    expect(puppyDamage('pip', 2) / puppyDamage('pip', 1)).toBeCloseTo(2.2, 5);
  });

  it('rejects a merge of a different breed or level', () => {
    const g = createGame(4);
    g.puppies[1]!.breed = 'mochi';
    expect(movePuppy(g, g.puppies[0]!.spot, g.puppies[1]!.spot)).toBe(false);
    expect(g.puppies).toHaveLength(2);
    g.puppies[1]!.breed = 'pip';
    g.puppies[1]!.level = 2;
    expect(movePuppy(g, g.puppies[0]!.spot, g.puppies[1]!.spot)).toBe(false);
    expect(puppyAt(g, g.puppies[0]!.spot)?.level).toBe(1);
  });

  it('lets puppies chip a basket open, freeing the pup and unlocking the breed', () => {
    const g = play(5);
    const starter = g.baskets.find((b) => b.hp === 6)!;
    const near = emptySpots(g)
      .slice()
      .sort((a, b) => {
        const t = gameSpots(g)[starter.spot]!;
        return Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y);
      });
    expect(movePuppy(g, g.puppies[0]!.spot, near[0]!.id)).toBe(true);
    expect(movePuppy(g, g.puppies[1]!.spot, near[1]!.id)).toBe(true);
    focusBasket(g, starter.spot);
    for (let i = 0; i < 160; i++) {
      g.enemies = [];
      g.spawnLeft = 0;
      g.queue = [];
      g.waveGap = 0;
      step(g, 0.05);
    }
    expect(basketAt(g, starter.spot)).toBeUndefined();
    expect(puppyAt(g, starter.spot)?.breed).toBe('pip');
    expect(g.rescued).toBeGreaterThanOrEqual(1);

    const mochi = g.baskets.find((b) => b.breed === 'mochi');
    if (mochi) {
      const beside = emptySpots(g)
        .slice()
        .sort((a, b) => {
          const t = gameSpots(g)[mochi.spot]!;
          return Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y);
        })
        .slice(0, 2);
      const pups = g.puppies.filter((p) => p.breed === 'pip');
      if (beside[0] && pups[0]) movePuppy(g, pups[0].spot, beside[0].id);
      if (beside[1] && pups[1]) movePuppy(g, pups[1].spot, beside[1].id);
      focusBasket(g, mochi.spot);
      mochi.hp = 4;
      for (let i = 0; i < 120; i++) {
        g.enemies = [];
        g.spawnLeft = 0;
        g.queue = [];
        g.waveGap = 0;
        step(g, 0.05);
      }
    }
    expect(g.unlocked).toContain('mochi');
    expect(g.puppies.some((p) => p.breed === 'mochi')).toBe(true);
  });

  it('walks enemies down the path and hurts the doghouse when they arrive', () => {
    const g = play(6);
    g.puppies = [];
    run(g, 1.2);
    expect(g.enemies.length).toBeGreaterThan(0);
    const first = g.enemies[0]!;
    const d0 = first.dist;
    run(g, 0.5);
    const still = g.enemies.find((e) => e.id === first.id);
    if (still) expect(still.dist).toBeGreaterThan(d0);
    const hp = g.baseHp;
    run(g, 80);
    expect(g.baseHp).toBeLessThan(hp);
  });

  it('starts the next wave after the meadow is clear', () => {
    const g = play(8);
    expect(g.wave).toBe(1);
    g.spawnLeft = 0;
    g.queue = [];
    g.enemies = [];
    run(g, 2);
    expect(g.wave).toBe(2);
  });

  it('finishes the level after the last wave is clear', () => {
    const g = play(11, 1);
    g.wave = g.waves;
    g.spawnLeft = 0;
    g.queue = [];
    g.enemies = [];
    g.puppies = [];
    run(g, 2);
    expect(g.phase).toBe('won');
    expect(g.events.some((e) => e.type === 'won')).toBe(true);
  });

  it('ends the run when the doghouse hits 0 HP', () => {
    const g = play(9);
    g.puppies = [];
    g.baseHp = 4;
    run(g, 90);
    expect(g.baseHp).toBe(0);
    expect(g.phase).toBe('over');
    expect(movePuppy(g, 0, 2)).toBe(false);
  });

  it('summons a Lv 1 pup of an unlocked breed onto an open spot', () => {
    const g = createGame(10);
    const before = g.puppies.length;
    const cost = summonCost(g.summons);
    expect(g.treats).toBeGreaterThanOrEqual(cost);
    expect(callPuppy(g)).toBe(true);
    expect(g.puppies).toHaveLength(before + 1);
    expect(g.puppies.at(-1)?.level).toBe(1);
    expect(g.unlocked).toContain(g.puppies.at(-1)!.breed);
    expect(g.treats).toBe(10 - cost);
  });

  it('does not let an AFK run clear level 1', () => {
    for (const seed of [1, 7, 21]) {
      const g = playUntilDone(play(seed, 1), false, 180);
      expect(g.phase, `seed ${seed}`).toBe('over');
      expect(g.baseHp, `seed ${seed}`).toBe(0);
    }
  });

  it('lets an active player clear early and boss levels', () => {
    for (const level of [1, 3, 6, 9]) {
      for (const seed of [7, 11]) {
        const g = playUntilDone(play(seed, level), true);
        expect(g.phase, `level ${level} seed ${seed}`).toBe('won');
        expect(g.baseHp, `level ${level} seed ${seed}`).toBeGreaterThan(0);
      }
    }
  }, 30_000);

  it('only takes believable scores on the leaderboard', () => {
    expect(plausible('puppatch', 0, 1, 8)).toBe(true);
    expect(plausible('puppatch', 4000, 8, 180)).toBe(true);
    expect(plausible('puppatch', 4000, 8, 4)).toBe(false);
    expect(plausible('puppatch', 9_000_000, 3, 20)).toBe(false);
  });
});

const person = (name: string): WebeckeUser =>
  ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;

async function call(env: Env, user: WebeckeUser | null, path: string, body?: unknown) {
  const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
  const res = await routeApi(new Request(`https://games.webecke.dev${path}`, init), env, user, new Date());
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

describe("Puppy Patch's leaderboard", () => {
  it('keeps its runs apart from the other arcade games', async () => {
    const { db, raw } = testDb();
    const env = { DB: db } as unknown as Env;
    const ann = person('ann');
    const day = new Date().toISOString().slice(0, 10);
    expect((await call(env, null, '/api/puppatch/boards/best')).status).toBe(401);
    expect(await call(env, ann, '/api/puppatch/scores', { day, score: 420, reached: 4, seconds: 90 })).toMatchObject({ status: 200, body: { counted: true } });
    expect(await call(env, ann, '/api/puppatch/scores', { day, score: 100, reached: 2, seconds: 40 })).toMatchObject({ status: 200, body: { counted: false, reason: 'lower' } });
    expect((await call(env, ann, '/api/puppatch/scores', { day, score: 9_000_000, reached: 3, seconds: 20 })).status).toBe(400);
    expect((await call(env, ann, '/api/puppatch/boards/best')).status).toBe(200);
    expect(raw.prepare('select user_id, game, score from puppatch_scores').all()).toEqual([{ user_id: ann.id, game: 'puppatch', score: 420 }]);
    expect(raw.prepare('select count(*) as n from arcade_scores').get()).toEqual({ n: 0 });
    expect((await call(env, ann, '/api/dash/scores', { day, score: 50, reached: 2, seconds: 60 })).status).toBe(200);
    expect(raw.prepare('select count(*) as n from puppatch_scores').get()).toEqual({ n: 1 });
  });
});
