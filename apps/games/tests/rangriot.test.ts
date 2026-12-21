// Rang Riot: the arenas, the match (throws and catches, swipes, dashes, portals, pits, crates,
// power-ups, sudden death, rounds and the end), the computer critters, and party mode (the
// messages, the venue and its API).
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { ARENAS, ARENA_IDS, TILE, gridOf, isFloor, isPortal, mirror, portalsOf } from '../shared/rangriot/maps';
import { botInput, fieldTo, newBrain } from '../shared/rangriot/bots';
import {
  COUNTDOWN,
  DOWN_FOR,
  IDLE,
  MAX_CRITTERS,
  R,
  ROUND_END,
  SUDDEN_AFTER,
  SUDDEN_EVERY,
  TAP,
  homeward,
  newRiot,
  step,
  tileAt,
  type Input,
  type RiotEvent,
  type RiotState,
} from '../shared/rangriot/rules';
import { NO_SHOW, isCode, parsePadMessage, parseTvMessage, type ServerMessage } from '../shared/rangriot/online';
import { RiotHost, type RiotData, type Socket } from '../worker/rangriot/host';
import { handleRangRiot } from '../worker/rangriot/api';
import { PAD_HEADER, PERSON_HEADER, ROLE_HEADER, readPerson } from '../worker/rangriot/venue';
import { KIND_HEADER } from '../worker/venue/wire';
import type { Env } from '../worker/env';
import { testDb } from './d1';

const DT = 1 / 120;

/** Runs the match for `secs` with these inputs (a function of time, or fixed). */
function run(s: RiotState, secs: number, inputs: Input[] | ((t: number) => Input[])) {
  const events: RiotEvent[] = [];
  for (let t = 0; t < secs; t += DT) {
    s.events = [];
    step(s, typeof inputs === 'function' ? inputs(t) : inputs, DT);
    events.push(...s.events);
  }
  return events;
}

/**
 * A fight already going in an open box of floor (walls round the edge), with nothing on
 * the floor and power-ups held off. `rows` replaces the box.
 */
function fight(players = 2, rows?: string[]): RiotState {
  const s = newRiot({ players, target: 3, arenas: 'court', seed: 7 });
  const map = rows ?? ['##############', ...Array.from({ length: 8 }, () => '#............#'), '##############'];
  s.grid = { w: map[0]!.length, h: map.length, tiles: map.flatMap((r) => [...r]) };
  s.portals = portalsOf(s.grid);
  s.powerIn = 999;
  run(s, COUNTDOWN + DT, []);
  expect(s.phase).toBe('fight');
  // Park everyone in a corner, out of the way.
  s.critters.forEach((_, i) => place(s, i, 1.5 + i, 8.5));
  return s;
}
/** Puts a critter at the middle of a tile, facing `face`. */
const place = (s: RiotState, i: number, tx: number, ty: number, face = 0) => Object.assign(s.critters[i]!, { x: tx * TILE, y: ty * TILE, face, vx: 0, vy: 0 });
const press = (b: Partial<Input>): Input => ({ ...IDLE, ...b });
/** Holds RANG for `hold` seconds (facing `face` with a light stick), then lets go. */
const throwFor = (hold: number, face = 0) => (t: number) => [t < hold ? press({ x: Math.cos(face) * 0.3, y: Math.sin(face) * 0.3, rang: true }) : IDLE, IDLE];

