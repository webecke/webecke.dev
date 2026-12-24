/**
 * Undertow in a Webecke Party room (shared/undertow/activity.ts): its rules through the
 * room (shared/party/room.ts), and the room in a venue (worker/party/host.ts) with fake
 * sockets and real SQLite: walking on the stream, the clock, positions, and records.
 */
import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../shared/party/activities';
import type { RoomView, ServerMessage } from '../shared/party/online';
import { activityData, applyMessage, createRoom, view, type RoomCtx, type RoomData, type Who } from '../shared/party/room';
import { TICK_MS, undertowActivity, type PartyUndertow } from '../shared/undertow/activity';
import { REVEAL_MS } from '../shared/undertow/game';
import { MAPS } from '../shared/undertow/maps';
import { DEFAULT_SETTINGS, type GameView } from '../shared/undertow/online';
import type { Person } from '../shared/venue';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { testDb } from './d1';

const { stations: STATIONS } = MAPS.station;
const spotById = (id: string) => MAPS.station.spot(id);

const T = new Date('2026-12-23T19:00:00Z').getTime();

function rng(seed = 11) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const person = (name: string): Person => ({ id: `u-${name.toLowerCase()}`, name, picture: `https://account.example.com/${name}.webp` });
const phone = (name: string, user: Person | null = null): Who => ({ secret: `phone${name}secret0000`, user, tv: false });
const TV: Who = { secret: null, user: person('Tia'), tv: true };
const ann = person('Ann');
const annPhone = phone('Ann', ann);
const benPhone = phone('Ben', person('Ben'));
const guests = ['Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal'].map((n) => phone(n));

// ---------- The room's rules, without a venue ----------

/** A room with Ann (the host, signed in), Ben (signed in) and guests, everyone here. */
function evening(n = 5) {
  const rand = rng();
  let t = T;
  let d = createRoom({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! }, { now: new Date(t), rand });
  const people = [annPhone, benPhone, ...guests].slice(0, n);
  const here = new Set<Who>(people);
  const ctx = (): RoomCtx => ({ now: new Date(t), rand, online: online(), tvs: 1 });
  const online = () => new Set([...here].flatMap((w) => d.seats.find((s) => w.secret && s.secrets.includes(w.secret))?.key ?? []));
  const send = (who: Who, msg: Parameters<typeof applyMessage>[2]) => {
    const c = applyMessage(d, who, msg, ctx());
    if ('data' in c) d = c.data;
    return c;
  };
  const ok = (who: Who, msg: Parameters<typeof applyMessage>[2]) => {
    const c = send(who, msg);
    if ('error' in c) throw new Error(`${msg.t}: ${c.error}`);
  };
  for (const [i, p] of people.entries()) if (i > 0) ok(p, { t: 'join', name: p.user?.name ?? p.secret!.slice(5, 8) });
  const look = (who: Who) => view(d, who, { ...ctx(), watching: 0 });
  const g = () => d.now!.data as PartyUndertow;
  /** Changes the game's data by hand (where people stand), as the room would keep it. */
  const edit = (fn: (g: PartyUndertow) => void) => {
    const n = structuredClone(g());
    fn(n);
    d = { ...d, now: { ...d.now!, data: n } };
  };
  /** One tick of the clock, kept as the venue would: saved, or only in memory. */
  const tick = () => {
    const h = undertowActivity.clock!.tick(g(), ctx());
    if (h?.data && !h.quiet) {
      const c = activityData(d, h.data, ctx());
      if ('data' in c) d = c.data;
    } else if (h?.data) d = { ...d, now: { ...d.now!, data: h.data } };
    return h;
  };
  const keyOf = (who: Who) => look(who).you!;
  const whoIs = (key: string) => [...people, ...here].find((w) => look(w).you === key)!;
  return {
    get d() {
      return d;
    },
    people,
    here,
    wait: (ms: number) => void (t += ms),
    now: () => t,
    ctx,
    send,
    ok,
    look,
    g,
    edit,
    tick,
    keyOf,
    whoIs,
  };
}

/** A game in play, the reveal over. */
function diving(n = 5, settings = DEFAULT_SETTINGS) {
  const e = evening(n);
  e.ok(annPhone, { t: 'pick', activity: 'undertow', settings });
  expect(e.g().phase).toBe('reveal');
  e.wait(REVEAL_MS);
  e.tick();
  expect(e.g().phase).toBe('play');
  return e;
}

