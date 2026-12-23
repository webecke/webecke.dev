/**
 * Mafia as a Webecke Party activity (shared/mafia/activity.ts): a whole game in a room,
 * what each page may see, joining and leaving mid-game, the clock, records, and the
 * messages the room must drop.
 */
import { describe, expect, it } from 'vitest';
import type { WebeckeUser } from '@webecke/sdk';
import { DEFAULT_PARTY_SETTINGS, mafiaActivity, parsePartySettings, type MafiaParty, type PartyMafiaView, type PartySettings } from '../shared/mafia/activity';
import { view as gameView } from '../shared/mafia/game';
import { ROLES, suggestRoles, noRoles } from '../shared/mafia/roles';
import type { MafiaRecord } from '../shared/mafia/online';
import type { ClientMessage, RoomView, ServerMessage } from '../shared/party/online';
import { applyMessage, createRoom, timeout, view, type RoomChange, type RoomCtx, type RoomData, type Who } from '../shared/party/room';
import type { Person } from '../shared/venue';
import { handleMafia } from '../worker/mafia/api';
import { PartyHost, type PartySocket } from '../worker/party/host';
import type { Env } from '../worker/env';
import { testDb } from './d1';

const T = new Date('2026-12-23T19:00:00Z');

function rng(seed = 7) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const person = (name: string): Person => ({ id: `u-${name.toLowerCase()}`, name, picture: null });
const phone = (name: string, user: Person | null = null): Who => ({ secret: `phone${name}secret0000`, user, tv: false });
const TV: Who = { secret: null, user: null, tv: true };

const ann = person('Ann');
const annPhone = phone('Ann', ann);
const guests = ['Ben', 'Cat', 'Dan', 'Eve', 'Fay'].map((n) => phone(n));

/** A room's evening, as in tests/party.test.ts: who's here, the clock, and every change. */
function evening(people = 4) {
  const rand = rng();
  let d = createRoom({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! }, { now: T, rand });
  const here = new Set<Who>([annPhone]);
  let t = T.getTime();
  const online = () => new Set([...here].flatMap((w) => d.seats.find((s) => w.secret && s.secrets.includes(w.secret))?.key ?? []));
  const ctx = (): RoomCtx => ({ now: new Date(t), rand, online: online(), tvs: 0 });
  const send = (who: Who, msg: ClientMessage): RoomChange => {
    const c = applyMessage(d, who, msg, ctx());
    if ('data' in c) d = c.data;
    return c;
  };
  const ok = (who: Who, msg: ClientMessage) => {
    const c = send(who, msg);
    if ('error' in c) throw new Error(`${msg.t}: ${c.error}`);
  };
  const look = (who: Who) => view(d, who, { ...ctx(), watching: 0 });
  const keyOf = (who: Who) => d.seats.find((s) => who.secret && s.secrets.includes(who.secret))!.key;
  const all = [annPhone, ...guests.slice(0, people - 1)];
  for (const w of all.slice(1)) {
    here.add(w);
    ok(w, { t: 'join', name: w.secret!.slice(5, 8) });
  }
  return {
    get d() {
      return d;
    },
    all,
    here,
    wait: (ms: number) => void (t += ms),
    ctx,
    send,
    ok,
    look,
    keyOf,
    mafia: () => d.now!.data as MafiaParty,
    seen: (who: Who) => look(who).activity!.view as PartyMafiaView,
    /** Whose phone has this seat key. */
    byKey: (k: string) => [...here].find((w) => keyOf(w) === k)!,
    tick: () => {
      const c = timeout(d, ctx());
      if (c && 'data' in c) d = c.data;
    },
  };
}

type Evening = ReturnType<typeof evening>;
const settings = (patch: Partial<PartySettings> = {}): PartySettings => ({ ...DEFAULT_PARTY_SETTINGS, ...patch });
const act = (e: Evening, who: Who, m: unknown) => e.send(who, { t: 'act', m });
const roleOf = (e: Evening, who: Who) => e.mafia().game.players.find((p) => p.key === e.keyOf(who))!.role!;

