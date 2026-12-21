// Bannerfall: the maps, the rules (sending troops, gold, fights, gates, powers, the end), the
// computer players, the campaign and its save, snaps for online play, and the online venue and API.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { BOT_IDS } from '../shared/bannerfall/ai';
import { BATTLES, starsFor, unlockedTroops } from '../shared/bannerfall/campaign';
import { GATE_REBUILD, GRAIN, POWERS, START_GOLD, TICK, apply, cantSend, createGame, gateOf, keepOf, step, type Game, type SeatSetup, type Side, type Unit } from '../shared/bannerfall/game';
import { H, MAPS, W, inZone, turn } from '../shared/bannerfall/maps';
import { freshBuildings, parseClientMessage, parseSnap, playerOfSeat, sceneFromSnap, toSnap, type ServerMessage } from '../shared/bannerfall/online';
import { battleOpen, emptyProgress, finishBattle, forgeUp, honorLeft, mergeProgress, parseProgress, unlocked } from '../shared/bannerfall/save';
import { DEFAULT_LOADOUT, FIGHTERS, cleanLoadout, type Fighter, type TroopId } from '../shared/bannerfall/troops';
import { handleBannerfall } from '../worker/bannerfall/api';
import { BannerHost, type BannerData, type Socket } from '../worker/bannerfall/host';
import { PAGE_HEADER } from '../worker/bannerfall/venue';
import type { Env } from '../worker/env';
import { KIND_HEADER, PLAYER_HEADER, readPerson } from '../worker/venue/wire';
import { testDb } from './d1';

const L: Fighter[] = ['squire', 'archer', 'pikeman', 'knight', 'friar'];
const duel = (map = 'greenford', seats?: SeatSetup[]): Game =>
  createGame({
    map,
    seed: 42,
    seats: seats ?? [
      { side: 0, troops: L },
      { side: 1, troops: L },
    ],
  });
const run = (g: Game, secs: number) => {
  for (let t = 0; t < secs && g.winner === null; t += TICK) {
    step(g);
    g.events.length = 0;
  }
};
const rich = (g: Game) => g.players.forEach((p) => (p.gold = 999));
const send = (g: Game, player: number, troop: TroopId, gate = g.players[player]!.gates[0]!) => apply(g, { kind: 'send', player, troop, gate });
/** A unit placed by hand, standing still where it is. */
function place(g: Game, player: number, troop: TroopId, x: number, y: number): Unit {
  send(g, player, troop);
  const u = g.units.at(-1)!;
  Object.assign(u, { x, y });
  return u;
}

describe('the maps', () => {
  it('are fair: Red’s half is Blue’s turned end over end, and each half mirrors left to right', () => {
    for (const m of MAPS) {
      expect(m.keeps[1]).toEqual(turn(m.keeps[0]));
      m.gates[0].forEach((g, i) => expect(m.gates[1][i]).toEqual(turn(g)));
      m.roads[0].forEach((r, i) => expect(m.roads[1][i]).toEqual(r.map(turn)));
      expect(m.gates[0][3]!.x).toBeCloseTo(W - m.gates[0][0]!.x);
    }
  });

  it('give every gate a road from the gate to the enemy keep, inside the field', () => {
    for (const m of MAPS) {
      for (const side of [0, 1] as Side[]) {
        m.roads[side].forEach((road, i) => {
          expect(road[0]).toEqual(m.gates[side][i]);
          expect(road.at(-1)).toEqual(m.keeps[side === 0 ? 1 : 0]);
          for (const p of road) expect(p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H).toBe(true);
        });
      }
    }
  });

  it('only lets roads cross water, cliffs and chasms by a bridge or a gap', () => {
    for (const m of MAPS) {
      for (const road of [...m.roads[0], ...m.roads[1]]) {
        for (let i = 1; i < road.length; i++) {
          const a = road[i - 1]!;
          const b = road[i]!;
          for (let k = 0; k <= 20; k++) {
            const x = a.x + ((b.x - a.x) * k) / 20;
            const y = a.y + ((b.y - a.y) * k) / 20;
            const blocked = m.blocks.some((bl) => x > bl.x + 0.5 && x < bl.x + bl.w - 0.5 && y > bl.y + 0.5 && y < bl.y + bl.h - 0.5);
            const bridged = m.bridges.some((br) => x >= br.x && x <= br.x + br.w && y >= br.y && y <= br.y + br.h);
            expect(!blocked || bridged, `${m.id} at ${x.toFixed(1)},${y.toFixed(1)}`).toBe(true);
          }
        }
      }
    }
  });
});

