// Buzzy Bee's rules.
import { describe, expect, it } from 'vitest';
import { defaultArcadeBoard, plausible } from '../shared/arcade';
import { handleArcade } from '../worker/arcade';
import { testDb } from './d1';
import { BEE_X, GROUND_Y, HIT_RY, TRUNK_W, WORLD_H, flap, gapHalfFor, hitsTrunk, newRun, step, type BeeState } from '../shared/buzzybee';

/** Runs the game, flapping whenever the bee drops below the next gap's middle. */
function autoplay(s: BeeState, ms: number) {
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) {
    const next = s.trunks.filter((p) => p.x + TRUNK_W > BEE_X - 12).sort((a, b) => a.x - b.x)[0];
    const target = next ? next.gapY : WORLD_H * 0.44;
    if (s.vy > 0 && s.y > target + 6) flap(s);
    s.events.length = 0;
    step(s, 16);
  }
}

describe('Buzzy Bee', () => {
  it('bobs gently in place until the first flap', () => {
    const s = newRun(1);
    const ys = new Set<number>();
    for (let i = 0; i < 120; i++) {
      step(s, 16);
      ys.add(Math.round(s.y));
    }
    expect(s.phase).toBe('ready');
    expect(ys.size).toBeGreaterThan(3);
    expect(s.trunks).toHaveLength(0);
    flap(s);
    expect(s.phase).toBe('play');
    expect(s.vy).toBeLessThan(0);
    expect(s.trunks.length).toBeGreaterThan(0);
  });

  it('falls without flapping and ends on the grass', () => {
    const s = newRun(2);
    flap(s);
    for (let i = 0; i < 400 && s.phase !== 'over'; i++) step(s, 16);
    expect(s.phase).toBe('over');
    expect(s.y).toBeGreaterThan(GROUND_Y - HIT_RY - 20);
  });

  it('scores one for each pair of trunks flown through, and a simple player gets far', () => {
    const s = newRun(3);
    flap(s);
    autoplay(s, 60_000);
    expect(s.score).toBeGreaterThan(10);
    expect(s.trunks.filter((p) => !p.passed && p.x + TRUNK_W < BEE_X - 12)).toHaveLength(0);
  });

  it('comes from the seed', () => {
    const a = newRun(9);
    const b = newRun(9);
    flap(a);
    flap(b);
    autoplay(a, 30_000);
    autoplay(b, 30_000);
    expect(a.trunks.map((p) => Math.round(p.gapY))).toEqual(b.trunks.map((p) => Math.round(p.gapY)));
    expect(a.score).toBe(b.score);
  });

  it('ends when the bee hits a trunk', () => {
    const s = newRun(4);
    flap(s);
    const p = s.trunks[0]!;
    p.x = BEE_X - 10;
    s.y = p.gapY - p.gapHalf - 30;
    step(s, 16);
    expect(s.phase).toBe('over');
    expect(s.events.some((e) => e.type === 'bonk')).toBe(true);
    const y = s.y;
    flap(s);
    expect(s.phase).toBe('over');
    step(s, 500);
    expect(s.y).toBeLessThanOrEqual(GROUND_Y);
    expect(y).toBeGreaterThan(0);
  });

  it('has a forgiving hitbox and lets the bee through the middle of a gap', () => {
    const p = { x: BEE_X - 20, gapY: 280, gapHalf: 85 };
    expect(hitsTrunk(280, p)).toBe(false);
    expect(hitsTrunk(280 - 85 + HIT_RY + 1, p)).toBe(false);
    expect(hitsTrunk(280 - 85, p)).toBe(true);
    expect(hitsTrunk(280 + 85, p)).toBe(true);
    expect(hitsTrunk(100, { ...p, x: BEE_X + 40 })).toBe(false);
  });

  it('keeps the gaps fair', () => {
    expect(gapHalfFor(0)).toBe(88);
    expect(gapHalfFor(100)).toBe(76);
    const s = newRun(5);
    flap(s);
    autoplay(s, 40_000);
    for (const p of s.trunks) {
      expect(p.gapY - p.gapHalf).toBeGreaterThan(40);
      expect(p.gapY + p.gapHalf).toBeLessThan(GROUND_Y - 40);
    }
  });

  it('only takes believable scores on the leaderboard', () => {
    expect(plausible('buzzybee', 0, 0, 3)).toBe(true);
    expect(plausible('buzzybee', 12, 12, 30)).toBe(true);
    expect(plausible('buzzybee', 12, 11, 30)).toBe(false);
    expect(plausible('buzzybee', 500, 500, 10)).toBe(false);
  });
});

