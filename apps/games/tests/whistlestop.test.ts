// Whistle Stop: the tracks, sending and speeding up trains, crashes, the queue, and its leaderboard.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { plausible, reachedLabel } from '../shared/arcade';
import { BOOST, GAP, STEP_MS, STOP_AT, TRACKS, boost, clearFor, crossing, distanceTo, lengthOf, newRun, pointAt, send, start, step, tailOf, trainNear, waitLeft, type StopEvent, type StopState, type Train } from '../shared/whistlestop';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { testDb } from './d1';

/** Steps on by `seconds`, collecting what happened. */
function run(s: StopState, seconds: number): StopEvent[] {
  for (let t = 0; t < seconds * 1000 - 1e-6; t += STEP_MS) step(s, STEP_MS);
  return s.events.splice(0);
}

/** A run with no trains of its own coming, to put ours on. */
function quiet(seed = 1): StopState {
  const s = newRun(seed);
  start(s);
  s.nextIn = Infinity;
  return s;
}

function put(s: StopState, track: number, more: Partial<Train> = {}): Train {
  const t: Train = { id: s.nextId++, track, kind: 'local', cars: 3, len: lengthOf(3), head: STOP_AT, v: 0, top: 100, state: 'waiting', boosted: false, waited: 0, patience: 9, look: 0, ...more };
  s.trains.push(t);
  return t;
}

/**
 * Plays like a careful person: ten looks a second, and one thing at each. It sends the train
 * that's waited longest if the way looks clear (fast if only that works), and if two trains
 * already going are about to meet, it speeds one up.
 */
function bot(seed: number, max: number): StopState {
  const s = newRun(seed);
  start(s);
  while (s.phase === 'play' && s.score < max) {
    run(s, 0.1);
    const alone = clearFor(s, 5);
    const waiting = s.trains.filter((t) => t.state === 'waiting').sort((a, b) => waitLeft(a) - waitLeft(b));
    if (!alone) {
      const fix = s.trains.find((t) => t.head > 0 && !t.boosted && clearFor(s, 5, (c) => boost(c, t.id))) ?? null;
      if (fix) boost(s, fix.id);
      else {
        const go = waiting.find((t) => clearFor(s, 5, (c) => send(c, t.id)));
        if (go) send(s, go.id);
      }
      continue;
    }
    for (const t of waiting) {
      if (clearFor(s, 5, (c) => send(c, t.id))) send(s, t.id);
      else if (clearFor(s, 5, (c) => boost(c, t.id))) boost(s, t.id);
      else continue;
      break;
    }
  }
  return s;
}