/** Everyone reads their card; the night passes with nobody doing anything. */
function quietNight(e: Evening) {
  for (const p of e.mafia().game.players.filter((p) => p.alive)) {
    const who = e.byKey(p.key);
    if (e.mafia().game.phase === 'roles') e.ok(who, { t: 'act', m: { t: 'ready' } });
  }
  for (const p of e.mafia().game.players.filter((p) => p.alive)) {
    if (e.mafia().game.phase === 'night') e.ok(e.byKey(p.key), { t: 'act', m: { t: 'act', target: null } });
  }
}

describe('Mafia in a room', () => {
  it('deals everyone here a role, keyed by seat, with the suggested setup', () => {
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings() });
    const g = e.mafia().game;
    expect(g.phase).toBe('roles');
    expect(g.players.map((p) => p.key)).toEqual(e.all.map(e.keyOf));
    expect(g.players.every((p) => p.id === p.key)).toBe(true);
    const dealt = g.players.map((p) => p.role!).filter((r) => r !== 'villager');
    const want = suggestRoles(5);
    expect(dealt.sort()).toEqual(
      Object.entries(want)
        .flatMap(([r, n]) => Array(n).fill(r))
        .sort(),
    );
    // No account id anywhere in the game's data.
    expect(JSON.stringify(e.d.now!.data)).not.toContain('u-ann');
    expect(e.mafia().fellBack).toBe(false);
  });

  it('plays a whole game: the town votes the Mafia out, and everyone in town wins', () => {
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings() });
    quietNight(e);
    expect(e.mafia().game.phase).toBe('day');
    const mafioso = e.all.find((w) => roleOf(e, w) === 'mafioso')!;
    for (const w of e.all) if (w !== mafioso) e.ok(w, { t: 'act', m: { t: 'vote', target: e.keyOf(mafioso) } });
    e.ok(mafioso, { t: 'act', m: { t: 'vote', target: 'skip' } });
    // Everyone has voted: it closes 10 seconds later.
    expect(e.mafia().game.closing).toBe(true);
    e.wait(10_000);
    e.tick();
    expect(e.mafia().game.phase).toBe('over');
    const town = e.all.filter((w) => w !== mafioso).map(e.keyOf);
    expect(e.d.now!.winners!.sort()).toEqual(town.sort());
    expect(e.d.seats.find((s) => s.key === e.keyOf(mafioso))!.wins).toBe(0);
    expect(
      e.d.seats
        .filter((s) => s.wins === 1)
        .map((s) => s.key)
        .sort(),
    ).toEqual(town.sort());
    expect(e.d.history.at(-1)).toMatchObject({ id: 'mafia' });
    // Over: the game takes no more messages, and Play again deals afresh.
    expect(act(e, annPhone, { t: 'ready' })).toEqual({ error: 'This game is over.' });
    e.ok(annPhone, { t: 'again' });
    expect(e.mafia().game.phase).toBe('roles');
    expect(e.d.now!.game).toBe(2);
    expect(e.mafia().game.round).toBe(2);
  });

  it('names the Jester alone when the town votes them out, and the Serial Killer alone when they’re left', () => {
    const jesterSetup = settings({ suggested: false, roles: { ...noRoles(), mafioso: 1, jester: 1 } });
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: jesterSetup });
    quietNight(e);
    const jester = e.all.find((w) => roleOf(e, w) === 'jester')!;
    for (const w of e.all) e.ok(w, { t: 'act', m: { t: 'vote', target: w === jester ? 'skip' : e.keyOf(jester) } });
    e.wait(10_000);
    e.tick();
    expect(e.d.now!.winners).toEqual([e.keyOf(jester)]);

    const g = { ...e.mafia(), game: { ...e.mafia().game, winner: { side: 'killer' as const, keys: ['abcdef'] } } };
    expect(mafiaActivity.result(g)).toEqual({ winners: ['abcdef'] });
    expect(mafiaActivity.result({ ...g, game: { ...g.game, phase: 'cancelled' } })).toEqual({ winners: [] });
    expect(mafiaActivity.result({ ...g, game: { ...g.game, phase: 'night' } })).toBeNull();
  });

  it('falls back to the suggested setup when the host’s roles don’t fit who plays, and says so', () => {
    const e = evening(4);
    const tooMany = settings({ suggested: false, roles: { ...noRoles(), mafioso: 2, doctor: 1 } });
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: tooMany });
    expect(e.mafia().fellBack).toBe(true);
    expect(e.mafia().game.settings.roles).toEqual(suggestRoles(4));
    expect(e.seen(guests[0]!).fellBack).toBe(true);

    // A setup that fits is used as it is.
    const f = evening(6);
    const own = { ...noRoles(), mafioso: 1, detective: 1, mayor: 1 };
    f.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings({ suggested: false, roles: own }) });
    expect(f.mafia()).toMatchObject({ fellBack: false, game: { settings: { roles: own } } });
  });

  it('needs four players, not counting a narrator', () => {
    const e = evening(4);
    expect(e.send(annPhone, { t: 'pick', activity: 'mafia', settings: settings({ hostPlays: false }) })).toEqual({
      error: 'Mafia needs at least 4 players, not counting the narrator.',
    });
    const f = evening(3);
    expect(f.send(annPhone, { t: 'pick', activity: 'mafia', settings: settings() })).toEqual({ error: 'Mafia needs at least 4 players.' });
  });

  it('checks its settings', () => {
    expect(parsePartySettings(DEFAULT_PARTY_SETTINGS)).toEqual(DEFAULT_PARTY_SETTINGS);
    const { suggested: _, ...noSuggested } = DEFAULT_PARTY_SETTINGS;
    expect(parsePartySettings(noSuggested)).toBeNull();
    expect(parsePartySettings({ ...DEFAULT_PARTY_SETTINGS, dayTimer: 7 })).toBeNull();
    expect(parsePartySettings({ ...DEFAULT_PARTY_SETTINGS, roles: { ...noRoles(), mafioso: 99 } })).toBeNull();
    expect(parsePartySettings(null)).toBeNull();
    // A bad setup from the host falls back to the room's last one, or the defaults.
    const e = evening(4);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: { nonsense: true } });
    expect(e.d.now!.settings).toEqual(DEFAULT_PARTY_SETTINGS);
  });
});

