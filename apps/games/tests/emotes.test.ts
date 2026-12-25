/**
 * Emotes (shared/emotes.ts): the limit, and what a table, Tack and a party room each do
 * with one, over fake sockets and real SQLite.
 */
import { describe, expect, it } from 'vitest';
import { EMOTES, EMOTE_BURST, EMOTE_REFILL_MS, EmoteLimit, isEmote } from '../shared/emotes';
import { ACTIVITY_IDS } from '../shared/party/activities';
import { parseClientMessage as parseParty } from '../shared/party/online';
import type { RoomData, Who } from '../shared/party/room';
import { parseClientMessage as parseTable, type TableView } from '../shared/table/online';
import type { TableData } from '../shared/table/table';
import { parseClientMessage as parseTack, type GameView } from '../shared/tack/online';
import type { Person } from '../shared/venue';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { TableHost } from '../worker/table/host';
import type { GameData } from '../worker/tack/game';
import { TackHost } from '../worker/tack/host';
import type { TurnNotices } from '../worker/turns';
import { testDb } from './d1';

const T = Date.parse('2026-12-25T12:00:00Z');
const person = (name: string): Person => ({ id: `u-${name.toLowerCase()}`, name, picture: null });
const [ann, ben, cat] = ['Ann', 'Ben', 'Cat'].map(person) as [Person, Person, Person];

type Msg = { t: string; [k: string]: unknown };

/** What each host needs, with a count of saves and every notification sent. */
function world<D>() {
  const { db, raw } = testDb();
  let data: D | null = null;
  const w = { now: T, saves: 0, sockets: [] as { send(m: string): void }[], notices: [] as TurnNotices[] };
  let s = 3;
  const deps = {
    load: () => (data ? structuredClone(data) : null),
    save: (d: D) => ((data = structuredClone(d)), void w.saves++),
    db,
    alarmAt: () => {},
    retryAt: () => {},
    now: () => new Date(w.now),
    rand: () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646,
    every: () => () => {},
    notify: async (n: TurnNotices) => void w.notices.push(n),
  };
  return { w, sockets: w.sockets, deps, raw, data: () => data, set: (d: D) => (data = d) };
}

function page<S extends object>(sockets: unknown[], who: S) {
  const got: Msg[] = [];
  const s = { ...who, send: (m: string) => void got.push(JSON.parse(m) as Msg) };
  sockets.push(s);
  return {
    s,
    got,
    emotes: () => got.filter((m) => m.t === 'emote').map((m) => [m.from, m.emote]),
    last: <V>() => got.filter((m) => m.t === 'state').at(-1)!.game as V,
  };
}

type Page = ReturnType<typeof page>;

describe('emotes', () => {
  it('are a fixed set, in every game’s messages', () => {
    expect(EMOTES.every(isEmote)).toBe(true);
    for (const parse of [parseTable, parseTack, (raw: string) => parseParty(raw, ACTIVITY_IDS)]) {
      expect(parse('{"t":"emote","emote":"clap","extra":1}')).toEqual({ t: 'emote', emote: 'clap' });
      for (const bad of ['"rude words"', '"toString"', '3', 'null', '["clap"]']) expect(parse(`{"t":"emote","emote":${bad}}`)).toBeNull();
      expect(parse('{"t":"emote"}')).toBeNull();
    }
  });

  it('come a few at once, then as fast as they refill, for each person', () => {
    const l = new EmoteLimit();
    for (let i = 0; i < EMOTE_BURST; i++) expect(l.take('ann', T)).toBe(true);
    expect(l.take('ann', T)).toBe(false);
    expect(l.take('ben', T)).toBe(true);
    // Trying again too soon doesn't push the next one back.
    expect(l.take('ann', T + EMOTE_REFILL_MS / 2)).toBe(false);
    expect(l.take('ann', T + EMOTE_REFILL_MS)).toBe(true);
    expect(l.take('ann', T + EMOTE_REFILL_MS)).toBe(false);
  });
});

