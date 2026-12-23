/**
 * Rang Riot in Webecke Party (shared/rangriot/activity.ts, on shared/tv-brawl.ts): run by
 * the lead TV, with phones' controls on the stream, like Goat Royale's
 * (tests/party-royale.test.ts). Driven through the room in a venue with fake sockets.
 */
import { describe, expect, it } from 'vitest';
import type { RoomView, ServerMessage } from '../shared/party/online';
import type { RoomData, Who } from '../shared/party/room';
import {
  RIOT_SETTINGS,
  parseRiotHud,
  parseRiotInput,
  parseRiotSettings,
  riotActivity,
  type Hud,
  type RiotActivityView,
  type RiotData,
  type RiotSettings,
} from '../shared/rangriot/activity';
import type { Person } from '../shared/venue';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { testDb } from './d1';

const T = new Date('2026-12-23T19:00:00Z');

const person = (name: string): Person => ({ id: `u-${name.toLowerCase()}`, name, picture: null });
const ann = person('Ann');
const zed = person('Zed');
const yan = person('Yan');
const phone = (name: string, user: Person | null = null): Who => ({ secret: `phone${name}secret0000`, user, tv: false });

function page(who: Who) {
  const got: ServerMessage[] = [];
  const s: PartySocket = { who, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game as RoomView;
  const streamed = () => got.filter((m): m is Extract<ServerMessage, { t: 's' }> => m.t === 's');
  const errors = () => got.filter((m): m is Extract<ServerMessage, { t: 'error' }> => m.t === 'error').map((m) => m.message);
  return { s, got, last, streamed, errors };
}
type Page = ReturnType<typeof page>;
const tv = (user: Person) => page({ secret: null, user, tv: true });

async function room() {
  let data: RoomData | null = null;
  const sockets: PartySocket[] = [];
  const host = new PartyHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db: testDb().db,
    alarmAt: () => {},
    now: () => T,
    rand: Math.random,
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
  const seat = async (name: string) => {
    const p = open(page(phone(name)));
    await say(p, { t: 'join', name });
    return p;
  };
  open(a);
  return { host, a, open, close, say, seat, data: () => data!, game: () => data!.now!.data as RiotData };
}

const match = (p: Page) => p.last().activity!.view as RiotActivityView;
const critters = (n: number, points = 0) => Array.from({ length: n }, () => ({ points, alive: true, kos: 0, ammo: null }));
const fight = (n: number): Hud => ({ phase: 'fight', round: 0, critters: critters(n), winner: null });
const S = (o: Partial<RiotSettings> = {}): RiotSettings => ({ ...RIOT_SETTINGS, ...o });
/** The end of a match: `winner` got to the target first. */
const over = (n: number, winner: number, target = 5): Hud => ({
  phase: 'over',
  round: 6,
  critters: critters(n).map((c, i) => ({ ...c, points: i === winner ? target : 1 })),
  winner,
});

describe('Rang Riot’s settings and checks', () => {
  it('takes computer critters, their level, the arena or a mix, and points to win', () => {
    expect(parseRiotSettings({ bots: 3, level: 'hard', arena: 'moon', target: 7 })).toBeNull(); // no such arena
    expect(parseRiotSettings({ bots: 3, level: 'hard', arena: 'all', target: 7 })).toEqual({ bots: 3, level: 'hard', arena: 'all', target: 7 });
    expect(parseRiotSettings({ ...RIOT_SETTINGS, arena: 'court' })).toMatchObject({ arena: 'court' });
    expect(parseRiotSettings({ ...RIOT_SETTINGS, bots: 6 })).toBeNull();
    expect(parseRiotSettings({ ...RIOT_SETTINGS, bots: 1.5 })).toBeNull();
    expect(parseRiotSettings({ ...RIOT_SETTINGS, target: 4 })).toBeNull();
    expect(parseRiotSettings({ ...RIOT_SETTINGS, level: 'silly' })).toBeNull();
  });

  it('checks a phone’s stick and buttons', () => {
    expect(parseRiotInput({ x: 0.5, y: -1, r: true, d: false, f: false })).toEqual({ x: 0.5, y: -1, r: true, d: false, f: false });
    expect(parseRiotInput({ x: 0.5, y: -1, r: true, d: false })).toBeNull();
    expect(parseRiotInput({ x: 1.5, y: 0, r: false, d: false, f: false })).toBeNull();
    expect(parseRiotInput({ x: 0, y: 0, r: 1, d: false, f: false })).toBeNull();
    expect(parseRiotInput({ x: 0, y: 0, b: true })).toBeNull();
  });

  it('checks the lead TV’s word as strictly as party mode does', () => {
    const s = S({ target: 3 });
    expect(parseRiotHud(fight(3), 3, s)).toEqual({ hud: fight(3), won: null });
    expect(parseRiotHud(fight(4), 3, s)).toBeNull();
    expect(parseRiotHud({ ...fight(2), phase: 'lobby' }, 2, s)).toBeNull();
    expect(parseRiotHud({ ...fight(2), round: -1 }, 2, s)).toBeNull();
    // Points past the target, a power-up that isn't one, KOs not whole.
    expect(parseRiotHud({ ...fight(2), critters: critters(2, 4) }, 2, s)).toBeNull();
    expect(parseRiotHud({ ...fight(2), critters: [{ points: 0, alive: true, kos: 0, ammo: 'laser' }, ...critters(1)] }, 2, s)).toBeNull();
    expect(parseRiotHud({ ...fight(2), critters: [{ points: 0, alive: true, kos: 0.5, ammo: null }, ...critters(1)] }, 2, s)).toBeNull();
    expect(parseRiotHud({ ...fight(2), critters: [{ points: 0, alive: 'yes', kos: 0, ammo: null }, ...critters(1)] }, 2, s)).toBeNull();
    // A winner only after a round or the match, and in range.
    expect(parseRiotHud({ ...fight(2), winner: 1 }, 2, s)).toBeNull();
    expect(parseRiotHud({ ...fight(2), phase: 'roundEnd', winner: 1 }, 2, s)).toMatchObject({ won: null });
    expect(parseRiotHud({ ...fight(2), phase: 'roundEnd', winner: 2 }, 2, s)).toBeNull();
    // The end needs a winner at the target.
    expect(parseRiotHud(over(2, 1, 3), 2, s)).toMatchObject({ won: [1] });
    expect(parseRiotHud({ ...over(2, 1, 3), winner: null }, 2, s)).toBeNull();
    expect(parseRiotHud({ ...over(2, 1, 3), winner: 0 }, 2, s)).toBeNull();
  });

  it('has a critter for each player and computer, 2 to 6', () => {
    const ctx = { now: T, rand: () => 0.5 };
    const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `k${i}`, name: `P${i}`, picture: null }));
    const start = (n: number, bots: number) => riotActivity.start({ code: 'BRKTMP', game: 1, players: seats(n), host: 'k0', settings: S({ bots }) }, ctx);
    expect(start(1, 0)).toEqual({ error: 'Add a computer critter to play alone.' });
    expect(start(1, 1)).toMatchObject({ data: { slots: ['k0', null] } });
    expect(start(5, 3)).toMatchObject({ data: { slots: ['k0', 'k1', 'k2', 'k3', 'k4', null] } });
    expect(start(6, 0)).toMatchObject({ data: { slots: seats(6).map((s) => s.key) } });
  });
});