describe('what each page sees', () => {
  it('a villager sees nothing more than in Mafia’s own view, and the TV sees what a watcher does', () => {
    const e = evening(6);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings() });
    const g = e.mafia().game;
    const online = e.ctx().online;
    const villager = e.all.find((w) => roleOf(e, w) === 'villager')!;
    const mine = e.seen(villager);
    // The same as the game's own view for that player, but for who the room's host is.
    const own = gameView(g, e.keyOf(villager), online, 0, T.getTime());
    const hostKey = e.keyOf(annPhone);
    expect(mine).toEqual({ ...own, host: false, hostName: 'Ann', players: own.players.map((p) => ({ ...p, host: p.key === hostKey })), fellBack: false });
    expect(mine.players.filter((p) => p.role).map((p) => p.key)).toEqual([e.keyOf(villager)]);
    expect(mine.secrets).toBeNull();
    expect(mine.story).toBeNull();

    // A Mafia member sees their family.
    const mafioso = e.all.find((w) => roleOf(e, w) === 'mafioso')!;
    expect(e.seen(mafioso).players.find((p) => p.key === e.keyOf(mafioso))!.role).toBe('mafioso');

    const tv = e.look(TV).activity!.view as PartyMafiaView;
    const watcher = gameView(g, null, online, 0, T.getTime());
    expect(tv).toEqual({ ...watcher, host: false, hostName: 'Ann', players: watcher.players.map((p) => ({ ...p, host: p.key === hostKey })), fellBack: false });
    expect(tv.you).toBeNull();
    expect(tv.players.every((p) => p.role === null && p.team === null)).toBe(true);
    expect(tv.narrator).toBe(false);
  });

  it('a narrating host gets no role and sees everything; nobody else does, even after host moves on', () => {
    const e = evening(6);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings({ hostPlays: false }) });
    const g = e.mafia().game;
    expect(e.mafia().narrator).toBe(e.keyOf(annPhone));
    expect(g.players.map((p) => p.key)).not.toContain(e.keyOf(annPhone));
    expect(g.players).toHaveLength(5);
    expect(g.settings.hostPlays).toBe(false);
    const mine = e.seen(annPhone);
    expect(mine).toMatchObject({ narrator: true, host: true, you: null, hostName: 'Ann' });
    expect(mine.players.every((p) => p.role !== null)).toBe(true);
    expect(mine.secrets).not.toBeNull();

    // Ann hands host to Ben: Ben can hurry the game on, but sees only his own role.
    const ben = guests[0]!;
    e.ok(annPhone, { t: 'host', seat: e.keyOf(ben) });
    const bens = e.seen(ben);
    expect(bens).toMatchObject({ host: true, narrator: false, hostName: 'Ann' });
    // Five play, so one is Mafia: whatever Ben is, he knows only his own role.
    expect(bens.players.filter((p) => p.role).map((p) => p.key)).toEqual([e.keyOf(ben)]);
    expect(bens.secrets).toBeNull();
    expect(e.seen(annPhone)).toMatchObject({ narrator: true, host: false });
    expect(e.look(TV).activity!.view).toMatchObject({ narrator: false, secrets: null, story: null });
    e.ok(ben, { t: 'act', m: { t: 'advance' } });
    expect(e.mafia().game.phase).toBe('night');
    expect(act(e, annPhone, { t: 'advance' })).toEqual({ error: 'Only the host can do that.' });
  });

  it('a host who opts out of the game just watches: nobody narrates', () => {
    const e = evening(6);
    const g = mafiaActivity.start(
      {
        code: 'BRKTMP',
        game: 1,
        host: e.keyOf(annPhone),
        players: e.d.seats.slice(1).map((s) => ({ key: s.key, name: s.name, picture: s.picture })),
        settings: settings({ hostPlays: false }),
      },
      { now: T, rand: rng() },
    );
    if ('error' in g) throw new Error(g.error);
    expect(g.data.narrator).toBeNull();
    expect(g.data.game.settings.hostPlays).toBe(true);
    const v = mafiaActivity.view(g.data, {
      seat: e.keyOf(annPhone),
      host: { key: e.keyOf(annPhone), name: 'Ann' },
      online: new Set(),
      tv: false,
      runner: false,
      now: T.getTime(),
    }) as PartyMafiaView;
    expect(v).toMatchObject({ host: true, narrator: false, secrets: null, you: null });
    expect(v.players.every((p) => p.role === null)).toBe(true);
  });
});

