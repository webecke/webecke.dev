/// <reference types="node" />
// Seats for every online game (shared/seats.ts, worker/seats.ts): the rows each game
// writes, `GET /api/seats`, and migration 0026, which moved the table games' and Tack's
// open games over.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { WebeckeUser } from '@webecke/sdk';
import { handleSeats, seatStatements, type SeatsUpdate } from '../worker/seats';
import { RECENT_PEOPLE, SEAT_GAMES, seatPath } from '../shared/seats';
import { TABLE_GAME_IDS } from '../shared/table/games';
import type { Env } from '../worker/env';
import { tableRoute } from '../src/table/paths';
import { testDb } from './d1';

const NOW = new Date('2026-12-20T12:00:00Z');
const at = (minutesAgo: number) => new Date(NOW.getTime() - minutesAgo * 60_000).toISOString();
const user = (id: string): WebeckeUser => ({ id, email: `${id}@example.com`, name: id, picture: null }) as WebeckeUser;

function update(over: Partial<SeatsUpdate> = {}): SeatsUpdate {
  return {
    game: 'runes',
    ref: 'BCDF',
    phase: 'playing',
    version: 1,
    createdAt: at(60),
    updatedAt: at(1),
    players: 2,
    seats: [
      { userId: 'u-ann', yourMove: true },
      { userId: 'u-ben', yourMove: false },
    ],
    ...over,
  };
}

describe('seatStatements', () => {
  it('writes a row for each person, and replaces them only with something newer', async () => {
    const { db, raw } = testDb();
    const rows = () => raw.prepare('select user_id, phase, your_move, version from seats order by user_id').all();
    await db.batch(seatStatements(db, update({ version: 2 })));
    expect(rows()).toEqual([
      { user_id: 'u-ann', phase: 'playing', your_move: 1, version: 2 },
      { user_id: 'u-ben', phase: 'playing', your_move: 0, version: 2 },
    ]);
    // A late retry of an older save changes nothing.
    await db.batch(seatStatements(db, update({ version: 1, seats: [{ userId: 'u-ann', yourMove: false }] })));
    expect(rows()).toEqual([
      { user_id: 'u-ann', phase: 'playing', your_move: 1, version: 2 },
      { user_id: 'u-ben', phase: 'playing', your_move: 0, version: 2 },
    ]);
    // Someone who left drops out.
    await db.batch(seatStatements(db, update({ version: 3, seats: [{ userId: 'u-ben', yourMove: true }] })));
    expect(rows()).toEqual([{ user_id: 'u-ben', phase: 'playing', your_move: 1, version: 3 }]);
    // A new game under the same code wins, even at a lower version.
    await db.batch(seatStatements(db, update({ version: 1, createdAt: at(5), phase: 'waiting', seats: [{ userId: 'u-cat', yourMove: false }] })));
    expect(rows()).toEqual([{ user_id: 'u-cat', phase: 'waiting', your_move: 0, version: 1 }]);
  });
});

describe('GET /api/seats', () => {
  const env = (db: D1Database) => ({ DB: db }) as unknown as Env;
  const get = (db: D1Database, who: WebeckeUser | null, path = '/api/seats', method = 'GET') =>
    handleSeats(new Request(`https://games.webecke.dev${path}`, { method }), env(db), who, NOW);

  it('needs someone signed in', async () => {
    const { db } = testDb();
    expect((await get(db, null)).status).toBe(401);
    expect((await get(db, user('u-ann'), '/api/seats', 'POST')).status).toBe(405);
    expect((await get(db, user('u-ann'), '/api/seats/x')).status).toBe(404);
  });

  it('lists your open games, your move first, then the newest, with who else is in each', async () => {
    const { db } = testDb();
    await db.batch([
      // Your move, older.
      ...seatStatements(db, update({ ref: 'AAAA', updatedAt: at(50) })),
      // Not your move, newest.
      ...seatStatements(db, update({ ref: 'BBBB', updatedAt: at(1), seats: [{ userId: 'u-ann', yourMove: false }, { userId: 'u-cat', yourMove: true }] })),
      // Waiting for players, with a computer player.
      ...seatStatements(db, update({ game: 'tack', ref: 'abcdefghjk', phase: 'waiting', players: 1, updatedAt: at(30), seats: [{ userId: 'u-ann', yourMove: false }] })),
      // Over, cancelled, too old, someone else's, and a game this page doesn't know: left out.
      ...seatStatements(db, update({ ref: 'CCCC', phase: 'over' })),
      ...seatStatements(db, update({ ref: 'DDDD', phase: 'cancelled' })),
      ...seatStatements(db, update({ ref: 'EEEE', createdAt: at(60 * 24 * 40), updatedAt: at(60 * 24 * 31) })),
      ...seatStatements(db, update({ ref: 'FFFF', seats: [{ userId: 'u-ben', yourMove: true }] })),
      ...seatStatements(db, update({ game: 'gone' as never, ref: 'GGGG' })),
    ]);
    const res = await get(db, user('u-ann'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { game: 'runes', ref: 'AAAA', phase: 'playing', yourMove: true, players: 2, others: ['u-ben'], updatedAt: at(50) },
      { game: 'runes', ref: 'BBBB', phase: 'playing', yourMove: false, players: 2, others: ['u-cat'], updatedAt: at(1) },
      { game: 'tack', ref: 'abcdefghjk', phase: 'waiting', yourMove: false, players: 1, others: [], updatedAt: at(30) },
    ]);
  });
});

