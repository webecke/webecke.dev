// Starting a game with people you picked (worker/invite.ts): checking the invite, the
// table and Tack starting at once with the invited person to move, telling them, and a
// person's own name replacing what the invite said.
import { describe, expect, it } from 'vitest';
import { readInvite } from '../worker/invite';
import { TableHost, type Socket } from '../worker/table/host';
import { TackHost, type Socket as TackSocket } from '../worker/tack/host';
import type { GameData, Seat } from '../worker/tack/game';
import { createTable, refreshSeat, view, type TableData } from '../shared/table/table';
import { rulesFor } from '../shared/table/games';
import type { TurnNotices } from '../worker/turns';
import type { Person } from '../shared/venue';
import { testDb } from './d1';

const T = Date.parse('2026-12-14T12:00:00Z');
const goat = (g: string) => `https://account.webecke.dev/avatars/${g}.webp`;
const ann: Person = { id: 'u-ann', name: 'Ann', picture: goat('wizard') };
const ben: Person = { id: 'u-ben', name: 'Ben', picture: goat('gardener') };
const cy: Person = { id: 'u-cy', name: 'Cy', picture: null };
let seed = 7;
const ctx = () => ({ now: T, rand: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646 });

describe('checking an invite', () => {
  it('takes ids, a first name and a goat', () => {
    expect(readInvite(undefined, { max: 1, self: 'u-ann' })).toEqual([]);
    expect(readInvite({}, { max: 1, self: 'u-ann' })).toEqual([]);
    expect(readInvite({ invite: [{ id: 'u-ben', name: '  Ben  Franklin ', picture: goat('gardener') }] }, { max: 1, self: 'u-ann' })).toEqual([ben]);
    expect(readInvite({ invite: [{ id: 'u-cy', name: '', picture: null }] }, { max: 1, self: 'u-ann' })).toEqual([{ id: 'u-cy', name: 'Player', picture: null }]);
  });

  it('refuses anything else', () => {
    const bad = [
      { invite: [] },
      { invite: 'u-ben' },
      { invite: [ben, cy] },
      { invite: [{ ...ann }] },
      { invite: [{ id: '', name: 'X', picture: null }] },
      { invite: [{ id: 'x'.repeat(129), name: 'X', picture: null }] },
      { invite: [{ id: 'u-ben', name: 'Ben', picture: 'https://example.com/me.png' }] },
      { invite: [{ id: 'u-ben', name: 'Ben', picture: goat('../../x') }] },
    ];
    for (const body of bad) expect(readInvite(body, { max: 1, self: 'u-ann' }), JSON.stringify(body)).toHaveProperty('error');
    expect(readInvite({ invite: [ben, ben] }, { max: 3, self: 'u-ann' })).toEqual({ error: 'You picked someone twice.' });
    expect(readInvite({ invite: [ben, cy] }, { max: 3, self: 'u-ann' })).toEqual([ben, cy]);
  });
});

