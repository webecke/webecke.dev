// Buzzy Bee's rules.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { plausible } from '../shared/arcade';
import { testDb } from './d1';
import { BEE_X, GROUND_Y, HIT_RY, RAMP_FROM, RAMP_SPACING, RAMP_SPEED, RAMP_TO, SCROLL_SPEED, TRUNK_GAP_X, TRUNK_W, WORLD_H, flap, gapHalfFor, glide, hitsTrunk, newRun, scrollSpeed, step, trunkSpacing, type BeeState } from '../shared/buzzybee';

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

describe("Buzzy Bee's meadow on its own (Quest's TV)", () => {
  it('is the meadow a bee that never bumps flies, trunk for trunk', () => {
    for (const seed of [1, 7, 42, 1234]) {
      // A bee held in the middle of each gap as it comes, so she never bumps.
      const bee = newRun(seed);
      flap(bee);
      const meadow = newRun(seed);
      flap(meadow);
      for (let ms = 0; ms < 30_000; ms += 16) {
        const next = bee.trunks.find((p) => p.x + TRUNK_W > BEE_X - 20);
        bee.y = next ? next.gapY : WORLD_H * 0.44;
        bee.vy = 0;
        step(bee, 16);
        expect(bee.phase).toBe('play');
      }
      glide(meadow, bee.t);
      expect(meadow.t).toBe(bee.t);
      expect(meadow.score).toBe(bee.score);
      expect(meadow.score).toBeGreaterThan(10);
      expect(meadow.trunks.map((p) => [p.id, p.x, p.gapY, p.gapHalf])).toEqual(bee.trunks.map((p) => [p.id, p.x, p.gapY, p.gapHalf]));
    }
  });
});

describe("Buzzy Bee's ramp (Quest's race only)", () => {
  /** A bee held in the middle of each gap as it comes, so she never bumps, for `ms`. */
  function held(s: BeeState, ms: number) {
    for (let t = 0; t < ms; t += 16) {
      const next = s.trunks.find((p) => p.x + TRUNK_W > BEE_X - 20);
      s.y = next ? next.gapY : WORLD_H * 0.44;
      s.vy = 0;
      step(s, 16);
    }
    expect(s.phase).toBe('play');
    return s;
  }
  /** Center to center, each trunk from the one before. */
  const spacings = (s: BeeState) => s.trunks.slice(1).map((p, i) => p.x - s.trunks[i]!.x);

  it('leaves the game’s own meadow as it was: the same pace and spacing however far she gets', () => {
    const s = newRun(11);
    flap(s);
    held(s, 140_000);
    expect(s.score).toBeGreaterThan(RAMP_TO + 10);
    expect(scrollSpeed(s)).toBe(SCROLL_SPEED);
    expect(trunkSpacing(s)).toBe(TRUNK_GAP_X);
    for (const d of spacings(s)) expect(d).toBeCloseTo(TRUNK_GAP_X, 6);
    expect(s.scrolled).toBeCloseTo((s.t / 1000) * SCROLL_SPEED, 3);
  });

  it('speeds up and closes in from trunk 25, up to a cap', () => {
    const s = newRun(12, { ramp: true });
    flap(s);
    const at: { score: number; speed: number; spacing: number }[] = [];
    for (let t = 0; t < 120_000; t += 1000) {
      held(s, 1000);
      at.push({ score: s.score, speed: scrollSpeed(s), spacing: trunkSpacing(s) });
    }
    expect(s.score).toBeGreaterThan(RAMP_TO + 10);
    for (const a of at) {
      if (a.score <= RAMP_FROM) expect([a.speed, a.spacing]).toEqual([SCROLL_SPEED, TRUNK_GAP_X]);
      if (a.score >= RAMP_TO) expect([a.speed, a.spacing]).toEqual([SCROLL_SPEED * RAMP_SPEED, TRUNK_GAP_X * RAMP_SPACING]);
    }
    // Harder all the way, never easier.
    for (let i = 1; i < at.length; i++) {
      expect(at[i]!.speed).toBeGreaterThanOrEqual(at[i - 1]!.speed);
      expect(at[i]!.spacing).toBeLessThanOrEqual(at[i - 1]!.spacing);
    }
    // The trunks really do come closer: well past the ramp, each the capped spacing apart.
    for (const d of spacings(s)) expect(d).toBeCloseTo(TRUNK_GAP_X * RAMP_SPACING, 0);
  });

  it('is the same meadow on a phone and on the TV, trunk for trunk, well past the ramp', () => {
    for (const seed of [1, 7, 42, 1234]) {
      const bee = newRun(seed, { ramp: true });
      flap(bee);
      // The phone's frames come unevenly; the TV glides to wherever the phone says it is.
      for (let t = 0; t < 110_000; ) {
        const ms = 8 + ((t * 7919) % 30);
        held(bee, ms);
        t += ms;
      }
      expect(bee.score).toBeGreaterThan(RAMP_TO);
      const meadow = newRun(seed, { ramp: true });
      flap(meadow);
      for (let ms = 0; ms <= bee.t; ms += 733) glide(meadow, ms);
      glide(meadow, bee.t);
      expect(meadow.t).toBe(bee.t);
      expect(meadow.score).toBe(bee.score);
      expect(meadow.scrolled).toBeCloseTo(bee.scrolled, 6);
      expect(meadow.trunks.map((p) => [p.id, p.x, p.gapY, p.gapHalf])).toEqual(bee.trunks.map((p) => [p.id, p.x, p.gapY, p.gapHalf]));
    }
  });

  it('can still be flown once it’s at its fastest', () => {
    // A simple flapper that keeps to the next gap's middle gets well past the ramp.
    const scores = [3, 4, 5, 6, 7, 8].map((seed) => {
      const s = newRun(seed, { ramp: true });
      flap(s);
      autoplay(s, 300_000);
      return s.score;
    });
    expect(Math.min(...scores)).toBeGreaterThan(RAMP_TO - 15);
  });
});

describe("Buzzy Bee's leaderboard", () => {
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

  it('makes no sound for passing a trunk: only the flap and the bonk', () => {
    // A chime on every trunk got annoying; the puff and the +1 show it instead. The
    // page's sounds are Web Audio, so this reads the code rather than running it.
    const read = (file: string) => readFileSync(resolve(__dirname, '../src/games/buzzybee', file), 'utf8');
    expect(read('sound.ts').match(/^ {4}(\w+)\(\) \{$/gm)?.map((m) => m.trim())).toEqual(['flap() {', 'bonk() {']);
    expect(read('BuzzyBeePlay.tsx').match(/play\('(\w+)'\)/g)).toEqual(["play('flap')", "play('bonk')"]);
  });
});
