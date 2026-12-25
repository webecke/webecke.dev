// Turkey Trot's rules, and its leaderboard API.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { plausible, reachedLabel } from '../shared/arcade';
import {
  DUCK_H,
  FRED_H,
  FRED_HW,
  FRED_X,
  HAWK_FROM,
  HAWK_LIFTS,
  MAX_SPEED,
  START_SPEED,
  STEP_MS,
  UNITS_PER_METRE,
  WORLD_W,
  ducking,
  glide,
  hits,
  minGap,
  newRun,
  press,
  release,
  setDown,
  speedAt,
  start,
  step,
  type Obstacle,
  type TrotState,
} from '../shared/turkeytrot';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { testDb } from './d1';

/** How long the bot holds a jump, in ms: from a tap to the whole jump. */
const HOLDS = [0, 40, 80, 120, 200, 400];

/** Runs the game on by `ms`, a frame at a time. */
function advance(s: TrotState, ms: number) {
  for (let t = 0; t < ms; t += 16) step(s, 16);
}

/** Whether the run's over (a function, so TypeScript doesn't think it can't change). */
const isOut = (s: TrotState) => s.phase === 'over';

/** The next obstacle Fred hasn't got past yet. */
const nextOf = (s: TrotState) => s.obstacles.find((o) => !o.passed);

/**
 * Whether jumping after `wait` steps, holding `holdMs`, gets Fred past `o` and back on the
 * ground without a hit, doing nothing else.
 */
function clears(s: TrotState, o: Obstacle, wait: number, holdMs: number): boolean {
  const c: TrotState = structuredClone(s);
  for (let i = 0; i < wait; i++) step(c, STEP_MS);
  if (isOut(c)) return false;
  press(c);
  let held = 0;
  for (let i = 0; i < 400; i++) {
    if (c.held && held >= holdMs) release(c);
    step(c, STEP_MS);
    held += STEP_MS;
    if (isOut(c)) return false;
    const mine = c.obstacles.find((x) => x.id === o.id);
    if ((!mine || mine.passed) && c.ground) return true;
  }
  return false;
}

/**
 * A bot that plays perfectly: it jumps as late as it still can, with the shortest hold that
 * clears, so it lands as early as possible, and ducks under hawks. If it can't clear
 * something, the course wasn't fair.
 */
function perfect(seed: number, ms: number): TrotState {
  const s = newRun(seed);
  start(s);
  let holdLeft = 0;
  while (s.t < ms && s.phase === 'play') {
    s.events.length = 0;
    if (s.held) {
      holdLeft -= STEP_MS;
      if (holdLeft <= 0) release(s);
    }
    const o = nextOf(s);
    if (o && s.ground && !s.held) {
      const ahead = o.at - s.dist - (FRED_X + FRED_HW);
      if (o.kind === 'hawk' && o.lift === HAWK_LIFTS.middle) setDown(s, ahead < 30);
      else if (s.down) setDown(s, false);
      else if (o.kind === 'hawk' && o.lift === HAWK_LIFTS.high) {
        // Run under it.
      }
      else if (ahead < s.speed * 0.7 + 60) {
        // Jump now only if now works and a step later wouldn't.
        // (A full hold reaches furthest and highest: if it can't clear it now, nothing can yet.)
        const full = HOLDS[HOLDS.length - 1]!;
        if (clears(s, o, 0, full) && !clears(s, o, 1, full) && !HOLDS.some((h) => clears(s, o, 1, h))) {
          const hold = HOLDS.find((h) => clears(s, o, 0, h))!;
          press(s);
          holdLeft = hold;
        }
      }
    }
    step(s, STEP_MS);
  }
  return s;
}

