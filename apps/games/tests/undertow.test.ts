// Undertow: the station (shared/undertow/map.ts), the rules and what each person may see
// (shared/undertow/game.ts), the computer divers (practice.ts), the Durable Object's work
// (worker/undertow/host.ts, with fake sockets and real SQLite) and the API.
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { WebeckeUser } from '@webecke/sdk';
import { handleUndertow } from '../worker/undertow/api';
import { TV_HEADER, acceptUndertow, undertowSocket } from '../worker/undertow/venue';
import { RETRY_MS, UndertowHost, type Socket } from '../worker/undertow/host';
import { KIND_HEADER, PLAYER_HEADER, readPerson as readSeat } from '../worker/venue/wire';
import type { Env } from '../worker/env';
import { BELL, FIXES, FURNITURE, PIPES, POOL, STATIONS, blocksSight, findPath, hits, lightPolygon, reaches, spawnPoints, spotById } from '../shared/undertow/map';
import {
  DEFAULT_SETTINGS,
  GHOST,
  isCode,
  maxMimics,
  parseClientMessage,
  parseSettings,
  type ClientMessage,
  type GameView,
  type ServerMessage,
  type Settings,
  type UndertowRecord,
} from '../shared/undertow/online';
import { AMBUSH_LAG_MS, BREACH_MS, MIN_TASK_MS, REVEAL_MS, RESULT_MS, apply, createGame, positions, tick, tvView, view, type Ctx, type Player, type GameData, type Seat } from '../shared/undertow/game';
import { PRACTICE_YOU, PracticeBots, newPractice } from '../shared/undertow/practice';
import { testDb } from './d1';

const T = Date.parse('2026-12-14T20:00:00Z');
let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const at = (now: number): Ctx => ({ now, rand });
const seat = (name: string): Seat => ({ id: `u-${name.toLowerCase()}`, name, picture: null });
const NAMES = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu'];
const SEATS = NAMES.map(seat);
const ann = SEATS[0]!;

function send(d: GameData, who: Seat | null, m: ClientMessage, now = T) {
  return apply(d, who?.id ?? null, m, at(now), who ?? undefined);
}
function ok(d: GameData, who: Seat | null, m: ClientMessage, now = T) {
  const out = send(d, who, m, now);
  if ('error' in out) throw new Error(out.error);
  return out;
}
const err = (out: ReturnType<typeof apply>) => ('error' in out ? out.error : null);

function lobby(n: number, settings: Partial<Settings> = {}): GameData {
  const d = createGame({ code: 'BCDF', host: ann, ctx: at(T) });
  for (const s of SEATS.slice(1, n)) ok(d, s, { t: 'join' });
  ok(d, ann, { t: 'settings', settings: { ...DEFAULT_SETTINGS, ...settings } });
  return d;
}

/** A game in play, started at T, with the reveal over (the clock reads T + REVEAL_MS). */
function playing(n: number, settings: Partial<Settings> = {}): GameData {
  const d = lobby(n, settings);
  ok(d, ann, { t: 'start' });
  tick(d, at(T + REVEAL_MS));
  expect(d.phase).toBe('play');
  return d;
}

const PLAY = T + REVEAL_MS;
const mimics = (d: GameData) => d.players.filter((p) => p.role === 'mimic');
const divers = (d: GameData) => d.players.filter((p) => p.role === 'diver');
const seatOf = (p: Player): Seat => SEATS.find((s) => s.id === p.id)!;
const put = (p: Player, spot: { x: number; y: number }) => Object.assign(p, { x: spot.x, y: spot.y });
const far = (a: { x: number; y: number }) => STATIONS.reduce((best, s) => (Math.hypot(s.x - a.x, s.y - a.y) > Math.hypot(best.x - a.x, best.y - a.y) ? s : best));

// ---------- The station ----------

