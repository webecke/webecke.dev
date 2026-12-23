// Puppy Patch: the meadow, the puppies, the baskets and the waves (shared/puppatch.ts).
import { describe, expect, it } from 'vitest';
import { plausible } from '../shared/arcade';
import {
  BASE_HP,
  PATH_LEN,
  SPOTS,
  basketAt,
  callPuppy,
  createGame,
  emptySpots,
  focusBasket,
  movePuppy,
  pathPoint,
  puppyAt,
  puppyDamage,
  startRun,
  step,
  summonCost,
  type Game,
} from '../shared/puppatch';
import type { WebeckeUser } from '@webecke/sdk';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { testDb } from './d1';

function play(seed = 7): Game {
  const g = createGame(seed);
  startRun(g);
  return g;
}

function run(g: Game, seconds: number) {
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) step(g, 0.05);
}

describe('Puppy Patch', () => {
  it('starts with two Pip pups, locked baskets, and a full doghouse', () => {
    const g = createGame(1);
    expect(g.phase).toBe('ready');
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
    expect(SPOTS).toHaveLength(33);
    expect(SPOTS.filter((s) => s.pocket === 'upper')).toHaveLength(10);
    expect(SPOTS.filter((s) => s.pocket === 'middle')).toHaveLength(8);
    expect(SPOTS.filter((s) => s.pocket === 'lower')).toHaveLength(15);
    expect(emptySpots(g).length).toBe(33 - 2 - 4);
    expect(pathPoint(0)).toEqual({ x: 350, y: 22 });
    expect(PATH_LEN).toBeGreaterThan(400);
    for (const s of SPOTS) {
      let nearest = Infinity;
      for (let d = 0; d <= PATH_LEN; d += 4) {
        const p = pathPoint(d);
        nearest = Math.min(nearest, Math.hypot(s.x - p.x, s.y - p.y));
      }
      expect(nearest, `spot ${s.id}`).toBeGreaterThan(28);
    }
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
    expect(movePuppy(g, 0, 11)).toBe(true);
    expect(movePuppy(g, 1, 12)).toBe(true);
    focusBasket(g, starter.spot);
    run(g, 8);
    expect(basketAt(g, starter.spot)).toBeUndefined();
    expect(puppyAt(g, starter.spot)?.breed).toBe('pip');
    expect(g.rescued).toBeGreaterThanOrEqual(1);

    const mochi = g.baskets.find((b) => b.breed === 'mochi');
    if (mochi) {
      const beside = emptySpots(g).filter((s) => s.pocket === 'middle').slice(0, 2);
      const pups = g.puppies.filter((p) => p.breed === 'pip');
      if (beside[0] && pups[0]) movePuppy(g, pups[0].spot, beside[0].id);
      if (beside[1] && pups[1]) movePuppy(g, pups[1].spot, beside[1].id);
      focusBasket(g, mochi.spot);
      mochi.hp = 4;
      run(g, 6);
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
    run(g, 40);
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

  it('ends the run when the doghouse hits 0 HP', () => {
    const g = play(9);
    g.puppies = [];
    g.baseHp = 4;
    run(g, 50);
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
