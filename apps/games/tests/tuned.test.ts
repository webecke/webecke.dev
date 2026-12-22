// Tuned In: the scoring, the rules (shared/tuned/game.ts), what each person sees, the
// venue's work on real SQLite, and the API.
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { WebeckeUser } from '@webecke/sdk';
import { CARDS } from '../shared/tuned/cards';
import {
  CLUE_MAX,
  DIAL_MAX,
  MAX_PLAYERS,
  SWITCHES,
  TIMER_MS,
  isCode,
  medianUp,
  parseClientMessage,
  pointsFor,
  rating,
  type ClientMessage,
  type ServerMessage,
} from '../shared/tuned/online';
import { applyMessage, createGame, timeout, view, type Change, type Ctx, type GameData, type Seat } from '../shared/tuned/game';
import { handleTuned } from '../worker/tuned/api';
import { TunedHost, type Socket } from '../worker/tuned/host';
import type { Env } from '../worker/env';
import { KIND_HEADER, PLAYER_HEADER } from '../worker/venue/wire';
import { testDb } from './d1';

const T = new Date('2026-12-22T19:00:00Z');
const seat = (name: string): Seat => ({ id: `u-${name.toLowerCase()}`, name, picture: null });
const [ann, ben, cat, dan] = ['Ann', 'Ben', 'Cat', 'Dan'].map(seat) as [Seat, Seat, Seat, Seat];

function rng(seed = 7) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const ctxAt = (t = T.getTime(), rand = rng()): Ctx => ({ now: new Date(t), rand });

/** Plays messages in order, failing on any refusal. */
function play(d: GameData, ...steps: [Seat | null, ClientMessage][]): GameData {
  const ctx = ctxAt();
  for (const [who, msg] of steps) {
    const c = applyMessage(d, who, msg, ctx);
    if ('error' in c) throw new Error(`${who?.name}: ${msg.t}: ${c.error}`);
    d = c.data;
  }
  return d;
}
const refused = (c: Change) => ('error' in c ? c.error : null);
const keyOf = (d: GameData, s: Seat) => d.players.find((p) => p.id === s.id)!.key;
const giver = (d: GameData) => d.players.find((p) => p.key === d.round!.giver)!;
const asSeat = (d: GameData, key: string): Seat => d.players.find((p) => p.key === key)!;

/** A game with these people in it, started. */
function started(people: Seat[], settings: Partial<GameData['settings']> = {}): GameData {
  let d = createGame({ code: 'BCDF', host: people[0]!, ctx: ctxAt() });
  d = play(d, ...people.slice(1).map((p): [Seat, ClientMessage] => [p, { t: 'join' }]));
  d = play(d, [people[0]!, { t: 'settings', settings: { cluesEach: 1, timer: 'off', ...settings } }]);
  return play(d, [people[0]!, { t: 'start' }]);
}

describe('scoring', () => {
  it('scores a needle by how far off the signal it is', () => {
    expect([0, 1, 2, 6, 7, 11, 12, 16, 17, 60].map((off) => pointsFor(50 + Math.min(off, 50), 50))).toEqual([5, 5, 3, 3, 2, 2, 1, 1, 0, 0]);
    expect(pointsFor(49, 50)).toBe(5);
    expect(pointsFor(0, 16)).toBe(1);
    expect(pointsFor(DIAL_MAX, DIAL_MAX)).toBe(5);
  });

  it('gives the one on the mic the median, rounded up, so one bad needle can’t sink them', () => {
    expect(medianUp([])).toBe(0);
    expect(medianUp([3])).toBe(3);
    expect(medianUp([5, 0])).toBe(3);
    expect(medianUp([2, 3])).toBe(3);
    expect(medianUp([5, 5, 0])).toBe(5);
    expect(medianUp([0, 5, 3, 5])).toBe(4);
    expect(medianUp([1, 1, 2, 5, 5])).toBe(2);
  });

  it('rates a game of two by its share of the most it could score', () => {
    expect(rating(0, 0)).toBe('Off the air');
    expect(rating(20, 4)).toBe('Perfectly tuned in');
    expect(rating(12, 4)).toBe('Crystal clear');
    expect(rating(0, 4)).toBe('Lost in space');
  });

  it('has channels with two different, short ends, none twice', () => {
    expect(CARDS.length).toBeGreaterThanOrEqual(100);
    const seen = new Set<string>();
    for (const c of CARDS) {
      expect(c.left).not.toBe(c.right);
      expect(Math.max(c.left.length, c.right.length), c.left).toBeLessThanOrEqual(26);
      const id = `${c.left}|${c.right}`.toLowerCase();
      expect(seen.has(id), id).toBe(false);
      seen.add(id);
    }
  });
});