describe('the station', () => {
  it('has every job, fix, pipe and starting place on open floor, and a way to each', () => {
    const spots = [...STATIONS, ...FIXES, ...PIPES, BELL, ...spawnPoints(12)];
    for (const s of [...STATIONS, ...FIXES, ...PIPES, ...spawnPoints(12)]) expect(hits(s.x, s.y), JSON.stringify(s)).toBe(false);
    const from = spawnPoints(1)[0]!;
    for (const s of spots) expect(findPath(from, s).length, JSON.stringify(s)).toBeGreaterThan(0);
    // Each pipe links both ways.
    for (const p of PIPES) for (const l of p.links) expect(PIPES.find((q) => q.id === l)!.links).toContain(p.id);
  });

  it('hides people behind walls', () => {
    const lab = spotById('scope')!;
    expect(reaches(lab, { x: lab.x + 1, y: lab.y }, 5)).toBe(true);
    expect(reaches(lab, POOL, 100)).toBe(false);
  });

  it("lights what a lamp can see, and casts clean shadows behind walls", () => {
    const inside = (poly: number[], x: number, y: number) => {
      let yes = false;
      for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
        const [xi, yi, xj, yj] = [poly[i]!, poly[i + 1]!, poly[j]!, poly[j + 1]!];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) yes = !yes;
      }
      return yes;
    };
    // In the reactor, west of the core: the floor in the open is lit, behind the core isn't.
    const core = FURNITURE.find((f) => f.kind === 'core')!;
    const lamp = { x: core.x - 1.5, y: core.y + core.h / 2 };
    const poly = lightPolygon(lamp.x, lamp.y, 5.5);
    expect(inside(poly, lamp.x + 0.5, lamp.y - 2)).toBe(true);
    expect(inside(poly, core.x + core.w + 1, lamp.y)).toBe(false);
    // Nothing beyond the lamp's reach, and never through a wall into the next room.
    for (let i = 0; i < poly.length; i += 2) {
      expect(Math.hypot(poly[i]! - lamp.x, poly[i + 1]! - lamp.y)).toBeLessThanOrEqual(5.5 + 1e-9);
    }
    expect(inside(poly, POOL.x, POOL.y)).toBe(false);
    // Every point is on open floor or just inside the wall it stopped at.
    for (let i = 0; i < poly.length; i += 2) {
      const [px, py] = [poly[i]!, poly[i + 1]!];
      // How far the point is from the nearest open tile (0 on open floor).
      let gap = Infinity;
      for (let ty = Math.floor(py) - 1; ty <= Math.floor(py) + 1; ty++)
        for (let tx = Math.floor(px) - 1; tx <= Math.floor(px) + 1; tx++) {
          if (blocksSight(tx, ty)) continue;
          gap = Math.min(gap, Math.hypot(Math.max(tx - px, 0, px - tx - 1), Math.max(ty - py, 0, py - ty - 1)));
        }
      expect(gap, `${px},${py}`).toBeLessThanOrEqual(0.45 + 1e-6);
    }
  });

  it("keeps shadow edges still as the lamp moves a little", () => {
    const area = (poly: number[]) => {
      let a = 0;
      for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) a += poly[j]! * poly[i + 1]! - poly[i]! * poly[j + 1]!;
      return Math.abs(a / 2);
    };
    const core = FURNITURE.find((f) => f.kind === 'core')!;
    const x = core.x - 1.5;
    const y = core.y + core.h / 2;
    let prev = area(lightPolygon(x, y, 5.5));
    for (let k = 1; k <= 20; k++) {
      const next = area(lightPolygon(x, y + k * 0.01, 5.5));
      // The lit area changes smoothly: no jumps of a whole step at a time.
      expect(Math.abs(next - prev)).toBeLessThan(0.15);
      prev = next;
    }
  });
});

// ---------- The rules ----------