describe('messages', () => {
  it('takes the game’s own moves from players, and drops the lobby’s and anyone else’s', () => {
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings() });
    for (const m of [
      { t: 'join' },
      { t: 'start' },
      { t: 'again' },
      { t: 'cancel' },
      { t: 'kick', key: 'abcdef' },
      { t: 'settings', settings: DEFAULT_PARTY_SETTINGS },
      { t: 'nope' },
      null,
    ])
      expect(act(e, annPhone, m)).toEqual({ error: 'That message didn’t make sense.' });
    expect(act(e, guests[0]!, { t: 'advance' })).toEqual({ error: 'Only the host can do that.' });
    // Someone who joined since is watching: they can't move.
    const fay = phone('Fay');
    e.here.add(fay);
    e.ok(fay, { t: 'join', name: 'Fay' });
    expect(act(e, fay, { t: 'ready' })).toEqual({ error: 'You’re not playing in this game.' });
  });

  it('keeps the same data when a move changes nothing', () => {
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings() });
    e.ok(guests[0]!, { t: 'act', m: { t: 'ready' } });
    const before = e.d;
    e.ok(guests[0]!, { t: 'act', m: { t: 'ready' } });
    expect(e.d).toBe(before);
    expect(mafiaActivity.join(e.mafia(), { key: 'abcdef', name: 'Zed', picture: null }, { now: T, rand: rng() })).toHaveProperty('error');
    expect(mafiaActivity.leave(e.mafia(), 'nobody', { now: T, rand: rng() })).toEqual({ data: e.mafia() });
  });
});