describe('messages', () => {
  it('reads only messages that make sense', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'tune', at: 42 }))).toEqual({ t: 'tune', at: 42 });
    for (const at of [-1, 101, 4.5, '7', null]) expect(parseClientMessage(JSON.stringify({ t: 'tune', at }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'clue', text: '  a   wet   cat ' }))).toEqual({ t: 'clue', text: 'a wet cat' });
    expect(parseClientMessage(JSON.stringify({ t: 'clue', text: '   ' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'clue', text: 'x'.repeat(CLUE_MAX + 1) }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'settings', settings: { cluesEach: 3, timer: 'quick' } }))).toEqual({
      t: 'settings',
      settings: { cluesEach: 3, timer: 'quick' },
    });
    expect(parseClientMessage(JSON.stringify({ t: 'settings', settings: { cluesEach: 4, timer: 'quick' } }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'kick', key: 'Robert); drop' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'nope' }))).toBeNull();
    expect(parseClientMessage('not json')).toBeNull();
  });
});

describe('the lobby', () => {
  it('seats the host and anyone signed in who joins, up to the most', () => {
    let d = createGame({ code: 'BCDF', host: ann, ctx: ctxAt() });
    expect(d.players.map((p) => p.name)).toEqual(['Ann']);
    expect(refused(applyMessage(d, null, { t: 'join' }, ctxAt()))).toBe('Sign in to play.');
    d = play(d, [ben, { t: 'join' }], [ben, { t: 'join' }]);
    expect(d.players.map((p) => p.name)).toEqual(['Ann', 'Ben']);
    for (let i = 2; i < MAX_PLAYERS; i++) d = play(d, [seat(`P${i}`), { t: 'join' }]);
    expect(refused(applyMessage(d, seat('Late'), { t: 'join' }, ctxAt()))).toBe(`This game is full (${MAX_PLAYERS} players).`);
  });

  it('lets only the host set it up and start, with two people at least', () => {
    const d = createGame({ code: 'BCDF', host: ann, ctx: ctxAt() });
    expect(refused(applyMessage(d, ann, { t: 'start' }, ctxAt()))).toBe('Tuned In needs at least 2 players.');
    const two = play(d, [ben, { t: 'join' }]);
    expect(refused(applyMessage(two, ben, { t: 'settings', settings: { cluesEach: 3, timer: 'off' } }, ctxAt()))).toBe('Only the host can change the setup.');
    expect(refused(applyMessage(two, ben, { t: 'start' }, ctxAt()))).toBe('Only the host can start the game.');
    expect(play(two, [ann, { t: 'start' }]).phase).toBe('clue');
  });

  it('lets people leave, but not the host', () => {
    const d = play(createGame({ code: 'BCDF', host: ann, ctx: ctxAt() }), [ben, { t: 'join' }], [ben, { t: 'leave' }]);
    expect(d.players).toHaveLength(1);
    expect(refused(applyMessage(d, ann, { t: 'leave' }, ctxAt()))).toBe('You’re the host. End the game instead.');
  });
});