describe('the lobby', () => {
  it('lets people join, pick a suit, and the host set the rules and start', () => {
    const d = lobby(3);
    expect(d.players.map((p) => p.name)).toEqual(['Ann', 'Ben', 'Cat']);
    expect(new Set(d.players.map((p) => p.suit)).size).toBe(3);
    expect(err(send(d, SEATS[1]!, { t: 'suit', suit: d.players[0]!.suit }))).toMatch(/wearing/);
    expect(err(send(d, SEATS[1]!, { t: 'settings', settings: DEFAULT_SETTINGS }))).toMatch(/Only the host/);
    expect(err(send(d, ann, { t: 'start' }))).toMatch(/at least 4/);
    ok(d, SEATS[3]!, { t: 'join' });
    ok(d, ann, { t: 'settings', settings: { ...DEFAULT_SETTINGS, mimics: 2 } });
    expect(err(send(d, ann, { t: 'start' }))).toMatch(/Too many Mimics/);
    expect(err(send(d, SEATS[1]!, { t: 'start' }))).toMatch(/Only the host/);
    expect(err(send(d, null, { t: 'join' }))).toMatch(/Sign in/);
  });

  it('suggests one Mimic for every three others, up to three', () => {
    expect([4, 6, 7, 9, 10, 12].map(maxMimics)).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it('deals the roles and jobs, and hands the host on when they leave', () => {
    const d = lobby(8, { mimics: 2, tasks: 3 });
    ok(d, ann, { t: 'start' });
    expect(d.phase).toBe('reveal');
    expect(mimics(d)).toHaveLength(2);
    for (const p of d.players) expect(p.tasks).toHaveLength(3);
    ok(d, ann, { t: 'leave' });
    expect(d.host.id).toBe('u-ben');
    expect(d.players[0]!.left).toBe(true);
  });

  it('starts another game with the same people once one is over', () => {
    const d = playing(4);
    ok(d, ann, { t: 'cancel' });
    expect(d.phase).toBe('cancelled');
    const e = playing(4);
    for (const m of mimics(e)) ok(e, ann.id === m.id ? ann : seatOf(m), { t: 'leave' });
    expect(e.phase === 'over' || e.phase === 'cancelled').toBe(true);
  });
});

describe('who sees what', () => {
  it('tells a diver their own role only, and a Mimic the other Mimics', () => {
    const d = playing(9, { mimics: 2 });
    const diver = divers(d)[0]!;
    const v = view(d, diver.id, PLAY);
    expect(v.players.filter((p) => p.role !== null).map((p) => p.key)).toEqual([diver.key]);
    expect(v.you!.killIn).toBeNull();
    expect(v.you!.mates).toEqual([]);
    const [m1, m2] = mimics(d);
    const mv = view(d, m1!.id, PLAY);
    expect(mv.you!.mates).toEqual([m2!.key]);
    expect(mv.players.find((p) => p.key === m2!.key)!.role).toBe('mimic');
    expect(mv.players.find((p) => p.key === diver.key)!.role).toBeNull();
    // Someone watching sees nobody's role, and no ids ever reach the page.
    const w = view(d, null, PLAY);
    expect(w.players.every((p) => p.role === null)).toBe(true);
    expect(JSON.stringify(w)).not.toContain('u-');
  });

  it('shows where people are only within your lamp, and ghosts only to ghosts', () => {
    const d = playing(5);
    const [a, b, c] = divers(d);
    const spot = spotById('scope')!;
    put(a!, spot);
    put(b!, { x: spot.x + 1, y: spot.y });
    put(c!, far(spot));
    const keys = () => positions(d, a!.id, PLAY).map((p) => p[0]);
    expect(keys()).toContain(b!.key);
    expect(keys()).not.toContain(c!.key);
    // Watchers see everyone.
    expect(positions(d, null, PLAY)).toHaveLength(5);

    // b is taken: the living stop seeing them; ghosts see each other.
    const m = mimics(d)[0]!;
    put(m, b!);
    m.killAt = 0;
    ok(d, seatOf(m), { t: 'kill', key: b!.key }, PLAY);
    expect(keys()).not.toContain(b!.key);
    const ghostSees = positions(d, b!.id, PLAY);
    expect(ghostSees.find((p) => p[0] === b!.key)![3] & GHOST).toBe(GHOST);
    // A diver doesn't know b is gone until the helmet is found.
    expect(view(d, a!.id, PLAY).players.find((p) => p.key === b!.key)!.alive).toBe(true);
    expect(view(d, m.id, PLAY).players.find((p) => p.key === b!.key)!.alive).toBe(false);
    // A ghost knows who's gone, but not who the Mimics are, until the end.
    const ghostView = view(d, b!.id, PLAY);
    expect(ghostView.players.find((p) => p.key === b!.key)!.alive).toBe(false);
    expect(ghostView.players.filter((p) => p.role !== null).map((p) => p.key)).toEqual([b!.key]);
    expect(ghostView.players.find((p) => p.key === m.key)!.role).toBeNull();
    expect(ghostView.you!.mates).toEqual([]);
    d.phase = 'over';
    expect(view(d, b!.id, PLAY).players.every((p) => p.role !== null)).toBe(true);
  });

  it('shows a TV only what the whole room may know', () => {
    const d = playing(5);
    const [a, b] = divers(d);
    const m = mimics(d)[0]!;
    put(m, b!);
    m.killAt = 0;
    ok(d, seatOf(m), { t: 'kill', key: b!.key }, PLAY);
    // Someone watching on a phone gets the helmet (their page doesn't show it); a TV doesn't.
    expect(view(d, null, PLAY).bodies).toHaveLength(1);
    const tv = tvView(d, PLAY);
    expect(tv.bodies).toEqual([]);
    expect(tv.you).toBeNull();
    expect(tv.host).toBe(false);
    expect(tv.players.every((p) => p.role === null)).toBe(true);
    // Nobody knows b is gone until the helmet is found.
    expect(tv.players.find((p) => p.key === b!.key)!.alive).toBe(true);
    expect(JSON.stringify(tv)).not.toContain('u-');
    // Once found, the room knows; at the end, it knows everything.
    put(a!, b!);
    ok(d, seatOf(a!), { t: 'report', key: b!.key }, PLAY);
    expect(tvView(d, PLAY).players.find((p) => p.key === b!.key)!.alive).toBe(false);
    expect(tvView(d, PLAY).players.every((p) => p.role === null)).toBe(true);
  });
});

describe('walking', () => {
  it('takes steps a diver could make, and sends them back otherwise', () => {
    const d = playing(4);
    const p = d.players[0]!;
    const start = { x: p.x, y: p.y, warp: p.warp };
    // In the reveal nobody moves; in play, a short step after a moment is fine.
    expect(send(d, ann, { t: 'm', x: p.x + 0.3, y: p.y }, PLAY + 200)).toEqual({ all: false, me: false });
    expect(p.x).toBeCloseTo(start.x + 0.3);
    // Too far at once.
    expect(send(d, ann, { t: 'm', x: p.x + 5, y: p.y }, PLAY + 300)).toEqual({ all: false, me: true });
    expect(p.warp).toBe(start.warp + 1);
    expect(p.x).toBeCloseTo(start.x + 0.3);
    // Into a wall (the sea outside the station).
    send(d, ann, { t: 'm', x: 0.2, y: 0.2 }, PLAY + 5000);
    expect(p.warp).toBe(start.warp + 2);
  });
});

describe('ambushes, helmets and meetings', () => {
  it('lets a Mimic ambush a diver in reach, once the wait is over', () => {
    const d = playing(5);
    const m = mimics(d)[0]!;
    const [a, b] = divers(d);
    put(m, spotById('scope')!);
    put(a!, m);
    put(b!, far(m));
    expect(err(send(d, seatOf(a!), { t: 'kill', key: b!.key }, PLAY))).toMatch(/Only Mimics/);
    expect(err(send(d, seatOf(m), { t: 'kill', key: a!.key }, PLAY))).toMatch(/wait/);
    const later = m.killAt;
    expect(err(send(d, seatOf(m), { t: 'kill', key: b!.key }, later))).toMatch(/closer/);
    ok(d, seatOf(m), { t: 'kill', key: a!.key }, later);
    expect(a!.alive).toBe(false);
    expect(d.bodies.map((x) => x.key)).toEqual([a!.key]);
    expect(err(send(d, seatOf(m), { t: 'kill', key: b!.key }, later + 1000))).toMatch(/wait/);
    // The Mimic stays put: no jump onto the helmet.
    expect([m.x, m.y]).toEqual([spotById('scope')!.x, spotById('scope')!.y]);
  });

  it('counts an ambush on a diver who stepped out of reach a moment ago, but not later', () => {
    // A spot with open floor to its right, so the diver can walk away.
    const from = [...STATIONS, ...spawnPoints(12)].find((s) => [0.3, 1, 2, 2.6].every((dx) => !hits(s.x + dx, s.y)) && reaches(s, { x: s.x + 2.6, y: s.y }, 3))!;
    const tryAt = (wait: number) => {
      const d = playing(5);
      const m = mimics(d)[0]!;
      const a = divers(d)[0]!;
      put(m, from);
      put(a, { x: from.x + 0.3, y: from.y });
      m.killAt = 0;
      const t1 = PLAY + 2000;
      // The diver steps away, out of reach.
      send(d, seatOf(a), { t: 'm', x: from.x + 2.6, y: from.y }, t1);
      expect(a.x).toBeCloseTo(from.x + 2.6);
      return { d, out: send(d, seatOf(m), { t: 'kill', key: a.key }, t1 + wait), a };
    };
    const soon = tryAt(AMBUSH_LAG_MS - 100);
    expect(err(soon.out)).toBeNull();
    expect(soon.a.alive).toBe(false);
    // The helmet is left where the diver really is.
    expect(soon.d.bodies[0]).toMatchObject({ x: soon.a.x, y: soon.a.y });
    expect(err(tryAt(AMBUSH_LAG_MS + 200).out)).toMatch(/closer/);
  });

  it('calls a meeting when a helmet is reported, and votes someone up', () => {
    const d = playing(6, { talk: 15, vote: 60 });
    const m = mimics(d)[0]!;
    const [a, b, ...rest] = divers(d);
    put(m, spotById('scope')!);
    put(a!, m);
    m.killAt = 0;
    ok(d, seatOf(m), { t: 'kill', key: a!.key }, PLAY);
    put(b!, a!);
    expect(err(send(d, seatOf(a!), { t: 'report', key: a!.key }, PLAY))).toMatch(/Ghosts/);
    ok(d, seatOf(b!), { t: 'report', key: a!.key }, PLAY + 1000);
    expect(d.phase).toBe('meeting');
    expect(d.meeting!.stage).toBe('talk');
    expect(d.bodies).toEqual([]);
    expect(view(d, b!.id, PLAY).players.find((p) => p.key === a!.key)!.alive).toBe(false);
    expect(err(send(d, seatOf(b!), { t: 'vote', target: m.key }, PLAY + 2000))).toMatch(/after the talking/);

    // Ghost chat only reaches ghosts.
    ok(d, seatOf(a!), { t: 'chat', text: 'It was the pink one' }, PLAY + 2000);
    ok(d, seatOf(b!), { t: 'chat', text: 'Where was everyone?' }, PLAY + 2000);
    expect(view(d, b!.id, PLAY + 2000).meeting!.chat.map((c) => c.text)).toEqual(['Where was everyone?']);
    expect(view(d, a!.id, PLAY + 2000).meeting!.chat).toHaveLength(2);

    tick(d, at(PLAY + 1000 + 15_000));
    expect(d.meeting!.stage).toBe('vote');
    const t0 = PLAY + 17_000;
    expect(err(send(d, seatOf(a!), { t: 'vote', target: m.key }, t0))).toMatch(/Ghosts/);
    ok(d, seatOf(m), { t: 'vote', target: b!.key }, t0);
    for (const p of [b!, ...rest]) ok(d, seatOf(p), { t: 'vote', target: m.key }, t0);
    // Everyone alive voted: the result shows, then the game ends.
    expect(d.meeting!.stage).toBe('result');
    expect(d.meeting!.result).toMatchObject({ out: m.key, why: 'votes', mimic: true, mimicsLeft: 0 });
    expect(d.phase).toBe('meeting');
    tick(d, at(t0 + RESULT_MS));
    expect(d.phase).toBe('over');
    expect(d.winner).toEqual({ side: 'diver', why: 'caught' });
    expect(d.unreported).toHaveLength(6);
    expect(d.unreported.find((r) => r.userId === m.id)).toMatchObject({ role: 'mimic', won: false, survived: false });
  });

  it('sends nobody up on a tie or when skipping wins', () => {
    const d = playing(5, { talk: 0 });
    const p = d.players.find((x) => x.role === 'diver')!;
    put(p, BELL);
    ok(d, seatOf(p), { t: 'bell' }, PLAY + 20_000);
    expect(d.meeting!.stage).toBe('vote');
    expect(err(send(d, seatOf(p), { t: 'bell' }, PLAY + 20_000))).toBeNull(); // not in play: nothing happens
    const [x, y, z, w, v] = d.players;
    const t = PLAY + 21_000;
    ok(d, seatOf(x!), { t: 'vote', target: y!.key }, t);
    ok(d, seatOf(y!), { t: 'vote', target: x!.key }, t);
    ok(d, seatOf(z!), { t: 'vote', target: 'skip' }, t);
    ok(d, seatOf(w!), { t: 'vote', target: 'skip' }, t);
    ok(d, seatOf(v!), { t: 'vote', target: 'skip' }, t);
    expect(d.meeting!.result).toMatchObject({ out: null, why: 'skip' });
    tick(d, at(t + RESULT_MS));
    expect(d.phase).toBe('play');

    // Two people level at the top: a tie.
    for (const q of d.players) q.bells = 1;
    put(x!, BELL);
    const t2 = t + RESULT_MS + 20_000;
    ok(d, seatOf(x!), { t: 'bell' }, t2);
    ok(d, seatOf(x!), { t: 'vote', target: y!.key }, t2);
    ok(d, seatOf(y!), { t: 'vote', target: x!.key }, t2);
    ok(d, seatOf(z!), { t: 'vote', target: x!.key }, t2);
    ok(d, seatOf(w!), { t: 'vote', target: y!.key }, t2);
    ok(d, seatOf(v!), { t: 'vote', target: 'skip' }, t2);
    expect(d.meeting!.result).toMatchObject({ out: null, why: 'tie' });
    tick(d, at(t2 + RESULT_MS));
    for (const q of d.players) q.bells = 0;
    // One bell each.
    put(p, BELL);
    expect(err(send(d, seatOf(p), { t: 'bell' }, t2 + RESULT_MS + 60_000))).toMatch(/as often/);
  });

  it('lets the Mimics win by outnumbering the divers', () => {
    const d = playing(4);
    const m = mimics(d)[0]!;
    const [a, b] = divers(d);
    put(m, spotById('scope')!);
    for (const [i, victim] of [a!, b!].entries()) {
      put(victim, m);
      m.killAt = 0;
      ok(d, seatOf(m), { t: 'kill', key: victim.key }, PLAY + i);
    }
    expect(d.winner).toEqual({ side: 'mimic', why: 'outnumber' });
    expect(d.unreported.filter((r) => r.won).map((r) => r.userId)).toEqual([m.id]);
  });
});

describe('jobs, sabotage and pipes', () => {
  it('counts a diver’s finished jobs, but not a Mimic’s pretend ones', () => {
    const d = playing(4, { tasks: 3 });
    const m = mimics(d)[0]!;
    const mJob = m.tasks[0]!.id;
    put(m, spotById(mJob)!);
    ok(d, seatOf(m), { t: 'open', id: mJob }, PLAY);
    expect(ok(d, seatOf(m), { t: 'done', id: mJob }, PLAY + MIN_TASK_MS)).toEqual({ all: false, me: true });
    expect(view(d, ann.id, PLAY).taskBar).toEqual({ done: 0, total: 9 });

    const p = divers(d)[0]!;
    const job = p.tasks[0]!.id;
    const other = STATIONS.find((s) => !p.tasks.some((t) => t.id === s.id))!;
    put(p, spotById(job)!);
    expect(err(send(d, seatOf(p), { t: 'open', id: other.id }, PLAY))).toMatch(/not one of your jobs/);
    expect(err(send(d, seatOf(p), { t: 'done', id: job }, PLAY))).toMatch(/Start that job/);
    ok(d, seatOf(p), { t: 'open', id: job }, PLAY);
    expect(err(send(d, seatOf(p), { t: 'done', id: job }, PLAY + 100))).toMatch(/too quick/);
    ok(d, seatOf(p), { t: 'done', id: job }, PLAY + MIN_TASK_MS);
    expect(view(d, ann.id, PLAY).taskBar.done).toBe(1);

    // Every diver's jobs done: the divers win.
    for (const q of divers(d)) for (const t of q.tasks) t.done = true;
    const last = p.tasks[1]!;
    last.done = false;
    put(p, spotById(last.id)!);
    ok(d, seatOf(p), { t: 'open', id: last.id }, PLAY);
    ok(d, seatOf(p), { t: 'done', id: last.id }, PLAY + MIN_TASK_MS);
    expect(d.winner).toEqual({ side: 'diver', why: 'tasks' });
  });

  it('cuts the lights until the fuse is fixed', () => {
    const d = playing(5);
    const m = mimics(d)[0]!;
    const p = divers(d)[0]!;
    expect(err(send(d, seatOf(p), { t: 'sabotage', kind: 'lights' }, PLAY))).toMatch(/Only Mimics/);
    expect(err(send(d, seatOf(m), { t: 'sabotage', kind: 'lights' }, PLAY))).toMatch(/Not yet/);
    ok(d, seatOf(m), { t: 'sabotage', kind: 'lights' }, PLAY + 15_000);
    expect(view(d, p.id, PLAY + 15_000).sabotage).toMatchObject({ kind: 'lights', timeLeft: null });
    put(p, spotById('fuse')!);
    ok(d, seatOf(p), { t: 'open', id: 'fuse' }, PLAY + 16_000);
    ok(d, seatOf(p), { t: 'done', id: 'fuse' }, PLAY + 16_000 + MIN_TASK_MS);
    expect(d.sabotage).toBeNull();
  });

  it('lets a cracked hull sink the station unless both valves are shut', () => {
    const d = playing(5);
    const m = mimics(d)[0]!;
    const [a, b] = divers(d);
    const t = PLAY + 15_000;
    ok(d, seatOf(m), { t: 'sabotage', kind: 'breach' }, t);
    put(a!, BELL);
    expect(err(send(d, seatOf(a!), { t: 'bell' }, t + 1000))).toMatch(/cracking/);
    put(a!, spotById('valve-west')!);
    ok(d, seatOf(a!), { t: 'open', id: 'valve-west' }, t + 1000);
    ok(d, seatOf(a!), { t: 'done', id: 'valve-west' }, t + 1000 + MIN_TASK_MS);
    expect(d.sabotage!.fixed).toEqual(['valve-west']);
    tick(d, at(t + BREACH_MS - 1));
    expect(d.phase).toBe('play');

    // Shutting the second saves it; another game left alone sinks.
    put(b!, spotById('valve-east')!);
    ok(d, seatOf(b!), { t: 'open', id: 'valve-east' }, t + 2000);
    ok(d, seatOf(b!), { t: 'done', id: 'valve-east' }, t + 2000 + MIN_TASK_MS);
    expect(d.sabotage).toBeNull();

    const e = playing(5);
    ok(e, seatOf(mimics(e)[0]!), { t: 'sabotage', kind: 'breach' }, t);
    tick(e, at(t + BREACH_MS));
    expect(e.winner).toEqual({ side: 'mimic', why: 'breach' });
  });

  it('lets only Mimics travel the pipes, along their links, unseen', () => {
    const d = playing(5);
    const m = mimics(d)[0]!;
    const p = divers(d)[0]!;
    const [a, b] = [PIPES[0]!, PIPES[3]!];
    put(m, a);
    put(p, a);
    expect(err(send(d, seatOf(p), { t: 'pipe', to: a.id }, PLAY))).toMatch(/Only Mimics/);
    ok(d, seatOf(m), { t: 'pipe', to: a.id }, PLAY);
    expect(positions(d, p.id, PLAY).map((x) => x[0])).not.toContain(m.key);
    expect(err(send(d, seatOf(m), { t: 'pipe', to: b.id }, PLAY))).toMatch(/doesn’t go there/);
    ok(d, seatOf(m), { t: 'pipe', to: a.links[0]! }, PLAY);
    expect(m.pipe).toBe(a.links[0]);
    ok(d, seatOf(m), { t: 'pipe', to: null }, PLAY);
    expect(m.pipe).toBeNull();
  });
});

describe('messages', () => {
  it('reads only messages that make sense', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'm', x: 3.5, y: 4 }))).toEqual({ t: 'm', x: 3.5, y: 4 });
    expect(parseClientMessage(JSON.stringify({ t: 'chat', text: '  hi   there ' }))).toEqual({ t: 'chat', text: 'hi there' });
    expect(parseClientMessage(JSON.stringify({ t: 'pipe', to: null }))).toEqual({ t: 'pipe', to: null });
    for (const bad of ['{', '"x"', '{"t":"m","x":"1","y":2}', '{"t":"chat","text":""}', '{"t":"sabotage","kind":"fire"}', '{"t":"suit","suit":99}', '{"t":"nope"}']) {
      expect(parseClientMessage(bad), bad).toBeNull();
    }
    expect(parseClientMessage(JSON.stringify({ t: 'chat', text: 'x'.repeat(121) }))).toBeNull();
    expect(parseSettings({ ...DEFAULT_SETTINGS, mimics: 4 })).toBeNull();
    expect(parseSettings(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });
});

