/**
 * Bannerfall as a Webecke Party activity (shared/bannerfall/activity.ts): the room's rules
 * with it, and the room in a venue (worker/party/host.ts) with fake pages, one of them the
 * runner running the battle.
 */
import { describe, expect, it } from 'vitest';
import {
  PARTY_SETTINGS,
  SNAP_MAX,
  TROOPS_MS,
  bannerfallActivity,
  parsePartySettings,
  parseRunnerSnap,
  partySetup,
  type PartyBattle,
  type PartyView,
} from '../shared/bannerfall/activity';
import { createGame, step } from '../shared/bannerfall/game';
import { toSnap, type Snap } from '../shared/bannerfall/online';
import { DEFAULT_LOADOUT } from '../shared/bannerfall/troops';
import type { ClientMessage, RoomView, ServerMessage } from '../shared/party/online';
import { applyMessage, createRoom, timeout, view, type RoomChange, type RoomCtx, type RoomData, type Who } from '../shared/party/room';
import type { Person } from '../shared/venue';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { testDb } from './d1';

const T = new Date('2026-12-23T19:00:00Z');
const person = (name: string): Person => ({ id: `u-${name.toLowerCase()}`, name, picture: `https://account.example.com/${name}.webp` });
const phone = (name: string, user: Person | null = null): Who => ({ secret: `phone${name}secret0000`, user, tv: false });
const ann = person('Ann');
const zed = person('Zed');
const ctx0 = { now: T, rand: Math.random };

function rng(seed = 11) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** A real snap of a battle a few seconds in, as it arrives (JSON). */
function realSnap(): Snap {
  const g = createGame(partySetup({ map: PARTY_SETTINGS.map, teams: false, bots: 'normal', seats: [null, null, null, null] }, 5));
  const events = [];
  // Half a minute: long enough for the computer players to have sent troops.
  for (let i = 0; i < 600; i++) {
    step(g);
    events.push(...g.events);
    g.events.length = 0;
  }
  return JSON.parse(JSON.stringify(toSnap(g, events))) as Snap;
}

// ---------- the room's rules, without a venue ----------

function evening(names: string[]) {
  const rand = rng();
  const annPhone = phone('Ann', ann);
  let d = createRoom({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! }, { now: T, rand });
  const people = [annPhone, ...names.map((n) => phone(n))];
  const here = new Set(people);
  let t = T.getTime();
  const online = () => new Set([...here].flatMap((w) => d.seats.find((s) => s.secrets.includes(w.secret!))?.key ?? []));
  const ctx = (): RoomCtx => ({ now: new Date(t), rand, online: online(), tvs: 0 });
  const send = (who: Who, msg: ClientMessage): RoomChange => {
    const c = applyMessage(d, who, msg, ctx());
    if ('data' in c) d = c.data;
    return c;
  };
  for (const [i, n] of names.entries()) send(people[i + 1]!, { t: 'join', name: n });
  const look = (who: Who) => view(d, who, { ...ctx(), watching: 0 });
  return {
    people,
    get d() {
      return d;
    },
    set d(n: RoomData) {
      d = n;
    },
    send,
    ctx,
    wait: (ms: number) => void (t += ms),
    battle: () => d.now!.data as PartyBattle,
    pv: (who: Who) => look(who).activity!.view as PartyView,
    key: (who: Who) => look(who).you!,
    /** The host seats everyone still standing (Blue, Red, then the right halves) and starts the troops step. */
    seatAll: () => {
      expect(send(annPhone, { t: 'act', m: { t: 'fill' } })).not.toHaveProperty('error');
      expect(send(annPhone, { t: 'act', m: { t: 'start' } })).not.toHaveProperty('error');
    },
  };
}