describe('the arenas', () => {
  it('are mirrored, walled in, with six starts and every portal paired', () => {
    expect(mirror(['#1A.Cc'])).toEqual(['#1A.CcdD.a2#']);
    for (const id of ARENA_IDS) {
      const half = ARENAS[id].half;
      expect(new Set(half.map((r) => r.length)).size, id).toBe(1);
      const g = gridOf(id);
      for (let x = 0; x < g.w; x++) expect(g.tiles[x], id).toBe('#'), expect(g.tiles[(g.h - 1) * g.w + x], id).toBe('#');
      for (let y = 0; y < g.h; y++) expect(g.tiles[y * g.w], id).toBe('#'), expect(g.tiles[y * g.w + g.w - 1], id).toBe('#');
      for (const c of '123456') expect(g.tiles.filter((t) => t === c).length, `${id} ${c}`).toBe(1);
      expect(portalsOf(g).size, id).toBe(g.tiles.filter(isPortal).length);
      expect(g.tiles.filter((t) => t === '*').length, id).toBeGreaterThanOrEqual(4);
    }
  });

  it('let everyone reach everyone, every power-up spot and every portal, without breaking a crate', () => {
    for (const id of ARENA_IDS) {
      const s = newRiot({ players: 2, arenas: id });
      const g = s.grid;
      const field = fieldTo(s, [g.tiles.indexOf('1')], new Set());
      g.tiles.forEach((t, i) => {
        if (/[1-6*A-Fa-f]/.test(t)) expect(field[i], `${id}: ${t} at ${i % g.w},${Math.floor(i / g.w)}`).toBeGreaterThanOrEqual(0);
      });
      // Portal Works' middle islands can only be reached through portals.
      if (id === 'works') {
        const noPortals = { ...s, portals: new Map() };
        expect(fieldTo(noPortals, [g.tiles.indexOf('1')], new Set())[g.tiles.indexOf('c')]).toBe(-1);
      }
    }
  });

  it('start every critter on its own floor, facing the middle', () => {
    const s = newRiot({ players: MAX_CRITTERS, arenas: 'market', seed: 3 });
    const spots = new Set(s.critters.map((c) => `${c.x},${c.y}`));
    expect(spots.size).toBe(MAX_CRITTERS);
    for (const c of s.critters) expect(isFloor(tileAt(s.grid, c.x, c.y))).toBe(true);
  });
});