// ---------- Practice ----------

describe('practice', () => {
  it('deals you the role you asked for', () => {
    for (const role of ['diver', 'mimic'] as const) {
      const d = newPractice(role, at(T));
      expect(d.players.find((p) => p.id === PRACTICE_YOU)!.role).toBe(role);
    }
  });

  it('plays whole games to the end with the computer divers', () => {
    for (let g = 0; g < 4; g++) {
      seed = 100 + g;
      let now = T;
      const d = newPractice(g % 2 ? 'mimic' : 'diver', at(now));
      const bots = new PracticeBots(rand);
      for (let i = 0; i < 20 * 60 * 10 && d.phase !== 'over'; i++) {
        now += 100;
        bots.step(d, now, 0.1);
        tick(d, at(now));
      }
      expect(d.phase, `game ${g}`).toBe('over');
      expect(d.winner).not.toBeNull();
    }
  });
});

// ---------- The Durable Object's work ----------

function fakeSocket(user: Seat | null) {
  const got: ServerMessage[] = [];
  const s: Socket = { user, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = (): GameView | undefined => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game;
  return { s, got, last };
}

function hostWith(db: D1Database) {
  let data: GameData | null = null;
  const sockets: Socket[] = [];
  const alarm = { at: null as number | null };
  const now = { t: T };
  const clock = { fn: null as null | (() => void) };
  const host = new UndertowHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db,
    alarmAt: (when) => (alarm.at = when),
    now: () => now.t,
    rand,
    every: (_ms, fn) => {
      clock.fn = fn;
      return () => (clock.fn = null);
    },
  });
  return { host, sockets, alarm, now, clock, data: () => data };
}

