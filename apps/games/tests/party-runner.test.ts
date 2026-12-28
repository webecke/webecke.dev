/**
 * Webecke Party's parts for games that need more than Tuned In: a game run by the lead TV
 * or a player's page (its runner), the stream, the server clock and records
 * (shared/party/activity.ts, worker/party/host.ts). A made-up game plays each part.
 */
import { describe, expect, it, onTestFinished } from 'vitest';
import { ACTIVITIES, ACTIVITY_IDS } from '../shared/party/activities';
import { placesOf, type Activity, type Heard, type RunsOn } from '../shared/party/activity';
import { RESUME_MS, parseClientMessage, type RoomView, type ServerMessage } from '../shared/party/online';
import type { RoomData, Who } from '../shared/party/room';
import type { Person } from '../shared/venue';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { testDb } from './d1';

const T = new Date('2026-12-23T19:00:00Z');

interface Fake {
  players: string[];
  /** What the runner last said. */
  show: string;
  winners: string[] | null;
  /** Where each player is: changed quietly by the stream. */
  pos: Record<string, number>;
  ticks: number;
}

type Mode = { runsOn: 'tv' | 'page'; quietClock?: boolean; runsNow?: (d: Fake) => RunsOn; clockMs?: (d: Fake) => number };
const mode: Mode = { runsOn: 'tv' };

const fake: Activity<Fake, null, { t: 'poke' }> = {
  id: 'tuned', // any game's id: plays aren't counted here
  name: 'Fake',
  players: { min: 1, max: 8 },
  get needsTv() {
    return mode.runsOn === 'tv';
  },
  joinMidway: true,
  get runsOn() {
    return mode.runsOn;
  },
  runsNow: (d) => mode.runsNow?.(d) ?? mode.runsOn,
  settings: { initial: null, parse: () => null },
  start: ({ players }) => ({ data: { players: players.map((p) => p.key), show: '', winners: null, pos: {}, ticks: 0 } }),
  parse: (raw) => ((raw as { t?: string })?.t === 'poke' ? { t: 'poke' } : null),
  apply: (d) => ({ data: { ...d, show: 'poked' } }),
  join: (d, seat) => ({ data: { ...d, players: [...d.players, seat.key] } }),
  leave: (d, seat) => ({ data: { ...d, players: d.players.filter((k) => k !== seat) } }),
  deadline: () => null,
  timeout: () => null,
  view: (d, looking) => ({ show: d.show, ticks: d.ticks, pos: d.pos, runner: looking.runner }),
  result: (d) => (d.winners ? { winners: d.winners } : null),
  runner(d, raw) {
    const m = raw as { show?: unknown; winners?: unknown };
    if (Array.isArray(m?.winners)) return { data: { ...d, winners: m.winners.filter((k): k is string => typeof k === 'string') } };
    if (typeof m?.show === 'string') return { data: { ...d, show: m.show } };
    return { error: 'That made no sense.' };
  },
  stream: {
    player: { parse: (raw) => (typeof (raw as { x?: unknown })?.x === 'number' ? raw : null), to: 'runner' },
    runner: { parse: (raw) => (typeof (raw as { snap?: unknown })?.snap === 'number' ? raw : null), to: 'players' },
    hear(d, seat, m): Heard<Fake> {
      const x = (m as { x: number }).x;
      // Too far: back where you were, said only to you.
      if (Math.abs(x - (d.pos[seat] ?? 0)) > 10) return { send: [{ to: { seat }, m: { warp: d.pos[seat] ?? 0 } }] };
      return { data: { ...d, pos: { ...d.pos, [seat]: x } }, quiet: true };
    },
  },
  clock: {
    get ms() {
      return mode.clockMs ?? 100;
    },
    running: (d) => d.ticks < 3,
    tick: (d) => ({ data: { ...d, ticks: d.ticks + 1 }, quiet: mode.quietClock, send: [{ to: 'everyone', m: { tick: d.ticks + 1 } }] }),
  },
  records: (d, game) =>
    d.players.map((seat) => ({
      seat,
      sql: 'insert or ignore into fake_records (user_id, game, won) values (?, ?, ?)',
      values: [`${game.code}:${game.game}`, d.winners?.includes(seat) ? 1 : 0],
    })),
};

