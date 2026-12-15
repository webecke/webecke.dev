// The venue's own helpers. Its host is driven through the table's and Mafia's tests
// (table.test.ts, mafia.test.ts), which run unchanged on it.
import type { WebeckeUser } from '@webecke/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connect, firstName, newCode, openVenue, personFor } from '../worker/venue/api';
import { codeTaken, whereIs } from '../worker/venue/codes';
import { PLAYER_HEADER, readPerson } from '../worker/venue/object';
import { routeApi } from '../worker/games';
import type { Env } from '../worker/env';
import { CODE_ALPHABET, isCode, normalizeCode } from '../shared/venue';
import { testDb } from './d1';

const ada: WebeckeUser = { id: 'u-ada', email: 'ada@example.com', name: '  Ada   Lovelace ', picture: 'https://example.com/goat.webp' } as WebeckeUser;

describe('venue codes and people', () => {
  it('makes codes from the code alphabet', () => {
    for (let i = 0; i < 200; i++) expect(isCode(newCode())).toBe(true);
    expect(normalizeCode(' bc-df ')).toBe('BCDF');
    expect(isCode('BCDA')).toBe(false);
  });

  it('keeps only a first name', () => {
    expect(firstName(ada)).toBe('Ada');
    expect(firstName({ ...ada, name: '   ' })).toBe('Player');
    expect(personFor(ada)).toEqual({ id: 'u-ada', name: 'Ada', picture: 'https://example.com/goat.webp' });
  });

  it('reads the person the Worker sends, and nothing else', () => {
    expect(readPerson(JSON.stringify({ id: 'u-ada', name: 'Ada', picture: 7 }))).toEqual({ id: 'u-ada', name: 'Ada', picture: null });
    expect(readPerson('{"name":"Ada"}')).toBeNull();
    expect(readPerson('not json')).toBeNull();
    expect(readPerson(null)).toBeNull();
  });
});

describe('openVenue', () => {
  const opts = { db: testDb().db, max: 3, tooMany: 'Too many', failed: 'Nope' };

  it('answers a free code', async () => {
    const tried: string[] = [];
    const res = await openVenue({ ...opts, hosting: 2, create: async (code) => (tried.push(code), tried.length === 3) });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ code: tried[2] });
  });

  it('refuses someone hosting the most already, without trying a code', async () => {
    let tries = 0;
    const res = await openVenue({ ...opts, hosting: 3, create: async () => (tries++, true) });
    expect(res.status).toBe(429);
    expect(tries).toBe(0);
  });

  it('gives up after 8 codes in use', async () => {
    let tries = 0;
    const res = await openVenue({ ...opts, hosting: 0, create: async () => (tries++, false) });
    expect(res.status).toBe(500);
    expect(tries).toBe(8);
  });
});

describe('connect', () => {
  function venue() {
    const seen: Request[] = [];
    return { seen, fetch: async (input: string, init?: RequestInit) => (seen.push(new Request(input, init)), new Response('ok')) };
  }
  const upgrade = (headers: Record<string, string> = {}) => new Request('https://games.example.com/x', { headers: { upgrade: 'websocket', ...headers } });

  it('needs a WebSocket', async () => {
    const v = venue();
    const res = await connect(new Request('https://games.example.com/x'), v, null);
    expect(res.status).toBe(426);
    expect(v.seen).toHaveLength(0);
  });

  it('passes on the person and nothing the browser sent', async () => {
    const v = venue();
    await connect(upgrade({ cookie: 'a=b', [PLAYER_HEADER]: '{"id":"u-eve","name":"Eve"}' }), v, personFor(ada));
    const sent = v.seen[0]!;
    expect(sent.headers.get('cookie')).toBeNull();
    expect(readPerson(sent.headers.get(PLAYER_HEADER))?.id).toBe('u-ada');
  });

  it('connects a watcher with no person, even if the browser claims one', async () => {
    const v = venue();
    await connect(upgrade({ [PLAYER_HEADER]: '{"id":"u-eve","name":"Eve"}' }), v, null);
    expect(v.seen[0]!.headers.get(PLAYER_HEADER)).toBeNull();
  });
});