describe('the match', () => {
  it('counts down, then lets critters run where their sticks point', () => {
    const s = newRiot({ players: 2, arenas: 'court', seed: 1 });
    const x0 = s.critters[0]!.x;
    run(s, 1, [press({ x: 1 }), IDLE]);
    expect(s.critters[0]!.x).toBe(x0);
    run(s, COUNTDOWN, []);
    expect(s.phase).toBe('fight');
    const before = { ...s.critters[0]! };
    run(s, 0.3, [press({ x: 1 }), IDLE]);
    expect(Math.hypot(s.critters[0]!.x - before.x, s.critters[0]!.y - before.y)).toBeGreaterThan(25);
  });

  it('throws on letting go, further the longer the wind-up, and catches it on the way back', () => {
    const reach = (hold: number) => {
      const s = fight();
      place(s, 0, 2.5, 2.5);
      const events = run(s, hold, throwFor(hold + 1));
      expect(s.rangs).toHaveLength(0);
      let far = 0;
      events.push(...run(s, 3, (t) => (far = Math.max(far, ...s.rangs.map((r) => r.x))) && t >= 0 ? [IDLE, IDLE] : [IDLE, IDLE]));
      expect(events.some((e) => e.k === 'throw')).toBe(true);
      expect(events.some((e) => e.k === 'catch' && e.who === 0)).toBe(true);
      expect(s.critters[0]!.has).toBe(true);
      return far;
    };
    expect(reach(TAP + 0.6)).toBeGreaterThan(reach(TAP + 0.02) + 60);
  });

  it('swipes on a quick tap, knocking out a critter up close', () => {
    const s = fight();
    place(s, 0, 3, 3, 0);
    place(s, 1, 3 + (R * 2 + 10) / TILE, 3);
    const events = run(s, 0.2, (t) => [t < 0.05 ? press({ rang: true }) : IDLE, IDLE]);
    expect(events.some((e) => e.k === 'swipe' && e.who === 0)).toBe(true);
    expect(events).toContainEqual(expect.objectContaining({ k: 'ko', who: 1, by: 0, how: 'swipe' }));
    expect(s.critters[0]!.has).toBe(true);
  });

  it('knocks out with one hit of a boomerang, ends the round and gives the point', () => {
    const s = fight();
    place(s, 0, 2.5, 4.5, 0);
    place(s, 1, 8.5, 4.5);
    const events = run(s, 1.2, throwFor(TAP + 0.4));
    expect(events).toContainEqual(expect.objectContaining({ k: 'ko', who: 1, by: 0, how: 'rang' }));
    expect(s.phase).toBe('roundEnd');
    expect(s.scores).toEqual([1, 0]);
    expect(s.critters[0]!.kos).toBe(1);
    // The next round starts in a fresh arena state, with points kept.
    run(s, ROUND_END + DT, []);
    expect(s.phase).toBe('countdown');
    expect(s.round).toBe(1);
    expect(s.critters.every((c) => c.alive && c.has)).toBe(true);
    expect(s.scores).toEqual([1, 0]);
  });

  it('never hits its own thrower, and a swipe sends someone else’s throw away', () => {
    const s = fight();
    place(s, 1, 2.5, 4.5, 0);
    place(s, 0, 7, 4.5, Math.PI);
    // Critter 1 throws at critter 0, who swipes just as it arrives.
    let swiped = false;
    const events = run(s, 1.5, (t) => {
      const r = s.rangs[0];
      const near = !!r && Math.hypot(r.x - s.critters[0]!.x, r.y - s.critters[0]!.y) < R + 40;
      const tap = near && !swiped;
      if (tap) swiped = true;
      return [press({ rang: tap }), t < TAP + 0.3 ? press({ rang: true, x: 0.3 }) : IDLE];
    });
    expect(events.some((e) => e.k === 'deflect' && e.who === 0)).toBe(true);
    expect(events.some((e) => e.k === 'ko')).toBe(false);
  });

  it('calls a boomerang back early with a tap, and drops one stuck on a wall to pick up', () => {
    const s = fight();
    place(s, 0, 2.5, 4.5, 0);
    run(s, TAP + 0.6, throwFor(TAP + 0.6));
    run(s, 0.05, [IDLE, IDLE]);
    expect(s.rangs[0]!.phase).toBe('out');
    run(s, 0.05, [press({ rang: true }), IDLE]);
    expect(s.rangs[0]!.phase).toBe('back');
    run(s, 3, [IDLE, IDLE]);
    expect(s.critters[0]!.has).toBe(true);

    // Behind a wall from its thrower, it can't get home: it drops, and comes back by itself later.
    const walled = fight(2, ['##########', '#........#', '#..#.....#', '#..#.....#', '#..#.....#', '#..#.....#', '#........#', '##########']);
    place(walled, 0, 2.5, 4, 0);
    run(walled, 0.2, [press({ rang: true, x: 0.3 }), IDLE]);
    walled.critters[0]!.x = 1.5 * TILE;
    run(walled, 0.01, [IDLE, IDLE]);
    const r = walled.rangs[0]!;
    // Put it on the far side of the wall, flying home into it.
    Object.assign(r, { x: 5 * TILE, y: 4 * TILE, phase: 'back', t: 0, vx: -400, vy: 0 });
    // Hold the thrower still on the other side.
    const events = run(walled, 2, [IDLE, IDLE]);
    if (walled.rangs.length) {
      expect(events.some((e) => e.k === 'drop')).toBe(true);
      run(walled, DOWN_FOR + 4, [IDLE, IDLE]);
    }
    expect(walled.critters[0]!.has).toBe(true);
  });

  it('drops anyone into a pit who walks in, but a dash hops over', () => {
    const map = ['##########', '#........#', '#...__...#', '#...__...#', '#...__...#', '#........#', '##########'];
    const walk = fight(2, map);
    place(walk, 0, 2.5, 3.5, 0);
    const ev = run(walk, 1.2, [press({ x: 1 }), IDLE]);
    expect(ev).toContainEqual(expect.objectContaining({ k: 'ko', who: 0, how: 'fall' }));

    const hop = fight(2, map);
    place(hop, 0, 3.4, 3.5, 0);
    run(hop, 0.4, (t) => [press({ x: 1, dash: t < 0.02 }), IDLE]);
    expect(hop.critters[0]!.alive).toBe(true);
    expect(hop.critters[0]!.x).toBeGreaterThan(6 * TILE);
  });

  it('takes critters, boomerangs and shots through portals, keeping their way', () => {
    const map = ['##############', '#............#', '#.A........a.#', '#............#', '##############'];
    const s = fight(2, map);
    place(s, 0, 1.6, 2.5, 0);
    const ev = run(s, 0.3, [press({ x: 1 }), IDLE]);
    expect(ev.some((e) => e.k === 'portal')).toBe(true);
    expect(s.critters[0]!.x).toBeGreaterThan(11 * TILE);
    expect(s.critters[0]!.vx).toBeGreaterThan(0);
    // A thrown boomerang takes the portal home when that's quicker.
    const home = homeward(s, { x: 3.5 * TILE, y: 2.5 * TILE }, { x: 12.5 * TILE, y: 2.5 * TILE });
    expect(home).toEqual({ x: 2.5 * TILE, y: 2.5 * TILE });
  });

  it('breaks crates that a throw hits, and power-ups change things', () => {
    const s = fight(2, ['##########', '#........#', '#....x...#', '#........#', '##########']);
    place(s, 0, 1.5, 2.5, 0);
    const ev = run(s, 1.5, throwFor(TAP + 0.4));
    expect(ev.some((e) => e.k === 'crate')).toBe(true);
    expect(s.grid.tiles[2 * s.grid.w + 5]).toBe('.');

    // A sling fires pebbles with FIRE; a shield takes one hit.
    const t = fight();
    place(t, 0, 2.5, 4.5, 0);
    place(t, 1, 8.5, 4.5);
    t.critters[0]!.ammo = { kind: 'sling', n: 5 };
    t.critters[1]!.shield = true;
    const shots = run(t, 1, [press({ fire: true }), IDLE]);
    expect(shots.filter((e) => e.k === 'fire').length).toBeGreaterThanOrEqual(3);
    expect(shots.some((e) => e.k === 'shield' && e.who === 1)).toBe(true);
    expect(shots).toContainEqual(expect.objectContaining({ k: 'ko', who: 1, by: 0, how: 'pellet' }));
    expect(t.critters[0]!.ammo?.n ?? 0).toBeLessThan(5);
  });

  it('picks up a power-up by walking over it, and a triple throws three', () => {
    const s = fight();
    place(s, 0, 2.5, 4.5, 0);
    s.powers.push({ id: 99, kind: 'triple', x: 3.5 * TILE, y: 4.5 * TILE, t: 0 });
    run(s, 0.5, [press({ x: 1 }), IDLE]);
    expect(s.critters[0]!.mod).toBe('triple');
    run(s, 0.4, throwFor(0.3));
    expect(s.rangs.length).toBe(3);
    run(s, 4, [IDLE, IDLE]);
    expect(s.rangs.length).toBe(0);
    expect(s.critters[0]!.has).toBe(true);
  });

  it('drops the floor from the edges inward in sudden death', () => {
    const s = fight(2);
    place(s, 0, 1.5, 1.5);
    place(s, 1, 7, 4.5);
    s.clock = SUDDEN_AFTER - DT;
    const ev = run(s, SUDDEN_EVERY + 0.1, [IDLE, IDLE]);
    expect(ev.some((e) => e.k === 'crumble')).toBe(true);
    expect(tileAt(s.grid, 1.5 * TILE, 1.5 * TILE)).toBe('_');
    expect(ev).toContainEqual(expect.objectContaining({ k: 'ko', who: 0, how: 'fall' }));
    expect(s.scores).toEqual([0, 1]);
  });

  it('ends the match when someone reaches the target', () => {
    const s = fight();
    s.scores = [2, 0];
    place(s, 0, 2.5, 4.5, 0);
    place(s, 1, 8.5, 4.5);
    run(s, 1.2, throwFor(TAP + 0.4));
    expect(s.scores).toEqual([3, 0]);
    const ev = run(s, ROUND_END + DT, []);
    expect(s.phase).toBe('over');
    expect(s.champ).toBe(0);
    expect(ev).toContainEqual({ k: 'over', champ: 0 });
  });
});

