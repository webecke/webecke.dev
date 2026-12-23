/**
 * Goat Royale in Webecke Party (shared/royale-activity.ts, on shared/tv-brawl.ts): run by
 * the lead TV, with phones' controls on the stream. Driven through the room in a venue
 * (worker/party/host.ts) with fake sockets, as tests/party-runner.test.ts does.
 */
import { describe, expect, it } from 'vitest';
import type { RoomView, ServerMessage } from '../shared/party/online';
import type { RoomData, Who } from '../shared/party/room';
import { newRoyale } from '../shared/royale';
import {
  parseRoyaleHud,
  parseRoyaleInput,
  parseRoyaleSettings,
  parseRoyaleSnapshot,
  royaleActivity,
  type Hud,
  type RoyaleActivityView,
  type RoyaleData,
} from '../shared/royale-activity';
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
  return { host, a, open, close, say, seat, data: () => data!, game: () => data!.now!.data as RoyaleData };
}

const brawl = (p: Page) => p.last().activity!.view as RoyaleActivityView;
const goats = (n: number, lives = 3) => Array.from({ length: n }, () => ({ lives, kos: 0, daze: 0 }));
const fight = (n: number): Hud => ({ phase: 'fight', goats: goats(n), places: null });

describe('Goat Royale’s settings and checks', () => {
  it('takes computer goats off or at a level, and nothing else', () => {
    expect(parseRoyaleSettings({ bots: null })).toEqual({ bots: null });
    expect(parseRoyaleSettings({ bots: 'hard' })).toEqual({ bots: 'hard' });
    expect(parseRoyaleSettings({ bots: 'impossible' })).toBeNull();
    expect(parseRoyaleSettings('hard')).toBeNull();
  });

  it('checks a phone’s controls', () => {
    expect(parseRoyaleInput({ x: 0.5, y: -1, b: true })).toEqual({ x: 0.5, y: -1, b: true });
    expect(parseRoyaleInput({ x: 2, y: 0, b: false })).toBeNull();
    expect(parseRoyaleInput({ x: 0, y: 0, b: 'yes' })).toBeNull();
    expect(parseRoyaleInput({ x: 0, y: 0, b: false, extra: 'x'.repeat(500) })).toBeNull();
    expect(parseRoyaleInput({ x: Number.NaN, y: 0, b: false })).toBeNull();
  });

  it('checks the lead TV’s word as strictly as party mode does', () => {
    expect(parseRoyaleHud(fight(3), 3)).toEqual({ hud: fight(3), won: null });
    // The wrong number of goats, numbers out of range or not whole, an unknown phase.
    expect(parseRoyaleHud(fight(4), 3)).toBeNull();
    expect(
      parseRoyaleHud(
        {
          ...fight(2),
          goats: [
            { lives: 4, kos: 0, daze: 0 },
            { lives: 1, kos: 0, daze: 0 },
          ],
        },
        2,
      ),
    ).toBeNull();
    expect(
      parseRoyaleHud(
        {
          ...fight(2),
          goats: [
            { lives: 1, kos: -1, daze: 0 },
            { lives: 1, kos: 0, daze: 0 },
          ],
        },
        2,
      ),
    ).toBeNull();
    expect(
      parseRoyaleHud(
        {
          ...fight(2),
          goats: [
            { lives: 1, kos: 0, daze: 1.5 },
            { lives: 1, kos: 0, daze: 0 },
          ],
        },
        2,
      ),
    ).toBeNull();
    expect(parseRoyaleHud({ ...fight(2), phase: 'lobby' }, 2)).toBeNull();
    // Places only at the end, and the end needs them: one for each goat, someone first.
    expect(parseRoyaleHud({ ...fight(2), places: [1, 2] }, 2)).toBeNull();
    expect(parseRoyaleHud({ phase: 'over', goats: goats(2), places: null }, 2)).toBeNull();
    expect(parseRoyaleHud({ phase: 'over', goats: goats(2), places: [2, 2] }, 2)).toBeNull();
    expect(parseRoyaleHud({ phase: 'over', goats: goats(2), places: [1, 3] }, 2)).toBeNull();
    expect(parseRoyaleHud({ phase: 'over', goats: goats(3), places: [2, 1, 1] }, 3)).toMatchObject({ won: [1, 2] });
  });

  it('rebuilds a snapshot with only what drawing needs, in range', () => {
    const s = newRoyale(3, 42);
    const got = parseRoyaleSnapshot(JSON.parse(JSON.stringify({ s: { ...s, goats: s.goats.map((g, i) => (i === 0 ? { ...g, x: 1e9, secret: 'x' } : g)) } })));
    expect(got!.s.goats).toHaveLength(3);
    expect(got!.s.goats[0]!.x).toBe(999);
    expect(got!.s.goats[0]).not.toHaveProperty('secret');
    expect(parseRoyaleSnapshot({ s: { ...s, goats: [] } })).toBeNull();
    expect(parseRoyaleSnapshot({ s: { ...s, phase: 'party' } })).toBeNull();
    expect(parseRoyaleSnapshot('snap')).toBeNull();
  });

  it('needs a second player or computer goats', () => {
    const ctx = { now: T, rand: () => 0.5 };
    const one = [{ key: 'aaa', name: 'Ann', picture: null }];
    expect(royaleActivity.start({ code: 'BRKTMP', game: 1, players: one, host: 'aaa', settings: { bots: null } }, ctx)).toEqual({
      error: 'Turn on computer goats to brawl alone.',
    });
    const c = royaleActivity.start({ code: 'BRKTMP', game: 1, players: one, host: 'aaa', settings: { bots: 'easy' } }, ctx);
    expect('data' in c && c.data.slots).toEqual(['aaa', null, null, null]);
  });
});

