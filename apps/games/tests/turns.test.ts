// Turn notifications (worker/turns.ts): who hears what when a seat gets the move or a game
// ends, in a table game (through the table's host) and in Tack (through its own).
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fakeNotify } from '@webecke/sdk/notify';
import { describe, expect, it } from 'vitest';
import { sendTurnNotices, turnNotices, type TurnNotices, type TurnTable } from '../worker/turns';
import { TableHost, type Socket } from '../worker/table/host';
import { TackHost, type Socket as TackSocket } from '../worker/tack/host';
import type { GameData, Seat } from '../worker/tack/game';
import type { TableData } from '../shared/table/table';
import type { Person } from '../shared/venue';
import { SEAT_GAMES, SEAT_NAMES } from '../shared/seats';
import { mahjong } from '../shared/mahjong';
import { testDb } from './d1';

const T = Date.parse('2026-12-14T12:00:00Z');
const ann: Person = { id: 'u-ann', name: 'Ann', picture: null };
const ben: Person = { id: 'u-ben', name: 'Ben', picture: null };

const seat = (userId: string | null, name: string, toAct = false, place: number | null = null) => ({ userId, name, toAct, place });
const table = (phase: TurnTable['phase'], ...seats: TurnTable['seats']): TurnTable => ({ phase, seats });