describe('GET /api/seats/people', () => {
  const get = (db: D1Database, who: WebeckeUser | null) => handleSeats(new Request('https://games.webecke.dev/api/seats/people'), { DB: db } as unknown as Env, who, NOW);
  const both = (other: string) => [{ userId: 'u-ann', yourMove: false }, { userId: other, yourMove: true }];

  it('needs someone signed in', async () => {
    expect((await get(testDb().db, null)).status).toBe(401);
  });

  it('gives who you played with last, once each, across games', async () => {
    const { db } = testDb();
    await db.batch([
      ...seatStatements(db, update({ ref: 'AAAA', phase: 'over', updatedAt: at(50), seats: both('u-ben') })),
      ...seatStatements(db, update({ ref: 'BBBB', updatedAt: at(30), seats: both('u-cat') })),
      ...seatStatements(db, update({ game: 'tack', ref: 'abcdefghjk', updatedAt: at(10), seats: both('u-ben') })),
      // Never started, and other people's: left out.
      ...seatStatements(db, update({ ref: 'CCCC', phase: 'waiting', seats: both('u-dan') })),
      ...seatStatements(db, update({ ref: 'DDDD', phase: 'cancelled', seats: both('u-eve') })),
      ...seatStatements(db, update({ ref: 'EEEE', seats: [{ userId: 'u-ben', yourMove: true }, { userId: 'u-fay', yourMove: false }] })),
    ]);
    expect(await (await get(db, user('u-ann'))).json()).toEqual(['u-ben', 'u-cat']);
    expect(await (await get(db, user('u-new'))).json()).toEqual([]);
  });

  it('stops at the most it shows', async () => {
    const { db } = testDb();
    for (let i = 0; i < RECENT_PEOPLE + 2; i++) await db.batch(seatStatements(db, update({ ref: `R${i}`, updatedAt: at(i), seats: both(`u-${i}`) })));
    expect(await (await get(db, user('u-ann'))).json()).toEqual(Array.from({ length: RECENT_PEOPLE }, (_, i) => `u-${i}`));
  });
});

describe('every game that keeps seats writes them', () => {
  const src = (f: string) => readFileSync(join(import.meta.dirname, '..', f), 'utf8');
  it('the shared table does, for every table game, and Tack and Pen Pals do their own', () => {
    expect(src('worker/table/host.ts')).toMatch(/seatStatements\(db, \{\s*game: d\.game/);
    expect(src('worker/tack/host.ts')).toMatch(/seatStatements\(db, \{\s*game: 'tack'/);
    expect(src('worker/penpals/store.ts')).toMatch(/seatStatements\(db, \{\s*game: 'penpals'/);
    expect([...SEAT_GAMES].sort()).toEqual([...TABLE_GAME_IDS, 'tack', 'penpals'].sort());
  });

  it('and the front page knows where each one is', () => {
    expect(seatPath('runes', 'BCDF')).toBe('/runes/BCDF');
    expect(seatPath('crowns', 'BCDF')).toBe('/crowns/BCDF');
    expect(seatPath('tack', 'abcdefghjk')).toBe('/tack/g/abcdefghjk');
    // A table's link is the one its pages read (src/table/paths.ts).
    for (const g of TABLE_GAME_IDS) expect(tableRoute(seatPath(g, 'BCDFGH'), g)).toEqual({ kind: 'table', code: 'BCDFGH' });
  });
});

describe('0026: seats', () => {
  it('moves the table games’ and Tack’s open games over', () => {
    const dir = join(import.meta.dirname, '..', 'migrations');
    const db = new DatabaseSync(':memory:');
    const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    for (const f of files.filter((f) => f < '0026')) db.exec(readFileSync(join(dir, f), 'utf8'));
    const t = '2026-12-20T10:00:00Z';
    db.exec(`
      insert into table_games (code, game, host_id, phase, players, version, created_at, updated_at) values ('BCDF', 'runes', 'u-ann', 'lobby', 3, 4, '${t}', '${t}');
      insert into table_seats (code, user_id, game, phase, your_move, version, created_at, updated_at) values ('BCDF', 'u-ann', 'runes', 'lobby', 0, 4, '${t}', '${t}');
      insert into tack_games (id, variant, status, host_id, x_id, o_id, turn, version, created_at, updated_at) values
        ('active0001', 'classic', 'active', 'u-ann', 'u-ann', 'u-ben', 'O', 5, '${t}', '${t}'),
        ('waiting001', 'classic', 'waiting', 'u-cat', 'u-cat', null, null, 1, '${t}', '${t}'),
        ('finished01', 'classic', 'finished', 'u-dan', 'u-dan', 'u-eve', null, 9, '${t}', '${t}');
    `);
    db.exec(readFileSync(join(dir, files.find((f) => f.startsWith('0026'))!), 'utf8'));
    expect(db.prepare('select game, ref, user_id, phase, your_move, players, version from seats order by game, ref, user_id').all()).toEqual([
      { game: 'runes', ref: 'BCDF', user_id: 'u-ann', phase: 'waiting', your_move: 0, players: 3, version: 4 },
      { game: 'tack', ref: 'active0001', user_id: 'u-ann', phase: 'playing', your_move: 0, players: 2, version: 5 },
      { game: 'tack', ref: 'active0001', user_id: 'u-ben', phase: 'playing', your_move: 1, players: 2, version: 5 },
      { game: 'tack', ref: 'waiting001', user_id: 'u-cat', phase: 'waiting', your_move: 0, players: 1, version: 1 },
    ]);
  });
});