describe('Bannerfall in a room: picking seats', () => {
  it('starts with everyone standing, and lets each player sit in an empty seat in play', () => {
    const e = evening(['Ben']);
    const [a, b] = e.people as [Who, Who];
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    expect(e.battle()).toMatchObject({ phase: 'seats', teams: false, deadline: null });
    expect(e.battle().seats).toEqual([null, null, null, null]);
    expect(e.pv(a)).toMatchObject({ you: null, playing: true, timeLeft: null });
    expect(e.pv(a).standing.map((p) => p.name)).toEqual(['Ann', 'Ben']);
    // One on one has only each side's left half.
    expect(e.send(b, { t: 'act', m: { t: 'sit', seat: 1 } })).toEqual({ error: 'That seat isn’t in this battle.' });
    expect(e.send(b, { t: 'act', m: { t: 'sit', seat: 2 } })).not.toHaveProperty('error');
    expect(e.pv(b)).toMatchObject({ you: 2, playing: true });
    expect(e.pv(a).standing.map((p) => p.name)).toEqual(['Ann']);
    // Taken.
    expect(e.send(a, { t: 'act', m: { t: 'sit', seat: 2 } })).toEqual({ error: 'That seat is taken.' });
    e.send(a, { t: 'act', m: { t: 'sit', seat: 0 } });
    expect(e.battle().seats.map((s) => s?.name ?? null)).toEqual(['Ann', null, 'Ben', null]);
    expect(e.battle().standing).toEqual([]);
  });

  it('checks every message', () => {
    const e = evening(['Ben']);
    const [a, b] = e.people as [Who, Who];
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    for (const m of [
      { t: 'sit', seat: 4 },
      { t: 'sit', seat: -1 },
      { t: 'sit', seat: 1.5 },
      { t: 'sit', seat: '0' },
      { t: 'sit' },
      { t: 'teams', teams: 'yes' },
      { t: 'wave' },
      'sit',
      null,
    ])
      expect(e.send(b, { t: 'act', m })).toEqual({ error: 'That message didn’t make sense.' });
    expect(bannerfallActivity.parse({ t: 'sit', seat: 3 })).toEqual({ t: 'sit', seat: 3 });
    expect(bannerfallActivity.parse({ t: 'start', extra: 'x' })).toEqual({ t: 'start' });
    expect(bannerfallActivity.parse({ t: 'teams', teams: true })).toEqual({ t: 'teams', teams: true });
    // Troops wait for the troops step.
    expect(e.send(b, { t: 'act', m: { t: 'ready' } })).toEqual({ error: 'Pick your seat first.' });
  });

  it('lets a player move to an empty seat or stand up, never into a taken one', () => {
    const e = evening(['Ben', 'Cat']);
    const [a, b, c] = e.people as [Who, Who, Who];
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    expect(e.battle().teams).toBe(true);
    e.send(a, { t: 'act', m: { t: 'sit', seat: 0 } });
    e.send(b, { t: 'act', m: { t: 'sit', seat: 1 } });
    // Ann moves to Red's right half (the horn); her old seat is free, and Cat takes it.
    e.send(a, { t: 'act', m: { t: 'sit', seat: 3 } });
    expect(e.battle().seats.map((s) => s?.name ?? null)).toEqual([null, 'Ben', null, 'Ann']);
    e.send(c, { t: 'act', m: { t: 'sit', seat: 0 } });
    expect(e.send(c, { t: 'act', m: { t: 'sit', seat: 3 } })).toEqual({ error: 'That seat is taken.' });
    // Sitting where you are changes nothing; standing up puts you back with those picking.
    const before = e.battle();
    expect(e.send(c, { t: 'act', m: { t: 'sit', seat: 0 } })).not.toHaveProperty('error');
    expect(e.battle()).toEqual(before);
    e.send(b, { t: 'act', m: { t: 'stand' } });
    expect(e.battle().seats.map((s) => s?.name ?? null)).toEqual(['Cat', null, null, 'Ann']);
    expect(e.pv(b)).toMatchObject({ you: null, playing: true });
    expect(e.pv(b).standing.map((p) => p.name)).toEqual(['Ben']);
  });

  it('keeps watchers out of the seats', () => {
    const e = evening(['Ben']);
    const a = e.people[0]!;
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    const dan = phone('Dan');
    e.send(dan, { t: 'join', name: 'Dan' });
    expect(e.pv(dan)).toMatchObject({ you: null, playing: false });
    expect(e.send(dan, { t: 'act', m: { t: 'sit', seat: 0 } })).toEqual({ error: 'You’re watching this battle.' });
    expect(e.send(dan, { t: 'act', m: { t: 'stand' } })).toEqual({ error: 'You’re watching this battle.' });
  });

  it('frees the seat of a player who leaves; with nobody left it’s over', () => {
    const e = evening(['Ben', 'Cat']);
    const [a, b, c] = e.people as [Who, Who, Who];
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    e.send(b, { t: 'act', m: { t: 'sit', seat: 2 } });
    e.send(b, { t: 'leave' });
    expect(e.battle().seats).toEqual([null, null, null, null]);
    expect(e.send(a, { t: 'act', m: { t: 'sit', seat: 2 } })).not.toHaveProperty('error');
    // Cat leaves while still standing: she's gone from those picking too.
    e.send(c, { t: 'leave' });
    expect(e.battle().standing).toEqual([]);
    expect(e.battle().phase).toBe('seats');
  });

  it('lets only the host switch sides, seat the rest and start, and only once everyone has a seat', () => {
    const e = evening(['Ben']);
    const [a, b] = e.people as [Who, Who];
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: { ...PARTY_SETTINGS, bots: 'hard' } });
    for (const m of [{ t: 'teams', teams: true }, { t: 'fill' }, { t: 'start' }]) expect(e.send(b, { t: 'act', m })).toEqual({ error: 'Only the host can do that.' });
    e.send(b, { t: 'act', m: { t: 'sit', seat: 0 } });
    expect(e.send(a, { t: 'act', m: { t: 'start' } })).toEqual({ error: 'Everyone needs a seat first.' });
    // Two on two: Ann takes Blue's right half beside Ben, and Red is two computers.
    e.send(a, { t: 'act', m: { t: 'teams', teams: true } });
    e.send(a, { t: 'act', m: { t: 'sit', seat: 1 } });
    expect(partySetup(e.pv(a), 1).seats.map((s) => [s.side, s.bot ?? s.name])).toEqual([
      [0, 'Ben'],
      [0, 'Ann'],
      [1, 'hard'],
      [1, 'hard'],
    ]);
    // Back to one on one: the right halves are freed, so Ann stands again.
    e.send(a, { t: 'act', m: { t: 'teams', teams: false } });
    expect(e.battle().seats.map((s) => s?.name ?? null)).toEqual(['Ben', null, null, null]);
    expect(e.battle().standing!.map((p) => p.name)).toEqual(['Ann']);
    // Seat the rest: Ann goes to the first empty seat, Red.
    e.send(a, { t: 'act', m: { t: 'fill' } });
    expect(e.battle().seats.map((s) => s?.name ?? null)).toEqual(['Ben', null, 'Ann', null]);
    expect(e.send(a, { t: 'act', m: { t: 'start' } })).not.toHaveProperty('error');
    expect(e.battle()).toMatchObject({ phase: 'troops', standing: [] });
    expect(e.pv(a).timeLeft).toBe(TROOPS_MS);
    // The seats are set now.
    expect(e.send(b, { t: 'act', m: { t: 'sit', seat: 2 } })).toEqual({ error: 'The seats are set.' });
    expect(e.send(a, { t: 'act', m: { t: 'teams', teams: true } })).toEqual({ error: 'The seats are set.' });
  });

  it('plays three or four two on two, and won’t switch them to one on one', () => {
    const e = evening(['Ben', 'Cat']);
    const a = e.people[0]!;
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    expect(e.battle().teams).toBe(true);
    expect(e.send(a, { t: 'act', m: { t: 'teams', teams: false } })).toEqual({ error: 'Three or four players play two on two.' });
  });

  it('lets a host who isn’t playing run the seats', () => {
    const e = evening(['Ben', 'Cat', 'Dan', 'Eve']);
    const [a, b] = e.people as [Who, Who];
    // Five here: Ben, Cat, Dan and Eve opt in; Ann hosts without playing.
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    expect(e.d.signup).toBeTruthy();
    for (const p of e.people.slice(1)) e.send(p, { t: 'in' });
    expect(e.send(a, { t: 'go' })).not.toHaveProperty('error');
    expect(e.pv(a)).toMatchObject({ playing: false });
    expect(e.send(a, { t: 'act', m: { t: 'sit', seat: 0 } })).toEqual({ error: 'You’re watching this battle.' });
    e.send(b, { t: 'act', m: { t: 'sit', seat: 3 } });
    e.seatAll();
    expect(e.battle().seats.map((s) => s?.name ?? null)).toEqual(['Cat', 'Eve', 'Dan', 'Ben']);
  });
});