describe('what turn notifications say', () => {
  it('tells the seat that just got the move who played', () => {
    const before = table('playing', seat('u-ann', 'Ann', true), seat('u-ben', 'Ben'));
    const after = table('playing', seat('u-ann', 'Ann'), seat('u-ben', 'Ben', true));
    expect(turnNotices({ game: 'chess', before, after, mover: 'Ann', online: new Set(['u-ann']) })).toEqual([
      { userId: 'u-ben', title: "Ann played, it's your turn in Chess" },
    ]);
  });

  it('says only that it’s your turn when the game starts or the clock moved it on', () => {
    const lobby = table('waiting', seat('u-ann', 'Ann'), seat('u-ben', 'Ben'));
    const started = table('playing', seat('u-ann', 'Ann', true), seat('u-ben', 'Ben', true));
    expect(turnNotices({ game: 'runes', before: lobby, after: started, mover: 'Ann', online: new Set() }).map((n) => n.title)).toEqual([
      "It's your turn in Rune Duel",
      "It's your turn in Rune Duel",
    ]);
    const before = table('playing', seat('u-ann', 'Ann', true), seat('u-ben', 'Ben'));
    const after = table('playing', seat('u-ann', 'Ann'), seat('u-ben', 'Ben', true));
    expect(turnNotices({ game: 'chess', before, after, mover: null, online: new Set() })).toEqual([{ userId: 'u-ben', title: "It's your turn in Chess" }]);
  });

  it('tells nobody who has the game open, computer players, or a seat that already had the move', () => {
    const before = table('playing', seat('u-ann', 'Ann', true), seat('u-ben', 'Ben', true), seat(null, 'Easy bot'));
    const after = table('playing', seat('u-ann', 'Ann'), seat('u-ben', 'Ben', true), seat(null, 'Easy bot', true));
    expect(turnNotices({ game: 'runes', before, after, mover: 'Ann', online: new Set() })).toEqual([]);
    const next = table('playing', seat('u-ann', 'Ann', true), seat('u-ben', 'Ben'), seat(null, 'Easy bot'));
    expect(turnNotices({ game: 'runes', before: after, after: next, mover: 'Ben', online: new Set(['u-ann']) })).toEqual([]);
  });

  it('a seat that changed hands counts as new to the move', () => {
    const before = table('playing', seat('u-ann', 'Ann', true), seat(null, 'Easy bot', true));
    const after = table('playing', seat('u-ann', 'Ann', true), seat('u-ben', 'Ben', true));
    expect(turnNotices({ game: 'runes', before, after, mover: 'Ben', online: new Set(['u-ann']) }).map((n) => n.userId)).toEqual(['u-ben']);
  });

  it('lets the game say which turns are worth one', () => {
    const before = table('playing', seat('u-ann', 'Ann', true), seat('u-ben', 'Ben'));
    const after = table('playing', seat('u-ann', 'Ann'), seat('u-ben', 'Ben', true));
    expect(turnNotices({ game: 'mahjong', before, after, mover: 'Ann', online: new Set(), wants: () => false })).toEqual([]);
    expect(turnNotices({ game: 'mahjong', before, after, mover: 'Ann', online: new Set(), wants: (i) => i === 1 })).toHaveLength(1);
  });

  it('says who won when the game ends, to everyone who isn’t looking', () => {
    const before = table('playing', seat('u-ann', 'Ann', true), seat('u-ben', 'Ben'), seat('u-cy', 'Cy'));
    const won = table('over', seat('u-ann', 'Ann', false, 1), seat('u-ben', 'Ben', false, 2), seat('u-cy', 'Cy', false, 3));
    expect(turnNotices({ game: 'crowns', before, after: won, mover: 'Ann', online: new Set(['u-cy']) })).toEqual([
      { userId: 'u-ann', title: 'You won Four Crowns' },
      { userId: 'u-ben', title: 'Ann won Four Crowns' },
    ]);
    const tied = table('over', seat('u-ann', 'Ann', false, 1), seat('u-ben', 'Ben', false, 1), seat('u-cy', 'Cy', false, 3));
    expect(turnNotices({ game: 'crowns', before, after: tied, mover: null, online: new Set() }).map((n) => n.title)).toEqual([
      'You tied for first in Four Crowns',
      'You tied for first in Four Crowns',
      'Four Crowns is over',
    ]);
    const duel = table('playing', seat('u-ann', 'Ann', true), seat('u-ben', 'Ben'));
    const draw = table('over', seat('u-ann', 'Ann', false, 1), seat('u-ben', 'Ben', false, 1));
    expect(turnNotices({ game: 'chess', before: duel, after: draw, mover: 'Ann', online: new Set() }).map((n) => n.title)).toEqual([
      'Chess ended in a draw',
      'Chess ended in a draw',
    ]);
    // Only once: a game already over, then changed again (another game asked for), says nothing.
    expect(turnNotices({ game: 'chess', before: draw, after: draw, mover: 'Ben', online: new Set() })).toEqual([]);
  });

  it('drops a name that would make it too long for a notification', () => {
    const name = 'A'.repeat(70);
    const before = table('playing', seat('u-ann', name, true), seat('u-ben', 'Ben'));
    const after = table('playing', seat('u-ann', name), seat('u-ben', 'Ben', true));
    expect(turnNotices({ game: 'chess', before, after, mover: name, online: new Set() })[0]!.title).toBe("It's your turn in Chess");
  });

  it('has every seat game’s name, the same as its page says', () => {
    const page = readFileSync(new URL('../src/games/index.ts', import.meta.url).pathname, 'utf8');
    for (const game of SEAT_GAMES) {
      const entry = new RegExp(`\\n  ${game}: \\{[\\s\\S]*?\\n    name: '([^']+)'`).exec(page);
      expect(entry?.[1], game).toBe(SEAT_NAMES[game]);
    }
  });

  it('Mahjong only tells you about your own turn to draw, not claims or the next hand', () => {
    expect(mahjong.notifyTurn!({ phase: 'turn' } as never, 0, null)).toBe(true);
    for (const phase of ['claim', 'rob', 'scored']) expect(mahjong.notifyTurn!({ phase } as never, 0, null)).toBe(false);
  });
});

describe('sending them', () => {
  it('opens the game on a tap, one tag per game, one send per wording', async () => {
    const fake = fakeNotify();
    await sendTurnNotices(
      { WEBECKE_NOTIFY: fake },
      { game: 'crowns', ref: 'BCDFGH', notices: [
        { userId: 'u-ann', title: 'You won Four Crowns' },
        { userId: 'u-ben', title: 'Ann won Four Crowns' },
        { userId: 'u-cy', title: 'Ann won Four Crowns' },
      ] },
    );
    expect(fake.messages).toEqual([
      { to: ['u-ann'], title: 'You won Four Crowns', path: '/crowns/BCDFGH', tag: 'turn:crowns:BCDFGH' },
      { to: ['u-ben', 'u-cy'], title: 'Ann won Four Crowns', path: '/crowns/BCDFGH', tag: 'turn:crowns:BCDFGH' },
    ]);
  });

  it('never throws: the game carries on', async () => {
    const logged: string[] = [];
    await sendTurnNotices({}, { game: 'tack', ref: 'abcdefghjk', notices: [{ userId: 'u-ann', title: "It's your turn in Tack" }] }, (m) => logged.push(m));
    const down = fakeNotify(() => ({ ok: false, error: 'unavailable' }));
    await sendTurnNotices({ WEBECKE_NOTIFY: down }, { game: 'tack', ref: 'abcdefghjk', notices: [{ userId: 'u-ann', title: "It's your turn in Tack" }] }, (m) => logged.push(m));
    expect(logged).toHaveLength(2);
  });
});