const gv = (v: RoomView) => v.activity!.view as GameView;
const mimicsOf = (g: PartyUndertow) => g.players.filter((p) => p.role === 'mimic');
const diversOf = (g: PartyUndertow) => g.players.filter((p) => p.role === 'diver');

describe('Undertow on the shelf', () => {
  it('starts with everyone here, 4 to 12, and players keyed by their seat', () => {
    const few = evening(3);
    expect(few.send(annPhone, { t: 'pick', activity: 'undertow', settings: DEFAULT_SETTINGS })).toEqual({ error: 'Undertow needs at least 4 players.' });
    const e = evening(5);
    expect(e.send(annPhone, { t: 'pick', activity: 'undertow', settings: { ...DEFAULT_SETTINGS, mimics: 2 } })).toEqual({ error: 'Too many Mimics for 5 players: 1 at most.' });
    e.ok(annPhone, { t: 'pick', activity: 'undertow', settings: { ...DEFAULT_SETTINGS, tasks: 3, bells: 2 } });
    const g = e.g();
    expect(g.players.map((p) => p.key)).toEqual(e.d.seats.map((s) => s.key));
    expect(g.players.every((p) => p.id === p.key)).toBe(true);
    expect(mimicsOf(g)).toHaveLength(1);
    expect(g.players.every((p) => p.tasks.length === 3 && p.bells === 2)).toBe(true);
    expect(new Set(g.players.map((p) => p.suit)).size).toBe(5);
    expect(JSON.stringify(g)).not.toContain('u-ann');
    expect(undertowActivity.players).toEqual({ min: 4, max: 12 });
    expect(undertowActivity.joinMidway).toBe(false);
  });

  it('takes only the dive’s own messages: the room does the lobby, walking goes on the stream', () => {
    const p = undertowActivity.parse;
    expect(p({ t: 'kill', key: 'abc123' })).toEqual({ t: 'kill', key: 'abc123' });
    expect(p({ t: 'chat', text: '  it was   pink ' })).toEqual({ t: 'chat', text: 'it was pink' });
    expect(p({ t: 'leave' })).toEqual({ t: 'leave' });
    for (const m of [
      { t: 'start' },
      { t: 'settings', settings: DEFAULT_SETTINGS },
      { t: 'kick', key: 'abc' },
      { t: 'again' },
      { t: 'cancel' },
      { t: 'join' },
      { t: 'm', x: 1, y: 1 },
      null,
      'kill',
    ])
      expect(p(m)).toBeNull();
    const s = undertowActivity.stream!.player!.parse;
    expect(s({ t: 'm', x: 3, y: 4 })).toEqual({ t: 'm', x: 3, y: 4 });
    expect(s({ t: 'where' })).toEqual({ t: 'where' });
    expect(s({ t: 'm', x: 'far', y: 4 })).toBeNull();
    expect(s({ t: 'kill', key: 'abc' })).toBeNull();
  });
});