describe('the computer critters', () => {
  it('finish matches in every arena, throwing, catching and using portals', () => {
    for (const id of ARENA_IDS) {
      const s = newRiot({ players: 4, target: 2, arenas: id, seed: 11 });
      const brains = s.critters.map((_, i) => newBrain('medium', i + 1));
      const kinds = new Set<string>();
      for (let t = 0; t < 400 && s.phase !== 'over'; t += DT) {
        s.events = [];
        step(s, brains.map((b, i) => botInput(s, i, b, DT)), DT);
        for (const e of s.events) kinds.add(e.k);
      }
      expect(s.phase, id).toBe('over');
      expect(kinds.has('throw') && kinds.has('catch') && kinds.has('ko'), id).toBe(true);
    }
  });

  it('hard ones beat easy ones', () => {
    let hard = 0;
    for (let g = 0; g < 8; g++) {
      const s = newRiot({ players: 2, target: 3, arenas: ARENA_IDS[g % ARENA_IDS.length], seed: g + 1 });
      const brains = [newBrain(g % 2 ? 'hard' : 'easy', g), newBrain(g % 2 ? 'easy' : 'hard', g + 50)];
      for (let t = 0; t < 600 && s.phase !== 'over'; t += DT) step(s, brains.map((b, i) => botInput(s, i, b, DT)), DT);
      expect(s.phase).toBe('over');
      if (s.champ === (g % 2 ? 0 : 1)) hard++;
    }
    expect(hard).toBeGreaterThanOrEqual(6);
  });
});