// The made-up game, on the shelf for this file only (each test file loads its own modules).
(ACTIVITY_IDS as unknown as string[]).push('fake');
(ACTIVITIES as unknown as Record<string, Activity<any, any, any>>).fake = fake;

const person = (name: string): Person => ({ id: `u-${name.toLowerCase()}`, name, picture: null });
const ann = person('Ann');
const zed = person('Zed');
const phone = (name: string, user: Person | null = null): Who => ({ secret: `phone${name}secret0000`, user, tv: false });

function page(who: Who) {
  const got: ServerMessage[] = [];
  const s: PartySocket = { who, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game as RoomView;
  const streamed = () => got.filter((m): m is Extract<ServerMessage, { t: 's' }> => m.t === 's');
  return { s, got, last, streamed };
}

async function room(db = testDb().db) {
  let data: RoomData | null = null;
  const sockets: PartySocket[] = [];
  const clocks: { ms: number; fn: () => void; on: boolean }[] = [];
  let t = T.getTime();
  let alarm: number | null = null;
  const host = new PartyHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db,
    alarmAt: (at) => void (alarm = at),
    now: () => new Date(t),
    rand: Math.random,
    every: (ms, fn) => {
      const c = { ms, fn, on: true };
      clocks.push(c);
      return () => void (c.on = false);
    },
  });
  const a = page(phone('Ann', ann));
  await host.create({ code: 'BRKTMP', opener: ann, secret: a.s.who.secret! });
  const open = (p: ReturnType<typeof page>) => {
    sockets.push(p.s);
    host.welcome(p.s);
    return p;
  };
  const close = (p: ReturnType<typeof page>) => {
    sockets.splice(sockets.indexOf(p.s), 1);
    host.left();
  };
  const say = (p: ReturnType<typeof page>, m: unknown) => host.message(p.s, JSON.stringify(m));
  open(a);
  const wait = (ms: number) => void (t += ms);
  return { host, sockets, clocks, a, open, close, say, wait, alarm: () => alarm, data: () => data! };
}

const tv = (user: Person) => page({ secret: null, user, tv: true });
const view = (p: ReturnType<typeof page>) => p.last().activity!.view as { show: string; ticks: number; pos: Record<string, number>; runner: boolean };

describe('a game the lead TV runs', () => {
  it('is run by the first TV, takes only its word, and moves to another TV when it goes', async () => {
    mode.runsOn = 'tv';
    const r = await room();
    const b = r.open(page(phone('Ben')));
    await r.say(b, { t: 'join', name: 'Ben' });
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    expect(r.a.got.at(-2)).toEqual({ t: 'error', message: 'Fake needs a TV. Open this room on one first.' });

    const tv1 = r.open(tv(ann));
    const tv2 = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    expect(tv1.last()).toMatchObject({ runner: true, activity: { runnerHere: true } });
    expect(view(tv1).runner).toBe(true);
    expect(tv2.last().runner).toBe(false);
    expect(r.a.last().runner).toBe(false);

    // Only the runner's word counts.
    await r.say(tv2, { t: 'run', m: { show: 'from the other TV' } });
    await r.say(b, { t: 'run', m: { show: 'from a phone' } });
    expect(view(r.a).show).toBe('');
    await r.say(tv1, { t: 'run', m: { show: 'round 1' } });
    expect(view(r.a).show).toBe('round 1');
    await r.say(tv1, { t: 'run', m: { nonsense: true } });
    expect(tv1.got.at(-2)).toEqual({ t: 'error', message: 'That made no sense.' });

    // The lead TV goes: the other takes over.
    r.close(tv1);
    expect(tv2.last().runner).toBe(true);
    await r.say(tv2, { t: 'run', m: { show: 'round 2' } });
    expect(view(b).show).toBe('round 2');
    r.close(tv2);
    expect(r.a.last().activity!.runnerHere).toBe(false);

    // A TV back finishes it: its winners get their wins, and both TVs' accounts are kept with the game.
    const tv3 = r.open(tv(zed));
    expect(tv3.last().runner).toBe(true);
    await r.say(tv3, { t: 'run', m: { winners: [r.a.last().you, 'nobody'] } });
    expect(r.a.last().activity!.winners).toEqual([r.a.last().you]);
    expect(r.a.last().seats.find((s) => s.key === r.a.last().you)!.wins).toBe(1);
    expect(r.data().now!.ranBy).toEqual(['u-ann', 'u-zed']);
    expect(JSON.stringify(r.a.got)).not.toContain('u-zed');
    // Over: nobody runs it any more.
    await r.say(tv3, { t: 'run', m: { show: 'late' } });
    expect(tv3.last().runner).toBe(false);
  });
});