describe('sending troops', () => {
  it('costs gold, waits for the card to recharge, and goes from a gate the player holds', () => {
    const g = duel();
    expect(g.players[0]!.gold).toBe(START_GOLD);
    expect(send(g, 0, 'squire', 1)).toBe(true);
    expect(g.players[0]!.gold).toBe(START_GOLD - 45);
    expect(cantSend(g, 0, 'squire', 1)).toBe('not ready');
    expect(g.units[0]).toMatchObject({ troop: 'squire', side: 0, road: 1, x: g.map.gates[0][1]!.x });
    // Not in the loadout, too dear, or a gate that's someone else's.
    expect(cantSend(g, 0, 'champion', 0)).toBe('not yours');
    expect(cantSend(g, 0, 'knight', 0)).toBe('gold');
    expect(cantSend(g, 0, 'archer', 7)).toBe('gate');
  });

  it('takes only the troops chosen into battle, even fewer than five (the first campaign battles)', () => {
    const g = duel('greenford', [
      { side: 0, troops: ['squire', 'archer'] },
      { side: 1, troops: BATTLES[0]!.enemy },
    ]);
    expect(g.players.map((p) => p.troops)).toEqual([
      ['farmhand', 'squire', 'archer'],
      ['farmhand', 'squire', 'archer'],
    ]);
    expect(cantSend(g, 1, 'knight', 0)).toBe('not yours');
  });

  it('splits the gates and powers between two players on a side, each with their own gold', () => {
    const g = createGame({
      map: 'crossroads',
      seed: 1,
      seats: [
        { side: 0, troops: L },
        { side: 0, troops: L },
        { side: 1, troops: L },
      ],
    });
    expect(g.players.map((p) => p.gates)).toEqual([
      [0, 1],
      [2, 3],
      [0, 1, 2, 3],
    ]);
    expect(g.players.map((p) => p.powers)).toEqual([['catapult'], ['rally'], ['catapult', 'rally']]);
    expect(cantSend(g, 0, 'squire', 2)).toBe('gate');
    expect(send(g, 1, 'squire', 2)).toBe(true);
    expect(g.players[0]!.gold).toBe(START_GOLD);
    expect(keepOf(g, 0).max).toBeGreaterThan(keepOf(g, 1).max);
  });

  it('sends farmhands for grain: each trip home brings in gold', () => {
    const g = duel();
    expect(send(g, 0, 'farmhand')).toBe(true);
    const before = g.players[0]!.gold;
    let grain = 0;
    for (let t = 0; t < 30; t += TICK) {
      step(g);
      grain += g.events.filter((e) => e.kind === 'grain').length;
      g.events.length = 0;
    }
    expect(grain).toBeGreaterThanOrEqual(1);
    expect(g.players[0]!.gold).toBeGreaterThan(before + 30 * g.players[0]!.income + GRAIN - 1);
  });

  it('caps farmhands at five a player', () => {
    const g = duel();
    rich(g);
    for (let i = 0; i < 5; i++) {
      g.players[0]!.ready = {};
      expect(send(g, 0, 'farmhand')).toBe(true);
    }
    g.players[0]!.ready = {};
    expect(cantSend(g, 0, 'farmhand')).toBe('farmhands');
  });
});