describe('a round', () => {
  it('puts someone on the mic, takes their clue, and reveals once every needle is in', () => {
    let d = started([ann, ben, cat]);
    const mic = giver(d);
    expect(d.phase).toBe('clue');
    expect(d.round!.signal).toBeGreaterThanOrEqual(0);
    expect(d.round!.signal).toBeLessThanOrEqual(DIAL_MAX);
    const others = d.players.filter((p) => p !== mic);
    expect(refused(applyMessage(d, others[0]!, { t: 'clue', text: 'lava' }, ctxAt()))).toBe('It’s not your turn on the mic.');
    expect(refused(applyMessage(d, mic, { t: 'clue', text: 'about 70' }, ctxAt()))).toBe('No numbers in a clue: that’s too easy.');
    d = play(d, [mic, { t: 'clue', text: 'lava' }]);
    expect(d.phase).toBe('guess');
    expect(d.round!.tuners.sort()).toEqual(others.map((p) => p.key).sort());
    expect(refused(applyMessage(d, mic, { t: 'tune', at: 10 }, ctxAt()))).toBe('You’re not tuning this round.');

    const signal = d.round!.signal;
    const exact = signal;
    const far = signal > 50 ? 0 : DIAL_MAX;
    d = play(d, [others[0]!, { t: 'tune', at: exact }]);
    expect(d.phase).toBe('guess');
    d = play(d, [others[1]!, { t: 'tune', at: far }]);
    expect(d.phase).toBe('reveal');
    const last = d.history.at(-1)!;
    expect(last.needles.map((x) => x.points)).toEqual([5, 0]);
    // The median of 5 and 0, rounded up.
    expect(last.giverPoints).toBe(3);
    expect(d.players.map((p) => p.score)).toEqual(d.players.map((p) => (p.key === others[0]!.key ? 5 : p.key === mic.key ? 3 : 0)));
  });

  it('lets a needle come back out until everyone has locked in', () => {
    let d = started([ann, ben, cat]);
    const mic = giver(d);
    const [a, b] = d.players.filter((p) => p !== mic) as unknown as [Seat, Seat];
    d = play(d, [mic, { t: 'clue', text: 'lava' }], [a, { t: 'tune', at: 20 }], [a, { t: 'unlock' }]);
    expect(d.round!.needles).toEqual({});
    d = play(d, [a, { t: 'tune', at: 30 }], [b, { t: 'tune', at: 40 }]);
    expect(d.history.at(-1)!.needles.find((x) => x.key === keyOf(d, a))!.at).toBe(30);
  });

  it('lets the one on the mic switch channels twice, keeping the signal', () => {
    let d = started([ann, ben]);
    const mic = giver(d);
    const { signal, card } = d.round!;
    expect(refused(applyMessage(d, d.players.find((p) => p !== mic)!, { t: 'switch' }, ctxAt()))).toBe('Only the one on the mic can switch channels.');
    for (let i = 0; i < SWITCHES; i++) d = play(d, [mic, { t: 'switch' }]);
    expect(d.round!.signal).toBe(signal);
    expect(d.round!.card).not.toBe(card);
    expect(refused(applyMessage(d, mic, { t: 'switch' }, ctxAt()))).toBe('No more switches this round.');
  });

  it('goes round the room, everyone on the mic the same number of times, then ends', () => {
    let d = started([ann, ben, cat], { cluesEach: 2 });
    const order: string[] = [];
    while (d.phase !== 'over') {
      const mic = giver(d);
      order.push(mic.name);
      d = play(d, [mic, { t: 'clue', text: 'hmm' }]);
      for (const k of d.round!.tuners) d = play(d, [asSeat(d, k), { t: 'tune', at: 50 }]);
      d = play(d, [ann, { t: 'next' }]);
    }
    expect(order).toEqual(['Ann', 'Ben', 'Cat', 'Ann', 'Ben', 'Cat']);
    expect(d.history).toHaveLength(6);
    // Two players score the same every round: the one tuning, and the median of one needle.
    const two = started([ann, ben], { cluesEach: 1 });
    let e = play(two, [giver(two), { t: 'clue', text: 'hmm' }]);
    e = play(e, [asSeat(e, e.round!.tuners[0]!), { t: 'tune', at: 50 }]);
    expect(new Set(e.players.map((p) => p.score)).size).toBe(1);
  });

  it('gives someone who joins mid-game their turns on the mic', () => {
    let d = started([ann, ben], { cluesEach: 1 });
    d = play(d, [giver(d), { t: 'clue', text: 'hmm' }], [cat, { t: 'join' }]);
    // Cat joined after the clue went out: not tuning this round.
    expect(d.round!.tuners).toHaveLength(1);
    d = play(d, [asSeat(d, d.round!.tuners[0]!), { t: 'tune', at: 50 }]);
    const names: string[] = [];
    while (d.phase !== 'over') {
      d = play(d, [ann, { t: 'next' }]);
      if (d.phase === 'over') break;
      names.push(giver(d).name);
      expect(d.round!.tuners).toHaveLength(0);
      d = play(d, [giver(d), { t: 'clue', text: 'hmm' }]);
      for (const k of d.round!.tuners) d = play(d, [asSeat(d, k), { t: 'tune', at: 50 }]);
    }
    expect(names).toEqual(['Ben', 'Cat']);
  });

  it('lets only the host or whoever’s next start the next round', () => {
    let d = started([ann, ben, cat]);
    d = play(d, [giver(d), { t: 'clue', text: 'hmm' }]);
    for (const k of d.round!.tuners) d = play(d, [asSeat(d, k), { t: 'tune', at: 50 }]);
    const v = view(d, ben.id, new Set(), 0, T.getTime());
    expect(v.next).toBe(keyOf(d, ben));
    expect(v.canNext).toBe(true);
    expect(view(d, cat.id, new Set(), 0, T.getTime()).canNext).toBe(false);
    expect(refused(applyMessage(d, cat, { t: 'next' }, ctxAt()))).toBe('The host or whoever’s next on the mic starts the next round.');
    expect(play(d, [ben, { t: 'next' }]).round!.giver).toBe(keyOf(d, ben));
  });

  it('runs the clock: a silent mic passes, and tuning ends with the needles that are in', () => {
    let d = started([ann, ben, cat], { timer: 'quick', cluesEach: 2 });
    expect(d.deadline).toBe(T.getTime() + TIMER_MS.quick.clue);
    expect(timeout(d, ctxAt(T.getTime() + 1000))).toBeNull();
    const first = giver(d).name;
    const passed = timeout(d, ctxAt(d.deadline!)) as { data: GameData };
    expect(passed.data.phase).toBe('clue');
    expect(giver(passed.data).name).not.toBe(first);
    d = play(passed.data, [giver(passed.data), { t: 'clue', text: 'hmm' }]);
    d = play(d, [asSeat(d, d.round!.tuners[0]!), { t: 'tune', at: 50 }]);
    const out = (timeout(d, ctxAt(d.deadline!)) as { data: GameData }).data;
    expect(out.phase).toBe('reveal');
    expect(out.history.at(-1)!.needles).toHaveLength(1);
  });

  it('lets the host or the one on the mic reveal early, or pass', () => {
    let d = started([ann, ben, cat]);
    const mic = giver(d);
    const other = d.players.find((p) => p !== mic && p.id !== ann.id)!;
    expect(refused(applyMessage(d, other, { t: 'pass' }, ctxAt()))).toBe('Only the host or the one on the mic can do that.');
    d = play(d, [mic, { t: 'clue', text: 'hmm' }]);
    expect(refused(applyMessage(d, other, { t: 'reveal' }, ctxAt()))).toBe('Only the host or the one on the mic can do that.');
    d = play(d, [ann, { t: 'reveal' }]);
    expect(d.phase).toBe('reveal');
    expect(d.history.at(-1)!.giverPoints).toBe(0);
  });

  it('goes on without someone who leaves, and ends when too few are left', () => {
    // The mic starts with the host and goes round in the order people joined.
    let d = started([ann, ben, cat, dan], { cluesEach: 1 });
    expect(giver(d).name).toBe('Ann');
    d = play(d, [ann, { t: 'clue', text: 'hmm' }], [ben, { t: 'tune', at: 10 }], [cat, { t: 'tune', at: 10 }]);
    // Dan goes home: everyone left has locked in.
    d = play(d, [dan, { t: 'leave' }]);
    expect(d.phase).toBe('reveal');
    d = play(d, [ann, { t: 'next' }]);
    expect(giver(d).name).toBe('Ben');
    // Ben leaves while on the mic: it passes to Cat.
    d = play(d, [ben, { t: 'leave' }]);
    expect(d.phase).toBe('clue');
    expect(giver(d).name).toBe('Cat');
    // Down to one: the game ends.
    d = play(d, [ann, { t: 'kick', key: keyOf(d, cat) }]);
    expect(d.phase).toBe('over');
  });

  it('starts another game with the same people, and can be ended', () => {
    let d = started([ann, ben]);
    expect(refused(applyMessage(d, ann, { t: 'again' }, ctxAt()))).toBe('This game isn’t over.');
    d = play(d, [ann, { t: 'cancel' }]);
    expect(d.phase).toBe('cancelled');
    d = play(d, [ann, { t: 'again' }]);
    expect(d.phase).toBe('lobby');
    expect(d.game).toBe(2);
    expect(d.players.every((p) => p.score === 0 && p.given === 0)).toBe(true);
  });
});