describe('a game a player’s page runs', () => {
  it('is run by the host’s page when they play, else by another player’s', async () => {
    mode.runsOn = 'page';
    const r = await room();
    const b = r.open(page(phone('Ben')));
    await r.say(b, { t: 'join', name: 'Ben' });
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    expect(r.a.last().runner).toBe(true);
    expect(b.last().runner).toBe(false);
    r.close(r.a);
    expect(b.last().runner).toBe(true);
    await r.say(b, { t: 'run', m: { show: 'Ben runs it' } });
    expect(view(b).show).toBe('Ben runs it');
  });
});

describe('the stream', () => {
  it('passes players’ messages to the runner and the runner’s to players, never saved', async () => {
    mode.runsOn = 'tv';
    const r = await room();
    const b = r.open(page(phone('Ben')));
    await r.say(b, { t: 'join', name: 'Ben' });
    const lead = r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    const watcher = r.open(page(phone('Wes')));
    const saved = r.data().version;
    const ben = b.last().you!;

    await r.say(b, { t: 's', m: { x: 4 } });
    expect(lead.streamed()).toEqual([{ t: 's', from: ben, m: { x: 4 } }]);
    expect(r.a.streamed()).toEqual([]);
    // The rules heard it, quietly: it's in memory (the next view shows it), not saved.
    expect(r.data().version).toBe(saved);
    expect((r.data().now!.data as Fake).pos).toEqual({});

    // Malformed, or from someone not playing: dropped.
    await r.say(b, { t: 's', m: { x: 'far' } });
    await r.say(watcher, { t: 's', m: { x: 1 } });
    expect(lead.streamed()).toHaveLength(1);

    // Too far a step: only Ben hears where he really is.
    await r.say(b, { t: 's', m: { x: 40 } });
    expect(b.streamed()).toEqual([{ t: 's', from: null, m: { warp: 4 } }]);
    expect(r.a.streamed()).toEqual([]);

    // The runner's snapshot goes to the players, not back to the TV or to watchers.
    await r.say(lead, { t: 's', m: { snap: 1 } });
    expect(r.a.streamed()).toEqual([{ t: 's', from: null, m: { snap: 1 } }]);
    expect(b.streamed().at(-1)).toEqual({ t: 's', from: null, m: { snap: 1 } });
    expect(watcher.streamed()).toEqual([]);
    expect(lead.streamed()).toHaveLength(2); // Ben's two good steps

    // The next saved change keeps where Ben quietly got to.
    await r.say(lead, { t: 'run', m: { show: 'saved' } });
    expect(r.data().now!.data).toMatchObject({ pos: { [ben]: 4 }, show: 'saved' });
  });

  it('parses stream and runner messages and games’ own, big ones only for them', () => {
    const big = 'x'.repeat(10_000);
    expect(parseClientMessage(JSON.stringify({ t: 's', m: { big } }), ['fake'])).toEqual({ t: 's', m: { big } });
    expect(parseClientMessage(JSON.stringify({ t: 'run', m: { big } }), ['fake'])).toEqual({ t: 'run', m: { big } });
    // The room refuses a game's own when it's big, unless the game takes them (`bigActs`): tests/party-conartists.test.ts.
    expect(parseClientMessage(JSON.stringify({ t: 'act', m: { big } }), ['fake'])).toEqual({ t: 'act', m: { big } });
    expect(parseClientMessage(JSON.stringify({ t: 'choose', activity: 'fake', settings: { big } }), ['fake'])).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 's', m: 'y'.repeat(70_000) }), ['fake'])).toBeNull();
  });
});