describe('Bannerfall in a room', () => {
  it('seats players where they sit, two on two from three, computer players in the rest', () => {
    const e = evening(['Ben', 'Cat']);
    const [a, b, c] = e.people as [Who, Who, Who];
    expect(e.send(a, { t: 'pick', activity: 'bannerfall', settings: { map: 'crossroads', teams: false, bots: 'hard' } })).not.toHaveProperty('error');
    e.send(c, { t: 'act', m: { t: 'sit', seat: 1 } });
    e.seatAll();
    const d = e.battle();
    expect(d).toMatchObject({ phase: 'troops', teams: true, map: 'crossroads', run: 0 });
    // Blue left, Blue right, Red left, Red right: Ann, Cat, Ben, a computer.
    expect(d.seats.map((s) => s?.key ?? null)).toEqual([e.key(a), e.key(c), e.key(b), null]);
    const setup = partySetup(e.pv(a), 1);
    expect(setup.seats.map((s) => s.bot ?? null)).toEqual([null, null, null, 'hard']);
    expect(setup.seats.map((s) => s.side)).toEqual([0, 0, 1, 1]);
    expect(setup.seats[3]!.name).toBe('Hard computer');
  });

  it('plays one person against the computer, one on one or two on two as set', () => {
    const e = evening([]);
    const a = e.people[0]!;
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    e.seatAll();
    expect(e.battle().seats.map((s) => s?.name ?? null)).toEqual(['Ann', null, null, null]);
    expect(partySetup(e.pv(a), 1).seats.map((s) => s.bot ?? null)).toEqual([null, 'normal']);
    e.send(a, { t: 'end' });
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: { ...PARTY_SETTINGS, teams: true } });
    e.seatAll();
    expect(partySetup(e.pv(a), 1).seats).toHaveLength(4);
  });

  it('takes each player’s troops, starts once everyone is ready, and counts the winning side’s wins', () => {
    const e = evening(['Ben']);
    const [a, b] = e.people as [Who, Who];
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    e.seatAll();
    expect(e.pv(a).timeLeft).toBe(TROOPS_MS);
    // Tidied: six different real troops.
    e.send(b, { t: 'act', m: { t: 'troops', troops: ['champion', 'champion', 'farmhand', 'wizard', 'sapper'] } });
    const troops = e.battle().seats[2]!.troops;
    expect(troops).toHaveLength(6);
    expect(new Set(troops).size).toBe(6);
    expect(troops).toEqual(expect.arrayContaining(['champion', 'sapper']));
    expect(e.pv(a).seats[2]!.troops).toEqual(troops);
    expect(e.send(a, { t: 'act', m: { t: 'troops', troops: 'all' } })).toEqual({ error: 'That message didn’t make sense.' });
    e.send(a, { t: 'act', m: { t: 'ready' } });
    expect(e.send(a, { t: 'act', m: { t: 'troops', troops: ['knight'] } })).toEqual({ error: 'You’re ready: your troops are set.' });
    expect(e.battle().phase).toBe('troops');
    e.send(b, { t: 'act', m: { t: 'ready' } });
    expect(e.battle().phase).toBe('battle');
    expect(e.pv(a).timeLeft).toBeNull();
    expect(e.send(b, { t: 'act', m: { t: 'ready' } })).toEqual({ error: 'The battle has started.' });

    // The runner's word: an end before it began counts for nothing; then it begins, and Red wins.
    const early = bannerfallActivity.runner!(e.battle(), { t: 'over', winner: 1 }, ctx0);
    expect(early).toEqual({ data: e.battle() });
    const begun = bannerfallActivity.runner!(e.battle(), { t: 'begin', seat: e.key(a) }, ctx0) as { data: PartyBattle };
    expect(begun.data).toMatchObject({ run: 1, runBy: e.key(a) });
    const over = bannerfallActivity.runner!(begun.data, { t: 'over', winner: 1 }, ctx0) as { data: PartyBattle };
    expect(bannerfallActivity.result(over.data)).toEqual({ winners: [e.key(b)] });
    // Once it's over, more from the runner changes nothing.
    expect(bannerfallActivity.runner!(over.data, { t: 'over', winner: 0 }, ctx0)).toEqual({ data: over.data });
  });

  it('names everyone on the winning side in two on two', () => {
    const e = evening(['Ben', 'Cat', 'Dan']);
    const [a, , c] = e.people as [Who, Who, Who];
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    e.seatAll();
    const d = { ...e.battle(), phase: 'over' as const, winner: 0 as const };
    expect(bannerfallActivity.result(d)!.winners.sort()).toEqual([e.key(a), e.key(c)].sort());
  });

  it('starts the battle when the troops step runs out, with what each player sent', () => {
    const e = evening(['Ben']);
    const a = e.people[0]!;
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    // Picking seats has no clock.
    e.wait(10 * TROOPS_MS);
    expect(timeout(e.d, e.ctx())).toBeNull();
    e.seatAll();
    e.wait(TROOPS_MS - 1);
    expect(timeout(e.d, e.ctx())).toBeNull();
    e.wait(1);
    const c = timeout(e.d, e.ctx()) as { data: RoomData };
    e.d = c.data;
    expect(e.battle().phase).toBe('battle');
    expect(e.battle().seats[0]!.troops).toEqual(DEFAULT_LOADOUT);
  });

  it('plays a player who leaves by computer; with nobody left it’s over and nobody wins', () => {
    const e = evening(['Ben', 'Cat']);
    const [a, b, c] = e.people as [Who, Who, Who];
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    e.seatAll();
    const ben = e.key(b);
    e.send(a, { t: 'act', m: { t: 'ready' } });
    e.send(c, { t: 'act', m: { t: 'ready' } });
    // Ben leaving in the troops step: the rest are ready, so it starts, his seat a computer's.
    e.send(b, { t: 'leave' });
    expect(e.battle().seats.some((s) => s?.key === ben)).toBe(false);
    expect(e.battle().phase).toBe('battle');
    expect(partySetup(e.pv(a), 1).seats.filter((s) => s.bot)).toHaveLength(2);
    // A newcomer watches.
    const dan = phone('Dan');
    e.send(dan, { t: 'join', name: 'Dan' });
    expect(e.pv(dan).you).toBeNull();
    expect(e.d.now!.players).not.toContain(e.key(dan));
    expect(e.send(dan, { t: 'act', m: { t: 'ready' } })).toEqual({ error: 'You’re watching this battle.' });
    e.send(a, { t: 'kick', seat: e.key(c) });
    e.send(a, { t: 'host', seat: e.key(dan) });
    e.send(a, { t: 'leave' });
    expect(e.d.now!.winners).toEqual([]);
    expect(e.d.history.at(-1)!.winners).toEqual([]);
  });

  it('names nobody when the host ends it', () => {
    const e = evening(['Ben']);
    const a = e.people[0]!;
    e.send(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
    e.send(a, { t: 'end' });
    expect(e.d.now).toBeNull();
    expect(e.d.seats.every((s) => s.wins === 0)).toBe(true);
  });

  it('checks the settings', () => {
    expect(parsePartySettings({ map: 'crossroads', teams: true, bots: 'lord' })).toEqual({ map: 'crossroads', teams: true, bots: 'lord' });
    expect(parsePartySettings({ map: 'atlantis', teams: true, bots: 'lord' })).toBeNull();
    expect(parsePartySettings({ map: 'crossroads', teams: 'yes', bots: 'lord' })).toBeNull();
    expect(parsePartySettings({ map: 'crossroads', teams: false, bots: 'god' })).toBeNull();
    expect(bannerfallActivity).toMatchObject({ runsOn: 'page', joinMidway: false, needsTv: false, players: { min: 1, max: 4 } });
  });
});