describe('Goat Royale in a room', () => {
  it('needs a TV, gives players slots in the room’s order, and computer goats the rest', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: 'hard' } });
    expect(r.a.errors().at(-1)).toBe('Goat Royale needs a TV. Open this room on one first.');
    const lead = r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: 'hard' } });
    const v = brawl(b);
    expect(v.slots).toEqual([r.a.last().you, b.last().you, null, null]);
    expect(v.settings).toEqual({ bots: 'hard' });
    expect(lead.last().runner).toBe(true);
    expect(brawl(lead)).toEqual(v);
  });

  it('plays a brawl to its result: the goats in first place win, and a computer’s win is nobody’s', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const c = await r.seat('Cat');
    const lead = r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: 'medium' } });
    const [ka, kb, kc] = [r.a, b, c].map((p) => p.last().you!);

    await r.say(lead, { t: 'run', m: { phase: 'countdown', goats: goats(4), places: null } });
    const saved = r.data().version;
    // The same word twice changes nothing.
    await r.say(lead, { t: 'run', m: { phase: 'countdown', goats: goats(4), places: null } });
    expect(r.data().version).toBe(saved);
    await r.say(lead, { t: 'run', m: { phase: 'fight', goats: [{ lives: 2, kos: 1, daze: 40 }, ...goats(3)], places: null } });
    expect(brawl(b).hud!.goats[0]).toEqual({ lives: 2, kos: 1, daze: 40 });

    // Ann and Ben tie for first; Cat and the computer don't.
    await r.say(lead, { t: 'run', m: { phase: 'over', goats: goats(4, 1), places: [1, 1, 3, 4] } });
    expect(r.a.last().activity!.winners).toEqual([ka, kb]);
    const wins = (k: string) => r.a.last().seats.find((s) => s.key === k)!.wins;
    expect([wins(ka), wins(kb), wins(kc)]).toEqual([1, 1, 0]);
    expect(r.data().history.at(-1)!.winners).toEqual(['Ann', 'Ben']);
    expect(r.data().now!.ranBy).toEqual(['u-ann']);

    // Over: nothing more from the TV counts, and the host plays again with the same players.
    await r.say(lead, { t: 'run', m: { phase: 'over', goats: goats(4), places: [4, 3, 2, 1] } });
    expect(wins(ka)).toBe(1);
    await r.say(r.a, { t: 'again' });
    expect(brawl(c).slots).toEqual([ka, kb, kc, null]);
    expect(brawl(c).hud).toBeNull();

    // A computer goat wins this one: nobody gets a win.
    await r.say(lead, { t: 'run', m: { phase: 'over', goats: goats(4), places: [2, 3, 4, 1] } });
    expect(r.a.last().activity!.winners).toEqual([]);
    expect(wins(ka)).toBe(1);
    expect(r.data().history.at(-1)!.winners).toEqual([]);
  });

  it('takes only the lead TV’s word, and drops what doesn’t check out', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    const other = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: null } });
    expect(other.last().runner).toBe(false);
    await r.say(other, { t: 'run', m: { phase: 'over', goats: goats(2), places: [1, 2] } });
    await r.say(b, { t: 'run', m: { phase: 'over', goats: goats(2), places: [2, 1] } });
    expect(r.a.last().activity!.winners).toBeNull();
    await r.say(lead, { t: 'run', m: { phase: 'over', goats: goats(4), places: [1, 2, 3, 4] } });
    expect(lead.errors().at(-1)).toBe('That message didn’t make sense.');
    await r.say(lead, { t: 'run', m: { phase: 'fight', goats: [{ lives: 9, kos: 0, daze: 0 }, ...goats(1)], places: null } });
    expect(lead.errors()).toHaveLength(2);
    expect(brawl(r.a).hud).toBeNull();
    expect(r.a.last().activity!.winners).toBeNull();
    // A phone can't send the game anything else either.
    await r.say(b, { t: 'act', m: { t: 'win' } });
    expect(b.errors().at(-1)).toBe('That message didn’t make sense.');
  });

  it('sends each phone’s controls to the lead TV only, and drops anyone else’s', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    const other = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: null } });
    const watcher = await r.seat('Wes'); // seated after it started, with no computer goat to take over
    expect(brawl(watcher).slots).not.toContain(watcher.last().you);
    const saved = r.data().version;

    await r.say(b, { t: 's', m: { x: 0.5, y: -0.25, b: true } });
    expect(lead.streamed()).toEqual([{ t: 's', from: b.last().you, m: { x: 0.5, y: -0.25, b: true } }]);
    expect(other.streamed()).toEqual([]);
    expect(r.a.streamed()).toEqual([]);
    expect(watcher.streamed()).toEqual([]);

    // Someone not playing, a page with no seat, or controls that make no sense: dropped.
    await r.say(watcher, { t: 's', m: { x: 1, y: 0, b: false } });
    await r.say(r.open(page(phone('Nobody'))), { t: 's', m: { x: 1, y: 0, b: false } });
    await r.say(b, { t: 's', m: { x: 5, y: 0, b: false } });
    await r.say(b, { t: 's', m: { go: 'left' } });
    expect(lead.streamed()).toHaveLength(1);
    // Never saved.
    expect(r.data().version).toBe(saved);
  });

  it('passes the lead TV’s snapshots to the other TVs, checked, and nobody else’s', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    const other = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: null } });
    const s = newRoyale(2, 9);
    await r.say(lead, { t: 's', m: { s } });
    expect(other.streamed()).toHaveLength(1);
    expect(other.streamed()[0]).toMatchObject({ from: null, m: { s: { phase: 'countdown', goats: [{ lives: 3 }, { lives: 3 }] } } });
    expect(b.streamed()).toEqual([]);
    expect(r.a.streamed()).toEqual([]);
    // The other TV isn't running it: its snapshots go nowhere.
    await r.say(other, { t: 's', m: { s } });
    expect(lead.streamed()).toEqual([]);
    await r.say(lead, { t: 's', m: { s: { ...s, goats: 'lots' } } });
    expect(other.streamed()).toHaveLength(1);
  });

  it('lets a newcomer take over a computer goat, and hands a leaver’s back', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: 'easy' } });
    const [ka, kb] = [r.a.last().you!, b.last().you!];
    const c = await r.seat('Cat');
    const kc = c.last().you!;
    expect(brawl(c).slots).toEqual([ka, kb, kc, null]);
    expect(r.a.last().activity!.players).toEqual([ka, kb, kc]);
    await r.say(c, { t: 's', m: { x: 0, y: 1, b: false } });
    expect(lead.streamed().at(-1)).toEqual({ t: 's', from: kc, m: { x: 0, y: 1, b: false } });

    // Ben leaves: a computer takes his goat, and the next one in gets it.
    await r.say(b, { t: 'leave' });
    expect(brawl(c).slots).toEqual([ka, null, kc, null]);
    const d = await r.seat('Dan');
    expect(brawl(d).slots).toEqual([ka, d.last().you, kc, null]);
    const e = await r.seat('Eve');
    expect(brawl(e).slots).toEqual([ka, d.last().you, kc, e.last().you]);
    // Every goat is someone's now: the next one watches.
    const f = await r.seat('Fay');
    expect(brawl(f).slots).not.toContain(f.last().you);
    expect(r.a.last().activity!.players).not.toContain(f.last().you);
  });

  it('ends with no winner when every player has gone, or when the host ends it', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    r.open(tv(ann));
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: 'easy' } });
    await r.say(r.a, { t: 'end' });
    expect(r.a.last().activity).toBeNull();
    expect(r.data().seats.every((s) => s.wins === 0)).toBe(true);

    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: 'easy' } });
    await r.say(b, { t: 'leave' });
    expect(r.data().now!.winners).toBeNull();
    await r.say(r.a, { t: 'leave' });
    expect(r.data().now!.winners).toEqual([]);
    expect((r.data().now!.data as RoyaleData).slots).toEqual([null, null, null, null]);
  });

  it('moves to the next TV when the lead TV goes, which starts the brawl over', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(ann));
    const next = r.open(tv(yan));
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: null } });
    const seed = brawl(b).seed;
    await r.say(lead, { t: 'run', m: fight(2) });
    r.close(lead);
    expect(next.last().runner).toBe(true);
    // The same slots and seed: the new lead TV starts the same island over.
    expect(brawl(next)).toMatchObject({ seed, slots: [r.a.last().you, b.last().you] });
    await r.say(lead, { t: 'run', m: { phase: 'over', goats: goats(2), places: [1, 2] } });
    expect(r.a.last().activity!.winners).toBeNull();
    await r.say(next, { t: 'run', m: { phase: 'countdown', goats: goats(2), places: null } });
    expect(brawl(b).hud!.phase).toBe('countdown');
    await r.say(b, { t: 's', m: { x: 1, y: 0, b: true } });
    expect(next.streamed().at(-1)).toMatchObject({ from: b.last().you });
    await r.say(next, { t: 'run', m: { phase: 'over', goats: goats(2), places: [2, 1] } });
    expect(r.a.last().activity!.winners).toEqual([b.last().you]);
    expect(r.data().now!.ranBy).toEqual(['u-ann', 'u-yan']);
  });

  it('never sends a page an account id or a phone’s secret', async () => {
    const r = await room();
    const b = await r.seat('Ben');
    const lead = r.open(tv(zed));
    await r.say(r.a, { t: 'pick', activity: 'royale', settings: { bots: 'easy' } });
    await r.say(b, { t: 's', m: { x: 0, y: 0, b: true } });
    await r.say(lead, { t: 'run', m: { phase: 'over', goats: goats(4), places: [1, 2, 3, 4] } });
    for (const p of [r.a, b, lead]) {
      const text = JSON.stringify(p.got);
      expect(text).not.toMatch(/u-(ann|zed)/);
      expect(text).not.toContain('secret0000');
    }
  });
});