describe('joining and leaving mid-game', () => {
  it('seats a newcomer to watch until the next game; one who leaves dies in town', () => {
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings() });
    const fay = phone('Fay');
    e.here.add(fay);
    e.ok(fay, { t: 'join', name: 'Fay' });
    expect(e.d.now!.players).not.toContain(e.keyOf(fay));
    expect(e.seen(fay)).toMatchObject({ you: null, watching: 1 });
    expect(e.seen(fay).players.every((p) => p.role === null)).toBe(true);

    // Dan leaves the room: in the game he dies, as if he'd left the game.
    const dan = guests[2]!;
    const danKey = e.keyOf(dan);
    e.ok(dan, { t: 'leave' });
    const p = e.mafia().game.players.find((q) => q.key === danKey)!;
    expect(p).toMatchObject({ alive: false, died: { how: 'left' } });
    // Leaving mid-game from the game itself: also dead, but still in the room.
    const cat = guests[1]!;
    e.ok(cat, { t: 'act', m: { t: 'leave' } });
    expect(e.mafia().game.players.find((q) => q.key === e.keyOf(cat))!.alive).toBe(false);
    expect(e.d.seats.some((s) => s.key === e.keyOf(cat))).toBe(true);
  });

  it('ends the game when the last Mafia member leaves, and the town wins', () => {
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings() });
    const mafioso = e.all.find((w) => roleOf(e, w) === 'mafioso')!;
    const others = e.all.filter((w) => w !== mafioso).map(e.keyOf);
    if (mafioso === annPhone) {
      e.ok(annPhone, { t: 'host', seat: others[0]! });
      e.ok(e.byKey(others[0]!), { t: 'kick', seat: e.keyOf(annPhone) });
    } else e.ok(annPhone, { t: 'kick', seat: e.keyOf(mafioso) });
    expect(e.mafia().game.phase).toBe('over');
    expect(e.d.now!.winners!.sort()).toEqual(others.sort());
  });

  it('the host ending the game names nobody', () => {
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings() });
    e.ok(annPhone, { t: 'end' });
    expect(e.d.now).toBeNull();
    expect(e.d.seats.every((s) => s.wins === 0)).toBe(true);
    expect(e.d.unreported).toEqual([]);
  });
});

describe('the clock', () => {
  it('runs the night and day timers through the room', () => {
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'mafia', settings: settings({ nightTimer: 45, dayTimer: 120 }) });
    for (const w of e.all) e.ok(w, { t: 'act', m: { t: 'ready' } });
    expect(e.mafia().game.phase).toBe('night');
    expect(mafiaActivity.deadline(e.mafia())).toBe(T.getTime() + 45_000);
    expect(e.seen(annPhone).timeLeft).toBe(45_000);
    e.wait(44_000);
    e.tick();
    expect(e.mafia().game.phase).toBe('night');
    e.wait(1_000);
    e.tick();
    expect(e.mafia().game.phase).toBe('day');
    expect(mafiaActivity.deadline(e.mafia())).toBe(T.getTime() + 45_000 + 120_000);
    e.wait(120_000);
    e.tick();
    expect(e.mafia().game.phase).not.toBe('day');
  });
});