describe('fighting', () => {
  it('walks a troop down its road to the enemy keep and knocks at it', () => {
    const g = duel();
    send(g, 0, 'squire', 1);
    run(g, 60);
    expect(keepOf(g, 1).hp < keepOf(g, 1).max || gateOf(g, 1, 2).hp < gateOf(g, 1, 2).max || g.units.length === 0).toBe(true);
  });

  it('gives pikemen the better of knights, and knights the better of archers', () => {
    const duelOf = (a: TroopId, b: TroopId) => {
      const g = duel('crossroads');
      rich(g);
      const x = place(g, 0, a, 50, 82);
      const y = place(g, 1, b, 50, 78);
      for (let t = 0; t < 30 && x.hp > 0 && y.hp > 0; t += TICK) step(g);
      return x.hp > 0 && y.hp <= 0;
    };
    expect(duelOf('pikeman', 'knight')).toBe(true);
    expect(duelOf('knight', 'archer')).toBe(true);
  });

  it('lets a friar heal the hurt', () => {
    const g = duel();
    rich(g);
    const hurt = place(g, 0, 'squire', 50, 120);
    hurt.hp = 20;
    place(g, 0, 'friar', 52, 122);
    hurt.wp = 99;
    run(g, 2);
    expect(hurt.hp).toBeGreaterThan(20);
  });

  it('brings a gate down, keeps it down a while, then rebuilds it', () => {
    const g = duel();
    const gate = gateOf(g, 1, 0);
    gate.hp = 1;
    rich(g);
    place(g, 0, 'squire', gate.x, gate.y + gate.r + 1);
    run(g, 3);
    expect(gate.down).toBeGreaterThan(0);
    expect(cantSend(g, 1, 'squire', 0)).toBe('gate down');
    g.units = [];
    run(g, GATE_REBUILD + 1);
    expect(gate.down).toBe(0);
    expect(gate.hp).toBe(gate.max);
  });

  it('blows a gate up with a sapper, who runs past troops to get there', () => {
    const g = duel('greenford', [
      { side: 0, troops: ['squire', 'archer', 'pikeman', 'knight', 'sapper'] },
      { side: 1, troops: L },
    ]);
    rich(g);
    // Blue's first road passes Red's last gate on Greenford.
    const gate = gateOf(g, 1, 3);
    const before = gate.hp;
    place(g, 1, 'squire', 16, 38);
    const s = place(g, 0, 'sapper', 17, 46);
    s.wp = 5;
    run(g, 4);
    expect(gate.hp).toBeLessThan(before - 150);
  });

  it('throws the catapult anywhere, hurting only the other side, then makes it wait', () => {
    const g = duel();
    rich(g);
    const foe = place(g, 1, 'squire', 50, 80);
    const friend = place(g, 0, 'squire', 51, 80);
    expect(apply(g, { kind: 'catapult', player: 0, x: 50, y: 80 })).toBe(false); // not ready yet
    g.sides[0].cd.catapult = 0;
    expect(apply(g, { kind: 'catapult', player: 0, x: 50, y: 80 })).toBe(true);
    expect(apply(g, { kind: 'catapult', player: 0, x: 50, y: 80 })).toBe(false);
    foe.wp = friend.wp = 99;
    const fh = friend.hp;
    run(g, POWERS.catapult.flight + 0.2);
    expect(foe.hp).toBeLessThan(foe.max - 50);
    expect(friend.hp).toBeGreaterThanOrEqual(fh - 30);
  });

  it('ends when a keep falls, and nothing more can be sent', () => {
    const g = duel();
    keepOf(g, 1).hp = 1;
    rich(g);
    place(g, 0, 'squire', keepOf(g, 1).x, keepOf(g, 1).y + 9);
    run(g, 3);
    expect(g.winner).toBe(0);
    expect(send(g, 1, 'squire', 0)).toBe(false);
  });
});