describe('what each page sees', () => {
  it('tells a diver only their own role, a Mimic the other Mimics, and a TV nobody’s', () => {
    const e = diving(8, { ...DEFAULT_SETTINGS, mimics: 2 });
    const [m1, m2] = mimicsOf(e.g());
    const diver = diversOf(e.g())[0]!;
    const dv = gv(e.look(e.whoIs(diver.key)));
    expect(dv.you).toMatchObject({ key: diver.key, role: 'diver', mates: [] });
    expect(dv.players.filter((p) => p.role !== null).map((p) => p.key)).toEqual([diver.key]);
    const mv = gv(e.look(e.whoIs(m1!.key)));
    expect(mv.you!.mates).toEqual([m2!.key]);
    expect(
      mv.players
        .filter((p) => p.role === 'mimic')
        .map((p) => p.key)
        .sort(),
    ).toEqual([m1!.key, m2!.key].sort());
    // A TV, and someone watching: no roles, no "you".
    const tv = gv(view(e.d, TV, { ...e.ctx(), watching: 0 }));
    expect(tv.you).toBeNull();
    expect(tv.players.every((p) => p.role === null)).toBe(true);
    // The room's host is the game's host.
    expect(gv(e.look(annPhone)).host).toBe(true);
    expect(dv.hostName).toBe('Ann');
    // No account ids anywhere.
    for (const w of [...e.people, TV]) expect(JSON.stringify(view(e.d, w, { ...e.ctx(), watching: 0 }))).not.toMatch(/u-(ann|ben)/);
  });

  it('keeps an ambushed diver looking aboard until found, and the helmet off the TV', () => {
    const e = diving(5);
    const m = mimicsOf(e.g())[0]!;
    const [a, b] = diversOf(e.g());
    const spot = spotById('scope')!;
    e.edit((g) => {
      for (const p of g.players) if (p.key === m.key || p.key === a!.key) Object.assign(p, { x: spot.x, y: spot.y, killAt: 0 });
    });
    e.ok(e.whoIs(m.key), { t: 'act', m: { t: 'kill', key: a!.key } });
    expect(gv(e.look(e.whoIs(b!.key))).players.find((p) => p.key === a!.key)!.alive).toBe(true);
    expect(gv(e.look(e.whoIs(b!.key))).bodies).toHaveLength(1);
    const tv = gv(view(e.d, TV, { ...e.ctx(), watching: 0 }));
    expect(tv.bodies).toEqual([]);
    expect(tv.players.find((p) => p.key === a!.key)!.alive).toBe(true);
  });
});

describe('a whole dive', () => {
  it('ends when the Mimic outnumbers the divers: the Mimic gets the win', () => {
    const e = diving(4);
    const m = mimicsOf(e.g())[0]!;
    const [a, b] = diversOf(e.g());
    const spot = spotById('scope')!;
    for (const victim of [a!, b!]) {
      e.edit((g) => {
        for (const p of g.players) if (p.key === m.key || p.key === victim.key) Object.assign(p, { x: spot.x, y: spot.y, killAt: 0 });
      });
      const before = e.d.now!.data;
      e.ok(e.whoIs(m.key), { t: 'act', m: { t: 'kill', key: victim.key } });
      // A copy changed, never the room's own data.
      expect((before as PartyUndertow).players.find((p) => p.key === victim.key)!.alive).toBe(true);
      e.wait(1000);
    }
    expect(e.g().winner).toEqual({ side: 'mimic', why: 'outnumber' });
    expect(e.d.now!.winners).toEqual([m.key]);
    expect(e.d.seats.find((s) => s.key === m.key)!.wins).toBe(1);
    expect(e.d.seats.filter((s) => s.wins).length).toBe(1);
    // The end shows everyone everything.
    expect(gv(e.look(e.whoIs(a!.key))).players.every((p) => p.role !== null)).toBe(true);
    // Play again keeps the players and deals again.
    e.ok(annPhone, { t: 'again' });
    expect(e.g().phase).toBe('reveal');
    expect(e.d.now!.game).toBe(2);
  });

  it('ends when every diver’s job is done: every diver wins, the dead ones too', () => {
    const e = diving(5, { ...DEFAULT_SETTINGS, tasks: 3 });
    const m = mimicsOf(e.g())[0]!;
    const [first] = diversOf(e.g());
    // One diver is taken first; ghosts still do their jobs.
    const scope = spotById('scope')!;
    e.edit((g) => {
      for (const p of g.players) if (p.key === m.key || p.key === first!.key) Object.assign(p, { x: scope.x, y: scope.y, killAt: 0 });
    });
    e.ok(e.whoIs(m.key), { t: 'act', m: { t: 'kill', key: first!.key } });
    for (const d of diversOf(e.g())) {
      for (const task of d.tasks) {
        const s = STATIONS.find((x) => x.id === task.id)!;
        e.edit((g) => Object.assign(g.players.find((p) => p.key === d.key)!, { x: s.x, y: s.y }));
        const who = e.whoIs(d.key);
        e.ok(who, { t: 'act', m: { t: 'open', id: task.id } });
        e.wait(1500);
        e.ok(who, { t: 'act', m: { t: 'done', id: task.id } });
      }
    }
    expect(e.g().winner).toEqual({ side: 'diver', why: 'tasks' });
    expect([...e.d.now!.winners!].sort()).toEqual(
      diversOf(e.g())
        .map((p) => p.key)
        .sort(),
    );
    expect(e.d.seats.find((s) => s.key === m.key)!.wins).toBe(0);
  });

  it('names nobody when the host ends it', () => {
    const e = diving(4);
    const g = e.g();
    expect(undertowActivity.result(g)).toBeNull();
    e.ok(annPhone, { t: 'end' });
    expect(e.d.now).toBeNull();
    expect(e.d.seats.every((s) => s.wins === 0)).toBe(true);
    expect(e.d.history).toEqual([]);
    expect(undertowActivity.result({ ...g, phase: 'cancelled' })).toEqual({ winners: [] });
  });
});