describe('who sees what', () => {
  it('shows the signal only to the one on the mic, and nobody’s needle until the reveal', () => {
    let d = started([ann, ben, cat]);
    const mic = giver(d);
    const [a, b] = d.players.filter((p) => p !== mic) as unknown as [Seat, Seat];
    const look = (who: Seat | null) => view(d, who?.id ?? null, new Set(), 0, T.getTime());
    expect(look(mic).round!.signal).toBe(d.round!.signal);
    expect(look(mic).round!.switchesLeft).toBe(SWITCHES);
    for (const who of [a, b, null]) {
      expect(look(who).round!.signal).toBeNull();
      expect(look(who).round!.switchesLeft).toBeNull();
    }
    d = play(d, [mic, { t: 'clue', text: 'lava' }], [a, { t: 'tune', at: 33 }]);
    // The host is tuning too, and sees no more than anyone else.
    for (const who of [b, null]) {
      const v = look(who);
      expect(v.round!.signal).toBeNull();
      expect(v.round!.needles).toBeNull();
      expect(v.you?.needle ?? null).toBeNull();
      expect(JSON.stringify(v)).not.toContain(`"at":33`);
    }
    expect(look(a).you!.needle).toBe(33);
    expect(look(b).players.find((p) => p.key === keyOf(d, a))!.locked).toBe(true);
    expect(look(b).waiting).toBe(1);
    // Nothing in a view is an account id.
    expect(JSON.stringify(look(b))).not.toContain('u-');
    d = play(d, [b, { t: 'tune', at: 90 }]);
    const after = look(null);
    expect(after.round!.signal).toBe(d.round!.signal);
    expect(after.round!.needles!.map((x) => x.at).sort()).toEqual([33, 90]);
  });

  it('says how many rounds the game has, and shows them all at the end', () => {
    let d = started([ann, ben], { cluesEach: 3 });
    expect(view(d, null, new Set(), 0, T.getTime()).rounds).toBe(6);
    while (d.phase !== 'over') {
      d = play(d, [giver(d), { t: 'clue', text: 'hmm' }]);
      d = play(d, [asSeat(d, d.round!.tuners[0]!), { t: 'tune', at: 50 }], [ann, { t: 'next' }]);
    }
    const v = view(d, null, new Set(), 0, T.getTime());
    expect(v.history).toHaveLength(6);
    expect(v.round).toBeNull();
  });
});