// Buzzy Bee's leaderboard API, on a real SQLite database with every migration applied.
import type { WebeckeUser } from '@webecke/sdk';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';

const person = (name: string): WebeckeUser => ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;

async function call(env: Env, user: WebeckeUser | null, path: string, body?: unknown) {
  const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
  const res = await routeApi(new Request(`https://games.webecke.dev${path}`, init), env, user, new Date());
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

describe("Buzzy Bee's leaderboard", () => {
  it('defaults to the all-time board, unlike the other arcade games', () => {
    expect(defaultArcadeBoard('buzzybee')).toBe('best');
    expect(defaultArcadeBoard('dash')).toBe('today');
    expect(defaultArcadeBoard('parry')).toBe('today');
    expect(defaultArcadeBoard('slinger')).toBe('today');
    expect(defaultArcadeBoard('tiles')).toBe('today');
  });

  it('ranks each player’s best run across all days on the all-time board', async () => {
    const { db } = testDb();
    const env = { DB: db } as unknown as Env;
    const ann = person('ann');
    const bob = person('bob');
    const day1 = new Date('2026-12-10T12:00:00Z');
    const day2 = new Date('2026-12-17T12:00:00Z');
    await handleArcade('buzzybee', new Request('https://games.webecke.dev/api/buzzybee/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day: '2026-12-10', score: 15, reached: 15, seconds: 30 }) }), env, ann, day1);
    await handleArcade('buzzybee', new Request('https://games.webecke.dev/api/buzzybee/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day: '2026-12-17', score: 6, reached: 6, seconds: 15 }) }), env, ann, day2);
    await handleArcade('buzzybee', new Request('https://games.webecke.dev/api/buzzybee/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day: '2026-12-17', score: 11, reached: 11, seconds: 25 }) }), env, bob, day2);
    const best = await handleArcade('buzzybee', new Request('https://games.webecke.dev/api/buzzybee/boards/best'), env, bob, day2);
    const body = (await best.json()) as { entries: Array<{ userId: string; score: number; rank: number }> };
    expect(best.status).toBe(200);
    expect(body.entries.map((e) => ({ userId: e.userId, score: e.score, rank: e.rank }))).toEqual([
      { userId: ann.id, score: 15, rank: 1 },
      { userId: bob.id, score: 11, rank: 2 },
    ]);
  });

  it('keeps her runs apart from the other arcade games', async () => {
    const { db, raw } = testDb();
    const env = { DB: db } as unknown as Env;
    const ann = person('ann');
    const day = new Date().toISOString().slice(0, 10);
    expect((await call(env, null, '/api/buzzybee/boards/best')).status).toBe(401);
    expect(await call(env, ann, '/api/buzzybee/scores', { day, score: 7, reached: 7, seconds: 25 })).toMatchObject({ status: 200, body: { counted: true } });
    expect(await call(env, ann, '/api/buzzybee/scores', { day, score: 3, reached: 3, seconds: 12 })).toMatchObject({ status: 200, body: { counted: false, reason: 'lower' } });
    expect((await call(env, ann, '/api/buzzybee/scores', { day, score: 900, reached: 9, seconds: 25 })).status).toBe(400);
    expect((await call(env, ann, '/api/buzzybee/boards/best')).status).toBe(200);
    expect(raw.prepare('select user_id, game, score from buzzybee_scores').all()).toEqual([{ user_id: ann.id, game: 'buzzybee', score: 7 }]);
    expect(raw.prepare('select count(*) as n from arcade_scores').get()).toEqual({ n: 0 });
    expect((await call(env, ann, '/api/dash/scores', { day, score: 50, reached: 2, seconds: 60 })).status).toBe(200);
    expect(raw.prepare('select count(*) as n from buzzybee_scores').get()).toEqual({ n: 1 });
  });
});