describe('Turkey Trot', () => {
  it('stands and waits until the run starts, then runs on his own', () => {
    const s = newRun(1);
    advance(s, 2000);
    expect(s.phase).toBe('ready');
    expect(s.dist).toBe(0);
    expect(s.obstacles).toHaveLength(0);
    press(s);
    expect(s.phase).toBe('play');
    // The press that starts the run doesn't jump.
    expect(s.ground).toBe(true);
    release(s);
    advance(s, 1000);
    expect(s.dist).toBeGreaterThan(START_SPEED * 0.95);
    expect(s.score).toBe(Math.floor(s.dist / UNITS_PER_METRE));
    expect(s.obstacles.length).toBeGreaterThan(0);
  });

  it('jumps higher the longer the jump is held', () => {
    const peak = (holdMs: number) => {
      const s = newRun(2);
      start(s);
      press(s);
      let top = 0;
      for (let t = 0; t < 1000; t += STEP_MS) {
        if (t >= holdMs) release(s);
        step(s, STEP_MS);
        top = Math.max(top, s.y);
      }
      return top;
    };
    // A tap is a short hop; letting go early cuts a jump short.
    expect(peak(0)).toBeGreaterThan(35);
    expect(peak(0)).toBeLessThan(50);
    expect(peak(400)).toBeGreaterThan(90);
    expect(peak(60)).toBeGreaterThan(peak(0));
    expect(peak(400)).toBeGreaterThan(peak(60));
    // Snappy: a whole jump is over in about half a second.
    const s = newRun(2);
    start(s);
    press(s);
    let air = 0;
    do {
      step(s, STEP_MS);
      air += STEP_MS;
    } while (!s.ground && air < 2000);
    expect(air).toBeLessThan(600);
  });

  it('ducks on the ground, and drops fast in the air', () => {
    const s = newRun(3);
    start(s);
    setDown(s, true);
    expect(ducking(s)).toBe(true);
    setDown(s, false);
    press(s);
    step(s, 120);
    const up = s.y;
    setDown(s, true);
    expect(ducking(s)).toBe(false);
    let t = 0;
    while (!s.ground && t < 1000) {
      step(s, STEP_MS);
      t += STEP_MS;
    }
    expect(up).toBeGreaterThan(30);
    expect(t).toBeLessThan(200);
    expect(ducking(s)).toBe(true);
  });

  it('ends at the first hit, and nothing moves him after', () => {
    const s = newRun(4);
    start(s);
    for (let i = 0; i < 2000 && s.phase === 'play'; i++) step(s, 16);
    expect(s.phase).toBe('over');
    expect(s.events.some((e) => e.type === 'hit')).toBe(true);
    const { dist, score, t } = s;
    press(s);
    advance(s, 1000);
    expect([s.dist, s.score, s.t]).toEqual([dist, score, t]);
    expect(s.y).toBe(0);
  });

  it('flies hawks at three heights: jump the low, duck or jump the middle, run under the high', () => {
    const hawk = (lift: number) => ({ at: 0, w: 44, h: 18, lift, kind: 'hawk' as const });
    const fred = { dist: -FRED_X + 10, y: 0, ground: true, down: false, phase: 'play' as const };
    const ducked = { ...fred, down: true };
    const up = (y: number) => ({ ...fred, y, ground: false });
    expect(hits(fred, hawk(HAWK_LIFTS.low))).toBe(true);
    expect(hits(ducked, hawk(HAWK_LIFTS.low))).toBe(true);
    expect(hits(up(30), hawk(HAWK_LIFTS.low))).toBe(false);
    expect(hits(fred, hawk(HAWK_LIFTS.middle))).toBe(true);
    expect(hits(ducked, hawk(HAWK_LIFTS.middle))).toBe(false);
    expect(hits(up(50), hawk(HAWK_LIFTS.middle))).toBe(false);
    expect(hits(fred, hawk(HAWK_LIFTS.high))).toBe(false);
    expect(hits(up(20), hawk(HAWK_LIFTS.high))).toBe(true);
    const bale = { at: 0, w: 36, h: 28, lift: 0, kind: 'bale' as const };
    expect(hits(ducked, bale)).toBe(true);
    expect(hits(up(40), bale)).toBe(false);
    expect(hits({ ...fred, dist: -FRED_X - 200 }, bale)).toBe(false);
    expect(DUCK_H).toBeLessThan(HAWK_LIFTS.middle);
    expect(FRED_H).toBeGreaterThan(HAWK_LIFTS.middle + 2);
    expect(FRED_H).toBeLessThan(HAWK_LIFTS.high + 2);
  });

  it('speeds up as he goes, to a top speed', () => {
    expect(speedAt(0)).toBe(START_SPEED);
    expect(speedAt(10_000)).toBeGreaterThan(START_SPEED);
    expect(speedAt(1e9)).toBe(MAX_SPEED);
  });

  it('makes the same course from the same seed, whatever the player does', () => {
    /** Every obstacle a run meets in `ms`, running on through any hit. */
    const course = (seed: number, ms: number, play: (s: TrotState, t: number) => void) => {
      const s = newRun(seed);
      start(s);
      const seen = new Map<number, string>();
      for (let t = 0; t < ms; t += STEP_MS) {
        play(s, t);
        step(s, STEP_MS);
        s.phase = 'play';
        s.events.length = 0;
        for (const o of s.obstacles) seen.set(o.id, `${o.kind} ${o.at.toFixed(3)} ${o.w} ${o.look}`);
      }
      return [...seen.values()];
    };
    const still = course(7, 60_000, () => {});
    const jumpy = course(7, 60_000, (s, t) => {
      if (t % 700 < STEP_MS) press(s);
      if (t % 700 > 200) release(s);
      setDown(s, t % 3000 > 2500);
    });
    expect(still.length).toBeGreaterThan(30);
    expect(jumpy).toEqual(still);
    expect(course(8, 60_000, () => {})).not.toEqual(still);
  });

  it('lays every gap long enough for a full jump and more at that speed', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = newRun(seed * 7919);
      start(s);
      let prev: Obstacle | null = null;
      for (let t = 0; t < 150_000; t += STEP_MS) {
        step(s, STEP_MS);
        s.phase = 'play'; // keep running through everything, to see the whole course
        s.events.length = 0;
        for (const o of s.obstacles) {
          if (prev && o.id === prev.id + 1) {
            expect(o.at - (prev.at + prev.w), `seed ${seed}`).toBeGreaterThanOrEqual(minGap(speedAt(prev.at + prev.w)) - 0.001);
            prev = o;
          } else if (!prev) prev = o;
        }
      }
    }
  });

  it('is fair: a perfect player clears every obstacle, on many seeds', () => {
    let hawks = 0;
    const kinds = new Set<string>();
    for (let i = 1; i <= 24; i++) {
      // Past the Quest race's 2 minutes, and past top speed.
      const s = perfect(i * 104_729, 125_000);
      expect(s.phase, `seed ${i * 104_729} at ${s.score} m`).toBe('play');
      expect(s.cleared).toBeGreaterThan(50);
      hawks += s.dist > HAWK_FROM ? 1 : 0;
      for (const o of s.obstacles) kinds.add(o.kind === 'hawk' ? `hawk ${o.lift}` : `${o.kind} ${o.n}`);
    }
    expect(hawks).toBe(24);
    // Every height of hawk, and clusters of every size, were in there.
    for (const k of [`hawk ${HAWK_LIFTS.low}`, `hawk ${HAWK_LIFTS.middle}`, `hawk ${HAWK_LIFTS.high}`, 'bale 3', 'pumpkins 3', 'fence 2']) expect(kinds, k).toContain(k);
  }, 120_000);

  it('glides the farm on its own, matching a run still going, so a TV can draw everyone on it', () => {
    for (const seed of [3, 104_729, 999]) {
      const run = perfect(seed, 40_000);
      expect(run.phase).toBe('play');
      const farm = newRun(seed);
      glide(farm, run.t);
      expect(farm.t).toBe(run.t);
      expect(farm.dist).toBeCloseTo(run.dist, 6);
      expect(farm.score).toBe(run.score);
      const course = (s: TrotState) => s.obstacles.map((o) => `${o.id} ${o.kind} ${o.at.toFixed(3)} ${o.w} ${o.lift}`);
      expect(course(farm)).toEqual(course(run));
      // Gliding on in pieces lands in the same place as all at once.
      const pieces = newRun(seed);
      for (let ms = 0; ms <= run.t; ms += 517) glide(pieces, ms);
      glide(pieces, run.t);
      expect(pieces.dist).toBeCloseTo(farm.dist, 6);
      expect(pieces.events).toEqual([]);
    }
  }, 60_000);

  it('brings in the obstacles a few at a time: no hawks or stacks at the start', () => {
    const s = newRun(11);
    start(s);
    const kinds = new Set<string>();
    while (s.dist < 30 * UNITS_PER_METRE) {
      step(s, STEP_MS);
      s.phase = 'play';
      s.events.length = 0;
      for (const o of s.obstacles) if (o.at < 40 * UNITS_PER_METRE) kinds.add(o.kind);
    }
    expect([...kinds].every((k) => k === 'bale' || k === 'pumpkins')).toBe(true);
    expect(s.obstacles[0]!.at).toBeGreaterThan(WORLD_W);
  });

  it('only takes believable runs on the leaderboard', () => {
    expect(plausible('turkeytrot', 0, 0, 2)).toBe(true);
    expect(plausible('turkeytrot', 450, 25, 30)).toBe(true);
    // As far as top speed allows, and no further.
    const most = Math.floor((60 * MAX_SPEED) / UNITS_PER_METRE);
    expect(plausible('turkeytrot', most, 40, 60)).toBe(true);
    expect(plausible('turkeytrot', most + 50, 40, 60)).toBe(false);
    // Obstacles come a gap apart, so not hundreds in a short run.
    expect(plausible('turkeytrot', 450, 400, 30)).toBe(false);
    expect(reachedLabel('turkeytrot', 1)).toBe('1 cleared');
    expect(reachedLabel('turkeytrot', 12)).toBe('12 cleared');
  });

  it('puts a perfect run on the leaderboard', () => {
    const s = perfect(5, 100_000);
    expect(plausible('turkeytrot', s.score, s.cleared, Math.round(s.t / 1000))).toBe(true);
  });
});

