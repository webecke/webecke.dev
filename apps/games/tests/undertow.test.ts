// Undertow: the station (shared/undertow/map.ts), the rules and what each person may see
// (shared/undertow/game.ts), the computer divers (practice.ts) and the API (your record).
// Undertow in a party room is tests/party-undertow.test.ts.
import { describe, expect, it } from 'vitest';
import type { WebeckeUser } from '@webecke/sdk';
import { handleUndertow } from '../worker/undertow/api';
import type { Env } from '../worker/env';
import { FLOOR, SEA, roomParts, type Rect } from '../shared/undertow/map';
import { MAPS, MAP_IDS, mapOf } from '../shared/undertow/maps';
import {
  DEFAULT_SETTINGS,
  GHOST,
  maxMimics,
  parseClientMessage,
  parseSettings,
  type ClientMessage,
  type Settings,
  type UndertowRecord,
} from '../shared/undertow/online';
import { AMBUSH_LAG_MS, BREACH_MS, MIN_TASK_MS, REVEAL_MS, RESULT_MS, apply, createGame, positions, tick, tvView, view, type Ctx, type Player, type GameData, type Seat } from '../shared/undertow/game';
import { PRACTICE_YOU, PracticeBots, newPractice } from '../shared/undertow/practice';
import { testDb } from './d1';

// Most of these play on the Station, the map you get unless the host picks another.
const map = MAPS.station;
const { bell: BELL, furniture: FURNITURE, pipes: PIPES, stations: STATIONS, gather: POOL } = map;
const spotById = (id: string) => map.spot(id);
const hits = (x: number, y: number) => map.hits(x, y);
const blocksSight = (x: number, y: number) => map.blocksSight(x, y);
const spawnPoints = (n: number) => map.spawnPoints(n);
const lightPolygon = (x: number, y: number, r: number) => map.lightPolygon(x, y, r);
const reaches = (a: { x: number; y: number }, b: { x: number; y: number }, r: number) => map.reaches(a, b, r);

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

describe.each(MAP_IDS)('the map %s', (id) => {
  const m = MAPS[id];
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  it('has every job, fix, pipe and starting place on open floor, in its room, and a way to each', () => {
    const spots = [...m.stations, ...m.fixes, ...m.pipes];
    const from = m.spawnPoints(1)[0]!;
    for (const s of spots) {
      expect(m.hits(s.x, s.y), JSON.stringify(s)).toBe(false);
      expect(m.roomAt(s.x, s.y)?.id, JSON.stringify(s)).toBe(s.room);
      expect(m.findPath(from, s).length, JSON.stringify(s)).toBeGreaterThan(0);
    }
    expect(m.findPath(from, m.bell).length).toBeGreaterThan(0);
    for (let n = 4; n <= 12; n++)
      for (const [i, s] of m.spawnPoints(n).entries()) {
        expect(m.hits(s.x, s.y), `${n}: ${JSON.stringify(s)}`).toBe(false);
        // Nobody starts on top of anybody.
        for (const o of m.spawnPoints(n).slice(i + 1)) expect(dist(s, o), `${n}`).toBeGreaterThan(0.6);
      }
    for (const r of m.rooms) expect(m.findPath(from, { x: r.x + 0.5, y: r.y + 0.5 }).length, r.name).toBeGreaterThan(0);
  });

  it('can be walked everywhere, by a diver and not just by tile', () => {
    // Every floor tile is reachable, so no pocket is cut off by furniture.
    const from = m.spawnPoints(1)[0]!;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.tile(x, y) === FLOOR) expect(m.findPath(from, { x: x + 0.5, y: y + 0.5 }).length, `${x},${y}`).toBeGreaterThan(0);
    // The sea is all round it.
    for (let x = 0; x < m.w; x++) expect([m.tile(x, 0), m.tile(x, m.h - 1)]).toEqual([SEA, SEA]);
    for (let y = 0; y < m.h; y++) expect([m.tile(0, y), m.tile(m.w - 1, y)]).toEqual([SEA, SEA]);
  });

  it('has jobs enough for the longest game, each with an id of its own a page can send, and none on top of another', () => {
    const spots = [...m.stations, ...m.fixes];
    expect(m.stations.length).toBeGreaterThanOrEqual(7);
    expect(new Set([...spots, ...m.pipes].map((s) => s.id)).size).toBe(spots.length + m.pipes.length);
    for (const s of spots) expect(parseClientMessage(JSON.stringify({ t: 'open', id: s.id })), s.id).toEqual({ t: 'open', id: s.id });
    for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) expect(dist(a, b), `${a.id} ${b.id}`).toBeGreaterThan(1.6);
    expect(m.fixes.map((f) => f.id).sort()).toEqual(['fuse', 'valve-east', 'valve-west']);
    expect(m.spot('valve-west')!.x).toBeLessThan(m.spot('valve-east')!.x);
  });

  it('keeps its rooms, corridors and furniture out of each other’s way', () => {
    const over = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const [i, r] of m.rooms.entries()) {
      for (const o of [...m.rooms.slice(i + 1).flatMap(roomParts), ...m.halls]) for (const p of roomParts(r)) expect(over(p, o), `${r.id} ${JSON.stringify(o)}`).toBe(false);
    }
    for (const [i, f] of m.furniture.entries()) {
      for (const o of m.furniture.slice(i + 1)) expect(over(f, o), JSON.stringify([f, o])).toBe(false);
      for (let x = f.x; x < f.x + f.w; x++) for (let y = f.y; y < f.y + f.h; y++) expect(m.roomAt(x, y), JSON.stringify(f)).not.toBeNull();
    }
  });

  it('links its pipes both ways', () => {
    for (const p of m.pipes) {
      expect(p.links.length).toBeGreaterThan(0);
      for (const l of p.links) expect(m.pipe(l)!.links).toContain(p.id);
    }
  });

  it('leaves time to shut both valves from where everyone gathers', () => {
    for (const v of ['valve-west', 'valve-east']) expect(m.findPath(m.spawnPoints(1)[0]!, m.spot(v)!).length / 4.2, v).toBeLessThan(BREACH_MS / 2000);
  });

  it('plays: jobs, walls and the edges are this map’s, and practice games end', () => {
    const d = playing(6, { map: id });
    expect(d.map).toBe(id);
    expect(view(d, null, PLAY).map).toBe(id);
    expect(tvView(d, PLAY).map).toBe(id);
    for (const p of d.players) for (const t of p.tasks) expect(m.stations.some((s) => s.id === t.id)).toBe(true);
    const p = divers(d)[0]!;
    const job = p.tasks[0]!.id;
    put(p, m.spot(job)!);
    ok(d, seatOf(p), { t: 'open', id: job }, PLAY);
    ok(d, seatOf(p), { t: 'done', id: job }, PLAY + MIN_TASK_MS);
    // The far corner room can be walked in, however wide the map.
    const far = m.rooms.flatMap(roomParts).reduce((a, r) => (r.x + r.w > a.x + a.w ? r : a));
    put(p, { x: far.x + far.w - 0.5, y: far.y + 0.5 });
    expect(send(d, seatOf(p), { t: 'm', x: far.x + far.w - 0.4, y: far.y + 0.5 }, PLAY + 3000)).toEqual({ all: false, me: false });
    expect(send(d, seatOf(p), { t: 'm', x: far.x + far.w + 0.4, y: far.y + 0.5 }, PLAY + 6000)).toEqual({ all: false, me: true });

    seed = 42;
    let now = T;
    const g = newPractice('diver', at(now), id);
    expect(g.map).toBe(id);
    const bots = new PracticeBots(rand);
    for (let i = 0; i < 20 * 60 * 10 && g.phase !== 'over'; i++) {
      now += 100;
      bots.step(g, now, 0.1);
      tick(g, at(now));
    }
    expect(g.phase).toBe('over');
  });
});