describe('joining and leaving mid-dive', () => {
  it('lets a newcomer watch, and counts someone who leaves as gone', () => {
    const e = diving(6);
    const zed = phone('Zed');
    e.here.add(zed);
    e.ok(zed, { t: 'join', name: 'Zed' });
    expect(e.d.now!.players).not.toContain(e.keyOf(zed));
    expect(gv(e.look(zed)).you).toBeNull();
    expect(e.send(zed, { t: 'act', m: { t: 'bell' } })).toEqual({ error: 'You’re not in this game.' });

    const leaver = diversOf(e.g())[0]!;
    const who = e.whoIs(leaver.key);
    e.ok(who, { t: 'leave' });
    const p = e.g().players.find((x) => x.key === leaver.key)!;
    expect(p).toMatchObject({ left: true, alive: false });
    expect(e.g().story.at(-1)).toMatchObject({ k: 'left', who: leaver.key });
    expect(e.g().phase).toBe('play');
  });

  it('lets someone leave the dive and stay in the room, watching, with no win', () => {
    const e = diving(5);
    const m = mimicsOf(e.g())[0]!;
    const leaver = diversOf(e.g())[0]!;
    const who = e.whoIs(leaver.key);
    e.ok(who, { t: 'act', m: { t: 'leave' } });
    expect(e.g().players.find((x) => x.key === leaver.key)).toMatchObject({ left: true, alive: false });
    expect(e.d.seats.some((s) => s.key === leaver.key)).toBe(true);
    expect(gv(e.look(who)).you).toBeNull();
    expect(e.send(who, { t: 'act', m: { t: 'bell' } })).toEqual({ error: 'You’re not in this game.' });
    // The divers win when the Mimic goes; the one who left the dive doesn't.
    e.ok(e.whoIs(m.key), { t: 'leave' });
    expect(e.g().winner).toEqual({ side: 'diver', why: 'caught' });
    expect(e.d.now!.winners).not.toContain(leaver.key);
    expect(e.d.now!.winners).toHaveLength(diversOf(e.g()).length - 1);
    expect(e.d.seats.find((s) => s.key === leaver.key)!.wins).toBe(0);
  });

  it('ends the dive when the Mimic leaves', () => {
    const e = diving(4);
    const m = mimicsOf(e.g())[0]!;
    e.ok(e.whoIs(m.key), { t: 'leave' });
    expect(e.g().winner).toEqual({ side: 'diver', why: 'caught' });
    expect(e.d.now!.winners!.sort()).toEqual(
      diversOf(e.g())
        .map((p) => p.key)
        .sort(),
    );
  });
});

describe('the clock, through the room', () => {
  it('moves a meeting along, saved; a still tick changes nothing', () => {
    const e = diving(5, { ...DEFAULT_SETTINGS, talk: 15, vote: 30 });
    const pool = { x: 26.5, y: 13.5 };
    const caller = diversOf(e.g())[0]!;
    e.edit((g) => Object.assign(g.players.find((p) => p.key === caller.key)!, pool));
    e.wait(20_000);
    e.ok(e.whoIs(caller.key), { t: 'act', m: { t: 'bell' } });
    expect(e.g().meeting!.stage).toBe('talk');
    const v = e.d.version;
    // Mid-talk the clock has nothing to do, and nobody's position is sent in a meeting.
    expect(e.tick()).toBeNull();
    expect(e.d.version).toBe(v);
    e.wait(15_000);
    e.tick();
    expect(e.g().meeting!.stage).toBe('vote');
    expect(e.d.version).toBe(v + 1);
    expect(undertowActivity.clock!.running!(e.g())).toBe(true);
  });
});

// ---------- In a venue ----------