// ---------- The venue's work ----------

function fakeSocket(user: Seat | null) {
  const got: ServerMessage[] = [];
  const s: Socket = { user, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game;
  return { s, got, last };
}

function hostWith(db: D1Database, now = { t: T.getTime() }) {
  let data: GameData | null = null;
  const sockets: Socket[] = [];
  const alarm = { at: null as number | null };
  const rand = rng();
  const host = new TunedHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db,
    alarmAt: (when) => (alarm.at = when),
    now: () => new Date(now.t),
    rand,
  });
  return { host, sockets, alarm, now, data: () => data };
}

describe('the game’s venue', () => {
  it('runs a game over sockets, writing the code’s row, with the clock on the alarm', async () => {
    const { db, raw } = testDb();
    const h = hostWith(db);
    expect(await h.host.create({ code: 'BCDF', host: ann })).toBe(true);
    expect(await h.host.create({ code: 'BCDF', host: ann })).toBe(false);
    expect(raw.prepare('select code, phase, players from tuned_games').all()).toEqual([{ code: 'BCDF', phase: 'lobby', players: 1 }]);

    const socks = [ann, ben, cat].map((p) => fakeSocket(p));
    const tv = fakeSocket(null);
    for (const x of [...socks, tv]) {
      h.sockets.push(x.s);
      h.host.welcome(x.s);
    }
    for (const x of socks.slice(1)) await h.host.message(x.s, JSON.stringify({ t: 'join' }));
    expect(tv.last()?.players).toHaveLength(3);
    expect(tv.last()?.watching).toBe(1);
    await h.host.message(socks[0]!.s, JSON.stringify({ t: 'settings', settings: { cluesEach: 1, timer: 'relaxed' } }));
    await h.host.message(socks[0]!.s, JSON.stringify({ t: 'start' }));
    expect(h.alarm.at).toBe(T.getTime() + TIMER_MS.relaxed.clue);

    const views = () => socks.map((x) => x.last()!);
    const micAt = views().findIndex((v) => v.you!.onMic);
    expect(views().filter((v) => v.round!.signal !== null)).toHaveLength(1);
    expect(tv.last()!.round!.signal).toBeNull();
    await h.host.message(socks[micAt]!.s, JSON.stringify({ t: 'clue', text: 'warm socks' }));
    expect(tv.last()!.round!.clue).toBe('warm socks');
    expect(raw.prepare('select phase from tuned_games').get()).toEqual({ phase: 'guess' });

    // The tuning runs out with one needle in.
    const tuner = socks.findIndex((_, i) => i !== micAt);
    await h.host.message(socks[tuner]!.s, JSON.stringify({ t: 'tune', at: 50 }));
    h.now.t += TIMER_MS.relaxed.guess + 1;
    await h.host.tick();
    expect(tv.last()!.phase).toBe('reveal');
    expect(tv.last()!.round!.needles).toHaveLength(1);
    expect(h.alarm.at).toBeNull();

    await h.host.message(socks[1]!.s, JSON.stringify({ t: 'tune', at: 101 }));
    expect(socks[1]!.got.some((m) => m.t === 'error')).toBe(true);
  });
});

