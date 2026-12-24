/**
 * Sol & Nox as a Webecke Party activity (shared/solnox/activity.ts): picking seats (and so
 * partners) before the level, Next level with the same teams, positions as a stream the
 * rules hear quietly, plates, levers, gems, flags and falls checked on the server, partners
 * leaving, and the fastest team's wins. Driven through the room's rules and through
 * PartyHost with fake sockets.
 */
import { describe, expect, it } from 'vitest';
import { STALE_MS, TELL_MS, sameTeams, solnoxActivity, whyNot, type SolnoxPartyData, type SolnoxPartyView } from '../shared/solnox/activity';
import { LEVELS } from '../shared/solnox/levels';
import { DEAD, type Pos } from '../shared/solnox/online';
import { BODY_H } from '../shared/solnox/physics';
import { newWorld } from '../shared/solnox/world';
import type { RoomView, ServerMessage } from '../shared/party/online';
import { applyMessage, createRoom, view, type RoomCtx, type RoomData, type Who } from '../shared/party/room';
import type { Person } from '../shared/venue';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { testDb } from './d1';

const T0 = new Date('2026-12-23T19:00:00Z').getTime();
const person = (name: string): Person => ({ id: `u-${name.toLowerCase()}`, name, picture: null });
const ann = person('Ann');
const phone = (name: string, user: Person | null = null): Who => ({ secret: `phone${name}secret0000`, user, tv: false });
/** Where a body standing at this tile is, as a page sends it. */
const at = (x: number, y: number, flags = 2): Pos => [x + 0.15, y + 1 - BODY_H, 0, 0, flags];
const LEVEL = 2; // Levers and Plates
const level = LEVELS[LEVEL - 1]!;