describe('at a table', () => {
  async function table() {
    const x = world<TableData>();
    const host = new TableHost({ ...x.deps, sockets: () => x.sockets as never });
    await host.create({ code: 'BCDFGH', game: 'connect4', host: ann, reuseAfterMs: 1 });
    const [a, b, watcher] = [ann, ben, cat].map((user) => page(x.sockets, { user }));
    const say = (p: typeof a, m: object) => host.message(p!.s as never, JSON.stringify(m));
    await say(b, { t: 'join' });
    await say(a, { t: 'start' });
    return { x, host, a: a!, b: b!, watcher: watcher!, say };
  }

  it('float to everyone else and stay by the sender’s name, with no notification or database write', async () => {
    const { x, host, a, b, watcher, say } = await table();
    await say(b, { t: 'resign' });
    const before = { row: x.raw.prepare('select * from table_games').get(), version: x.data()!.version, notices: x.w.notices.length };
    const seat = b.last<TableView>().you!;
    await say(b, { t: 'emote', emote: 'cry' });
    expect(a.emotes()).toEqual([[seat, 'cry']]);
    expect(watcher.emotes()).toEqual([[seat, 'cry']]);
    expect(b.emotes()).toEqual([]);
    // Someone who opens the table later sees it.
    const late = page(x.sockets, { user: null });
    host.welcome(late.s as never);
    expect(late.last<TableView>().seats[seat]!.emote).toBe('cry');
    expect(x.raw.prepare('select * from table_games').get()).toEqual(before.row);
    expect(x.data()!.version).toBe(before.version);
    expect(x.w.notices).toHaveLength(before.notices);
    // The same one again floats, with nothing new to save.
    const saves = x.w.saves;
    await say(b, { t: 'emote', emote: 'cry' });
    expect(a.emotes()).toHaveLength(2);
    expect(x.w.saves).toBe(saves);
  });

  it('only once the game is over, only from its players, and not too many', async () => {
    const { a, b, watcher, say } = await table();
    await say(b, { t: 'emote', emote: 'fire' });
    expect(a.emotes()).toEqual([]);
    expect(b.got.some((m) => m.t === 'error')).toBe(false);
    await say(b, { t: 'resign' });
    await say(watcher, { t: 'emote', emote: 'fire' });
    expect(a.emotes()).toEqual([]);
    for (let i = 0; i < EMOTE_BURST + 3; i++) await say(b, { t: 'emote', emote: 'gg' });
    expect(a.emotes()).toHaveLength(EMOTE_BURST);
  });

  it('are cleared by the next game, and a table saved before emotes still works', async () => {
    const { x, a, b, say } = await table();
    await say(b, { t: 'resign' });
    const { emotes: _, ...old } = x.data()!;
    x.set(old as TableData);
    await say(a, { t: 'emote', emote: 'gg' });
    expect(a.last<TableView>().seats.map((s) => s.emote).filter(Boolean)).toEqual(['gg']);
    await say(a, { t: 'again' });
    await say(b, { t: 'again' });
    expect(a.last<TableView>().phase).toBe('playing');
    await say(b, { t: 'resign' });
    expect(a.last<TableView>().seats.map((s) => s.emote)).toEqual([null, null]);
  });
});

describe('in Tack', () => {
  it('go from either player once the round is over, and the rematch clears them', async () => {
    const x = world<GameData>();
    const host = new TackHost({ ...x.deps, sockets: () => x.sockets as never });
    await host.create({ id: 'abcdefghjk', variant: 'classic', host: ann, hostPlaysX: true });
    const [a, b, watcher] = [ann, ben, cat].map((user) => page(x.sockets, { user })) as Page[] as [Page, Page, Page];
    const say = (p: typeof a, m: object) => host.message(p.s as never, JSON.stringify(m));
    await say(b, { t: 'join' });
    await say(b, { t: 'emote', emote: 'fire' });
    expect(a.emotes()).toEqual([]);
    await say(b, { t: 'resign' });
    await say(watcher, { t: 'emote', emote: 'fire' });
    expect(a.emotes()).toEqual([]);
    const { version } = x.data()!;
    const sent = x.w.notices.length;
    await say(b, { t: 'emote', emote: 'shock' });
    expect(a.emotes()).toEqual([['O', 'shock']]);
    expect(b.emotes()).toEqual([]);
    expect(a.last<GameView>().emotes).toEqual({ X: null, O: 'shock' });
    expect(x.data()!.version).toBe(version);
    expect(x.w.notices).toHaveLength(sent);
    for (let i = 0; i < EMOTE_BURST + 3; i++) await say(b, { t: 'emote', emote: 'gg' });
    expect(a.emotes()).toHaveLength(EMOTE_BURST);
    await say(a, { t: 'rematch' });
    await say(b, { t: 'rematch' });
    await say(a, { t: 'resign' });
    expect(a.last<GameView>().emotes).toEqual({ X: null, O: null });
  });
});

describe('in a party room', () => {
  it('go from anyone seated to every other page, the TV included, once a game is over, never saved', async () => {
    const x = world<RoomData>();
    const phone = (name: string, user: Person | null = null): Who => ({ secret: `phone${name}secret0000`, user, tv: false });
    const host = new PartyHost({ ...x.deps, sockets: () => x.sockets as unknown as PartySocket[] });
    await host.create({ code: 'BRKTMP', opener: ann, secret: phone('Ann').secret! });
    const [a, b, tv, stranger] = [phone('Ann', ann), phone('Ben'), { secret: null, user: null, tv: true }, phone('Cat')].map((who) => page(x.sockets, { who })) as Page[];
    const say = (p: typeof a, m: object) => host.message(p!.s as never, JSON.stringify(m));
    await say(b, { t: 'join', name: 'Ben' });
    // In the lobby: nothing.
    await say(b, { t: 'emote', emote: 'clap' });
    await say(a, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'off' } });
    // During the game: nothing.
    await say(b, { t: 'emote', emote: 'clap' });
    expect(tv!.emotes()).toEqual([]);
    const d = x.data()!;
    const over = new PartyHost({ ...x.deps, sockets: () => x.sockets as unknown as PartySocket[] });
    x.set({ ...d, now: { ...d.now!, winners: [] } });
    const send = (p: typeof a, m: object) => over.message(p!.s as never, JSON.stringify(m));
    const key = d.seats.find((s) => s.name === 'Ben')!.key;
    const saves = x.w.saves;
    await send(b, { t: 'emote', emote: 'clap' });
    for (const p of [a, tv, stranger]) expect(p!.emotes()).toEqual([[key, 'clap']]);
    expect(b!.emotes()).toEqual([]);
    // Nobody without a seat, a TV included.
    await send(stranger, { t: 'emote', emote: 'fire' });
    await send(tv, { t: 'emote', emote: 'fire' });
    expect(a!.emotes()).toHaveLength(1);
    for (let i = 0; i < EMOTE_BURST + 3; i++) await send(b, { t: 'emote', emote: 'gg' });
    expect(tv!.emotes()).toHaveLength(EMOTE_BURST);
    expect(x.w.saves).toBe(saves);
  });
});