describe('the clock', () => {
  it('ticks while the game is on and someone is here, and stops when its rules say', async () => {
    mode.runsOn = 'tv';
    mode.quietClock = false;
    const r = await room();
    r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    expect(r.clocks).toHaveLength(1);
    expect(r.clocks[0]).toMatchObject({ ms: 100, on: true });
    await r.host.beat();
    expect(view(r.a).ticks).toBe(1);
    expect(r.a.streamed()).toEqual([{ t: 's', from: null, m: { tick: 1 } }]);
    await r.host.beat();
    await r.host.beat();
    expect(view(r.a).ticks).toBe(3);
    expect(r.clocks[0]!.on).toBe(false);
    expect(r.clocks).toHaveLength(1);
  });

  it('stops when everyone has gone, and a quiet tick isn’t saved', async () => {
    mode.runsOn = 'tv';
    mode.quietClock = true;
    const r = await room();
    const t = r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    const saved = r.data().version;
    await r.host.beat();
    expect(r.data().version).toBe(saved);
    r.close(t);
    r.close(r.a);
    await r.host.beat();
    expect(r.clocks[0]!.on).toBe(false);
    mode.quietClock = false;
  });
});

describe('a paused game', () => {
  it('stops the clock and every page’s moves, keeps the runner’s screen going, and carries on after a 3, 2, 1', async () => {
    mode.runsOn = 'tv';
    mode.quietClock = false;
    const r = await room();
    const b = r.open(page(phone('Ben')));
    await r.say(b, { t: 'join', name: 'Ben' });
    const lead = r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    await r.host.beat();
    expect(view(r.a).ticks).toBe(1);

    await r.say(r.a, { t: 'pause' });
    expect(r.a.last().activity!.paused).toEqual({ resumesIn: null });
    expect(lead.last().activity!.paused).toEqual({ resumesIn: null });
    expect(r.clocks.at(-1)!.on).toBe(false);
    expect(r.alarm()).toBeNull();
    // A beat already on its way does nothing.
    await r.host.beat();
    expect(view(r.a).ticks).toBe(1);
    // Players' controls go nowhere; the runner can still say what's on its screen, but not change the game.
    const heard = lead.streamed().length;
    await r.say(b, { t: 's', m: { x: 4 } });
    expect(lead.streamed()).toHaveLength(heard);
    await r.say(lead, { t: 's', m: { snap: 1 } });
    expect(b.streamed().at(-1)).toEqual({ t: 's', from: null, m: { snap: 1 } });
    await r.say(lead, { t: 'run', m: { show: 'moved' } });
    expect(lead.got.at(-2)).toEqual({ t: 'error', message: 'The host paused the game.' });
    await r.say(b, { t: 'act', m: { t: 'poke' } });
    expect(view(b).show).toBe('');
    // Only the host pauses and resumes.
    await r.say(b, { t: 'resume' });
    expect(b.got.at(-2)).toEqual({ t: 'error', message: 'Only the host can do that.' });

    r.wait(60_000);
    await r.say(r.a, { t: 'resume' });
    expect(r.a.last().activity!.paused).toEqual({ resumesIn: RESUME_MS });
    expect(r.alarm()).toBe(T.getTime() + 60_000 + RESUME_MS);
    r.wait(RESUME_MS);
    await r.host.tick();
    expect(r.a.last().activity!.paused).toBeNull();
    const clock = r.clocks.at(-1)!;
    expect(clock.on).toBe(true);
    await r.host.beat();
    expect(view(r.a).ticks).toBe(2);
    await r.say(b, { t: 'act', m: { t: 'poke' } });
    expect(view(b).show).toBe('poked');
  });
});