function page(who: Who) {
  const got: ServerMessage[] = [];
  const s: PartySocket = { who, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game as RoomView;
  const streamed = () => got.filter((m): m is Extract<ServerMessage, { t: 's' }> => m.t === 's');
  const game = () => last().activity!.view as SolnoxPartyView;
  return { s, got, last, streamed, game };
}
type Page = ReturnType<typeof page>;

/** A room in its venue, with Ann (host) and `names` seated, all online. */
async function room(names: string[]) {
  let data: RoomData | null = null;
  let saves = 0;
  let t = T0;
  const sockets: PartySocket[] = [];
  const clocks: { ms: number; on: boolean }[] = [];
  const host = new PartyHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => {
      saves++;
      data = structuredClone(d);
    },
    sockets: () => sockets,
    db: testDb().db,
    alarmAt: () => {},
    now: () => new Date(t),
    rand: Math.random,
    every: (ms) => {
      const c = { ms, on: true };
      clocks.push(c);
      return () => void (c.on = false);
    },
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
  const others: Page[] = [];
  for (const n of names) {
    const p = open(page(phone(n)));
    await say(p, { t: 'join', name: n });
    others.push(p);
  }
  return {
    host,
    a,
    others,
    open,
    close,
    say,
    clocks,
    data: () => data!,
    saves: () => saves,
    game: () => data!.now!.data as SolnoxPartyData,
    later: (ms: number) => void (t += ms),
    /** A position for a slot, as the page streams it. */
    pos: (p: Page, i: number, s: Pos) => say(p, { t: 's', m: { i, s } }),
    act: (p: Page, m: unknown) => say(p, { t: 'act', m }),
  };
}

type Room = Awaited<ReturnType<typeof room>>;

/** Everyone sits, two by two in the room's order (someone left over plays both), and the host starts the level. */
async function seatAll(r: Room) {
  const all = [r.a, ...r.others];
  for (const [i, p] of all.entries()) await r.act(p, { t: 'sit', slot: i });
  if (all.length % 2) await r.act(all.at(-1)!, { t: 'both' });
  await r.act(r.a, { t: 'go' });
}

/** A room picking seats for Sol & Nox. */
async function seating(names = ['Ben'], settings: unknown = { level: LEVEL }) {
  const r = await room(names);
  await r.say(r.a, { t: 'pick', activity: 'solnox', settings });
  return r;
}

/** A room playing a level, everyone seated two by two in the room's order. */
async function playing(names = ['Ben'], settings: unknown = { level: LEVEL }) {
  const r = await seating(names, settings);
  await seatAll(r);
  return r;
}

const lastError = (p: Page) => (p.got.filter((m) => m.t === 'error').at(-1) as { message: string } | undefined)?.message;

describe('Sol & Nox in a room: picking seats', () => {
  it('starts with every seat empty, and everyone here playing', async () => {
    const r = await seating(['Ben', 'Cat']);
    const v = r.a.game();
    expect(v.phase).toBe('seats');
    expect(v.slots).toEqual(Array(8).fill(null));
    expect(v.players).toEqual([r.a, ...r.others].map((p) => p.last().you));
    expect(v.why).toBe('Sit down as a Sol and a Nox to play.');
    expect(v.teams).toEqual([]);
    expect(v.over).toBe(false);
    expect(r.a.last().activity!.winners).toBeNull();
    // No clock, and nothing heard, until the level starts.
    expect(r.clocks.filter((c) => c.on)).toEqual([]);
    await r.pos(r.a, 0, at(1, 1));
    expect(r.game().pos).toEqual({});
  });

  it('lets each player sit in one empty seat, and move to another', async () => {
    const r = await seating(['Ben', 'Cat']);
    const [b, c] = r.others as [Page, Page];
    const [ann, ben] = [r.a, b].map((p) => p.last().you!);
    await r.act(r.a, { t: 'sit', slot: 0 });
    await r.act(b, { t: 'sit', slot: 0 });
    expect(lastError(b)).toBe('Someone’s sitting there.');
    await r.act(b, { t: 'sit', slot: 3 });
    expect(r.game().slots.slice(0, 4)).toEqual([ann, null, null, ben]);
    expect(r.a.game().why).toBe('Sunflower & Midnight needs a Nox.');
    // Ben moves beside Ann: his old seat is free again.
    await r.act(b, { t: 'sit', slot: 1 });
    expect(r.game().slots.slice(0, 4)).toEqual([ann, ben, null, null]);
    expect(r.a.game().why).toBeNull();
    // Cat sits, then stands up to watch.
    await r.act(c, { t: 'sit', slot: 5 });
    expect(r.a.game().why).toBe('Marigold & Twilight needs a Sol.');
    await r.act(c, { t: 'stand' });
    expect(r.game().slots.filter(Boolean)).toHaveLength(2);
    expect(r.a.game().why).toBeNull();
  });

  it('lets someone alone on a team play both, and give one seat back', async () => {
    const r = await seating(['Ben', 'Cat']);
    const [b, c] = r.others as [Page, Page];
    const cat = c.last().you!;
    await r.act(c, { t: 'both' });
    expect(lastError(c)).toBe('Sit down first.');
    await r.act(c, { t: 'sit', slot: 2 });
    await r.act(c, { t: 'both' });
    expect(r.game().slots.slice(2, 4)).toEqual([cat, cat]);
    expect(c.game().you).toEqual([2, 3]);
    await r.act(c, { t: 'both' });
    expect(lastError(c)).toBe('You’re playing both already.');
    // Nobody can sit in either while Cat has both.
    await r.act(b, { t: 'sit', slot: 3 });
    expect(lastError(b)).toBe('Someone’s sitting there.');
    // Just Sol: Nox's seat is free for Ben.
    await r.act(c, { t: 'sit', slot: 2 });
    await r.act(b, { t: 'sit', slot: 3 });
    expect(r.game().slots.slice(2, 4)).toEqual([cat, b.last().you]);
    // Play both needs the other seat empty.
    await r.act(c, { t: 'both' });
    expect(lastError(c)).toBe('Someone’s sitting there.');
  });

  it('lets only the host start, and only once every team with anyone in it is whole', async () => {
    const r = await seating(['Ben', 'Cat']);
    const [b, c] = r.others as [Page, Page];
    await r.act(r.a, { t: 'go' });
    expect(lastError(r.a)).toBe('Sit down as a Sol and a Nox to play.');
    await r.act(r.a, { t: 'sit', slot: 6 });
    await r.act(b, { t: 'sit', slot: 7 });
    await r.act(c, { t: 'sit', slot: 0 });
    await r.act(r.a, { t: 'go' });
    expect(lastError(r.a)).toBe('Sunflower & Midnight needs a Nox.');
    await r.act(b, { t: 'go' });
    expect(lastError(b)).toBe('Only the host starts the level.');
    // Cat stands up and watches: the host can start with Lemon & Lavender alone.
    await r.act(c, { t: 'stand' });
    r.later(3000);
    await r.act(r.a, { t: 'go' });
    const v = r.a.game();
    expect(v).toMatchObject({ phase: 'play', teams: [3], you: [6], startedAt: T0 + 3000, over: false });
    expect(c.game().you).toEqual([]);
    expect(r.game().world).toEqual(newWorld(level));
    expect(r.clocks.filter((x) => x.on)).toHaveLength(1);
    // The level's on: no more moving seats.
    await r.act(c, { t: 'sit', slot: 0 });
    expect(lastError(c)).toBe('The level’s on. Wait for the next one.');
  });

  it('frees a seat when its player leaves, seats someone who joins, and lets nobody else sit', async () => {
    const r = await seating(['Ben']);
    const [b] = r.others as [Page];
    await r.act(r.a, { t: 'sit', slot: 0 });
    await r.act(b, { t: 'sit', slot: 1 });
    await r.say(b, { t: 'leave' });
    expect(r.game().slots[1]).toBeNull();
    expect(r.game().players).toEqual([r.a.last().you]);
    // Someone who joins now can sit.
    const dan = r.open(page(phone('Dan')));
    await r.say(dan, { t: 'join', name: 'Dan' });
    expect(r.a.game().players).toContain(dan.last().you);
    await r.act(dan, { t: 'sit', slot: 1 });
    expect(r.game().slots[1]).toBe(dan.last().you);
    // A TV, or a seat that isn't playing, can't.
    const tv = r.open(page({ secret: null, user: person('Zed'), tv: true }));
    await r.act(tv, { t: 'sit', slot: 2 });
    expect(r.game().slots[2]).toBeNull();
    const d = r.game();
    expect('error' in solnoxActivity.apply(d, { seat: 'nobody', host: false }, { t: 'sit', slot: 2 }, { now: new Date(T0), rand: Math.random })).toBe(true);
  });

  it('ends with nobody winning when everyone leaves while picking seats', async () => {
    const r = await seating(['Ben']);
    await r.act(r.a, { t: 'sit', slot: 0 });
    await r.say(r.others[0]!, { t: 'leave' });
    expect(r.data().now!.winners).toBeNull();
    await r.say(r.a, { t: 'leave' });
    expect(r.data().now!.winners).toEqual([]);
  });

  it('reads every seat message, and nothing else', () => {
    const parse = solnoxActivity.parse;
    expect(parse({ t: 'sit', slot: 7 })).toEqual({ t: 'sit', slot: 7 });
    expect(parse({ t: 'sit', slot: 8 })).toBeNull();
    expect(parse({ t: 'sit', slot: -1 })).toBeNull();
    expect(parse({ t: 'sit' })).toBeNull();
    expect(parse({ t: 'both', slot: 1 })).toEqual({ t: 'both' });
    expect(parse({ t: 'stand' })).toEqual({ t: 'stand' });
    expect(parse({ t: 'go' })).toEqual({ t: 'go' });
    expect(parse({ t: 'boom' })).toBeNull();
    expect(parse(null)).toBeNull();
    expect(parse('go')).toBeNull();
  });

  it('says why a level can’t start', () => {
    const seats = (...filled: number[]) => Array.from({ length: 8 }, (_, i) => (filled.includes(i) ? `k${i}` : null));
    expect(whyNot(seats())).toBe('Sit down as a Sol and a Nox to play.');
    expect(whyNot(seats(0))).toBe('Sunflower & Midnight needs a Nox.');
    expect(whyNot(seats(0, 1, 3))).toBe('Bumblebee & Indigo needs a Sol.');
    expect(whyNot(seats(0, 1))).toBeNull();
    expect(whyNot(seats(4, 5, 6, 7))).toBeNull();
    expect(whyNot(['x', 'x', null, null, null, null, null, null])).toBeNull();
  });
});

describe('Sol & Nox in a room: settings and Next level', () => {
  it('takes a level that exists, and seats only as they can be', () => {
    const parse = solnoxActivity.settings.parse;
    const seats = (...keys: (string | null)[]) => [...keys, ...Array(8 - keys.length).fill(null)];
    expect(parse({ level: 5 })).toEqual({ level: 5 });
    expect(parse({ level: 99 })).toBeNull();
    expect(parse({ level: 1.5 })).toBeNull();
    expect(parse({ level: 2, seats: seats('a', 'b', 'c', 'c') })).toEqual({ level: 2, seats: seats('a', 'b', 'c', 'c') });
    // Someone in two teams, three seats, the wrong number of seats, or not a key: no.
    expect(parse({ level: 2, seats: seats('a', 'b', 'a') })).toBeNull();
    expect(parse({ level: 2, seats: seats('a', 'a', 'a') })).toBeNull();
    expect(parse({ level: 2, seats: ['a', 'b'] })).toBeNull();
    expect(parse({ level: 2, seats: seats('a', 7 as never) })).toBeNull();
    expect(parse({ level: 2, seats: seats('a', '') })).toBeNull();
    expect(parse({ level: 2, seats: seats('a', 'x'.repeat(41)) })).toBeNull();
    expect(parse({ level: 2, seats: 'a' })).toBeNull();
  });

  it('goes straight to the next level with the same teams', async () => {
    const r = await playing(['Ben', 'Cat'], { level: 1 });
    const [b, c] = r.others as [Page, Page];
    const slots = r.game().slots;
    const { doors } = LEVELS[0]!;
    await r.pos(r.a, 0, at(doors[0].x, doors[0].y));
    await r.pos(b, 1, at(doors[1].x, doors[1].y));
    await r.pos(c, 2, at(doors[0].x, doors[0].y));
    await r.pos(c, 3, at(doors[1].x, doors[1].y));
    expect(r.a.game().over).toBe(true);
    // Only the host.
    await r.say(b, { t: 'pick', activity: 'solnox', settings: sameTeams(2, b.game()) });
    expect(lastError(b)).toBe('Only the host picks the game.');
    r.later(60_000);
    await r.say(r.a, { t: 'pick', activity: 'solnox', settings: sameTeams(2, r.a.game()) });
    expect(r.a.game()).toMatchObject({ phase: 'play', level: 2, slots, teams: [0, 1], startedAt: T0 + 60_000, over: false });
    expect(r.game().world).toEqual(newWorld(LEVELS[1]!));
    expect(r.data().now!.players).toEqual([r.a, b, c].map((p) => p.last().you));
    expect(r.data().game).toBe(2);
  });

  it('plays a level again with the same teams the same way', async () => {
    const r = await playing(['Ben', 'Cat'], { level: 1 });
    const slots = r.game().slots;
    await r.say(r.a, { t: 'end' });
    await r.say(r.a, { t: 'pick', activity: 'solnox', settings: sameTeams(1, { slots }) });
    expect(r.a.game()).toMatchObject({ phase: 'play', level: 1, slots });
  });

  it('picks seats first, keeping the teams, when someone’s new or a partner is gone', async () => {
    const r = await playing(['Ben', 'Cat', 'Dan'], { level: 1 });
    const d = r.others[2]!;
    const slots = r.game().slots;
    await r.say(r.a, { t: 'end' });
    // Dan's gone: Cat is alone on her team.
    await r.say(d, { t: 'leave' });
    await r.say(r.a, { t: 'pick', activity: 'solnox', settings: sameTeams(2, { slots }) });
    expect(r.a.game()).toMatchObject({ phase: 'seats', level: 2, why: 'Bumblebee & Indigo needs a Nox.' });
    expect(r.game().slots).toEqual([...slots.slice(0, 3), null, null, null, null, null]);

    // Everyone's back in their seats, but Eve is new: she gets to pick one first.
    const q = await playing(['Ben'], { level: 1 });
    const qs = q.game().slots;
    await q.say(q.a, { t: 'end' });
    const eve = q.open(page(phone('Eve')));
    await q.say(eve, { t: 'join', name: 'Eve' });
    await q.say(q.a, { t: 'pick', activity: 'solnox', settings: sameTeams(2, { slots: qs }) });
    expect(q.a.game()).toMatchObject({ phase: 'seats', slots: qs, why: null });
    expect(q.a.game().players).toContain(eve.last().you);
  });

  it('keeps the level a lobby start picked, and picks seats then', async () => {
    const r = await playing(['Ben'], { level: 3 });
    await r.say(r.a, { t: 'end' });
    await r.say(r.a, { t: 'pick', activity: 'solnox', settings: { level: 3 } });
    expect(r.a.game()).toMatchObject({ phase: 'seats', level: 3 });
    expect(r.game().slots.every((k) => k === null)).toBe(true);
  });

  it('has no level after the last', () => {
    expect(solnoxActivity.settings.parse(sameTeams(LEVELS.length + 1, { slots: Array(8).fill(null) }))).toBeNull();
  });
});

describe('Sol & Nox in a room: who plays', () => {
  it('takes 2 to 8 players, a level that exists, and nobody mid-level', async () => {
    expect(solnoxActivity.players).toEqual({ min: 2, max: 8 });
    // Newcomers join while seats are picked (above), never once the level is on.
    expect(solnoxActivity.joinMidway).toBe(true);

    const alone = await room([]);
    await alone.say(alone.a, { t: 'pick', activity: 'solnox', settings: { level: 1 } });
    expect(alone.a.got.at(-2)).toEqual({ t: 'error', message: 'Sol & Nox needs at least 2 players.' });

    const r = await playing();
    const late = r.open(page(phone('Dan')));
    await r.say(late, { t: 'join', name: 'Dan' });
    expect(r.data().now!.players).toHaveLength(2);
    expect(late.game().you).toEqual([]);
    // A newcomer watching: their positions go nowhere.
    const before = r.a.streamed().length;
    await r.pos(late, 0, at(1, 1));
    expect(r.a.streamed()).toHaveLength(before);
  });
});

describe('Sol & Nox in a room: positions', () => {
  it('reach every other page and the TV as they are, and are heard quietly, never saved', async () => {
    const r = await playing();
    const [b] = r.others as [Page];
    const tv = r.open(page({ secret: null, user: person('Zed'), tv: true }));
    const ben = b.last().you!;
    const saves = r.saves();
    const version = r.data().version;
    const s = at(level.starts[1].x, level.starts[1].y);

    await r.pos(b, 1, s);
    expect(r.a.streamed()).toEqual([{ t: 's', from: ben, m: { i: 1, s } }]);
    expect(tv.streamed()).toEqual([{ t: 's', from: ben, m: { i: 1, s } }]);
    // Not back to Ben, who instead hears the room's clock (once a second).
    expect(b.streamed()).toEqual([{ t: 's', from: null, m: { now: T0 } }]);
    await r.pos(b, 1, s);
    expect(b.streamed()).toHaveLength(1);
    r.later(TELL_MS);
    await r.pos(b, 1, s);
    expect(b.streamed()).toHaveLength(2);

    // Kept in memory only: nothing saved, no state sent.
    expect(r.saves()).toBe(saves);
    expect(r.data().version).toBe(version);
    expect(r.game().pos).toEqual({});
    // Views never carry positions.
    expect(JSON.stringify(tv.last())).not.toContain('pos');
  });

  it('drops malformed ones, and doesn’t hear a player for someone else’s character', async () => {
    const r = await playing();
    const [b] = r.others as [Page];
    const plate = level.plates[0]!;
    await r.say(b, { t: 's', m: { i: 1, s: [1, 2, 3] } });
    await r.say(b, { t: 's', m: { i: 9, s: at(1, 1) } });
    expect(r.a.streamed()).toEqual([]);
    // Ben says he's Ann's Sol, on a plate: passed on, but it presses nothing.
    await r.pos(b, 0, at(plate.x, plate.y));
    expect(r.data().now!.data).toMatchObject({ world: { plates: { [plate.id]: false } } });
    expect(r.a.game().world.plates[plate.id]).toBe(false);
  });

  it('saves a plate pressed and let go, and sends the world to everyone', async () => {
    const r = await playing();
    const [b] = r.others as [Page];
    const plate = level.plates[0]!;
    const version = r.data().version;
    await r.pos(b, 1, at(plate.x, plate.y));
    expect(r.data().version).toBe(version + 1);
    expect((r.data().now!.data as SolnoxPartyData).world.plates[plate.id]).toBe(true);
    expect(r.a.game().world.plates[plate.id]).toBe(true);
    // The saved data keeps where Ben was.
    expect((r.data().now!.data as SolnoxPartyData).pos['1']!.s).toEqual(at(plate.x, plate.y));
    // Dead presses nothing.
    await r.pos(b, 1, at(plate.x, plate.y, DEAD));
    expect(r.a.game().world.plates[plate.id]).toBe(false);
  });

  it('lets go of a plate when a page stops sending (it closed)', async () => {
    const r = await playing();
    const [b] = r.others as [Page];
    const plate = level.plates[0]!;
    expect(r.clocks).toEqual([{ ms: 1000, on: true }]);
    await r.pos(b, 1, at(plate.x, plate.y));
    r.close(b);
    await r.host.beat();
    expect(r.a.game().world.plates[plate.id]).toBe(true);
    r.later(STALE_MS);
    await r.host.beat();
    expect(r.a.game().world.plates[plate.id]).toBe(false);
  });
});

describe('Sol & Nox in a room: levers, gems, flags and falls', () => {
  it('pulls a lever or gives a gem only to a character standing at it', async () => {
    const r = await playing();
    const lever = level.levers[0]!;
    const i = level.gems.findIndex((g) => g.role === 0);
    const gem = level.gems[i]!;
    await r.pos(r.a, 0, at(level.starts[0].x, level.starts[0].y));
    const version = r.data().version;
    const states = r.a.got.length;

    await r.act(r.a, { t: 'lever', slot: 0, id: lever.id });
    await r.act(r.a, { t: 'gem', slot: 0, i });
    // Too far: nothing changes, no error shows, and Ann gets the world back to put right what she guessed.
    expect(r.data().version).toBe(version);
    expect(r.a.got.slice(states).map((m) => m.t)).toEqual(['state', 'state']);
    expect(r.a.game().world.levers[lever.id]).toBe(false);
    expect(r.a.game().world.gems[i]).toBe(-1);

    await r.pos(r.a, 0, at(lever.x, lever.y));
    await r.act(r.a, { t: 'lever', slot: 0, id: lever.id });
    expect(r.others[0]!.game().world.levers[lever.id]).toBe(true);
    await r.pos(r.a, 0, at(gem.x, gem.y));
    await r.act(r.a, { t: 'gem', slot: 0, i });
    expect(r.others[0]!.game().world.gems[i]).toBe(0);
    // Dead, it reaches nothing.
    await r.pos(r.a, 0, at(lever.x, lever.y, DEAD));
    await r.act(r.a, { t: 'lever', slot: 0, id: lever.id });
    expect(r.a.game().world.levers[lever.id]).toBe(true);
  });

  it('moves the team’s flag and counts falls, and refuses another player’s character', async () => {
    const r = await playing();
    const flag = level.flags[0]!;
    await r.pos(r.a, 0, at(flag.x, flag.y));
    await r.act(r.a, { t: 'flag', slot: 0, i: 0 });
    expect(r.a.game().world.flags[0]).toBe(0);
    await r.act(r.a, { t: 'died', slot: 0 });
    expect(r.a.game().world.deaths[0]).toBe(1);
    await r.act(r.a, { t: 'died', slot: 1 });
    expect(r.a.got.at(-2)).toEqual({ t: 'error', message: 'You’re not playing this level.' });
    expect(r.a.game().world.deaths[0]).toBe(1);
  });
});

describe('Sol & Nox in a room: the end', () => {
  it('gives the fastest team through its doors a win each, once every team is through', async () => {
    const r = await playing(['Ben', 'Cat', 'Dan'], { level: 1 });
    const [b, c, d] = r.others as [Page, Page, Page];
    const { doors } = LEVELS[0]!;
    const sol = at(doors[0].x, doors[0].y);
    const nox = at(doors[1].x, doors[1].y);
    r.later(40_000);
    await r.pos(c, 2, sol);
    await r.pos(d, 3, nox);
    expect(r.a.game().world.done).toEqual([null, 40_000, null, null]);
    expect(r.data().now!.winners).toBeNull();
    // A finished team changes nothing any more.
    await r.act(c, { t: 'died', slot: 2 });
    expect(r.a.game().world.deaths[1]).toBe(0);
    r.later(5_000);
    await r.pos(r.a, 0, sol);
    await r.pos(b, 1, nox);
    const v = r.a.last();
    expect(v.activity!.winners).toEqual([c.last().you, d.last().you]);
    expect(r.a.game().over).toBe(true);
    expect(v.seats.map((s) => [s.name, s.wins])).toEqual([
      ['Ann', 0],
      ['Ben', 0],
      ['Cat', 1],
      ['Dan', 1],
    ]);
    expect(r.data().history.at(-1)!.winners).toEqual(['Cat', 'Dan']);
    // Over: no more hearing.
    const version = r.data().version;
    await r.pos(r.a, 0, sol);
    expect(r.data().version).toBe(version);
    // The room's Play again: the settings the level started with, so seats are picked again.
    await r.say(r.a, { t: 'again' });
    expect(r.a.game()).toMatchObject({ phase: 'seats', level: 1, players: [r.a, b, c, d].map((p) => p.last().you) });
    expect(r.game().world).toEqual(newWorld(LEVELS[0]!));
  });

  it('gives a solo player their win too', async () => {
    const r = await playing(['Ben', 'Cat'], { level: 1 });
    const [b, c] = r.others as [Page, Page];
    const { doors } = LEVELS[0]!;
    await r.pos(c, 2, at(doors[0].x, doors[0].y));
    await r.pos(c, 3, at(doors[1].x, doors[1].y));
    r.later(1000);
    await r.pos(r.a, 0, at(doors[0].x, doors[0].y));
    await r.pos(b, 1, at(doors[1].x, doors[1].y));
    expect(r.a.last().activity!.winners).toEqual([c.last().you]);
  });

  it('names nobody when the host ends it, or when every team left before finishing', async () => {
    const r = await playing();
    await r.say(r.a, { t: 'end' });
    expect(r.a.last().activity).toBeNull();
    expect(r.a.last().seats.every((s) => s.wins === 0)).toBe(true);

    const q = await playing(['Ben', 'Cat']);
    const [b, c] = q.others as [Page, Page];
    await q.say(c, { t: 'leave' });
    expect(q.game().teams).toEqual([0]);
    await q.say(b, { t: 'leave' });
    // Ann alone has both now; then she leaves too, and nobody wins.
    expect(q.game().slots.slice(0, 2)).toEqual([q.a.last().you, q.a.last().you]);
    await q.say(q.a, { t: 'leave' });
    expect(q.data().now!.winners).toEqual([]);
    expect(q.data().history.at(-1)!.winners).toEqual([]);
  });
});

describe('Sol & Nox in a room: leaving mid-level', () => {
  it('gives the partner both characters, and hears them for both', async () => {
    const r = await playing(['Ben', 'Cat', 'Dan']);
    const [b, , d] = r.others as [Page, Page, Page];
    const plate = level.plates[0]!;
    await r.pos(b, 1, at(plate.x, plate.y));
    expect(r.a.game().world.plates[plate.id]).toBe(true);
    await r.say(b, { t: 'leave' });
    // Ben's off the plate, and Ann plays Nox too.
    expect(r.a.game().world.plates[plate.id]).toBe(false);
    expect(r.a.game().you).toEqual([0, 1]);
    await r.pos(r.a, 1, at(plate.x, plate.y));
    expect(d.game().world.plates[plate.id]).toBe(true);
    // The host removes Dan: Cat plays both.
    await r.say(r.a, { t: 'kick', seat: d.last().you });
    expect(r.game().slots.slice(2, 4)).toEqual([r.others[1]!.last().you, r.others[1]!.last().you]);
  });
});

describe('Sol & Nox in a room: what each page sees', () => {
  it('shows every page the world and the teams, with no phone or account ids, and a TV no one’s slots', () => {
    const rand = Math.random;
    let d = createRoom({ code: 'BRKTMP', opener: ann, secret: 'phoneAnnsecret0000' }, { now: new Date(T0), rand });
    const ben = phone('Ben');
    const annWho: Who = { secret: 'phoneAnnsecret0000', user: ann, tv: false };
    const online = () => new Set(d.seats.map((s) => s.key));
    const ctx = (): RoomCtx => ({ now: new Date(T0), rand, online: online(), tvs: 1 });
    for (const [who, m] of [
      [ben, { t: 'join', name: 'Ben' }],
      [annWho, { t: 'pick', activity: 'solnox', settings: { level: 3 } }],
      [annWho, { t: 'act', m: { t: 'sit', slot: 0 } }],
      [ben, { t: 'act', m: { t: 'sit', slot: 1 } }],
      [annWho, { t: 'act', m: { t: 'go' } }],
    ] as const) {
      const c = applyMessage(d, who, m, ctx());
      if ('error' in c) throw new Error(c.error);
      d = c.data;
    }
    const tv = view(d, { secret: null, user: person('Zed'), tv: true }, { ...ctx(), watching: 0 });
    const mine = view(d, annWho, { ...ctx(), watching: 0 });
    expect((tv.activity!.view as SolnoxPartyView).you).toEqual([]);
    expect((mine.activity!.view as SolnoxPartyView).you).toEqual([0]);
    expect(tv.activity!.view).toMatchObject({ level: 3, teams: [0], world: newWorld(LEVELS[2]!), over: false });
    for (const v of [tv, mine]) {
      const text = JSON.stringify(v);
      expect(text).not.toContain('secret');
      expect(text).not.toContain('u-ann');
      expect(text).not.toContain('"pos"');
    }
  });
});