// ---------- The API ----------

function apiEnv() {
  const { db, raw } = testDb();
  const hosts = new Map<string, ReturnType<typeof hostWith>>();
  const sockets: { code: string; header: string | null }[] = [];
  const env = {
    DB: db,
    VENUES: {
      idFromName: (name: string) => name,
      get: (code: string) => {
        if (!hosts.has(code)) hosts.set(code, hostWith(db));
        const h = hosts.get(code)!;
        return {
          create: (kind: string, input: { code: string; host: Seat }) => (expect(kind).toBe('tuned'), h.host.create(input)),
          fetch: async (_url: string, init: { headers: Headers }) => {
            expect(init.headers.get(KIND_HEADER)).toBe('tuned');
            sockets.push({ code, header: init.headers.get(PLAYER_HEADER) });
            return new Response('socket');
          },
        };
      },
    },
  } as unknown as Env;
  return { env, raw, sockets };
}

const user = (name: string) =>
  ({ id: `u-${name.toLowerCase()}`, name, email: `${name.toLowerCase()}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleTuned(new Request(`https://games.example.com${path}`, init), env, u);

describe('Tuned In’s API', () => {
  it('starts a game for someone signed in and finds it by code', async () => {
    const { env } = apiEnv();
    expect((await call(env, '/api/tuned/games', null, { method: 'POST' })).status).toBe(401);
    const res = await call(env, '/api/tuned/games', user('Ann'), { method: 'POST' });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(isCode(code)).toBe(true);
    expect(await (await call(env, `/api/tuned/games/${code}`, null)).json()).toEqual({ code, phase: 'lobby', players: 1 });
    expect((await call(env, '/api/tuned/games/ZZZZ', null)).status).toBe(404);
    expect((await call(env, '/api/tuned/games/abcd', null)).status).toBe(404);
  });

  it('opens WebSockets only to real games, passing along only who’s signed in, and a TV as nobody', async () => {
    const { env, sockets } = apiEnv();
    const { code } = (await (await call(env, '/api/tuned/games', user('Ann'), { method: 'POST' })).json()) as { code: string };
    const upgrade = { headers: { upgrade: 'websocket', [PLAYER_HEADER]: '{"id":"u-evil","name":"Evil"}' } };
    expect((await call(env, `/api/tuned/games/ZZZZ/socket`, null, upgrade)).status).toBe(404);
    expect((await call(env, `/api/tuned/games/${code}/socket`, null)).status).toBe(426);
    await call(env, `/api/tuned/games/${code}/socket`, null, upgrade);
    await call(env, `/api/tuned/games/${code}/socket`, user('Ben'), upgrade);
    await call(env, `/api/tuned/games/${code}/socket?tv=1`, user('Ann'), upgrade);
    expect(sockets).toEqual([
      { code, header: null },
      { code, header: JSON.stringify({ id: 'u-ben', name: 'Ben', picture: null }) },
      { code, header: null },
    ]);
  });

  it('limits how many games one person hosts', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: T });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { env } = apiEnv();
    for (let i = 0; i < 5; i++) expect((await call(env, '/api/tuned/games', user('Ann'), { method: 'POST' })).status).toBe(201);
    expect((await call(env, '/api/tuned/games', user('Ann'), { method: 'POST' })).status).toBe(429);
    expect((await call(env, '/api/tuned/games', user('Ben'), { method: 'POST' })).status).toBe(201);
  });
});