function page(who: Who) {
  const got: ServerMessage[] = [];
  const s: PartySocket = { who, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game as RoomView;
  const streamed = () => got.filter((m): m is Extract<ServerMessage, { t: 's' }> => m.t === 's').map((m) => m.m as { t: string; p?: unknown[]; x?: number; warp?: number });
  return { s, got, last, streamed };
}

async function venue() {
  const { db, raw } = testDb();
  let data: RoomData | null = null;
  let t = T;
  const sockets: PartySocket[] = [];
  const clocks: { ms: number; on: boolean }[] = [];
  const host = new PartyHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db,
    alarmAt: () => {},
    now: () => new Date(t),
    rand: rng(5),
    every: (ms) => {
      const c = { ms, on: true };
      clocks.push(c);
      return () => void (c.on = false);
    },
  });
  const pages = [annPhone, benPhone, ...guests.slice(0, 3)].map(page);
  await host.create({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! });
  const open = (p: ReturnType<typeof page>) => {
    sockets.push(p.s);
    host.welcome(p.s);
    return p;
  };
  const say = (p: ReturnType<typeof page>, m: unknown) => host.message(p.s, JSON.stringify(m));
  for (const p of pages) open(p);
  for (const p of pages.slice(1)) await say(p, { t: 'join', name: p.s.who.user?.name ?? 'Guest' });
  const tv = open(page(TV));
  await say(pages[0]!, { t: 'pick', activity: 'undertow', settings: DEFAULT_SETTINGS });
  /** The room as it is now: saved, plus what's only in memory. */
  const mem = () => (host as unknown as { d: RoomData }).d;
  const game = () => mem().now!.data as PartyUndertow;
  const byKey = (k: string) => pages.find((p) => p.last().you === k)!;
  return { host, raw, pages, tv, say, open, clocks, saved: () => data!, mem, game, byKey, wait: (ms: number) => void (t += ms), now: () => t };
}

describe('walking on the stream', () => {
  it('keeps a good step quietly and answers a refused one with a warp to that seat only', async () => {
    const v = await venue();
    v.wait(REVEAL_MS);
    await v.host.beat();
    expect(v.game().phase).toBe('play');
    const walker = v.game().players[1]!;
    const w = v.byKey(walker.key);
    const version = v.saved().version;
    const before = v.pages.map((p) => p.got.length);

    v.wait(300);
    await v.say(w, { t: 's', m: { t: 'm', x: walker.x + 0.3, y: walker.y } });
    expect(v.game().players[1]!.x).toBeCloseTo(walker.x + 0.3);
    expect(v.saved().version).toBe(version);
    expect(v.pages.map((p) => p.got.length)).toEqual(before);

    // Too far at once: back where the game has them, said to them alone.
    v.wait(100);
    await v.say(w, { t: 's', m: { t: 'm', x: walker.x + 6, y: walker.y } });
    expect(w.streamed().at(-1)).toEqual({ t: 'warp', x: walker.x + 0.3, y: walker.y, warp: walker.warp + 1 });
    for (const p of [...v.pages.filter((p) => p !== w), v.tv]) expect(p.streamed().some((m) => m.t === 'warp')).toBe(false);
    expect(v.saved().version).toBe(version);
    // Saved with the next change that isn't quiet.
    await v.say(v.pages[0]!, { t: 'rename', name: 'Annie' });
    expect((v.saved().now!.data as PartyUndertow).players[1]!.x).toBeCloseTo(walker.x + 0.3);
  });

  it('drops steps from someone not playing, and in the reveal', async () => {
    const v = await venue();
    const walker = v.game().players[2]!;
    const data = v.game();
    await v.say(v.byKey(walker.key), { t: 's', m: { t: 'm', x: walker.x + 0.3, y: walker.y } });
    expect(v.game()).toBe(data);
    const wes = v.open(page(phone('Wes')));
    v.wait(REVEAL_MS);
    await v.host.beat();
    const now = v.game();
    await v.say(wes, { t: 's', m: { t: 'm', x: 1, y: 1 } });
    await v.say(v.tv, { t: 's', m: { t: 'm', x: 1, y: 1 } });
    expect(v.game()).toBe(now);
  });
});