const NOW = new Date('2026-12-15T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const DAY = 24 * 60 * 60 * 1000;

/** A database with a code in use by each kind of game, some long ago. */
function usedCodes() {
  const { db, raw } = testDb();
  const game = (table: string, code: string, at: string, extra = '') =>
    raw.exec(
      table === 'table_games'
        ? `insert into table_games (code, game, host_id, phase, players, version, created_at, updated_at) values ('${code}', '${extra}', 'u-host', 'lobby', 1, 1, '${at}', '${at}')`
        : `insert into ${table} (code, host_id, phase, players, version, created_at, updated_at) values ('${code}', 'u-host', 'lobby', 1, 1, '${at}', '${at}')`,
    );
  game('table_games', 'TBLS', ago(20 * DAY), 'chess'); // a table keeps its code for a month
  game('table_games', 'TDLD', ago(31 * DAY), 'runes');
  game('mafia_games', 'MFPZ', ago(DAY));
  game('mafia_games', 'MDLD', ago(3 * DAY)); // Mafia and Undertow keep theirs for 2 days
  game('undertow_games', 'NDRT', ago(DAY));
  raw.exec(`insert into royale_rooms (code, host_id, created_at) values ('RXLS', 'u-host', '${ago(DAY / 2)}'), ('RLDD', 'u-host', '${ago(2 * DAY)}')`);
  return { db, raw };
}

describe('one set of codes for every game', () => {
  afterEach(() => vi.restoreAllMocks());

  it('knows which game has a code, whatever kind of game', async () => {
    const { db } = usedCodes();
    expect(await whereIs(db, 'TBLS', NOW)).toBe('chess');
    expect(await whereIs(db, 'MFPZ', NOW)).toBe('mafia');
    expect(await whereIs(db, 'NDRT', NOW)).toBe('undertow');
    expect(await whereIs(db, 'RXLS', NOW)).toBe('royale');
    expect(await codeTaken(db, 'BBBB', NOW)).toBe(false);
  });

  it('frees a code once its own game lets it go', async () => {
    const { db } = usedCodes();
    for (const code of ['TDLD', 'MDLD', 'RLDD']) expect(await codeTaken(db, code, NOW)).toBe(false);
    for (const code of ['TBLS', 'MFPZ', 'NDRT', 'RXLS']) expect(isCode(code)).toBe(true);
  });

  it('points to the latest game when a code was handed out twice before codes were shared', async () => {
    const { db, raw } = usedCodes();
    raw.exec(`insert into undertow_games (code, host_id, phase, players, version, created_at, updated_at) values ('TBLS', 'u-host', 'lobby', 1, 1, '${ago(1000)}', '${ago(1000)}')`);
    expect(await whereIs(db, 'TBLS', NOW)).toBe('undertow');
  });

  it('skips a code another kind of game is using', async () => {
    const { db } = usedCodes();
    let call = 0;
    // The first code drawn is MFPZ's letters, the next BBBB.
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
      const bytes = array as unknown as Uint8Array;
      const word = call++ === 0 ? 'MFPZ' : 'BBBB';
      for (let i = 0; i < bytes.length; i++) bytes[i] = CODE_ALPHABET.indexOf(word[i]!);
      return array;
    });
    const asked: string[] = [];
    const res = await openVenue({ db, hosting: 0, max: 3, tooMany: 'x', failed: 'y', create: async (code) => (asked.push(code), true) });
    expect(await res.json()).toEqual({ code: 'BBBB' });
    expect(asked).toEqual(['BBBB']);
  });

  it('answers GET /api/codes/<code> for anyone', async () => {
    const { db } = usedCodes();
    const env = { DB: db } as unknown as Env;
    const get = (path: string) => routeApi(new Request(`https://games.example.com${path}`), env, null, NOW);
    let res = await get('/api/codes/RXLS');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: 'RXLS', game: 'royale' });
    expect((await get('/api/codes/BBBB')).status).toBe(404);
    expect((await get('/api/codes/MDLD')).status).toBe(404);
    expect((await get('/api/codes/abcd')).status).toBe(404);
    res = await routeApi(new Request('https://games.example.com/api/codes/TBLS', { method: 'POST' }), env, null, NOW);
    expect(res.status).toBe(404);
  });
});