// ---------- Online ----------

describe('messages', () => {
  it('reads a phone’s controls, clamped, and nothing else', () => {
    expect(parsePadMessage('{"t":"in","x":3,"y":-0.5,"r":true,"d":false,"f":false}')).toEqual({ t: 'in', x: 1, y: -0.5, r: true, d: false, f: false });
    expect(parsePadMessage('{"t":"in","x":0,"y":0,"r":true}')).toBeNull();
    expect(parsePadMessage('{"t":"in","x":"1","y":0,"r":true,"d":false,"f":false}')).toBeNull();
    expect(parsePadMessage('{"t":"start"}')).toEqual({ t: 'start' });
    expect(parsePadMessage('{"t":"show"}')).toBeNull();
    expect(parsePadMessage('nope')).toBeNull();
  });

  it('reads what the TV shows, and keeps it to six critters', () => {
    const show = {
      phase: 'fight',
      critters: [{ points: 2, alive: true, ammo: 'bolt', bot: false }, null, { points: 0.6, alive: false, ammo: 'laser', bot: true }, null, null, null],
      winner: null,
      target: 5,
      bots: 'hard',
      match: 1766000000000,
    };
    expect(parseTvMessage(JSON.stringify({ t: 'show', show }))).toEqual({
      t: 'show',
      show: { ...show, critters: [{ points: 2, alive: true, ammo: 'bolt', bot: false }, null, { points: 1, alive: false, ammo: null, bot: true }, null, null, null] },
    });
    expect(parseTvMessage(JSON.stringify({ t: 'show', show: { ...show, match: 'x' } }))?.show.match).toBe(0);
    expect(parseTvMessage(JSON.stringify({ t: 'show', show: { ...show, target: 99 } }))?.show.target).toBe(5);
    expect(parseTvMessage(JSON.stringify({ t: 'show', show: { ...show, winner: 9 } }))?.show.winner).toBeNull();
    expect(parseTvMessage(JSON.stringify({ t: 'show', show: { ...show, critters: [null] } }))).toBeNull();
    expect(parseTvMessage(JSON.stringify({ t: 'show', show: { ...show, phase: 'party' } }))).toBeNull();
  });
});

