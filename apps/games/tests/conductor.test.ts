// Conductor: the tracks, sending and speeding up trains, crashes, the queue, and its leaderboard.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { CONDUCTOR_MAPS, plausible, reachedLabel, type ConductorMap } from '../shared/arcade';
import { DECK, MAPS, crossings, decksOf, pathOf } from '../shared/conductor-maps';
import { BOOST, GAP, HOLD, STEP_MS, WARNING, WORLD_H, WORLD_W, boost, clearTime, distanceTo, go, lengthOf, newRun as newRunOn, onTrack, pointAt, start, step, stop, tailOf, trackOf, trainNear, type StopEvent, type StopState, type Train } from '../shared/conductor';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { testDb } from './d1';

/** The simplest map to put trains on: straight lines, two of them (4 and 5) crossing on a bridge. */
const newRun = (seed: number) => newRunOn('central', seed);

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
  const t: Train = { id: s.nextId++, track, kind: 'local', cars: 3, len: lengthOf(3), head: 30, v: 100, top: 100, hold: 0, boosted: false, look: 0, ...more };
  s.trains.push(t);
  return t;
}

/**
 * Plays like a careful person: five looks a second, and one thing at each. If a crash is
 * coming in the next few seconds, it does whatever puts it off longest: a stop, a swipe, or
 * letting a train go.
 */
function bot(map: ConductorMap, seed: number, max: number): StopState {
  const s = newRunOn(map, seed);
  const AHEAD = 5;
  start(s);
  while (s.phase === 'play' && s.score < max) {
    run(s, 0.2);
    const now = clearTime(s, AHEAD);
    if (now === AHEAD) continue;
    let best: { move: (c: StopState) => boolean; time: number } | null = null;
    for (const t of s.trains.filter((o) => onTrack(s, o))) {
      for (const move of [(c: StopState) => (t.hold > 0 ? go(c, t.id) : stop(c, t.id)), (c: StopState) => boost(c, t.id)]) {
        const time = clearTime(s, AHEAD, move);
        if (time > (best?.time ?? now + 0.2)) best = { move, time };
      }
    }
    best?.move(s);
  }
  return s;
}