describe('the runner’s snaps', () => {
  it('takes a real snap and drops broken or oversized ones', () => {
    const snap = realSnap();
    expect(snap.units.length + snap.events.length).toBeGreaterThan(0);
    expect(parseRunnerSnap(snap)).not.toBeNull();
    const p = snap.players[0]!;
    const broken: unknown[] = [
      null,
      'snap',
      { ...snap, map: 'atlantis' },
      { ...snap, buildings: snap.buildings.slice(1) },
      { ...snap, units: [[1, 99, 0, 1, 1, 1, 1, 0]] },
      { ...snap, players: [{ ...p, name: 'x'.repeat(41) }] },
      { ...snap, players: [{ ...p, slot: 5 }] },
      { ...snap, players: [{ ...p, powers: ['nuke'] }] },
      { ...snap, players: [{ ...p, bot: 'god' }] },
      { ...snap, events: [{ kind: 'meteor' }] },
      { ...snap, events: [{ kind: 'send', x: { deep: true } }] },
      { ...snap, events: Array.from({ length: 61 }, () => ({ kind: 'heal', x: 1, y: 1 })) },
      { ...snap, sides: [{ cd: {} }, snap.sides[1]] },
      { ...snap, pad: 'y'.repeat(SNAP_MAX) },
    ];
    for (const b of broken) expect(parseRunnerSnap(b)).toBeNull();
  });
});