describe('the game’s Durable Object', () => {
  it('runs a game over sockets, sends each page only what it may see, and records it', async () => {
    const { db, raw } = testDb();
    const h = hostWith(db);
    expect(await h.host.create({ code: 'BCDF', host: ann })).toBe(true);
    expect(await h.host.create({ code: 'BCDF', host: ann })).toBe(false);
    expect(raw.prepare('select code, phase, players from undertow_games').all()).toEqual([{ code: 'BCDF', phase: 'lobby', players: 1 }]);

    const socks = SEATS.slice(0, 4).map((p) => fakeSocket(p));
    const watcher = fakeSocket(null);
    for (const x of [...socks, watcher]) {
      h.sockets.push(x.s);
      h.host.welcome(x.s);
    }
    for (const x of socks.slice(1)) await h.host.message(x.s, JSON.stringify({ t: 'join' }));
    expect(watcher.last()?.players).toHaveLength(4);
    expect(watcher.last()?.watching).toBe(1);
    expect(raw.prepare('select players from undertow_games').get()).toEqual({ players: 4 });

    await h.host.message(socks[1]!.s, JSON.stringify({ t: 'start' }));
    expect(socks[1]!.got.at(-2)).toEqual({ t: 'error', message: 'Only the host can start the game.' });
    expect(h.clock.fn).toBeNull();
    await h.host.message(socks[0]!.s, JSON.stringify({ t: 'start' }));
    expect(watcher.last()?.phase).toBe('reveal');
    expect(h.clock.fn).not.toBeNull();
    for (const x of socks) expect(x.last()!.players.filter((p) => p.role !== null)).toHaveLength(1);

    h.now.t += REVEAL_MS;
    await h.host.tick();
    expect(watcher.last()?.phase).toBe('play');
    // Each page gets where people are; a still game sends nothing new.
    const posCount = () => watcher.got.filter((m) => m.t === 'pos').length;
    const before = posCount();
    expect(before).toBeGreaterThan(0);
    await h.host.tick();
    expect(posCount()).toBe(before);

    // Everyone but the Mimic leaves: the Mimic wins, and it's recorded.
    const mimic = socks.find((x) => x.last()!.you!.role === 'mimic')!;
    const others = socks.filter((x) => x !== mimic);
    await h.host.message(others[0]!.s, JSON.stringify({ t: 'leave' }));
    await h.host.message(others[1]!.s, JSON.stringify({ t: 'leave' }));
    expect(watcher.last()?.phase).toBe('over');
    expect(watcher.last()?.winner).toEqual({ side: 'mimic', why: 'outnumber' });
    expect(watcher.last()?.players.every((p) => p.role !== null)).toBe(true);
    expect(raw.prepare('select count(*) as n, sum(won) as won from undertow_records').get()).toEqual({ n: 4, won: 1 });
    expect(raw.prepare('select phase from undertow_games').get()).toEqual({ phase: 'over' });
    expect(h.data()!.unreported).toEqual([]);
    await h.host.tick();
    expect(h.clock.fn).toBeNull();
  });

  it('never sends a TV where anyone is, or a helmet nobody has found', async () => {
    const { db } = testDb();
    const h = hostWith(db);
    await h.host.create({ code: 'BCDF', host: ann });
    const socks = SEATS.slice(0, 5).map((p) => fakeSocket(p));
    const watcher = fakeSocket(null);
    const tv = fakeSocket(null);
    tv.s.tv = true;
    for (const x of [...socks, watcher, tv]) {
      h.sockets.push(x.s);
      h.host.welcome(x.s);
    }
    for (const x of socks.slice(1)) await h.host.message(x.s, JSON.stringify({ t: 'join' }));
    expect(tv.last()?.watching).toBe(2);
    await h.host.message(socks[0]!.s, JSON.stringify({ t: 'start' }));
    h.now.t += REVEAL_MS;
    await h.host.tick();
    expect(tv.last()?.phase).toBe('play');

    // The Mimic ambushes someone standing beside them. The host keeps the game in memory,
    // so the test moves them there and readies the Mimic in the host's own copy.
    const live = (h.host as unknown as { d: GameData }).d;
    const mimic = live.players.find((p) => p.role === 'mimic')!;
    const prey = live.players.find((p) => p.role === 'diver')!;
    put(prey, mimic);
    mimic.killAt = 0;
    const mimicSock = socks.find((x) => x.s.user!.id === mimic.id)!;
    await h.host.message(mimicSock.s, JSON.stringify({ t: 'kill', key: prey.key }));
    expect(mimicSock.got.at(-1)).toMatchObject({ t: 'state' });
    h.now.t += 100;
    await h.host.tick();

    expect(watcher.got.some((m) => m.t === 'pos')).toBe(true);
    expect(watcher.last()?.bodies).toHaveLength(1);
    expect(tv.got.some((m) => m.t === 'pos')).toBe(false);
    expect(tv.got.filter((m) => m.t === 'state').every((m) => (m as { game: GameView }).game.bodies.length === 0)).toBe(true);
    expect(tv.last()?.players.find((p) => p.key === prey.key)?.alive).toBe(true);
    // A TV can't do anything.
    await h.host.message(tv.s, JSON.stringify({ t: 'join' }));
    expect(tv.got.at(-2)).toMatchObject({ t: 'error' });
  });

  it('connects a TV as nobody, whatever else the request says', () => {
    const headers = (h: Record<string, string>) => new Request('https://venue/socket', { headers: h });
    const person = JSON.stringify(ann);
    const tv = acceptUndertow(headers({ [TV_HEADER]: '1', [PLAYER_HEADER]: person })).attachment;
    expect(tv).toEqual({ user: null, tv: true });
    expect(undertowSocket(tv, () => {})).toMatchObject({ user: null, tv: true });
    const player = acceptUndertow(headers({ [PLAYER_HEADER]: person })).attachment;
    expect(player).toEqual({ user: ann, tv: false });
    expect(undertowSocket(player, () => {})).toMatchObject({ user: ann });
    expect(undertowSocket(player, () => {}).tv).toBeUndefined();
  });

  it('keeps the records and tries again when the database fails', async () => {
    const { db } = testDb();
    const h = hostWith(db);
    await h.host.create({ code: 'BCDF', host: ann });
    const batch = vi.spyOn(db, 'batch').mockRejectedValue(new Error('D1 down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const x = fakeSocket(SEATS[1]!);
    h.sockets.push(x.s);
    await h.host.message(x.s, JSON.stringify({ t: 'join' }));
    expect(h.data()!.retryAt).toBe(T + RETRY_MS);
    expect(h.alarm.at).toBe(T + RETRY_MS);
    batch.mockRestore();
    h.now.t += RETRY_MS;
    await h.host.alarm();
    expect(h.data()!.retryAt).toBeNull();
    expect(h.alarm.at).toBeNull();
  });

  it('says a game is gone, and refuses messages that make no sense', async () => {
    const h = hostWith(testDb().db);
    const x = fakeSocket(null);
    h.host.welcome(x.s);
    expect(x.got).toEqual([{ t: 'gone' }]);
    await h.host.create({ code: 'BCDF', host: ann });
    await h.host.message(x.s, 'nonsense');
    expect(x.got.at(-1)).toEqual({ t: 'error', message: 'That message didn’t make sense.' });
  });

  it('reads the person the Worker passes along', () => {
    expect(readSeat(JSON.stringify(ann))).toEqual(ann);
    expect(readSeat('{')).toBeNull();
    expect(readSeat(null)).toBeNull();
  });
});

// ---------- The API ----------

const user = (name: string): WebeckeUser => ({ id: `u-${name.toLowerCase()}`, email: `${name.toLowerCase()}@example.com`, name: `${name} Example`, picture: null, groups: [], role: 'member' });

function apiEnv() {
  const { db, raw } = testDb();
  const hosts = new Map<string, ReturnType<typeof hostWith>>();
  const sockets: { code: string; header: string | null; tv?: string }[] = [];
  const env = {
    DB: db,
    VENUES: {
      idFromName: (name: string) => name,
      get: (code: string) => {
        if (!hosts.has(code)) hosts.set(code, hostWith(db));
        const h = hosts.get(code)!;
        return {
          create: (kind: string, input: { code: string; host: Seat }) => (expect(kind).toBe('undertow'), h.host.create(input)),
          fetch: async (_url: string, init: { headers: Headers }) => {
            expect(init.headers.get(KIND_HEADER)).toBe('undertow');
            const tv = init.headers.get(TV_HEADER);
            sockets.push({ code, header: init.headers.get(PLAYER_HEADER), ...(tv ? { tv } : {}) });
            return new Response('socket');
          },
        };
      },
    },
  } as unknown as Env;
  return { env, raw, sockets };
}

const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleUndertow(new Request(`https://games.example.com${path}`, init), env, u);

describe('Undertow’s API', () => {
  it('starts a game for someone signed in and finds it by code', async () => {
    const { env } = apiEnv();
    expect((await call(env, '/api/undertow/games', null, { method: 'POST' })).status).toBe(401);
    const res = await call(env, '/api/undertow/games', user('Ann'), { method: 'POST' });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(isCode(code)).toBe(true);
    expect(await (await call(env, `/api/undertow/games/${code}`, null)).json()).toEqual({ code, phase: 'lobby', players: 1 });
    expect((await call(env, '/api/undertow/games/ZZZZ', null)).status).toBe(404);
  });

  it('opens WebSockets only to real games, passing along only who’s signed in', async () => {
    const { env, sockets } = apiEnv();
    const { code } = (await (await call(env, '/api/undertow/games', user('Ann'), { method: 'POST' })).json()) as { code: string };
    const upgrade = { headers: { upgrade: 'websocket', [PLAYER_HEADER]: '{"id":"u-evil","name":"Evil"}' } };
    expect((await call(env, '/api/undertow/games/ZZZZ/socket', null, upgrade)).status).toBe(404);
    expect((await call(env, `/api/undertow/games/${code}/socket`, null)).status).toBe(426);
    await call(env, `/api/undertow/games/${code}/socket`, null, upgrade);
    await call(env, `/api/undertow/games/${code}/socket`, user('Ben'), upgrade);
    expect(sockets).toEqual([
      { code, header: null },
      { code, header: JSON.stringify({ id: 'u-ben', name: 'Ben', picture: null }) },
    ]);
  });

  it('connects TV mode as nobody, even for someone signed in', async () => {
    const { env, sockets } = apiEnv();
    const { code } = (await (await call(env, '/api/undertow/games', user('Ann'), { method: 'POST' })).json()) as { code: string };
    // The page can't name itself a TV: only ?tv=1 does, and the Worker sets the header.
    const upgrade = { headers: { upgrade: 'websocket', [TV_HEADER]: '1' } };
    await call(env, `/api/undertow/games/${code}/socket`, user('Ben'), upgrade);
    await call(env, `/api/undertow/games/${code}/socket?tv=1`, user('Ben'), upgrade);
    expect(sockets).toEqual([
      { code, header: JSON.stringify({ id: 'u-ben', name: 'Ben', picture: null }) },
      { code, header: null, tv: '1' },
    ]);
  });

  it('limits how many games one person hosts', async () => {
    // The limit counts games from the last 2 days by the real clock, and the test's games
    // are written at T: run it at T, or it fails once T is 2 days in the past.
    vi.useFakeTimers({ toFake: ['Date'], now: T });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { env } = apiEnv();
    for (let i = 0; i < 5; i++) expect((await call(env, '/api/undertow/games', user('Ann'), { method: 'POST' })).status).toBe(201);
    expect((await call(env, '/api/undertow/games', user('Ann'), { method: 'POST' })).status).toBe(429);
    expect((await call(env, '/api/undertow/games', user('Ben'), { method: 'POST' })).status).toBe(201);
  });

  it('adds up your record by role', async () => {
    const { env, raw } = apiEnv();
    const add = raw.prepare('insert into undertow_records (game, user_id, role, won, survived, finished_at) values (?, ?, ?, ?, ?, ?)');
    add.run('A:1:1', 'u-ann', 'mimic', 1, 1, 'x');
    add.run('A:1:2', 'u-ann', 'diver', 0, 0, 'x');
    add.run('A:1:3', 'u-ann', 'diver', 1, 1, 'x');
    add.run('A:1:3', 'u-ben', 'diver', 1, 0, 'x');
    expect((await call(env, '/api/undertow/records', null)).status).toBe(401);
    const r = (await (await call(env, '/api/undertow/records', user('Ann'))).json()) as UndertowRecord;
    expect(r).toEqual({ played: 3, won: 2, survived: 2, asDiver: { played: 2, won: 1 }, asMimic: { played: 1, won: 1 } });
  });
});