describe('in a table game', () => {
  it('tells whoever isn’t at the table when it’s their move, and how it ended', async () => {
    const { db } = testDb();
    let data: TableData | null = null;
    const sockets: Socket[] = [];
    const sent: TurnNotices[] = [];
    let s = 3;
    const host = new TableHost({
      load: () => (data ? structuredClone(data) : null),
      save: (d) => (data = structuredClone(d)),
      sockets: () => sockets,
      db,
      alarmAt: () => {},
      now: () => new Date(T),
      rand: () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646,
      notify: async (n) => void sent.push(n),
    });
    await host.create({ code: 'BCDF', game: 'runes', host: ann, reuseAfterMs: 1e9 });
    const a: Socket = { user: ann, send: () => {} };
    const b: Socket = { user: ben, send: () => {} };
    sockets.push(a, b);
    await host.message(b, '{"t":"join"}');
    // Ben puts his phone away; Ann starts.
    sockets.splice(1, 1);
    await host.message(a, '{"t":"start"}');
    expect(sent).toEqual([{ game: 'runes', ref: 'BCDF', notices: [{ userId: 'u-ben', title: "It's your turn in Rune Duel" }] }]);
    // Ann picks; Ben still has his pick to make, and was told already.
    await host.message(a, JSON.stringify({ t: 'move', move: { rune: 'ward', target: null } }));
    expect(sent).toHaveLength(1);
    // Ben comes back and gives up; Ann has gone.
    sockets.splice(0, 1, b);
    await host.message(b, '{"t":"resign"}');
    expect(sent.at(-1)).toEqual({ game: 'runes', ref: 'BCDF', notices: [{ userId: 'u-ann', title: 'You won Rune Duel' }] });
  });
});

describe('in Tack', () => {
  const sam: Seat = { id: 'u-sam', name: 'Sam', picture: null };
  const alex: Seat = { id: 'u-alex', name: 'Alex', picture: null };

  it('tells the player who isn’t looking that it’s their move, and who won', async () => {
    const { db } = testDb();
    let saved: GameData | null = null;
    const sockets: TackSocket[] = [];
    const sent: TurnNotices[] = [];
    const host = new TackHost({
      load: () => saved && structuredClone(saved),
      save: (d) => void (saved = structuredClone(d)),
      sockets: () => sockets,
      db,
      retryAt: () => {},
      now: () => new Date(T),
      notify: async (n) => void sent.push(n),
    });
    await host.create({ id: 'abcdefghjk', variant: 'classic', host: sam, hostPlaysX: true });
    const s: TackSocket = { user: sam, send: () => {} };
    const x: TackSocket = { user: alex, send: () => {} };
    // Sam's page is closed when Alex joins: Sam, X, moves first.
    sockets.push(x);
    await host.message(x, '{"t":"join"}');
    expect(sent).toEqual([{ game: 'tack', ref: 'abcdefghjk', notices: [{ userId: 'u-sam', title: "It's your turn in Tack" }] }]);
    // Sam opens it and plays; Alex has gone.
    sockets.splice(0, 1, s);
    const ply = (cell: number, n: number, who: TackSocket) => host.message(who, JSON.stringify({ t: 'move', cell, ply: n }));
    await ply(0, 0, s);
    expect(sent.at(-1)).toEqual({ game: 'tack', ref: 'abcdefghjk', notices: [{ userId: 'u-alex', title: "Sam played, it's your turn in Tack" }] });
    // Both open now: nobody is told.
    sockets.push(x);
    await ply(3, 1, x);
    await ply(1, 2, s);
    await ply(4, 3, x);
    expect(sent).toHaveLength(2);
    // Alex goes; Sam finishes the row.
    sockets.splice(1, 1);
    await ply(2, 4, s);
    expect(sent.at(-1)).toEqual({ game: 'tack', ref: 'abcdefghjk', notices: [{ userId: 'u-alex', title: 'Sam won Tack' }] });
  });
});