// ---------- the room in a venue, with pages ----------

function page(who: Who) {
  const got: ServerMessage[] = [];
  const s: PartySocket = { who, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game as RoomView;
  const streamed = () => got.filter((m): m is Extract<ServerMessage, { t: 's' }> => m.t === 's');
  const pv = () => last().activity!.view as PartyView;
  return { s, got, last, streamed, pv };
}
type Page = ReturnType<typeof page>;

/** Ann (the host) and Ben play, a TV and Wes watch; the host seats them, both are ready, so the battle is on. */
async function venue() {
  let data: RoomData | null = null;
  const sockets: PartySocket[] = [];
  const host = new PartyHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db: testDb().db,
    alarmAt: () => {},
    now: () => T,
    rand: rng(3),
    every: () => () => {},
  });
  const a = page(phone('Ann', ann));
  await host.create({ code: 'BRKTMP', opener: ann, secret: a.s.who.secret! });
  const open = (p: Page) => {
    sockets.push(p.s);
    host.welcome(p.s);
    return p;
  };
  const close = (p: Page) => {
    sockets.splice(sockets.indexOf(p.s), 1);
    host.left();
  };
  const say = (p: Page, m: unknown) => host.message(p.s, JSON.stringify(m));
  open(a);
  const b = open(page(phone('Ben')));
  await say(b, { t: 'join', name: 'Ben' });
  const tv = open(page({ secret: null, user: zed, tv: true }));
  await say(a, { t: 'pick', activity: 'bannerfall', settings: PARTY_SETTINGS });
  const watcher = open(page(phone('Wes')));
  await say(a, { t: 'act', m: { t: 'fill' } });
  await say(a, { t: 'act', m: { t: 'start' } });
  await say(a, { t: 'act', m: { t: 'ready' } });
  await say(b, { t: 'act', m: { t: 'ready' } });
  return { host, a, b, tv, watcher, open, close, say, data: () => data! };
}