const person = (name: string): WebeckeUser => ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;

async function call(env: Env, user: WebeckeUser | null, path: string, body?: unknown) {
  const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
  const res = await routeApi(new Request(`https://games.webecke.dev${path}`, init), env, user, new Date());
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

describe("Turkey Trot's leaderboard", () => {
  it('keeps its runs apart from the other arcade games', async () => {
    const { db, raw } = testDb();
    const env = { DB: db } as unknown as Env;
    const ann = person('ann');
    const day = new Date().toISOString().slice(0, 10);
    expect((await call(env, null, '/api/turkeytrot/boards/best')).status).toBe(401);
    expect(await call(env, ann, '/api/turkeytrot/scores', { day, score: 420, reached: 20, seconds: 25 })).toMatchObject({ status: 200, body: { counted: true } });
    expect(await call(env, ann, '/api/turkeytrot/scores', { day, score: 300, reached: 15, seconds: 20 })).toMatchObject({ status: 200, body: { counted: false, reason: 'lower' } });
    expect((await call(env, ann, '/api/turkeytrot/scores', { day, score: 9000, reached: 20, seconds: 25 })).status).toBe(400);
    expect((await call(env, ann, '/api/turkeytrot/boards/best')).status).toBe(200);
    expect(raw.prepare('select user_id, game, score from turkeytrot_scores').all()).toEqual([{ user_id: ann.id, game: 'turkeytrot', score: 420 }]);
    expect(raw.prepare('select count(*) as n from arcade_scores').get()).toEqual({ n: 0 });
  });
});