describe('picking a map', () => {
  it('draws one for each dive when it’s a surprise, and says which', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      seed = 1000 + i * 977;
      const d = playing(4, { map: 'random' });
      expect(MAP_IDS).toContain(view(d, null, PLAY).map);
      seen.add(d.map!);
    }
    expect([...seen].sort()).toEqual([...MAP_IDS].sort());
  });

  it('keeps settings and dives from before there was a choice on the Station', () => {
    const { map: _, ...old } = DEFAULT_SETTINGS;
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, map: 'station' });
    expect(parseSettings({ ...DEFAULT_SETTINGS, map: 'random' })).toMatchObject({ map: 'random' });
    for (const bad of ['atlantis', 'toString', 3, null]) expect(parseSettings({ ...DEFAULT_SETTINGS, map: bad })).toBeNull();
    const d = playing(4);
    delete d.map;
    expect(view(d, null, PLAY).map).toBe('station');
    expect(mapOf(undefined)).toBe(MAPS.station);
  });
});

describe('the station', () => {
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

// ---------- The API ----------

const user = (name: string): WebeckeUser => ({
  id: `u-${name.toLowerCase()}`,
  email: `${name.toLowerCase()}@example.com`,
  name: `${name} Example`,
  picture: null,
  groups: [],
  role: 'member',
});

function apiEnv() {
  const { db, raw } = testDb();
  return { env: { DB: db } as unknown as Env, raw };
}

const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleUndertow(new Request(`https://games.example.com${path}`, init), env, u);

describe('Undertow’s API', () => {
  it('adds up your record by role', async () => {
    const { env, raw } = apiEnv();
    const add = raw.prepare('insert into undertow_records (game, user_id, role, won, survived, finished_at) values (?, ?, ?, ?, ?, ?)');
    add.run('party:BCDFGH:1', 'u-ann', 'mimic', 1, 1, 'x');
    add.run('party:BCDFGH:2', 'u-ann', 'diver', 0, 0, 'x');
    add.run('A:1:3', 'u-ann', 'diver', 1, 1, 'x');
    add.run('A:1:3', 'u-ben', 'diver', 1, 0, 'x');
    expect((await call(env, '/api/undertow/records', null)).status).toBe(401);
    const r = (await (await call(env, '/api/undertow/records', user('Ann'))).json()) as UndertowRecord;
    expect(r).toEqual({ played: 3, won: 2, survived: 2, asDiver: { played: 2, won: 1 }, asMimic: { played: 1, won: 1 } });
  });

  it('no longer hosts games of its own: they play in party rooms', async () => {
    const { env, raw } = apiEnv();
    // An old game's code row still there (worker/venue/codes.ts keeps it until the cleanup).
    raw.exec(`insert into undertow_games (code, host_id, phase, players, version, created_at, updated_at) values ('BCDF', 'u-ann', 'lobby', 1, 1, 'x', 'x')`);
    const upgrade = { headers: { upgrade: 'websocket' } };
    expect((await call(env, '/api/undertow/games', user('Ann'), { method: 'POST' })).status).toBe(404);
    expect((await call(env, '/api/undertow/games/BCDF', null)).status).toBe(404);
    expect((await call(env, '/api/undertow/games/BCDF/socket', user('Ann'), upgrade)).status).toBe(404);
    expect((await call(env, '/api/undertow/records', user('Ann'), { method: 'POST' })).status).toBe(404);
    expect(raw.prepare('select count(*) as n from undertow_games').get()).toEqual({ n: 1 });
  });
});