describe('Conductor', () => {
  it.each(CONDUCTOR_MAPS)('has a fair map in %s', (id) => {
    const map = MAPS[id];
    const paths = map.lines.map((_, i) => pathOf(id, i, false));
    const ends = paths.flatMap((p) => [p.points[0]!, p.points.at(-1)!]);
    for (const [i, a] of ends.entries()) {
      expect(a.x === 0 || a.x === WORLD_W || a.y === 0 || a.y === WORLD_H).toBe(true);
      for (const b of ends.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `ends at ${a.x},${a.y} and ${b.x},${b.y}`).toBeGreaterThanOrEqual(48);
    }
    for (const [i, a] of paths.entries()) {
      // No bend a train couldn't take: under 5 degrees every 3 units is a curve 35 or more round.
      for (let k = 1; k < a.dirs.length; k++) expect(a.dirs[k]!.x * a.dirs[k - 1]!.x + a.dirs[k]!.y * a.dirs[k - 1]!.y, `bend in ${i}`).toBeGreaterThan(Math.cos((5 * Math.PI) / 180));
      for (const [j, b] of paths.entries()) {
        if (j < i) continue;
        const found = crossings(a, b);
        if (i === j) expect(found.length, `${i} crossing itself`).toBe(map.bridges.filter((br) => br.over === i && br.under === i).length);
        for (const x of found) {
          const where = `${i} and ${j} at ${Math.round(x.at.x)},${Math.round(x.at.y)}`;
          expect(x.angle, where).toBeGreaterThan(40);
          for (const d of [x.a, a.length - x.a, x.b, b.length - x.b]) expect(d, where).toBeGreaterThanOrEqual(40);
          for (const [hx, hy, w, h] of map.hills) expect(Math.hypot((x.at.x - hx) / (w + 12), (x.at.y - hy) / (h + 12)), `${where} in a hill`).toBeGreaterThan(1);
        }
        // Tracks only come close where they cross.
        for (const [k, p] of a.points.entries()) {
          if (found.some((x) => Math.hypot(p.x - x.at.x, p.y - x.at.y) < 60)) continue;
          for (const [m, q] of b.points.entries()) if (i !== j || Math.abs(k - m) > 25) if (Math.hypot(p.x - q.x, p.y - q.y) < 27) expect.fail(`${i} and ${j} brush at ${Math.round(p.x)},${Math.round(p.y)}`);
        }
      }
    }
  });

  it.each(CONDUCTOR_MAPS)('hides no crossing under a bridge in %s', (id) => {
    const map = MAPS[id];
    const paths = map.lines.map((_, i) => pathOf(id, i, false));
    for (const deck of decksOf(id, map.lines.map(() => false))) {
      for (const [i, a] of paths.entries()) {
        for (const [j, b] of paths.entries()) {
          if (j <= i || (deck.over !== deck.under && [i, j].includes(deck.over) && [i, j].includes(deck.under))) continue;
          for (const x of crossings(a, b)) {
            const nearest = Math.min(...paths[deck.over]!.points.filter((_, k) => Math.abs(k * 3 - deck.d) < DECK).map((p) => Math.hypot(p.x - x.at.x, p.y - x.at.y)));
            expect(nearest, `${i} and ${j}`).toBeGreaterThan(16);
          }
        }
      }
    }
  });

  it('keeps trains apart on a bridge, and a loop’s bridge on the same end whichever way it runs', () => {
    for (const id of CONDUCTOR_MAPS) {
      for (const br of MAPS[id].bridges) {
        const none = MAPS[id].lines.map(() => false);
        const at = (flips: boolean[]) => {
          const [deck] = decksOf(id, flips);
          return pointAt(pathOf(id, br.over, flips[br.over]!), deck!.d);
        };
        const [a, b] = [at(none), at(none.map(() => true))];
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1);
      }
    }
    const loop = MAPS.spiral.lines.map(() => false);
    const flipped = loop.map(() => true);
    expect(decksOf('spiral', loop)[0]!.d).toBeCloseTo(pathOf('spiral', 0, true).length - decksOf('spiral', flipped)[0]!.d, 0);

    // Two trains reaching the bridge together: fine there, a crash without it.
    const s = quiet();
    s.open = 6;
    const [x] = crossings(trackOf(s, 4), trackOf(s, 5));
    put(s, 4, { head: x!.a - 30 });
    put(s, 5, { head: x!.b - 30 });
    run(s, 1);
    expect(s.phase).toBe('play');
    expect(DECK).toBeGreaterThan(30);
  });

  it('drives trains in by themselves, with a warning first', () => {
    const s = newRun(3);
    expect(run(s, 1)).toEqual([]);
    expect(s.trains).toEqual([]);
    start(s);
    run(s, 0.3);
    const [t] = s.trains;
    expect(t!.head).toBeLessThan(-t!.top * (WARNING - 0.2));
    // Not yet: it isn't on the map.
    expect(stop(s, t!.id) || boost(s, t!.id)).toBe(false);
    run(s, WARNING);
    expect(t!.head).toBeGreaterThan(0);
    expect(t!.v).toBe(t!.top);
  });

  it('counts a train once it’s all the way across', () => {
    const s = quiet();
    put(s, 0);
    expect(run(s, 4)).toEqual([]);
    expect(run(s, 1)).toEqual([{ type: 'across', track: 0, kind: 'local' }]);
    expect(s).toMatchObject({ score: 1, trains: [] });
  });

  it('stops a train on a tap for a moment, then it goes by itself', () => {
    const s = quiet();
    const t = put(s, 0);
    expect(stop(s, t.id)).toBe(true);
    expect(stop(s, t.id)).toBe(false);
    expect(run(s, HOLD - 0.1)).toEqual([{ type: 'stop', train: t.id, track: 0 }]);
    // It stops almost where it was.
    expect(t.v).toBe(0);
    expect(t.head).toBeLessThan(40);
    expect(run(s, 0.5)).toEqual([{ type: 'go', train: t.id, track: 0, byItself: true }]);
    expect(t.v).toBe(100);
    // And can be stopped again, or let go early.
    expect(stop(s, t.id)).toBe(true);
    run(s, 0.5);
    expect(go(s, t.id)).toBe(true);
    expect(go(s, t.id)).toBe(false);
    expect(run(s, 0.5).at(-1)).toEqual({ type: 'go', train: t.id, track: 0, byItself: false });
    expect(t.v).toBe(100);
  });

  it('makes a train faster on a swipe, moving or stopped, until it’s stopped', () => {
    const s = quiet();
    const t = put(s, 0);
    expect(boost(s, t.id)).toBe(true);
    expect(boost(s, t.id)).toBe(false);
    run(s, 0.3);
    expect(t.v).toBeCloseTo(100 * BOOST);
    stop(s, t.id);
    run(s, 0.3);
    expect(t).toMatchObject({ v: 0, boosted: false });
    expect(boost(s, t.id)).toBe(true);
    run(s, 0.3);
    expect(t.hold).toBe(0);
    expect(t.v).toBeCloseTo(100 * BOOST);
  });

  it('ends the run when two trains meet at a crossing, and only then', () => {
    const at = crossings(trackOf(quiet(), 0), trackOf(quiet(), 1))[0]!;
    // Both noses reach the crossing together.
    const s = quiet();
    put(s, 0, { v: 100, head: at.a - 60 });
    put(s, 1, { v: 100, head: at.b - 60 });
    const events = run(s, 1);
    expect(s.phase).toBe('over');
    const crash = events.at(-1) as Extract<StopEvent, { type: 'crash' }>;
    expect(crash.type).toBe('crash');
    expect(Math.hypot(crash.at.x - at.at.x, crash.at.y - at.at.y)).toBeLessThan(20);
    expect(stop(s, 1)).toBe(false);
    // The second comes once the first's tail is by.
    const ok = quiet();
    put(ok, 0, { v: 100, head: at.a - 60 });
    put(ok, 1, { v: 100, head: at.b - 60 - lengthOf(3) - 20 });
    run(ok, 8);
    expect(ok).toMatchObject({ phase: 'play', score: 2 });
  });

  it('never crashes trains on the same track: the one behind slows down', () => {
    const s = quiet();
    const slow = put(s, 0, { head: 150, top: 60, v: 60 });
    const fast = put(s, 0, { head: 20, top: 200 });
    boost(s, fast.id);
    for (let i = 0; i < 40; i++) {
      run(s, 0.1);
      if (s.trains.includes(slow)) expect(tailOf(slow) - fast.head).toBeGreaterThanOrEqual(GAP - 1e-6);
    }
    run(s, 6);
    expect(s).toMatchObject({ phase: 'play', score: 2 });
    // It waits behind a stopped one, too.
    const [front, back] = [put(s, 0, { head: 200 }), put(s, 0, { head: 60 })];
    stop(s, front.id);
    run(s, 2);
    expect(back.v).toBe(0);
    expect(tailOf(front) - back.head).toBeCloseTo(GAP);
    run(s, 8);
    expect(s).toMatchObject({ phase: 'play', score: 4 });
  });

  it('knows which train a finger means', () => {
    const s = quiet();
    const a = put(s, 0);
    const b = put(s, 2, { head: 200 });
    const nose = pointAt(trackOf(s, 0), 30);
    expect(trainNear(s, { x: nose.x, y: nose.y + 20 }, 40)).toBe(a);
    expect(trainNear(s, { x: nose.x, y: nose.y + 20 }, 10)).toBeNull();
    expect(distanceTo(s, b, pointAt(trackOf(s, 2), 150))).toBeLessThan(3);
    expect(trainNear(s, pointAt(trackOf(s, 2), 150), 40, (t) => t.hold > 0)).toBeNull();
  });

  it('opens more tracks as trains get across', () => {
    const s = quiet();
    expect(s.open).toBe(5);
    s.score = 7;
    put(s, 0, { head: 430, v: 100 });
    expect(run(s, 1)).toEqual([{ type: 'across', track: 0, kind: 'local' }, { type: 'opened', track: 5 }]);
    s.score = 37;
    put(s, 0, { head: 430, v: 100 });
    run(s, 1);
    expect(s.open).toBe(MAPS.central.lines.length);
  });

  it('plays the same run from the same seed and taps', () => {
    const [a, b] = [bot('spiral', 8, 15), bot('spiral', 8, 15)];
    expect(a).toEqual(b);
  });

  it.each(CONDUCTOR_MAPS)('in %s, can be played a long way by someone careful, and not far by someone who does nothing', (map) => {
    const played = [1, 2, 3, 4, 5, 6].map((seed) => bot(map, seed, 60).score).sort((a, b) => a - b);
    const idle = Array.from({ length: 20 }, (_, i) => {
      const s = newRunOn(map, i + 1);
      start(s);
      while (s.phase === 'play' && s.t < 600_000) run(s, 1);
      return s.score;
    }).sort((a, b) => a - b);
    if (process.env.SHOW) console.log(map, { played, idle });
    expect(played[3]).toBeGreaterThanOrEqual(40);
    expect(played[3]).toBeGreaterThan(idle[10]! * 3);
  }, 120_000);

  it('only takes believable runs on the leaderboard', () => {
    expect(plausible('conductor-mesa', 0, 0, 3)).toBe(true);
    expect(plausible('conductor-mesa', 30, 30, 60)).toBe(true);
    expect(plausible('conductor-mesa', 30, 29, 60)).toBe(false);
    expect(plausible('conductor-mesa', 300, 300, 60)).toBe(false);
    const s = bot('mesa', 2, 60);
    expect(plausible('conductor-mesa', s.score, s.score, Math.round(s.t / 1000))).toBe(true);
    expect(reachedLabel('conductor-mesa', 1)).toBe('1 train');
    expect(reachedLabel('conductor-mesa', 12)).toBe('12 trains');
  }, 60_000);
});