function partyGame() {
  let data: RiotData | null = null;
  let now = 1_000_000;
  const open: (Socket & { got: ServerMessage[] })[] = [];
  const host = new RiotHost({ load: () => data, save: (d) => (data = d), sockets: () => open, now: () => now });
  const connect = (role: 'tv' | 'pad', pad: string | null, person: Socket['person'] = null) => {
    const s = { role, pad, person, got: [] as ServerMessage[], send: (m: string) => s.got.push(JSON.parse(m) as ServerMessage) };
    open.push(s);
    host.welcome(s);
    return s;
  };
  const drop = (s: Socket) => {
    open.splice(open.indexOf(s as (typeof open)[number]), 1);
    host.left();
  };
  const lastView = (s: { got: ServerMessage[] }) => (s.got.filter((m) => m.t === 'view').at(-1) as Extract<ServerMessage, { t: 'view' }>).view;
  return { host, connect, drop, lastView, data: () => data, later: (ms: number) => (now += ms) };
}
const ann = { id: 'u-ann', name: 'Ann', picture: null };

describe('party mode', () => {
  it('lets only its opener be the TV, and anyone a phone', () => {
    const r = partyGame();
    expect(r.host.allows('pad', null)).toBe(false);
    expect(r.host.create({ code: 'BCDF', hostId: 'u-ann' })).toBe(true);
    expect(r.host.create({ code: 'BCDF', hostId: 'u-bob' })).toBe(false);
    expect(r.host.allows('tv', ann)).toBe(true);
    expect(r.host.allows('tv', { ...ann, id: 'u-bob' })).toBe(false);
    expect(r.host.allows('tv', null)).toBe(false);
    expect(r.host.allows('pad', null)).toBe(true);
    r.later(25 * 60 * 60 * 1000);
    expect(r.host.create({ code: 'BCDF', hostId: 'u-bob' })).toBe(true);
  });

  it('seats six phones, gives a phone its slot back, and turns away a seventh', () => {
    const r = partyGame();
    r.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const tv = r.connect('tv', null, ann);
    const pads = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((k) => r.connect('pad', k.repeat(16), k === 'a' ? ann : null));
    expect(pads.map((p) => r.lastView(p).you)).toEqual([0, 1, 2, 3, 4, 5, null]);
    expect(r.lastView(tv).slots.map((s) => s?.name)).toEqual(['Ann', '', '', '', '', '']);
    r.drop(pads[1]!);
    expect(r.lastView(tv).slots[1]!.online).toBe(false);
    expect(r.lastView(r.connect('pad', 'b'.repeat(16))).you).toBe(1);
    r.host.message(pads[2]!, '{"t":"leave"}');
    r.host.message(pads[6]!, '{"t":"join"}');
    expect(r.lastView(pads[6]!).you).toBe(2);
    expect(JSON.stringify(pads[0]!.got)).not.toContain('b'.repeat(16));
  });

  it('passes a phone’s controls and Start to the TV only, and what the TV shows to the phones', () => {
    const r = partyGame();
    r.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const tv = r.connect('tv', null, ann);
    const pad = r.connect('pad', 'a'.repeat(16));
    const other = r.connect('pad', 'b'.repeat(16));
    r.host.message(other, '{"t":"in","x":0.5,"y":0,"r":true,"d":false,"f":true}');
    r.host.message(pad, '{"t":"start"}');
    expect(tv.got.filter((m) => m.t !== 'view')).toEqual([
      { t: 'in', slot: 1, x: 0.5, y: 0, r: true, d: false, f: true },
      { t: 'start', slot: 0 },
    ]);
    expect(pad.got.some((m) => m.t === 'in')).toBe(false);
    r.host.message(tv, JSON.stringify({ t: 'show', show: { ...NO_SHOW, phase: 'fight' } }));
    expect(r.lastView(pad).show.phase).toBe('fight');
    expect(r.data()!.show.phase).toBe('fight');
    r.host.message(pad, JSON.stringify({ t: 'show', show: NO_SHOW }));
    expect(pad.got.at(-1)).toMatchObject({ t: 'error' });
  });

  it('says there’s no game when there isn’t one', () => {
    const r = partyGame();
    expect(r.connect('pad', 'a'.repeat(16)).got).toEqual([{ t: 'gone' }]);
  });
});