describe('Rang Riot in a room', () => {
  it('plays a match to its result: the critter at the points first wins', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'rangriot', settings: S({ bots: 1, target: 3, arena: 'isles' }) });
    const [ka, kb] = [r.a.last().you!, b.last().you!];
    expect(match(b)).toMatchObject({ slots: [ka, kb, null], settings: { bots: 1, target: 3, arena: 'isles' } });
    expect(lead.last().runner).toBe(true);

    await r.say(lead, { t: 'run', m: { phase: 'roundEnd', round: 0, critters: [{ points: 1, alive: true, kos: 2, ammo: 'bolt' }, ...critters(2)], winner: 0 } });
    expect(match(b).hud).toMatchObject({ phase: 'roundEnd', winner: 0, critters: [{ points: 1, ammo: 'bolt' }, {}, {}] });
    await r.say(lead, { t: 'run', m: over(3, 1, 3) });
    expect(r.a.last().activity!.winners).toEqual([kb]);
    const wins = (k: string) => r.a.last().seats.find((s) => s.key === k)!.wins;
    expect([wins(ka), wins(kb)]).toEqual([0, 1]);
    expect(r.data().history.at(-1)!.winners).toEqual(['Ben']);

    // Play again; this time the computer critter wins, which is nobody's win.
    await r.say(r.a, { t: 'again' });
    expect(match(b).hud).toBeNull();
    await r.say(lead, { t: 'run', m: over(3, 2, 3) });
    expect(r.a.last().activity!.winners).toEqual([]);
    expect([wins(ka), wins(kb)]).toEqual([0, 1]);
  });

  it('takes only the lead TV’s word, and drops what doesn’t check out', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    const other = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'rangriot', settings: S({ bots: 0, target: 3 }) });
    await r.say(other, { t: 'run', m: over(2, 0, 3) });
    await r.say(b, { t: 'run', m: over(2, 1, 3) });
    expect(r.a.last().activity!.winners).toBeNull();
    // Too many points for this match, or a winner short of them.
    await r.say(lead, { t: 'run', m: over(2, 0, 5) });
    await r.say(lead, { t: 'run', m: { ...over(2, 0, 3), critters: critters(2, 2) } });
    expect(lead.errors()).toEqual(['That message didn’t make sense.', 'That message didn’t make sense.']);
    expect(r.a.last().activity!.winners).toBeNull();
    expect(match(r.a).hud).toBeNull();
  });

  it('sends each phone’s controls to the lead TV only, and drops anyone else’s', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    const other = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'rangriot', settings: S({ bots: 0 }) });
    const watcher = await r.seat('Wes');
    expect(match(watcher).slots).not.toContain(watcher.last().you);
    const saved = r.data().version;
    const pad = { x: -0.5, y: 0.25, r: true, d: false, f: true };
    await r.say(b, { t: 's', m: pad });
    expect(lead.streamed()).toEqual([{ t: 's', from: b.last().you, m: pad }]);
    expect(other.streamed()).toEqual([]);
    expect(r.a.streamed()).toEqual([]);
    expect(watcher.streamed()).toEqual([]);
    await r.say(watcher, { t: 's', m: pad });
    await r.say(b, { t: 's', m: { ...pad, x: 3 } });
    await r.say(b, { t: 's', m: { x: 0, y: 0, b: true } });
    // The lead TV streams nothing to anyone: other TVs show the scoreboard.
    await r.say(lead, { t: 's', m: { s: {} } });
    expect(lead.streamed()).toHaveLength(1);
    expect(other.streamed()).toEqual([]);
    expect(r.data().version).toBe(saved);
  });

  it('lets a newcomer take over a computer critter, and hands a leaver’s back', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'rangriot', settings: S({ bots: 1 }) });
    const [ka, kb] = [r.a.last().you!, b.last().you!];
    const c = await r.seat('Cat');
    expect(match(c).slots).toEqual([ka, kb, c.last().you]);
    await r.say(c, { t: 's', m: { x: 1, y: 0, r: false, d: true, f: false } });
    expect(lead.streamed().at(-1)).toMatchObject({ from: c.last().you });
    // No computer left: the next one watches.
    const d = await r.seat('Dan');
    expect(match(d).slots).not.toContain(d.last().you);
    // Ben leaves, a computer takes his critter, and the next one in gets it.
    await r.say(b, { t: 'leave' });
    expect(match(c).slots).toEqual([ka, null, c.last().you]);
    const e = await r.seat('Eve');
    expect(match(e).slots).toEqual([ka, e.last().you, c.last().you]);
  });

  it('moves to the next TV when the lead TV goes, which starts the match over', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    const next = r.open(tv(yan));
    await r.say(r.a, { t: 'pick', activity: 'rangriot', settings: S({ bots: 0, target: 3 }) });
    const seed = match(b).seed;
    await r.say(lead, { t: 'run', m: fight(2) });
    r.close(lead);
    expect(next.last().runner).toBe(true);
    expect(match(next)).toMatchObject({ seed, slots: [r.a.last().you, b.last().you] });
    await r.say(lead, { t: 'run', m: over(2, 0, 3) });
    expect(r.a.last().activity!.winners).toBeNull();
    await r.say(next, { t: 'run', m: over(2, 0, 3) });
    expect(r.a.last().activity!.winners).toEqual([r.a.last().you]);
  });

  it('never sends a page an account id or a phone’s secret', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'rangriot', settings: S({ bots: 2 }) });
    await r.say(b, { t: 's', m: { x: 0, y: 0, r: true, d: false, f: false } });
    await r.say(lead, { t: 'run', m: over(4, 0) });
    for (const p of [r.a, b, lead]) {
      const text = JSON.stringify(p.got);
      expect(text).not.toMatch(/u-(ann|zed)/);
      expect(text).not.toContain('secret0000');
    }
    expect((r.data().now!.data as RiotData).won).toEqual([0]);
  });
});
