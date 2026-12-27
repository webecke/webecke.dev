/**
 * Quest's live kit (shared/quest/kits/live.ts): what the rules take from the TV and when, how
 * a game ends with and without one, phones' sticks and presses; then the whole way through a
 * party room, from Quest's own rules to the lead TV and back.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import type { RoomView, ServerMessage } from '../shared/party/online';
import type { RoomData, Who } from '../shared/party/room';
import { LIVE_COUNT_MS, LIVE_END_MS, LIVE_GRACE_MS, countPresses, liveGame, liveRandom, parsePad, parseSpots, type LiveData, type LiveView } from '../shared/quest/kits/live';
import { heardGo, roomToDraw, shouldTell, type GoAt } from '../src/games/quest/kits/live-clock';
import { DEFAULT_SETTINGS, type QuestData } from '../shared/quest/rules';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { testDb } from './d1';

const T = Date.parse('2026-12-27T19:00:00Z');
const ctx = (ms = 0): ActivityCtx => ({ now: new Date(T + ms), rand: () => 0.25 });
const seats = (...keys: string[]): ActivitySeat[] => keys.map((key) => ({ key, name: key, picture: null }));
const looking = (ms: number): Looking => ({ seat: null, host: { key: 'a', name: 'a' }, online: new Set(), tv: true, runner: true, now: T + ms });

const game = liveGame<{ hits: number }>({
  id: 'made-up',
  name: 'Made up',
  how: 'Made up.',
  controls: 'Made up',
  tips: [],
  sides: { shape: 'few', a: { one: 'A', many: 'As', how: '' }, b: { one: 'B', many: 'Bs', how: '' } },
  min: 3,
  runMs: 30_000,
  onTime: 'b',
  hud: () => ({ hits: 0 }),
  parseHud: (raw) => (Number.isInteger((raw as { hits?: unknown } | null)?.hits) ? { hits: (raw as { hits: number }).hits } : null),
});
type D = LiveData<{ hits: number }>;
const begin = () => game.start(seats('a', 'b', 'c', 'd'), ctx(), { shape: 'few', a: ['c'], b: ['a', 'b', 'd'] }) as D;
const told = (d: D, m: unknown, ms = LIVE_COUNT_MS + 1_000): D => {
  const c = game.runner!(d, m, ctx(ms));
  if ('error' in c) throw new Error(c.error);
  return c.data as D;
};

describe('the live kit', () => {
  it('starts with the sides it’s given, and counts to GO', () => {
    const d = begin();
    expect(d).toMatchObject({ a: ['c'], b: ['a', 'b', 'd'], phase: 'play', winner: null });
    expect((game.view(d, looking(0)) as LiveView<unknown>).goIn).toBe(LIVE_COUNT_MS);
    expect((game.view(d, looking(LIVE_COUNT_MS + 700)) as LiveView<unknown>).goIn).toBe(-700);
    expect(game.runsOn).toBe('tv');
  });

  it('hears nothing from the TV before GO or once it’s over', () => {
    const d = begin();
    expect(told(d, { t: 'over', winner: 'a', hud: { hits: 3 } }, LIVE_COUNT_MS - 1)).toBe(d);
    const over = told(d, { t: 'over', winner: 'a', hud: { hits: 3 } });
    expect(over).toMatchObject({ phase: 'end', winner: 'a', hud: { hits: 3 } });
    expect(told(over, { t: 'over', winner: 'b', hud: { hits: 4 } })).toBe(over);
  });

  it('keeps the hud, saves nothing when it’s the same, and refuses junk', () => {
    const d = told(begin(), { t: 'hud', hud: { hits: 1 } });
    expect(d.hud).toEqual({ hits: 1 });
    expect(told(d, { t: 'hud', hud: { hits: 1 } })).toBe(d);
    for (const junk of [null, 7, 'hud', {}, { t: 'hud' }, { t: 'hud', hud: { hits: 'x' } }, { t: 'over', hud: { hits: 1 } }, { t: 'over', winner: 'c', hud: { hits: 1 } }, { t: 'over', winner: 'a', hud: null }])
      expect(game.runner!(d, junk, ctx(LIVE_COUNT_MS + 1))).toHaveProperty('error');
    expect(game.parse({ t: 'over', winner: 'a', hud: { hits: 1 } })).toBeNull(); // not from a phone
  });

  it('ends by itself if no TV ever says, then gives its places', () => {
    const d = begin();
    const cap = LIVE_COUNT_MS + 30_000 + LIVE_GRACE_MS;
    expect(game.deadline(d)).toBe(T + cap);
    expect(game.timeout(d, ctx(cap - 1))).toBeNull();
    const end = game.timeout(d, ctx(cap)) as D;
    expect(end).toMatchObject({ phase: 'end', winner: 'b' });
    expect(game.result(end)).toBeNull();
    const done = game.timeout(end, ctx(cap + LIVE_END_MS)) as D;
    expect(game.deadline(done)).toBeNull();
    expect([...game.result(done)!.winners].sort()).toEqual(['a', 'b', 'd']);
  });

  it('goes on when someone leaves, unless their side is empty', () => {
    const d = game.leave(begin(), 'b', ctx(9_000)) as D;
    expect(d).toMatchObject({ phase: 'play', b: ['a', 'd'] });
    expect(game.leave(d, 'c', ctx(9_000))).toMatchObject({ phase: 'end', winner: 'b', a: [] });
  });
});

describe('a phone’s pad', () => {
  it('takes a stick no longer than 1 and whole presses only', () => {
    expect(parsePad({ x: 0.5, y: 0, n: 3 })).toEqual({ x: 0.5, y: 0, n: 3 });
    const far = parsePad({ x: 30, y: 40, n: 0 })!;
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1);
    for (const junk of [null, 1, {}, { x: NaN, y: 0, n: 0 }, { x: 0, y: 0 }, { x: 0, y: 0, n: 1.5 }, { x: '1', y: 0, n: 1 }]) expect(parsePad(junk)).toBeNull();
  });

  it('counts presses from the first message heard, loses none, and starts again for a reloaded phone', () => {
    let c = countPresses(undefined, 5_000_000);
    expect(c.presses).toBe(0); // the first it hears is no press
    c = countPresses(c, 5_000_001);
    c = countPresses(c, 5_000_003); // a message was lost, not a press
    expect(c.presses).toBe(3);
    c = countPresses(c, 12); // reloaded
    c = countPresses(c, 700_000_000); // and again
    expect(c.presses).toBe(3);
    expect(countPresses(c, 700_000_001).presses).toBe(4);
  });

  it('a view drawn again long after it came doesn’t move GO; only a new view can', () => {
    const view = { goIn: 5_000 };
    let go: GoAt = heardGo({ view: null, at: 0 }, view, 1_000);
    expect(go.at).toBe(6_000);
    go = heardGo(go, view, 26_000);
    expect(go.at).toBe(6_000);
    // A later view, a little late: still the same GO. Another game: its own.
    expect((go = heardGo(go, { goIn: -20_300 }, 26_500)).at).toBe(6_000);
    expect(heardGo(go, { goIn: 5_000 }, 90_000).at).toBe(95_000);
  });

  it('tells the rules what’s new at once, and again every second till they have it', () => {
    const told = { says: 'x', at: 10_000 };
    expect(shouldTell('y', false, told, 10_050)).toBe(false);
    expect(shouldTell('y', false, told, 10_150)).toBe(true);
    expect(shouldTell('x', false, told, 10_900)).toBe(false);
    expect(shouldTell('x', false, told, 11_100)).toBe(true);
    expect(shouldTell('x', true, told, 60_000)).toBe(false);
  });

  it('takes where everyone is only as a seed and a short list of numbers', () => {
    expect(parseSpots({ seed: 3, at: [1, 2.5], more: 1 })).toEqual({ seed: 3, at: [1, 2.5] });
    for (const junk of [null, 'x', { x: 1, y: 0, n: 1 }, { seed: 1, at: ['1'] }, { seed: 1, at: Array(61).fill(1) }, { at: [1] }]) expect(parseSpots(junk)).toBeNull();
  });

  it('has dice that go by the seed', () => {
    const three = (seed: number) => [0, 0, 0].map(((r) => () => r())(liveRandom(seed)));
    expect(three(4)).toEqual(three(4));
    expect(three(4)).not.toEqual(three(5));
  });
});

describe('in a party room', () => {
  const ann = { id: 'u-ann', name: 'Ann', picture: null };
  function page(who: Who) {
    const got: ServerMessage[] = [];
    const s = { who, send: (raw: string | ServerMessage) => void got.push(typeof raw === 'string' ? (JSON.parse(raw) as ServerMessage) : raw) } as unknown as PartySocket;
    const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)!.game as RoomView;
    return { s, got, last };
  }

  it('Quest at Saucer Attack is run by the lead TV: sticks reach it, and its word ends it', async () => {
    let data: RoomData | null = null;
    let now = T;
    const sockets: PartySocket[] = [];
    const host = new PartyHost({
      load: () => (data ? structuredClone(data) : null),
      save: (d) => (data = structuredClone(d)),
      sockets: () => sockets,
      db: testDb().db,
      alarmAt: () => {},
      now: () => new Date(now),
      rand: Math.random,
      every: () => () => {},
    });
    const open = (p: ReturnType<typeof page>) => (sockets.push(p.s), host.welcome(p.s), p);
    const say = (p: ReturnType<typeof page>, m: unknown) => host.message(p.s, JSON.stringify(m));
    const act = (p: ReturnType<typeof page>, m: unknown) => say(p, { t: 'act', m });
    const quest = () => data!.now!.data as QuestData;

    const a = page({ secret: 'phoneAnnsecret0000', user: ann, tv: false });
    await host.create({ code: 'BRKTMP', opener: ann, secret: 'phoneAnnsecret0000' });
    open(a);
    const [b, c] = ['Ben', 'Cat'].map((n) => open(page({ secret: `phone${n}secret0000`, user: null, tv: false }))) as [typeof a, typeof a];
    await say(b, { t: 'join', name: 'Ben' });
    await say(c, { t: 'join', name: 'Cat' });
    const lead = open(page({ secret: null, user: ann, tv: true }));
    const second = open(page({ secret: null, user: ann, tv: true }));
    const [ka, kb, kc] = [a, b, c].map((p) => p.last().you!) as [string, string, string];

    await say(a, { t: 'choose', activity: 'quest', settings: DEFAULT_SETTINGS });
    await act(a, { t: 'library' });
    expect(lead.last().runner).toBe(false); // the list is the server's
    await act(a, { t: 'play', id: 'saucer', few: [kb] });
    await act(a, { t: 'start' });
    expect(quest()).toMatchObject({ phase: 'minigame', mg: { id: 'saucer', data: { a: [kb], b: [ka, kc] } } });
    expect(lead.last().runner).toBe(true);
    expect([second, a, b].map((p) => p.last().runner)).toEqual([false, false, false]);

    // Ben's stick reaches the TVs, with his seat on it, and no phone.
    await say(b, { t: 's', m: { mg: 'saucer', m: { x: 1, y: 0, n: 4 } } });
    const streamed = (p: typeof a) => p.got.filter((m) => m.t === 's');
    expect(streamed(lead)).toHaveLength(1);
    expect(streamed(lead)[0]).toMatchObject({ from: kb });
    expect(JSON.stringify(streamed(lead)[0])).toContain('"n":4');
    expect(streamed(a)).toEqual([]);

    // Where everyone is, from the lead TV, reaches the other TV alone, even with 24 people's spots.
    const spots = { seed: 5, at: Array.from({ length: 48 }, () => 123.4) };
    await say(lead, { t: 's', m: { mg: 'saucer', m: spots } });
    expect(streamed(second).at(-1)).toEqual({ t: 's', from: null, m: { mg: 'saucer', m: spots } });
    expect(streamed(lead)).toHaveLength(1);
    expect(streamed(a)).toEqual([]);

    // Before GO, and from anyone but the lead TV, nothing counts.
    const run = (p: typeof a, m: unknown) => say(p, { t: 'run', m });
    const mg = () => quest().mg!.data as LiveData<{ out: string[] }>;
    await run(lead, { t: 'over', winner: 'a', hud: { out: [ka, kc] } });
    expect(mg().phase).toBe('play');
    now += LIVE_COUNT_MS + 1_000;
    await run(second, { t: 'hud', hud: { out: [ka] } });
    await run(b, { t: 'over', winner: 'a', hud: { out: [ka, kc] } });
    expect(mg()).toMatchObject({ phase: 'play', hud: { out: [] } });
    await run(lead, { t: 'hud', hud: { out: [ka, 'nobody'] } });
    expect(mg().hud).toEqual({ out: [ka] });

    // The lead TV goes: the next one takes over, knowing who's out, and finishes it.
    sockets.splice(sockets.indexOf(lead.s), 1);
    host.left();
    expect(second.last().runner).toBe(true);
    expect(JSON.stringify(second.last().activity!.view)).toContain(`"hud":{"out":["${ka}"]}`);
    await run(second, { t: 'over', winner: 'a', hud: { out: [ka, kc] } });
    expect(mg()).toMatchObject({ phase: 'end', winner: 'a' });
  });
});

describe('the TV’s canvas', () => {
  it('isn’t drawn on till it has room, at any TV’s size', () => {
    // Before the page is laid out: no height, or less than the strip along the top.
    expect(roomToDraw(0, 0, 14)).toBe(false);
    expect(roomToDraw(1240, 0, 14)).toBe(false);
    expect(roomToDraw(1240, 70, 14)).toBe(false);
    expect(roomToDraw(1240, 620, 14)).toBe(true);
    expect(roomToDraw(3700, 1900, 42)).toBe(true);
  });
});