describe('Rang Riot’s API', () => {
  const user: WebeckeUser = { id: 'u-ann', email: 'ann@example.com', name: 'Ann Example', picture: null, groups: [], role: 'member' };
  function apiEnv() {
    const { db, raw } = testDb();
    const hosts = new Map<string, ReturnType<typeof partyGame>>();
    const fetched: Headers[] = [];
    const env = {
      DB: db,
      VENUES: {
        idFromName: (name: string) => name,
        get: (code: string) => {
          if (!hosts.has(code)) hosts.set(code, partyGame());
          const r = hosts.get(code)!;
          return {
            create: (kind: string, input: { code: string; hostId: string }) => (expect(kind).toBe('rangriot'), r.host.create(input)),
            fetch: async (_url: string, init: { headers: Headers }) => {
              expect(init.headers.get(KIND_HEADER)).toBe('rangriot');
              fetched.push(init.headers);
              return new Response('socket');
            },
          };
        },
      },
    } as unknown as Env;
    return { env, raw, fetched };
  }
  const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleRangRiot(new Request(`https://games.example.com${path}`, init), env, u);
  const upgrade = { headers: { upgrade: 'websocket' } };

  it('starts a game for someone signed in and finds it by code', async () => {
    const { env } = apiEnv();
    expect((await call(env, '/api/rangriot/games', null, { method: 'POST' })).status).toBe(401);
    const res = await call(env, '/api/rangriot/games', user, { method: 'POST' });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(isCode(code)).toBe(true);
    expect(await (await call(env, `/api/rangriot/games/${code}`, null)).json()).toEqual({ code });
    expect((await call(env, '/api/rangriot/games/ZZZZ', null)).status).toBe(404);
  });

  it('connects the TV as its opener only, and phones with their own id, passing who they are', async () => {
    const { env, fetched } = apiEnv();
    const { code } = (await (await call(env, '/api/rangriot/games', user, { method: 'POST' })).json()) as { code: string };
    expect((await call(env, `/api/rangriot/games/${code}/socket?as=tv`, null, upgrade)).status).toBe(401);
    expect((await call(env, `/api/rangriot/games/${code}/socket`, null, upgrade)).status).toBe(400);
    expect((await call(env, `/api/rangriot/games/${code}/socket?pad=${'x'.repeat(20)}`, null, upgrade)).status).toBe(200);
    expect(fetched.at(-1)!.get(ROLE_HEADER)).toBe('pad');
    expect(fetched.at(-1)!.get(PAD_HEADER)).toBe('x'.repeat(20));
    expect(fetched.at(-1)!.get(PERSON_HEADER)).toBeNull();
    await call(env, `/api/rangriot/games/${code}/socket?as=tv`, user, upgrade);
    expect(fetched.at(-1)!.get(ROLE_HEADER)).toBe('tv');
    expect(readPerson(fetched.at(-1)!.get(PERSON_HEADER))).toEqual({ id: 'u-ann', name: 'Ann', picture: null });
  });

  it('forgets a game after a day', async () => {
    const { env, raw } = apiEnv();
    const { code } = (await (await call(env, '/api/rangriot/games', user, { method: 'POST' })).json()) as { code: string };
    raw.prepare("update rangriot_games set created_at = '2000-01-01T00:00:00.000Z'").run();
    expect((await call(env, `/api/rangriot/games/${code}`, null)).status).toBe(404);
  });
});
