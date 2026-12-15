// The venue's own helpers. Its host is driven through the table's and Mafia's tests
// (table.test.ts, mafia.test.ts), which run unchanged on it.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { connect, firstName, newCode, openVenue, personFor } from '../worker/venue/api';
import { PLAYER_HEADER, readPerson } from '../worker/venue/object';
import { isCode, normalizeCode } from '../shared/venue';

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
  const opts = { max: 3, tooMany: 'Too many', failed: 'Nope' };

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