const ann = { id: 'dev:ann@example.com', name: 'ann', email: 'ann@example.com', picture: null, groups: [], role: 'member' } as unknown as WebeckeUser;

describe("Conductor's leaderboard", () => {
  it('keeps each map’s runs apart, in a table of its own', async () => {
    const { db, raw } = testDb();
    const env = { DB: db } as unknown as Env;
    const day = new Date().toISOString().slice(0, 10);
    const call = async (user: WebeckeUser | null, path: string, body?: unknown) => {
      const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
      const res = await routeApi(new Request(`https://games.webecke.dev/api/conductor/${path}`, init), env, user, new Date());
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    };
    expect((await call(null, 'mesa/boards/best')).status).toBe(401);
    expect(await call(ann, 'mesa/scores', { day, score: 42, reached: 42, seconds: 90 })).toMatchObject({ status: 200, body: { counted: true } });
    expect(await call(ann, 'mesa/scores', { day, score: 30, reached: 30, seconds: 60 })).toMatchObject({ status: 200, body: { counted: false, reason: 'lower' } });
    expect((await call(ann, 'mesa/scores', { day, score: 9000, reached: 9000, seconds: 25 })).status).toBe(400);
    expect((await call(ann, 'mesa/boards/best')).status).toBe(200);
    expect(await call(ann, 'harbor/scores', { day, score: 7, reached: 7, seconds: 20 })).toMatchObject({ status: 200, body: { counted: true } });
    expect(await call(ann, 'mesa/boards/best')).toMatchObject({ body: { me: { score: 42 } } });
    expect(await call(ann, 'harbor/boards/best')).toMatchObject({ body: { me: { score: 7 } } });
    for (const path of ['boards/best', 'nowhere/boards/best', 'toString/boards/best']) expect((await call(ann, path)).status).toBe(404);
    expect(raw.prepare('select user_id, game, score from conductor_scores order by score').all()).toEqual([{ user_id: ann.id, game: 'conductor-harbor', score: 7 }, { user_id: ann.id, game: 'conductor-mesa', score: 42 }]);
    expect(raw.prepare('select count(*) as n from arcade_scores').get()).toEqual({ n: 0 });
  });
});