describe('a table started by invite', () => {
  it('seats the people invited first and starts, the first of them to move', () => {
    const d = createTable({ code: 'BCDFGH', game: 'chess', host: ann, invite: [ben], ctx: ctx() });
    expect(d.phase).toBe('playing');
    expect(d.seats.map((s) => (s.kind === 'person' ? s.person.id : s.name))).toEqual(['u-ben', 'u-ann']);
    expect(d.host).toEqual(ann);
    // Chess: the person invited plays white, whatever "random" would have said.
    expect(rulesFor('chess').toAct(d.state)).toEqual([0]);
    expect((d.options as { side: string }).side).toBe('white');
    expect(view(d, 'u-ben', new Set(), 0, T).you).toBe(0);
  });

  it('plays with the settings the host picked, but the person invited still goes first', () => {
    const d = createTable({ code: 'BCDFGH', game: 'chess', host: ann, invite: [ben], options: { side: 'black', clock: { minutes: 5, increment: 3 } }, ctx: ctx() });
    expect(d.options).toEqual({ side: 'white', clock: { minutes: 5, increment: 3 } });
    expect(createTable({ code: 'BCDFGH', game: 'filler', host: ann, invite: [ben], options: { size: 'large', clock: 0 }, ctx: ctx() }).options).toEqual({ size: 'large', clock: 0 });
  });

  it('a game that fills its seats fills the rest with computer players', () => {
    const d = createTable({ code: 'BCDFGH', game: 'mahjong', host: ann, invite: [ben], ctx: ctx() });
    expect(d.phase).toBe('playing');
    expect(d.seats.map((s) => s.kind)).toEqual(['person', 'person', 'bot', 'bot']);
  });

  it('a person’s own name and goat replace the invite’s', () => {
    const d = createTable({ code: 'BCDFGH', game: 'chess', host: ann, invite: [{ ...ben, name: 'Benny', picture: null }], ctx: ctx() });
    const fresh = refreshSeat(d, ben)!;
    expect(fresh.seats[0]).toEqual({ kind: 'person', person: ben });
    expect(fresh.version).toBe(d.version);
    expect(refreshSeat(fresh, ben)).toBe(null);
    expect(refreshSeat(fresh, cy)).toBe(null);
  });

  it('the table’s Durable Object tells them, writes their seat, and fixes their name when they open it', async () => {
    const { db, raw } = testDb();
    let data: TableData | null = null;
    const sockets: Socket[] = [];
    const sent: TurnNotices[] = [];
    const host = new TableHost({
      load: () => (data ? structuredClone(data) : null),
      save: (d) => void (data = structuredClone(d)),
      sockets: () => sockets,
      db,
      alarmAt: () => {},
      now: () => new Date(T),
      rand: ctx().rand,
      notify: async (n) => void sent.push(n),
    });
    await host.create({ code: 'BCDFGH', game: 'chess', host: ann, reuseAfterMs: 1e9, invite: [{ ...ben, name: 'Benny' }] });
    expect(sent).toEqual([{ game: 'chess', ref: 'BCDFGH', notices: [{ userId: 'u-ben', title: 'Ann started a game of Chess with you: your turn' }] }]);
    expect(raw.prepare('select user_id, phase, your_move from seats order by user_id').all()).toEqual([
      { user_id: 'u-ann', phase: 'playing', your_move: 0 },
      { user_id: 'u-ben', phase: 'playing', your_move: 1 },
    ]);
    const b: Socket = { user: ben, send: () => {} };
    sockets.push(b);
    host.welcome(b);
    expect(data!.seats[0]).toEqual({ kind: 'person', person: ben });
  });

  it('in a game everyone plays at once, everyone invited hears, and the host doesn’t', async () => {
    const { db } = testDb();
    let data: TableData | null = null;
    const sent: TurnNotices[] = [];
    const host = new TableHost({
      load: () => (data ? structuredClone(data) : null),
      save: (d) => void (data = structuredClone(d)),
      sockets: () => [],
      db,
      alarmAt: () => {},
      now: () => new Date(T),
      rand: ctx().rand,
      notify: async (n) => void sent.push(n),
    });
    await host.create({ code: 'BCDFGH', game: 'runes', host: ann, reuseAfterMs: 1e9, invite: [ben, cy] });
    expect(sent[0]!.notices).toEqual([
      { userId: 'u-ben', title: 'Ann started a game of Rune Duel with you: your turn' },
      { userId: 'u-cy', title: 'Ann started a game of Rune Duel with you: your turn' },
    ]);
  });
});

describe('Tack started by invite', () => {
  const sam: Seat = { id: 'u-sam', name: 'Sam', picture: null };
  const alex: Seat = { id: 'u-alex', name: 'Alex', picture: goat('wizard') };

  it('starts at once with the guest as X, tells them, and fixes their name when they open it', async () => {
    const { db, raw } = testDb();
    let saved: GameData | null = null;
    const sent: TurnNotices[] = [];
    const host = new TackHost({
      load: () => saved && structuredClone(saved),
      save: (d) => void (saved = structuredClone(d)),
      sockets: () => [],
      db,
      retryAt: () => {},
      now: () => new Date(T),
      notify: async (n) => void sent.push(n),
    });
    await host.create({ id: 'abcdefghjk', variant: 'classic', host: sam, hostPlaysX: true, guest: { ...alex, name: 'Al' } });
    expect(saved!.status).toBe('active');
    expect(saved!.seats[saved!.xSeat]!.id).toBe('u-alex');
    expect(sent).toEqual([{ game: 'tack', ref: 'abcdefghjk', notices: [{ userId: 'u-alex', title: 'Sam started a game of Tack with you: your turn' }] }]);
    expect(raw.prepare('select user_id, your_move from seats order by user_id').all()).toEqual([
      { user_id: 'u-alex', your_move: 1 },
      { user_id: 'u-sam', your_move: 0 },
    ]);
    const a: TackSocket = { user: alex, send: () => {} };
    host.welcome(a);
    expect(saved!.seats[1]).toEqual(alex);
  });
});