describe('the clock in a venue', () => {
  it('runs every TICK_MS, moves the reveal on (saved), and a still tick isn’t saved', async () => {
    const v = await venue();
    expect(v.clocks.filter((c) => c.on)).toEqual([{ ms: TICK_MS, on: true }]);
    await v.host.beat();
    const version = v.saved().version;
    await v.host.beat();
    expect(v.saved().version).toBe(version);
    v.wait(REVEAL_MS);
    await v.host.beat();
    expect(v.saved().version).toBe(version + 1);
    expect((v.saved().now!.data as PartyUndertow).phase).toBe('play');
    expect((v.pages[0]!.last().activity!.view as GameView).phase).toBe('play');
  });

  it('sends each seat what its lamp sees when it changes, watchers theirs, and a TV never anything', async () => {
    const v = await venue();
    const wes = v.open(page(phone('Wes')));
    await v.host.beat();
    for (const p of v.pages) {
      const pos = p.streamed().filter((m) => m.t === 'pos');
      expect(pos).toHaveLength(1);
      // Your own position is always in yours.
      expect((pos[0]!.p as [string][]).map((x) => x[0])).toContain(p.last().you);
    }
    expect(wes.streamed().filter((m) => m.t === 'pos')).toHaveLength(1);
    // Nobody moved: nothing more is sent.
    await v.host.beat();
    await v.host.beat();
    expect(v.pages.map((p) => p.streamed().length)).toEqual(v.pages.map(() => 1));
    // A page that asks gets where everyone it can see is now.
    await v.say(v.pages[3]!, { t: 's', m: { t: 'where' } });
    expect(v.pages[3]!.streamed()).toHaveLength(2);
    expect(v.pages[2]!.streamed()).toHaveLength(1);
    // Someone walks: those who can see them hear of it.
    v.wait(REVEAL_MS);
    await v.host.beat();
    const sent = v.pages.map((p) => p.streamed().length);
    const walker = v.game().players[0]!;
    v.wait(300);
    await v.say(v.pages[0]!, { t: 's', m: { t: 'm', x: walker.x + 0.3, y: walker.y } });
    await v.host.beat();
    expect(v.pages[0]!.streamed().length).toBe(sent[0]! + 1);
    // Never a position to a TV, whatever happens.
    expect(v.tv.streamed()).toEqual([]);
    expect(JSON.stringify(v.tv.got)).not.toContain('"pos"');
    const tvView = v.tv.last().activity!.view as GameView;
    expect(tvView.you).toBeNull();
    expect(tvView.players.every((p) => p.role === null)).toBe(true);
  });
});

describe('records', () => {
  it('writes a row for each signed-in player, keyed by the party’s game, none for guests', async () => {
    const v = await venue();
    v.wait(REVEAL_MS);
    await v.host.beat();
    const g = v.game();
    const m = mimicsOf(g)[0]!;
    const signedIn = new Map([
      [v.pages[0]!.last().you, 'u-ann'],
      [v.pages[1]!.last().you, 'u-ben'],
    ]);
    // Every diver leaves but one: the Mimic outnumbers them.
    for (const d of diversOf(g).slice(1)) await v.say(v.byKey(d.key), { t: 'leave' });
    const result = v.saved().now!;
    expect(result.winners).toEqual([m.key]);
    const rows = v.raw.prepare('select user_id, game, role, won, survived from undertow_records order by user_id').all();
    const expected = g.players
      .filter(
        (p) =>
          signedIn.has(p.key) &&
          !diversOf(g)
            .slice(1)
            .some((d) => d.key === p.key),
      )
      .map((p) => ({ user_id: signedIn.get(p.key), game: 'party:BRKTMP:1', role: p.role, won: p.role === 'mimic' ? 1 : 0, survived: 1 }))
      .sort((a, b) => a.user_id!.localeCompare(b.user_id!));
    expect(rows).toEqual(expected);
    expect(v.saved().unreported).toEqual([]);
  });
});

describe('the activity on its own', () => {
  it('is listed on the shelf', () => {
    expect(ACTIVITIES.undertow).toBe(undertowActivity);
    expect(undertowActivity.runsOn).toBe('server');
    expect(undertowActivity.records!({ phase: 'cancelled', winner: null } as never, { code: 'X', game: 1, at: '' })).toEqual([]);
  });
});