describe('Bannerfall in a venue', () => {
  it('runs on the host’s page, and shows every page the same seats with nothing secret', async () => {
    const r = await venue();
    expect(r.a.last().runner).toBe(true);
    expect([r.b, r.tv, r.watcher].map((p) => p.last().runner)).toEqual([false, false, false]);
    expect(r.a.pv()).toMatchObject({ phase: 'battle', you: 0 });
    expect(r.b.pv().you).toBe(2);
    expect(r.tv.pv().you).toBeNull();
    expect(r.watcher.pv().you).toBeNull();
    expect(r.tv.pv().seats).toEqual(r.a.pv().seats);
    for (const p of [r.a, r.b, r.tv, r.watcher]) {
      const text = JSON.stringify(p.got);
      expect(text).not.toContain('u-ann');
      expect(text).not.toContain('u-zed');
      expect(text).not.toContain('secret0000');
    }
  });

  it('passes asks only to the runner, with the seat that sent them, and drops bad ones and non-players’', async () => {
    const r = await venue();
    const ben = r.b.last().you!;
    await r.say(r.b, { t: 's', m: { kind: 'send', troop: 'knight', x: 30, y: 120 } });
    expect(r.a.streamed()).toEqual([{ t: 's', from: ben, m: { kind: 'send', troop: 'knight', x: 30, y: 120 } }]);
    for (const p of [r.b, r.tv, r.watcher]) expect(p.streamed()).toEqual([]);
    // Malformed: dropped.
    await r.say(r.b, { t: 's', m: { kind: 'send', troop: 'dragon', x: 30, y: 120 } });
    await r.say(r.b, { t: 's', m: { kind: 'catapult', x: 500, y: 2 } });
    await r.say(r.b, { t: 's', m: 'rally' });
    // From someone not playing: dropped.
    await r.say(r.watcher, { t: 's', m: { kind: 'rally' } });
    await r.say(r.tv, { t: 's', m: { kind: 'rally' } });
    await r.say(r.b, { t: 's', m: { kind: 'rally' } });
    expect(r.a.streamed().map((m) => m.m)).toEqual([{ kind: 'send', troop: 'knight', x: 30, y: 120 }, { kind: 'rally' }]);
    expect(r.a.streamed().every((m) => m.from === ben)).toBe(true);
    for (const p of [r.b, r.tv, r.watcher]) expect(p.streamed()).toEqual([]);
  });

  it('passes the runner’s snaps to everyone else but not back to it, never saved, and drops bad ones', async () => {
    const r = await venue();
    const snap = realSnap();
    const saved = r.data().version;
    await r.say(r.a, { t: 's', m: snap });
    for (const p of [r.b, r.tv, r.watcher]) expect(p.streamed()).toEqual([{ t: 's', from: null, m: snap }]);
    expect(r.a.streamed()).toEqual([]);
    expect(r.data().version).toBe(saved);
    // Broken snaps, an ask from the runner (its own seat plays on its page), and a player's page sending a snap: dropped.
    await r.say(r.a, { t: 's', m: { ...snap, units: [['x']] } });
    await r.say(r.a, { t: 's', m: { kind: 'rally' } });
    await r.say(r.b, { t: 's', m: snap });
    for (const p of [r.b, r.tv, r.watcher]) expect(p.streamed()).toHaveLength(1);
    expect(r.a.streamed()).toEqual([]);
  });

  it('takes the end only from the runner, and gives the winning side its wins', async () => {
    const r = await venue();
    await r.say(r.a, { t: 'run', m: { t: 'begin', seat: r.a.last().you } });
    expect(r.b.pv()).toMatchObject({ run: 1, runBy: 'Ann' });
    await r.say(r.b, { t: 'run', m: { t: 'over', winner: 1 } });
    expect(r.b.pv().phase).toBe('battle');
    await r.say(r.a, { t: 'run', m: { t: 'over', winner: 'red' } });
    expect(r.a.got.at(-2)).toEqual({ t: 'error', message: 'That message didn’t make sense.' });
    await r.say(r.a, { t: 'run', m: { t: 'over', winner: 1 } });
    expect(r.tv.pv()).toMatchObject({ phase: 'over', winner: 1 });
    const ben = r.b.last().you!;
    expect(r.b.last().activity!.winners).toEqual([ben]);
    expect(r.b.last().seats.find((s) => s.key === ben)!.wins).toBe(1);
    expect(r.b.last().seats.find((s) => s.key === r.a.last().you)!.wins).toBe(0);
    expect(r.data().now!.ranBy).toEqual(['u-ann']);
    expect(r.data().history.at(-1)).toMatchObject({ id: 'bannerfall', winners: ['Ben'] });
  });

  it('moves to another player’s page when the runner’s goes, and the battle starts again there', async () => {
    const r = await venue();
    await r.say(r.a, { t: 'run', m: { t: 'begin', seat: r.a.last().you } });
    const a2 = page(r.a.s.who);
    r.close(r.a);
    expect(r.b.last().runner).toBe(true);
    // Ben's page begins again: the battle's second start.
    await r.say(r.b, { t: 'run', m: { t: 'begin', seat: r.b.last().you } });
    expect(r.tv.pv()).toMatchObject({ run: 2, runBy: 'Ben', phase: 'battle' });
    // Ann's page back: Ben's keeps running it, and anything from hers is only a player's.
    r.open(a2);
    expect(a2.last().runner).toBe(false);
    expect(r.b.last().runner).toBe(true);
    await r.say(a2, { t: 'run', m: { t: 'over', winner: 0 } });
    await r.say(a2, { t: 's', m: realSnap() });
    expect(r.tv.pv().phase).toBe('battle');
    expect(r.tv.streamed()).toEqual([]);
    // Asks go to the new runner now, Ann's too, and snaps come from it.
    await r.say(a2, { t: 's', m: { kind: 'rally' } });
    expect(r.b.streamed().at(-1)).toEqual({ t: 's', from: a2.last().you, m: { kind: 'rally' } });
    await r.say(r.b, { t: 's', m: realSnap() });
    expect(a2.streamed()).toHaveLength(1);
    // Nobody's page left: waiting.
    r.close(r.b);
    r.close(a2);
    expect(r.tv.last().activity!.runnerHere).toBe(false);
  });
});