describe('records', () => {
  it('writes a row for each signed-in player when the game ends, none for guests', async () => {
    mode.runsOn = 'tv';
    const { db, raw } = testDb();
    raw.exec('create table fake_records (user_id text, game text, won integer, primary key (user_id, game))');
    const r = await room(db);
    const b = r.open(page(phone('Ben')));
    await r.say(b, { t: 'join', name: 'Ben' });
    const lead = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    await r.say(lead, { t: 'run', m: { winners: [b.last().you] } });
    expect(raw.prepare('select * from fake_records').all()).toEqual([{ user_id: 'u-ann', game: 'BRKTMP:1', won: 0 }]);
    expect(r.data().unreported).toEqual([]);
  });

  it('keeps them to try again when the database fails', async () => {
    mode.runsOn = 'tv';
    const { db, raw } = testDb();
    const r = await room(db);
    const lead = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    await r.say(lead, { t: 'run', m: { winners: [] } });
    // No table yet: the write fails, and the row waits.
    expect(r.data().unreported).toHaveLength(1);
    expect(r.data().retryAt).not.toBeNull();
    raw.exec('create table fake_records (user_id text, game text, won integer, primary key (user_id, game))');
    await r.host.report();
    expect(r.data().unreported).toEqual([]);
    expect(raw.prepare('select * from fake_records').all()).toEqual([{ user_id: 'u-ann', game: 'BRKTMP:1', won: 0 }]);
  });
});

describe('a game that runs somewhere else as it goes (runsNow)', () => {
  it('has no runner while the server runs it, then the TV, then none again', async () => {
    mode.runsOn = 'page';
    // Like Quest: the server's, until a game on the TV starts inside it ("poked"), and the server's again after.
    mode.runsNow = (d) => (d.show === 'poked' ? 'tv' : 'server');
    onTestFinished(() => void (mode.runsNow = undefined));
    const r = await room();
    const lead = r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    expect(r.a.last().activity).toMatchObject({ runsOn: 'server', runnerHere: true });
    expect(lead.last().runner).toBe(false);
    // No page runs it, so a page's run message is dropped.
    await r.say(lead, { t: 'run', m: { show: 'too soon' } });
    expect(view(r.a).show).toBe('');

    await r.say(r.a, { t: 'act', m: { t: 'poke' } });
    expect(r.a.last().activity).toMatchObject({ runsOn: 'tv', runnerHere: true });
    expect(lead.last().runner).toBe(true);
    r.close(lead);
    expect(r.a.last().activity).toMatchObject({ runsOn: 'tv', runnerHere: false });
    const back = r.open(tv(zed));
    expect(back.last().runner).toBe(true);

    // The TV's game ends: the server has it again, and the TV's word no longer counts.
    await r.say(back, { t: 'run', m: { show: 'done' } });
    expect(r.a.last().activity).toMatchObject({ runsOn: 'server', runnerHere: true });
    expect(back.last().runner).toBe(false);
    await r.say(back, { t: 'run', m: { show: 'late' } });
    expect(view(r.a).show).toBe('done');
  });

  it('runs its clock at the pace the game wants now, starting it again when that changes', async () => {
    mode.runsOn = 'tv';
    mode.quietClock = true;
    mode.clockMs = (d) => (d.ticks === 0 ? 100 : d.ticks === 1 ? 250 : 10);
    onTestFinished(() => void (mode.clockMs = undefined));
    const r = await room();
    r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'fake', settings: null });
    expect(r.clocks.map((c) => [c.ms, c.on])).toEqual([[100, true]]);
    await r.host.beat();
    expect(r.clocks.map((c) => [c.ms, c.on])).toEqual([
      [100, false],
      [250, true],
    ]);
    // Never faster than 50 ms.
    await r.host.beat();
    expect(r.clocks.at(-1)).toMatchObject({ ms: 50, on: true });
    expect(r.clocks.filter((c) => c.on)).toHaveLength(1);
  });
});

describe('places', () => {
  it('come from the result, or are its winners first and everyone else after', () => {
    expect(placesOf({ winners: ['a'], places: [['a'], ['b', 'c'], ['d']] }, ['a', 'b', 'c', 'd'])).toEqual([['a'], ['b', 'c'], ['d']]);
    expect(placesOf({ winners: ['b'] }, ['a', 'b', 'c'])).toEqual([['b'], ['a', 'c']]);
    expect(placesOf({ winners: [] }, ['a', 'b'])).toEqual([['a', 'b']]);
    expect(placesOf({ winners: ['a', 'b'] }, ['a', 'b'])).toEqual([['a', 'b']]);
  });
});