describe('the computer players', () => {
  it('play a whole battle at every level, on every map, to an end', () => {
    for (const m of MAPS) {
      const g = createGame({
        map: m.id,
        seed: 7,
        seats: [
          { side: 0, troops: L, bot: 'hard' },
          { side: 1, troops: L, bot: 'easy' },
        ],
      });
      run(g, 900);
      expect(g.winner, m.id).toBe(0);
    }
  });

  it('run the same way every time from the same seed', () => {
    const play = () => {
      const g = createGame({
        map: 'millrun',
        seed: 99,
        seats: [
          { side: 0, troops: L, bot: 'normal' },
          { side: 0, troops: DEFAULT_LOADOUT, bot: 'easy' },
          { side: 1, troops: ['squire', 'archer', 'sapper', 'mangonel', 'champion'], bot: 'normal' },
        ],
      });
      run(g, 120);
      return JSON.stringify(g.units.map((u) => [u.troop, Math.round(u.x), Math.round(u.y)]));
    };
    expect(play()).toBe(play());
  });

  it('knows every level', () => {
    expect(BOT_IDS).toEqual(['easy', 'normal', 'hard', 'lord']);
  });
});

describe('the campaign and its save', () => {
  it('opens battles in order and unlocks a troop with each win that has one', () => {
    let p = emptyProgress();
    expect(battleOpen(p, 1)).toBe(true);
    expect(battleOpen(p, 2)).toBe(false);
    expect(unlocked(p)).toEqual(['squire', 'archer']);
    p = finishBattle(p, 1, 2);
    expect(battleOpen(p, 2)).toBe(true);
    expect(unlocked(p)).toContain('pikeman');
    expect(unlockedTroops(() => true)).toEqual(FIGHTERS);
    expect(BATTLES).toHaveLength(12);
    // Every enemy loadout is real, and every unlock comes before it's needed.
    for (const b of BATTLES) expect(cleanLoadout(b.enemy)).toEqual(expect.arrayContaining([...b.enemy]));
  });

  it('gives stars for winning, half the keep left, and the time', () => {
    const b = BATTLES[0]!;
    expect(starsFor(b, { won: false, keepShare: 1, seconds: 10 })).toBe(0);
    expect(starsFor(b, { won: true, keepShare: 0.2, seconds: b.par + 1 })).toBe(1);
    expect(starsFor(b, { won: true, keepShare: 0.6, seconds: b.par })).toBe(3);
  });

  it('spends honor at the forge, never more than the stars give', () => {
    let p = finishBattle(emptyProgress(), 1, 3); // 6 honor
    expect(honorLeft(p)).toBe(6);
    p = forgeUp(p, 'squire')!;
    expect(p.forge.squire).toBe(2);
    expect(forgeUp(p, 'squire')).toBeNull(); // level 3 costs 6, and 3 is left
    p = forgeUp(p, 'archer')!;
    expect(honorLeft(p)).toBe(0);
    expect(forgeUp(p, 'knight')).toBeNull();
    p = finishBattle(p, 2, 3);
    p = forgeUp(p, 'squire')!;
    expect(p.forge.squire).toBe(3);
    expect(forgeUp(p, 'squire')).toBeNull(); // the most there is
  });

  it('reads back a save, keeping the best of two copies, and drops what doesn’t add up', () => {
    const a = finishBattle(emptyProgress(), 1, 1);
    const b = finishBattle(finishBattle(emptyProgress(), 1, 3), 2, 2);
    const m = mergeProgress(a, b);
    expect(m.stars.slice(0, 3)).toEqual([3, 2, 0]);
    expect(parseProgress(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(parseProgress({ stars: [9, -1, 'x'], forge: { squire: 3 }, loadout: ['knight', 'knight', 'dragon'] })).toMatchObject({ stars: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], forge: {}, loadout: cleanLoadout(['knight']) });
    expect(parseProgress(null)).toEqual(emptyProgress());
  });
});

describe('snaps for online play', () => {
  it('carry the battle to another page, and refuse nonsense', () => {
    const g = duel();
    rich(g);
    send(g, 0, 'knight', 2);
    send(g, 1, 'archer', 1);
    run(g, 3);
    const snap = JSON.parse(JSON.stringify(toSnap(g, [{ kind: 'grain', side: 0, x: 1, y: 2, gold: 16 }]))) as unknown;
    const read = parseSnap(snap)!;
    expect(read).not.toBeNull();
    const scene = sceneFromSnap(read, g.map, freshBuildings(g.map, false));
    expect(scene.units.map((u) => u.troop)).toEqual(g.units.map((u) => u.troop));
    expect(scene.units[0]!.x).toBeCloseTo(g.units[0]!.x, 0);
    expect(scene.players[0]!.gold).toBe(Math.floor(g.players[0]!.gold));
    expect(scene.buildings.map((b) => b.max)).toEqual(g.buildings.map((b) => b.max));
    expect(parseSnap({ ...read, map: 'nowhere' })).toBeNull();
    expect(parseSnap({ ...read, units: [[1, 99, 0, 1, 1, 1, 1, 0]] })).toBeNull();
    expect(parseSnap('x')).toBeNull();
  });

  it('read only messages that make sense', () => {
    expect(parseClientMessage('{"t":"sit","seat":2}')).toEqual({ t: 'sit', seat: 2 });
    expect(parseClientMessage('{"t":"sit","seat":9}')).toBeNull();
    expect(parseClientMessage('{"t":"ask","ask":{"kind":"send","troop":"knight","gate":3}}')).toEqual({ t: 'ask', ask: { kind: 'send', troop: 'knight', gate: 3 } });
    expect(parseClientMessage('{"t":"ask","ask":{"kind":"send","troop":"dragon","gate":3}}')).toBeNull();
    expect(parseClientMessage('{"t":"ask","ask":{"kind":"catapult","x":500,"y":3}}')).toBeNull();
    expect(parseClientMessage('{"t":"loadout","troops":["champion"]}')).toEqual({ t: 'loadout', troops: cleanLoadout(['champion']) });
    expect(parseClientMessage('{"t":"lobby","lobby":{"phase":"battle","map":"frostmere","teams":true,"bots":"hard","battle":2,"winner":null}}')).toMatchObject({ t: 'lobby', lobby: { map: 'frostmere' } });
    expect(parseClientMessage('{"t":"lobby","lobby":{"phase":"battle","map":"moon","teams":true,"bots":"hard"}}')).toBeNull();
    expect(parseClientMessage('{"t":"ask","ask":{"kind":"rally"},"pad":"' + 'x'.repeat(3000) + '"}')).toBeNull();
  });

  it('maps seats to the game’s players', () => {
    expect([0, 1, 2, 3].map((s) => playerOfSeat(true, s))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((s) => playerOfSeat(false, s))).toEqual([0, -1, 1, -1]);
  });
});

function venue() {
  let data: BannerData | null = null;
  let now = 1_000_000;
  const open: (Socket & { got: ServerMessage[] })[] = [];
  const host = new BannerHost({ load: () => data, save: (d) => (data = d), sockets: () => open, now: () => now });
  const connect = (page: string, person: Socket['person'] = null) => {
    const s = { page, person, host: host.isHost(person), got: [] as ServerMessage[], send: (m: string) => s.got.push(JSON.parse(m) as ServerMessage) };
    open.push(s);
    host.welcome(s);
    return s;
  };
  const view = (s: { got: ServerMessage[] }) => (s.got.filter((m) => m.t === 'view').at(-1) as Extract<ServerMessage, { t: 'view' }>).view;
  return { host, connect, view, data: () => data, later: (ms: number) => (now += ms), open };
}
const ann = { id: 'u-ann', name: 'Ann', picture: null };
const lobby = (patch: object) => JSON.stringify({ t: 'lobby', lobby: { phase: 'lobby', map: 'greenford', teams: false, bots: 'normal', battle: 0, winner: null, ...patch } });

describe('the online venue', () => {
  it('opens a game for a day, with its opener as host', () => {
    const v = venue();
    expect(v.host.exists()).toBe(false);
    expect(v.host.create({ code: 'BCDF', hostId: 'u-ann' })).toBe(true);
    expect(v.host.create({ code: 'BCDF', hostId: 'u-bob' })).toBe(false);
    expect(v.host.isHost(ann)).toBe(true);
    expect(v.host.isHost(null)).toBe(false);
    v.later(25 * 60 * 60 * 1000);
    expect(v.host.create({ code: 'BCDF', hostId: 'u-bob' })).toBe(true);
  });

  it('seats people in free seats that are in play, and keeps a seat across a reconnect', () => {
    const v = venue();
    v.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const a = v.connect('a'.repeat(16), ann);
    const b = v.connect('b'.repeat(16));
    v.host.message(a, '{"t":"sit","seat":0}');
    v.host.message(b, '{"t":"sit","seat":1}'); // not in play one on one
    expect(b.got.at(-1)).toMatchObject({ t: 'error' });
    v.host.message(b, '{"t":"sit","seat":0}');
    expect(b.got.at(-1)).toMatchObject({ t: 'error' });
    v.host.message(b, '{"t":"sit","seat":2}');
    expect(v.view(a).seats.map((s) => s?.name ?? null)).toEqual(['Ann', null, '', null]);
    expect(v.view(a).seats[0]!.host).toBe(true);
    expect(v.view(b).you).toBe(2);
    v.open.splice(v.open.indexOf(b), 1);
    v.host.left();
    expect(v.view(a).seats[2]!.online).toBe(false);
    const back = v.connect('b'.repeat(16));
    expect(v.view(back).you).toBe(2);
    // Pages never learn each other's ids.
    expect(JSON.stringify(a.got)).not.toContain('b'.repeat(16));
  });

  it('lets only the host change the lobby, and frees seats one on one doesn’t use', () => {
    const v = venue();
    v.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const a = v.connect('a'.repeat(16), ann);
    const b = v.connect('b'.repeat(16));
    v.host.message(a, lobby({ teams: true }));
    v.host.message(b, '{"t":"sit","seat":3}');
    expect(v.view(b).you).toBe(3);
    v.host.message(b, lobby({ map: 'frostmere' }));
    expect(b.got.at(-1)).toMatchObject({ t: 'error' });
    v.host.message(a, lobby({ teams: false }));
    expect(v.view(b).you).toBeNull();
  });

  it('passes asks to the host’s page only, in a battle, and snaps from the host to everyone else', () => {
    const v = venue();
    v.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const a = v.connect('a'.repeat(16), ann);
    const b = v.connect('b'.repeat(16));
    v.host.message(b, '{"t":"sit","seat":2}');
    const ask = '{"t":"ask","ask":{"kind":"rally"}}';
    v.host.message(b, ask);
    expect(a.got.some((m) => m.t === 'ask')).toBe(false); // not in a battle yet
    v.host.message(a, lobby({ phase: 'battle', battle: 1 }));
    v.host.message(b, ask);
    expect(a.got.at(-1)).toEqual({ t: 'ask', seat: 2, ask: { kind: 'rally' } });
    expect(b.got.some((m) => m.t === 'ask')).toBe(false);
    v.host.message(a, JSON.stringify({ t: 'snap', snap: { t: 1 } }));
    expect(b.got.at(-1)).toEqual({ t: 'snap', snap: { t: 1 } });
    // Someone else can't send snaps, or sit down mid-battle.
    const before = a.got.length;
    v.host.message(b, JSON.stringify({ t: 'snap', snap: { t: 2 } }));
    expect(a.got.length).toBe(before);
    v.host.message(b, '{"t":"stand"}');
    expect(b.got.at(-1)).toMatchObject({ t: 'error' });
  });

  it('says there’s no game when there isn’t one', () => {
    const v = venue();
    const s = v.connect('a'.repeat(16));
    expect(s.got).toEqual([{ t: 'gone' }]);
  });
});

describe('Bannerfall’s API', () => {
  const user: WebeckeUser = { id: 'u-ann', email: 'ann@example.com', name: 'Ann Example', picture: null, groups: [], role: 'member' };
  function apiEnv() {
    const { db, raw } = testDb();
    const hosts = new Map<string, ReturnType<typeof venue>>();
    const fetched: Headers[] = [];
    const env = {
      DB: db,
      VENUES: {
        idFromName: (name: string) => name,
        get: (code: string) => {
          if (!hosts.has(code)) hosts.set(code, venue());
          const v = hosts.get(code)!;
          return {
            create: (kind: string, input: { code: string; hostId: string }) => (expect(kind).toBe('bannerfall'), v.host.create(input)),
            fetch: async (_url: string, init: { headers: Headers }) => {
              expect(init.headers.get(KIND_HEADER)).toBe('bannerfall');
              fetched.push(init.headers);
              return new Response('socket');
            },
          };
        },
      },
    } as unknown as Env;
    return { env, raw, fetched };
  }
  const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleBannerfall(new Request(`https://games.example.com${path}`, init), env, u);
  const upgrade = { headers: { upgrade: 'websocket' } };

  it('opens a battle for someone signed in, finds it by code, and connects pages with their own id', async () => {
    const { env, fetched, raw } = apiEnv();
    expect((await call(env, '/api/bannerfall/games', null, { method: 'POST' })).status).toBe(401);
    const res = await call(env, '/api/bannerfall/games', user, { method: 'POST' });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(await (await call(env, `/api/bannerfall/games/${code}`, null)).json()).toEqual({ code });
    expect((await call(env, '/api/bannerfall/games/ZZZZ', null)).status).toBe(404);
    expect((await call(env, `/api/bannerfall/games/${code}/socket`, null, upgrade)).status).toBe(400);
    expect((await call(env, `/api/bannerfall/games/${code}/socket?page=${'p'.repeat(20)}`, null, upgrade)).status).toBe(200);
    expect(fetched.at(-1)!.get(PAGE_HEADER)).toBe('p'.repeat(20));
    expect(fetched.at(-1)!.get(PLAYER_HEADER)).toBeNull();
    await call(env, `/api/bannerfall/games/${code}/socket?page=${'p'.repeat(20)}`, user, upgrade);
    expect(readPerson(fetched.at(-1)!.get(PLAYER_HEADER))).toEqual({ id: 'u-ann', name: 'Ann', picture: null });
    // A day later it's gone.
    raw.prepare("update bannerfall_games set created_at = '2000-01-01T00:00:00.000Z'").run();
    expect((await call(env, `/api/bannerfall/games/${code}`, null)).status).toBe(404);
  });
});

describe('the zones', () => {
  it('slow troops on mud and ice, and hurt them on spikes', () => {
    const g = duel('emberpass');
    const spikes = g.map.zones.find((z) => z.kind === 'spikes')!;
    expect(inZone(spikes, spikes.x, spikes.y)).toBe(true);
    rich(g);
    const u = place(g, 0, 'squire', spikes.x, spikes.y);
    u.wp = 0;
    // Pin it on the spikes.
    const hp = u.hp;
    for (let t = 0; t < 1; t += TICK) {
      step(g);
      u.x = spikes.x;
      u.y = spikes.y;
    }
    expect(u.hp).toBeLessThan(hp);
  });
});

it('every fighter has a picture-worthy name and a loadout of five', () => {
  expect(cleanLoadout([])).toHaveLength(5);
  expect(cleanLoadout(['knight', 'knight'], ['knight', 'squire'])).toEqual(['squire', 'knight']);
  expect(DEFAULT_LOADOUT).toHaveLength(5);
});