describe('Whistle Stop', () => {
  it('crosses its tracks well inside the map, with room to tap between the ends', () => {
    for (let seed = 1; seed < 20; seed++) {
      const { tracks } = newRun(seed);
      expect(tracks).toHaveLength(TRACKS);
      for (const [i, a] of tracks.entries()) {
        for (const b of tracks.slice(i + 1)) {
          const x = crossing(a, b);
          // A waiting train's nose never reaches a crossing.
          if (x) for (const d of [x.a, x.b]) expect(d).toBeGreaterThan(STOP_AT + 30);
          expect(Math.hypot(a.from.x - b.from.x, a.from.y - b.from.y)).toBeGreaterThan(60);
        }
      }
    }
  });

  it('rolls trains up to the edge, where they wait for you', () => {
    const s = newRun(3);
    expect(run(s, 1)).toEqual([]);
    expect(s.trains).toEqual([]);
    start(s);
    run(s, 1);
    expect(s.trains[0]).toMatchObject({ state: 'waiting', head: STOP_AT, v: 0 });
  });

  it('sends a train on a tap and counts it once it’s all the way across', () => {
    const s = quiet();
    const t = put(s, 0);
    expect(send(s, t.id)).toBe(true);
    expect(send(s, t.id)).toBe(false);
    expect(run(s, 2)).toEqual([{ type: 'go', train: t.id, track: 0, byItself: false }]);
    expect(s.score).toBe(0);
    expect(run(s, 5)).toEqual([{ type: 'across', track: 0, kind: 'local' }]);
    expect(s.score).toBe(1);
    expect(s.trains).toEqual([]);
  });

  it('makes a train faster on a swipe, waiting or going, once', () => {
    const s = quiet();
    const [a, b] = [put(s, 0), put(s, 2)];
    expect(boost(s, a.id)).toBe(true);
    expect(a.state).toBe('going');
    expect(boost(s, a.id)).toBe(false);
    send(s, b.id);
    run(s, 1);
    expect(a.v).toBeCloseTo(100 * BOOST);
    expect(b.v).toBe(100);
    expect(boost(s, b.id)).toBe(true);
    run(s, 1);
    expect(b.v).toBeCloseTo(100 * BOOST);
  });

  it('lets a train go by itself when it’s waited too long, whistling first', () => {
    const s = quiet();
    const t = put(s, 0, { patience: 4 });
    expect(run(s, 1.4)).toEqual([]);
    expect(run(s, 0.2)).toEqual([{ type: 'urgent', train: t.id, track: 0 }]);
    expect(run(s, 2.6)).toEqual([{ type: 'go', train: t.id, track: 0, byItself: true }]);
  });

  it('ends the run when two trains meet at a crossing, and only then', () => {
    const at = crossing(quiet().tracks[0]!, quiet().tracks[1]!)!;
    // Both noses reach the crossing together.
    const s = quiet();
    put(s, 0, { state: 'going', v: 100, head: at.a - 60 });
    put(s, 1, { state: 'going', v: 100, head: at.b - 60 });
    const events = run(s, 1);
    expect(s.phase).toBe('over');
    expect(events.at(-1)).toEqual({ type: 'crash', at: { x: 120, y: 150 } });
    expect(send(s, 1)).toBe(false);
    // The second comes once the first's tail is by.
    const ok = quiet();
    put(ok, 0, { state: 'going', v: 100, head: at.a - 60 });
    put(ok, 1, { state: 'going', v: 100, head: at.b - 60 - lengthOf(3) - 20 });
    run(ok, 8);
    expect(ok).toMatchObject({ phase: 'play', score: 2 });
  });

  it('never crashes trains on the same track: the one behind slows down', () => {
    const s = quiet();
    const slow = put(s, 0, { state: 'going', head: 150, top: 60, v: 60 });
    const fast = put(s, 0, { top: 200 });
    boost(s, fast.id);
    for (let i = 0; i < 40; i++) {
      run(s, 0.1);
      if (s.trains.includes(slow)) expect(tailOf(slow) - fast.head).toBeGreaterThanOrEqual(GAP - 1e-6);
    }
    run(s, 6);
    expect(s).toMatchObject({ phase: 'play', score: 2 });
  });

  it('knows which train a finger means', () => {
    const s = quiet();
    const a = put(s, 0);
    const b = put(s, 2, { state: 'going', head: 200 });
    const nose = pointAt(s.tracks[0]!, STOP_AT);
    expect(trainNear(s, { x: nose.x, y: nose.y + 20 }, 40)).toBe(a);
    expect(trainNear(s, { x: nose.x, y: nose.y + 20 }, 10)).toBeNull();
    expect(distanceTo(s, b, pointAt(s.tracks[2]!, 150))).toBeCloseTo(0);
    expect(trainNear(s, pointAt(s.tracks[2]!, 150), 40, (t) => t.state === 'waiting')).toBeNull();
  });

  it('opens more tracks as trains get across', () => {
    const s = quiet();
    expect(s.open).toBe(3);
    s.score = 5;
    put(s, 0, { state: 'going', head: 430, v: 100 });
    expect(run(s, 1)).toEqual([{ type: 'across', track: 0, kind: 'local' }, { type: 'opened', track: 3 }]);
    s.score = 39;
    put(s, 0, { state: 'going', head: 430, v: 100 });
    run(s, 1);
    expect(s.open).toBe(TRACKS);
  });

  it('plays the same run from the same seed and taps', () => {
    const [a, b] = [bot(8, 15), bot(8, 15)];
    expect(a).toEqual(b);
  });

  it('can be played a long way by someone careful, and not far by someone who does nothing', () => {
    const played = [1, 2, 3, 4, 5, 6].map((seed) => bot(seed, 80).score).sort((a, b) => a - b);
    const idle = Array.from({ length: 20 }, (_, i) => {
      const s = newRun(i + 1);
      start(s);
      while (s.phase === 'play' && s.t < 600_000) run(s, 1);
      return s.score;
    }).sort((a, b) => a - b);
    if (process.env.SHOW) console.log({ played, idle });
    expect(played[2]).toBeGreaterThanOrEqual(40);
    expect(played[2]).toBeGreaterThan(idle[10]! * 3);
  }, 120_000);

  it('only takes believable runs on the leaderboard', () => {
    expect(plausible('whistlestop', 0, 0, 3)).toBe(true);
    expect(plausible('whistlestop', 30, 30, 60)).toBe(true);
    expect(plausible('whistlestop', 30, 29, 60)).toBe(false);
    expect(plausible('whistlestop', 300, 300, 60)).toBe(false);
    const s = bot(2, 60);
    expect(plausible('whistlestop', s.score, s.score, Math.round(s.t / 1000))).toBe(true);
    expect(reachedLabel('whistlestop', 1)).toBe('1 train');
    expect(reachedLabel('whistlestop', 12)).toBe('12 trains');
  }, 60_000);
});

const ann = { id: 'dev:ann@example.com', name: 'ann', email: 'ann@example.com', picture: null, groups: [], role: 'member' } as unknown as WebeckeUser;

describe("Whistle Stop's leaderboard", () => {
  it('keeps its runs in a table of its own', async () => {
    const { db, raw } = testDb();
    const env = { DB: db } as unknown as Env;
    const day = new Date().toISOString().slice(0, 10);
    const call = async (user: WebeckeUser | null, path: string, body?: unknown) => {
      const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
      const res = await routeApi(new Request(`https://games.webecke.dev/api/whistlestop/${path}`, init), env, user, new Date());
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    };
    expect((await call(null, 'boards/best')).status).toBe(401);
    expect(await call(ann, 'scores', { day, score: 42, reached: 42, seconds: 90 })).toMatchObject({ status: 200, body: { counted: true } });
    expect(await call(ann, 'scores', { day, score: 30, reached: 30, seconds: 60 })).toMatchObject({ status: 200, body: { counted: false, reason: 'lower' } });
    expect((await call(ann, 'scores', { day, score: 9000, reached: 9000, seconds: 25 })).status).toBe(400);
    expect((await call(ann, 'boards/best')).status).toBe(200);
    expect(raw.prepare('select user_id, game, score from whistlestop_scores').all()).toEqual([{ user_id: ann.id, game: 'whistlestop', score: 42 }]);
    expect(raw.prepare('select count(*) as n from arcade_scores').get()).toEqual({ n: 0 });
  });
});