describe('in a venue', () => {
  function page(who: Who) {
    const got: ServerMessage[] = [];
    const s: PartySocket = { who, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
    const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game as RoomView;
    return { s, got, last, mafia: () => last().activity!.view as PartyMafiaView };
  }
  type Page = ReturnType<typeof page>;

  /** A room in a venue with fake sockets and real SQLite, five on phones (Ann and Zed signed in) and a TV. */
  async function room() {
    const { db, raw } = testDb();
    let data: RoomData | null = null;
    let now = T;
    const sockets: PartySocket[] = [];
    const host = new PartyHost({
      load: () => (data ? structuredClone(data) : null),
      save: (d) => (data = structuredClone(d)),
      sockets: () => sockets,
      db,
      alarmAt: () => {},
      now: () => now,
      rand: rng(3),
      every: () => () => {},
    });
    await host.create({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! });
    const open = (who: Who) => {
      const p = page(who);
      sockets.push(p.s);
      host.welcome(p.s);
      return p;
    };
    const say = (p: Page, m: unknown) => host.message(p.s, JSON.stringify(m));
    const zed = person('Zed');
    const pages = [open(annPhone), open(phone('Zed', zed)), ...guests.slice(0, 3).map(open)];
    for (const p of pages.slice(1)) await say(p, { t: 'join', name: 'Guest' });
    const tv = open({ secret: null, user: zed, tv: true });
    const game = () => (data!.now!.data as MafiaParty).game;
    const role = (p: Page) => game().players.find((q) => q.key === p.last().you)!.role!;
    const wait = (ms: number) => void (now = new Date(now.getTime() + ms));
    return { host, db, raw, pages, tv, say, game, role, wait, data: () => data! };
  }

  it('plays to the end over sockets, keeps secrets off the TV, and records signed-in players for Mafia’s record page', async () => {
    const r = await room();
    const [a, z] = r.pages as [Page, Page];
    await r.say(a, { t: 'pick', activity: 'mafia', settings: settings() });

    // Each phone knows its own role; the TV knows nobody's, and no account ids reach any page.
    for (const p of r.pages) expect(p.mafia().you!.role).toBe(r.role(p));
    expect(r.tv.mafia().you).toBeNull();
    const tvSaw = JSON.stringify(r.tv.got);
    for (const p of r.pages) if (r.role(p) !== 'villager') expect(tvSaw).not.toContain(`"role":"${r.role(p)}"`);
    for (const p of [...r.pages, r.tv]) expect(JSON.stringify(p.got)).not.toMatch(/u-(ann|zed)/);

    for (const p of r.pages) await r.say(p, { t: 'act', m: { t: 'ready' } });
    for (const p of r.pages) await r.say(p, { t: 'act', m: { t: 'act', target: null } });
    expect(a.mafia().phase).toBe('day');
    const mafioso = r.pages.find((p) => r.role(p) === 'mafioso')!;
    for (const p of r.pages) await r.say(p, { t: 'act', m: { t: 'vote', target: p === mafioso ? 'skip' : mafioso.last().you } });
    expect(a.mafia().closing).toBe(true);
    // The alarm closes the vote ten seconds on.
    r.wait(10_000);
    await r.host.tick();
    expect(r.game().phase).toBe('over');
    expect(a.mafia().winner!.side).toBe('town');
    const town = r.pages.filter((p) => p !== mafioso);
    expect(a.last().activity!.winners!.sort()).toEqual(town.map((p) => p.last().you!).sort());
    // At the end the TV sees every role, as Mafia's TV mode does.
    expect(r.tv.mafia().players.every((p) => p.role !== null)).toBe(true);

    // A row each for Ann and Zed, signed in; none for the guests.
    const rows = r.raw.prepare('select * from mafia_records order by user_id').all();
    const row = (p: Page, user: string) => ({
      game: 'party:BRKTMP:1',
      user_id: user,
      role: r.role(p),
      team: ROLES[r.role(p)].team,
      won: p === mafioso ? 0 : 1,
      survived: p === mafioso ? 0 : 1,
      finished_at: new Date(T.getTime() + 10_000).toISOString(),
    });
    expect(rows).toEqual([row(a, 'u-ann'), row(z, 'u-zed')]);
    expect(r.data().unreported).toEqual([]);

    // Mafia's own record page counts it.
    const user = { id: 'u-zed', name: 'Zed', email: 'zed@example.com', picture: null, groups: [], role: 'member' } as unknown as WebeckeUser;
    const res = await handleMafia(new Request('https://games.example.com/api/mafia/records'), { DB: r.db } as unknown as Env, user);
    const rec = (await res.json()) as MafiaRecord;
    expect(rec).toMatchObject({ played: 1, won: z === mafioso ? 0 : 1 });
    expect(rec.byRole).toEqual([{ role: r.role(z), played: 1, won: z === mafioso ? 0 : 1 }]);

    // Play again: a new game key, so its records are new rows.
    await r.say(a, { t: 'again' });
    expect(r.game().phase).toBe('roles');
    await r.say(a, { t: 'end' });
    expect(r.raw.prepare('select count(*) as n from mafia_records').get()).toEqual({ n: 2 });
  });
});
