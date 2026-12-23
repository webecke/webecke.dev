// The venue's own parts: codes and people, the one code list every game shares, which
// kind of game holds a code (VenueCore), and migration 0015. Its host is driven through
// the table's and Mafia's tests (table.test.ts, mafia.test.ts).
/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { WebeckeUser } from '@webecke/sdk';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { connect, firstName, newCode, openVenue, personFor } from '../worker/venue/api';
import { codeTaken, whereIs } from '../worker/venue/codes';
import { KIND_HEADER, PLAYER_HEADER, readPerson, type Kind, type VenueKind, type VenueTools } from '../worker/venue/wire';
import { GAME_KEY, VenueCore } from '../worker/venue/core';
import { routeApi } from '../worker/games';
import type { Env } from '../worker/env';
import { CODE_ALPHABET, isCode, normalizeCode } from '../shared/venue';
import { testDb } from './d1';

const ada: WebeckeUser = { id: 'u-ada', email: 'ada@example.com', name: '  Ada   Lovelace ', picture: 'https://example.com/goat.webp' } as WebeckeUser;

describe('venue codes and people', () => {
  it('makes codes from the code alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const code = newCode();
      expect(code).toHaveLength(6);
      expect(isCode(code)).toBe(true);
    }
    expect(normalizeCode(' bc-df ')).toBe('BCDF');
    expect(isCode('BCDA')).toBe(false);
  });

  it('takes six-letter codes and the old four-letter ones, nothing else', () => {
    expect(isCode('BCDFGH')).toBe(true);
    expect(isCode('BCDF')).toBe(true);
    for (const code of ['BCD', 'BCDFG', 'BCDFGHJ', 'BCDFGA', 'bcdfgh', '']) expect(isCode(code)).toBe(false);
  });

  it('draws every letter as often as the others', () => {
    // Bytes 240 and up would favor the first 16 letters: they're skipped.
    let call = 0;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
      const bytes = array as unknown as Uint8Array;
      bytes.fill(call++ === 0 ? 250 : 21);
      return array;
    });
    onTestFinished(() => void vi.restoreAllMocks());
    expect(newCode()).toBe('CCCCCC');
    expect(call).toBe(2);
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
    const res = await connect(new Request('https://games.example.com/x'), v, { kind: 'table', person: null });
    expect(res.status).toBe(426);
    expect(v.seen).toHaveLength(0);
  });

  it('passes on the person and nothing the browser sent', async () => {
    const v = venue();
    await connect(upgrade({ cookie: 'a=b', [PLAYER_HEADER]: '{"id":"u-eve","name":"Eve"}', [KIND_HEADER]: 'royale' }), v, { kind: 'mafia', person: personFor(ada) });
    const sent = v.seen[0]!;
    expect(sent.headers.get('cookie')).toBeNull();
    expect(sent.headers.get(KIND_HEADER)).toBe('mafia');
    expect(readPerson(sent.headers.get(PLAYER_HEADER))?.id).toBe('u-ada');
  });

  it('connects a watcher with no person, even if the browser claims one', async () => {
    const v = venue();
    await connect(upgrade({ [PLAYER_HEADER]: '{"id":"u-eve","name":"Eve"}' }), v, { kind: 'table', person: null });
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
  game('mafia_games', 'MFPZKT', ago(DAY)); // a new six-letter code
  game('mafia_games', 'MDLD', ago(3 * DAY)); // Mafia and Undertow keep theirs for 2 days
  game('undertow_games', 'NDRT', ago(DAY));
  game('tuned_games', 'TNDN', ago(DAY)); // so does Tuned In
  game('tuned_games', 'TDDL', ago(3 * DAY));
  raw.exec(`insert into royale_games (code, host_id, created_at) values ('RXLS', 'u-host', '${ago(DAY / 2)}'), ('RLDD', 'u-host', '${ago(2 * DAY)}')`);
  raw.exec(`insert into rangriot_games (code, host_id, created_at) values ('GRTZ', 'u-host', '${ago(DAY / 2)}'), ('GDLD', 'u-host', '${ago(2 * DAY)}')`);
  raw.exec(`insert into bannerfall_games (code, host_id, created_at) values ('BXNF', 'u-host', '${ago(DAY / 2)}'), ('BLDD', 'u-host', '${ago(2 * DAY)}')`);
  raw.exec(`insert into solnox_games (code, host_id, created_at) values ('SLNX', 'u-host', '${ago(DAY / 2)}'), ('SDLD', 'u-host', '${ago(2 * DAY)}')`);
  raw.exec(
    `insert into party_rooms (code, opener_id, seats, activity, version, created_at, updated_at) values ('PRTZKX', 'u-host', 3, null, 1, '${ago(DAY)}', '${ago(DAY / 2)}'), ('PRTDLD', 'u-host', 3, 'tuned', 1, '${ago(3 * DAY)}', '${ago(2 * DAY)}')`,
  );
  return { db, raw };
}

describe('one set of codes for every game', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('knows which game has a code, whatever kind of game', async () => {
    const { db } = usedCodes();
    expect(await whereIs(db, 'TBLS', NOW)).toBe('chess');
    expect(await whereIs(db, 'MFPZ', NOW)).toBe('mafia');
    expect(await whereIs(db, 'NDRT', NOW)).toBe('undertow');
    expect(await whereIs(db, 'RXLS', NOW)).toBe('royale');
    expect(await whereIs(db, 'GRTZ', NOW)).toBe('rangriot');
    expect(await whereIs(db, 'BXNF', NOW)).toBe('bannerfall');
    expect(await whereIs(db, 'SLNX', NOW)).toBe('solnox');
    expect(await whereIs(db, 'TNDN', NOW)).toBe('tuned');
    expect(await whereIs(db, 'MFPZKT', NOW)).toBe('mafia');
    expect(await whereIs(db, 'PRTZKX', NOW)).toBe('party'); // a Webecke Party room, for a day after it was last used
    expect(await codeTaken(db, 'BBBB', NOW)).toBe(false);
    expect(await codeTaken(db, 'MFPZKB', NOW)).toBe(false);
  });

  it('frees a code once its own game lets it go', async () => {
    const { db } = usedCodes();
    for (const code of ['TDLD', 'MDLD', 'RLDD', 'GDLD', 'BLDD', 'SDLD', 'TDDL', 'PRTDLD']) expect(await codeTaken(db, code, NOW)).toBe(false);
    for (const code of ['TBLS', 'MFPZ', 'NDRT', 'RXLS']) expect(isCode(code)).toBe(true);
  });

  it('points to the latest game when a code was handed out twice before codes were shared', async () => {
    const { db, raw } = usedCodes();
    raw.exec(
      `insert into undertow_games (code, host_id, phase, players, version, created_at, updated_at) values ('TBLS', 'u-host', 'lobby', 1, 1, '${ago(1000)}', '${ago(1000)}')`,
    );
    expect(await whereIs(db, 'TBLS', NOW)).toBe('undertow');
  });

  it('skips a code another kind of game is using', async () => {
    // openVenue reads the real clock: hold it at NOW, so MFPZ's game is still a day old.
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    const { db } = usedCodes();
    // openVenue checks codes against the real clock, so set it to NOW: MFPZ is only a day old then.
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    onTestFinished(() => void vi.useRealTimers());
    let call = 0;
    // The first code drawn is MFPZKT, which Mafia has, the next BBBBBB.
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
      const bytes = array as unknown as Uint8Array;
      const word = call++ === 0 ? 'MFPZKT' : 'BBBBBB';
      for (let i = 0; i < bytes.length; i++) bytes[i] = CODE_ALPHABET.indexOf(word[i]!);
      return array;
    });
    const asked: string[] = [];
    const res = await openVenue({ db, hosting: 0, max: 3, tooMany: 'x', failed: 'y', create: async (code) => (asked.push(code), true) });
    expect(await res.json()).toEqual({ code: 'BBBBBB' });
    expect(asked).toEqual(['BBBBBB']);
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

describe('one venue per code, any kind of game', () => {
  /** A venue's storage and a fake kind of game that keeps its code for `keepMs` after it opened. */
  function venue() {
    const store = new Map<string, unknown>();
    const log: string[] = [];
    let now = 0;
    const tools = {
      load: () => (store.get(GAME_KEY) as never) ?? null,
      save: (d: unknown) => void store.set(GAME_KEY, d),
    } as unknown as VenueTools;
    const fake =
      (kind: VenueKind, keepMs: number) =>
      (t: VenueTools): Kind => ({
        create: (input) => {
          const old = t.load<{ at: number }>();
          if (old && now < old.at + keepMs) return false;
          t.save({ kind, at: now, input });
          return true;
        },
        holdsUntil: () => {
          const d = t.load<{ at: number }>();
          return d ? d.at + keepMs : null;
        },
        accept: () => ({ attachment: null }),
        socket: () => null,
        welcome: () => {},
        message: () => {},
        left: () => {},
        alarm: () => {},
      });
    const core = new VenueCore(
      {
        get: (k) => store.get(k) as never,
        put: (k, v) => void store.set(k, v),
        delete: (k) => void store.delete(k),
        tools,
        now: () => now,
        clearAlarm: () => void log.push('alarm cleared'),
        closeAll: () => void log.push('pages told it’s gone'),
      },
      {
        table: fake('table', 30),
        mafia: fake('mafia', 2),
        undertow: fake('undertow', 2),
        royale: fake('royale', 1),
        rangriot: fake('rangriot', 1),
        bannerfall: fake('bannerfall', 1),
        solnox: fake('solnox', 1),
        tuned: fake('tuned', 2),
        party: fake('party', 1),
      },
    );
    return { core, store, log, at: (t: number) => void (now = t) };
  }

  it('starts empty, then holds the kind it opened', async () => {
    const v = venue();
    expect(v.core.kind()).toBeNull();
    expect(v.core.plug()).toBeNull();
    expect(await v.core.create('mafia', { code: 'BCDF' })).toBe(true);
    expect(v.core.kind()).toBe('mafia');
    expect(v.store.get('kind')).toBe('mafia');
  });

  it('won’t give a code to another kind while its game holds it', async () => {
    const v = venue();
    await v.core.create('table', 1);
    v.at(29);
    expect(await v.core.create('mafia', 2)).toBe(false);
    expect(v.core.kind()).toBe('table');
    expect((v.store.get(GAME_KEY) as { input: number }).input).toBe(1);
    expect(v.log).toEqual([]);
  });

  it('hands the code over once the old game lets it go, clearing it out', async () => {
    const v = venue();
    await v.core.create('table', 1);
    v.at(30);
    expect(await v.core.create('royale', 2)).toBe(true);
    expect(v.core.kind()).toBe('royale');
    expect(v.store.get(GAME_KEY)).toMatchObject({ kind: 'royale', input: 2 });
    expect(v.log).toEqual(['pages told it’s gone', 'alarm cleared']);
  });

  it('leaves the same kind to its own rules', async () => {
    const v = venue();
    await v.core.create('mafia', 1);
    v.at(1);
    expect(await v.core.create('mafia', 2)).toBe(false);
    v.at(2);
    expect(await v.core.create('mafia', 3)).toBe(true);
    expect(v.log).toEqual([]);
  });

  it('frees a code whose game is of a kind that’s been taken out, clearing it out', async () => {
    const v = venue();
    // A Mafia game from before Mafia moved onto party rooms, still holding the code.
    v.store.set('kind', 'oldgame');
    v.store.set(GAME_KEY, { kind: 'oldgame', at: 0 });
    expect(v.core.kind()).toBeNull();
    expect(v.core.plug()).toBeNull();
    expect(await v.core.create('party', 1)).toBe(true);
    expect(v.core.kind()).toBe('party');
    expect(v.store.get(GAME_KEY)).toMatchObject({ kind: 'party', input: 1 });
    expect(v.log).toEqual(['pages told it’s gone', 'alarm cleared']);
  });

  it('reads its kind back after waking up', async () => {
    const v = venue();
    await v.core.create('undertow', 1);
    const again = new VenueCore(
      { get: (k) => v.store.get(k) as never, put: () => {}, delete: () => {}, tools: {} as VenueTools, now: () => 0, clearAlarm: () => {}, closeAll: () => {} },
      {
        table: () => ({}) as Kind,
        mafia: () => ({}) as Kind,
        undertow: () => ({ tag: 'undertow' }) as unknown as Kind,
        royale: () => ({}) as Kind,
        rangriot: () => ({}) as Kind,
        bannerfall: () => ({}) as Kind,
        solnox: () => ({}) as Kind,
        tuned: () => ({}) as Kind,
        party: () => ({}) as Kind,
      },
    );
    expect(again.kind()).toBe('undertow');
    expect(again.plug()).toEqual({ tag: 'undertow' });
  });
});

describe('moving to one venue class (migration 0015)', () => {
  it('cancels unfinished games whose objects went with the old classes, and keeps records', () => {
    const raw = new DatabaseSync(':memory:');
    const dir = `${import.meta.dirname}/../migrations`;
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const f of files.filter((f) => f < '0015')) raw.exec(readFileSync(`${dir}/${f}`, 'utf8'));
    const at = '2026-12-14T00:00:00Z';
    raw.exec(`insert into table_games (code, game, host_id, phase, players, version, created_at, updated_at) values
      ('BCDF', 'chess', 'u-a', 'playing', 2, 3, '${at}', '${at}'), ('BCDG', 'runes', 'u-a', 'over', 2, 9, '${at}', '${at}')`);
    raw.exec(`insert into table_seats (code, user_id, game, phase, your_move, version, created_at, updated_at) values ('BCDF', 'u-a', 'chess', 'playing', 1, 3, '${at}', '${at}')`);
    raw.exec(`insert into table_records (game_key, user_id, game, place, seats, bots, finished_at) values ('BCDG:1', 'u-a', 'runes', 1, 2, 0, '${at}')`);
    raw.exec(
      `insert into mafia_games (code, host_id, phase, players, version, created_at, updated_at) values ('BCDH', 'u-a', 'night', 5, 4, '${at}', '${at}'), ('BCDJ', 'u-a', 'over', 5, 9, '${at}', '${at}')`,
    );
    raw.exec(`insert into undertow_games (code, host_id, phase, players, version, created_at, updated_at) values ('BCDK', 'u-a', 'lobby', 1, 1, '${at}', '${at}')`);
    raw.exec(readFileSync(`${dir}/0015_venues.sql`, 'utf8'));
    const phases = (sql: string) => (raw.prepare(sql).all() as { phase: string }[]).map((r) => r.phase);
    expect(phases(`select phase from table_games order by code`)).toEqual(['cancelled', 'over']);
    expect(raw.prepare(`select phase, your_move from table_seats`).get()).toEqual({ phase: 'cancelled', your_move: 0 });
    expect(phases(`select phase from mafia_games order by code`)).toEqual(['cancelled', 'over']);
    expect(phases(`select phase from undertow_games`)).toEqual(['cancelled']);
    expect(raw.prepare(`select count(*) as n from table_records`).get()).toEqual({ n: 1 });
  });
});
