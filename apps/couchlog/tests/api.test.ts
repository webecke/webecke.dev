// The API through the Worker's real entry (webeckeApp), against a real SQLite database
// with the migrations applied. Locally, WEBECKE_DEV_USER stands in for whoever the gate
// would have signed in.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebMovie } from '../shared/tmdb';
import type { WebShow } from '../shared/tvmaze';
import { LIMITS, type Couch, type CouchSummary, type FoundCouch, type ShowSummary } from '../shared/types';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { testDb } from './d1';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

let db: D1Database;
let raw: ReturnType<typeof testDb>['raw'];
beforeEach(() => ({ db, raw } = testDb()));

const SAM = { id: 'usr_sam', name: 'Sam Example', email: 'sam@example.com', groups: [] };
const ALEX = { id: 'usr_alex', name: 'Alex Example', email: 'Alex@Example.com', groups: [] };
const ROBIN = { id: 'usr_robin', name: 'Robin Example', email: 'robin@example.com', groups: [] };
const ADMIN = { id: 'usr_admin', name: 'Admin Example', email: 'admin@example.com', groups: [], role: 'admin' };
type Person = { id: string; name: string; email: string; groups: string[]; role?: string } | 'anonymous';

/** Settings a test adds to the Worker's env, such as a TMDB token. */
let extraEnv: Partial<Env> = {};
beforeEach(() => void (extraEnv = {}));

async function call(as: Person, method: string, path: string, body?: unknown, host = 'http://localhost:8787') {
  const env = { DB: db, ASSETS: assets, WEBECKE_DEV_USER: as === 'anonymous' ? 'anonymous' : JSON.stringify(as), ...extraEnv } as unknown as Env;
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await worker.fetch!(new Request(host + path, init) as Request<unknown, IncomingRequestCfProperties>, env, ctx);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  return { status: res.status, body: (text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null) as any, headers: res.headers, bytes };
}

async function homeCouch(as: Person): Promise<CouchSummary> {
  const { body } = await call(as, 'GET', '/api/me');
  return body.couches[0];
}
async function couch(as: Person, id: string): Promise<Couch> {
  const r = await call(as, 'GET', `/api/couches/${encodeURIComponent(id)}`);
  expect(r.status).toBe(200);
  return r.body.couch;
}
const count = (sql: string, ...args: (string | number)[]) => (raw.prepare(sql).get(...args) as { n: number }).n;

const PARKS = { title: 'Parks and Recreation', year: 2009, seasons: [6, 24, 16].map((n) => ({ episodes: Array(n).fill('') })) };

describe('signing in', () => {
  it('needs a sign-in for every API path, without touching the database', async () => {
    for (const path of ['/api/me', '/api/shows', '/api/couches/x']) {
      const r = await call('anonymous', 'GET', path);
      expect(r.status).toBe(401);
    }
    // In production nothing but the gate's pass counts: no pass, no user.
    const prod = await call(SAM, 'GET', '/api/me', undefined, 'https://couchlog.webecke.dev');
    expect(prod.status).toBe(401);
    expect(count('select count(*) as n from couches')).toBe(0);
  });

  it('serves the page to everyone, with its security headers', async () => {
    const r = await call('anonymous', 'GET', '/');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  });

  it('lets Sign out reach account.webecke.dev', async () => {
    // Sign out POSTs a form to the gate, which redirects to account.webecke.dev/logout.
    // Browsers apply form-action to that redirect too: without Account here, the
    // browser blocks it and Sign out does nothing.
    const r = await call('anonymous', 'GET', '/');
    const formAction = r.headers.get('content-security-policy')!.split(';').map((d) => d.trim()).find((d) => d.startsWith('form-action'));
    expect(formAction?.split(/\s+/)).toEqual(['form-action', "'self'", 'https://account.webecke.dev']);
  });

  it('gives each person their own couch on the first visit, once', async () => {
    const a = await call(SAM, 'GET', '/api/me');
    const b = await call(SAM, 'GET', '/api/me');
    expect(a.body.couches).toEqual([{ id: expect.stringMatching(/^home-/), name: "Sam's couch", role: 'owner', people: 1, requests: 0 }]);
    expect(b.body.couches).toEqual(a.body.couches);
    expect(a.headers.get('cache-control')).toBe('no-store');
    expect((await homeCouch(ALEX)).id).not.toBe(a.body.couches[0].id);
  });
});

describe('couches and the people on them', () => {
  it('lets the owner add someone by email, who joins when they sign in', async () => {
    const home = await homeCouch(SAM);
    const r = await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: ' ALEX@example.com ' });
    expect(r.status).toBe(201);
    expect(r.body.couch.invites).toEqual(['alex@example.com']);

    // Before signing in, Alex can't see it.
    expect((await call(ROBIN, 'GET', `/api/couches/${home.id}`)).status).toBe(404);

    const alex = await call(ALEX, 'GET', '/api/me');
    expect(alex.body.couches).toEqual([{ id: home.id, name: "Sam's couch", role: 'member', people: 2, requests: 0 }]);
    const seen = await couch(SAM, home.id);
    expect(seen.invites).toEqual([]);
    expect(seen.members.map((m) => [m.name, m.role])).toEqual([
      ['Sam Example', 'owner'],
      ['Alex Example', 'member'],
    ]);
    // Members don't see the owner's pending invites.
    await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: 'robin@example.com' });
    expect((await couch(ALEX, home.id)).invites).toEqual([]);
    expect((await couch(SAM, home.id)).invites).toEqual(['robin@example.com']);
  });

  it('keeps everyone else out of a couch entirely', async () => {
    const home = await homeCouch(SAM);
    await call(SAM, 'POST', '/api/shows', PARKS);
    const showId = 'gilmore-girls';
    await call(SAM, 'POST', `/api/couches/${home.id}/shows`, { showId, color: '#EF5B6E' });
    const tries: [string, string, unknown?][] = [
      ['GET', ''],
      ['PATCH', '', { name: 'Mine now' }],
      ['PATCH', '', { currentShowId: null }],
      ['DELETE', ''],
      ['POST', '/invites', { email: 'robin@example.com' }],
      ['DELETE', `/members/${SAM.id}`],
      ['POST', '/members', { userId: ROBIN.id }],
      ['POST', '/shows', { showId, color: '#EF5B6E' }],
      ['PATCH', `/shows/${showId}`, { color: '#1FA59A' }],
      ['DELETE', `/shows/${showId}`],
      ['POST', `/shows/${showId}/watched`, { season: 1, episodes: [1], watched: true }],
      ['POST', '/import', { shows: {} }],
    ];
    for (const [method, rest, body] of tries) {
      const r = await call(ROBIN, method, `/api/couches/${home.id}${rest}`, body);
      expect(r.status, `${method} ${rest}`).toBe(404);
    }
    const after = await couch(SAM, home.id);
    expect(after.name).toBe("Sam's couch");
    expect(after.shows).toHaveLength(1);
    expect(after.currentShowId).toBe(showId);
    expect(count('select count(*) as n from watched')).toBe(0);
  });

  it('lets anyone on the couch mark episodes and pick the show, but only the owner manage it', async () => {
    const home = await homeCouch(SAM);
    await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: 'alex@example.com' });
    await call(ALEX, 'GET', '/api/me');
    const parks = (await call(SAM, 'POST', '/api/shows', PARKS)).body.show.id;
    await call(ALEX, 'POST', `/api/couches/${home.id}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    await call(ALEX, 'POST', `/api/couches/${home.id}/shows`, { showId: parks, color: '#1FA59A' });

    expect((await call(ALEX, 'POST', `/api/couches/${home.id}/shows/${parks}/watched`, { season: 1, episodes: [1, 2], watched: true })).status).toBe(200);
    expect((await call(ALEX, 'PATCH', `/api/couches/${home.id}`, { currentShowId: parks })).body.couch.currentShowId).toBe(parks);

    expect((await call(ALEX, 'PATCH', `/api/couches/${home.id}`, { name: 'Alex rules' })).status).toBe(403);
    expect((await call(ALEX, 'POST', `/api/couches/${home.id}/invites`, { email: 'robin@example.com' })).status).toBe(403);
    expect((await call(ALEX, 'DELETE', `/api/couches/${home.id}/shows/${parks}`)).status).toBe(403);
    expect((await call(ALEX, 'DELETE', `/api/couches/${home.id}/members/${SAM.id}`)).status).toBe(403);
    expect((await call(ALEX, 'DELETE', `/api/couches/${home.id}`)).status).toBe(403);

    const c = await couch(SAM, home.id);
    expect(c.name).toBe("Sam's couch");
    expect(c.shows.find((s) => s.show.id === parks)!.watched).toEqual({ s1: [1, 2] });

    // Members can leave; the owner can't (they delete the couch instead).
    expect((await call(SAM, 'DELETE', `/api/couches/${home.id}/members/${SAM.id}`)).status).toBe(400);
    expect((await call(ALEX, 'DELETE', `/api/couches/${home.id}/members/${encodeURIComponent(ALEX.id)}`)).status).toBe(204);
    expect((await call(ALEX, 'GET', `/api/couches/${home.id}`)).status).toBe(404);
  });

  it('lets the owner add someone found with the people search, by their id, at once', async () => {
    const home = await homeCouch(SAM);
    await call(ALEX, 'GET', '/api/me'); // Alex has their own couch already
    const r = await call(SAM, 'POST', `/api/couches/${home.id}/members`, { userId: ALEX.id });
    expect(r.status).toBe(201);
    // No name yet: the page shows the SDK's, and the couch's copy fills in when they come by.
    expect(r.body.couch.members).toEqual([
      { userId: SAM.id, name: 'Sam Example', picture: null, role: 'owner' },
      { userId: ALEX.id, name: '', picture: null, role: 'member' },
    ]);
    expect((await couch(ALEX, home.id)).name).toBe("Sam's couch");
    const alex = await call(ALEX, 'GET', '/api/me');
    expect(alex.body.couches.map((c: CouchSummary) => [c.name, c.role]).sort()).toEqual([
      ["Alex's couch", 'owner'],
      ["Sam's couch", 'member'],
    ]);
    expect((await couch(SAM, home.id)).members.map((m) => m.name)).toEqual(['Sam Example', 'Alex Example']);

    // Adding them again changes nothing.
    const again = await call(SAM, 'POST', `/api/couches/${home.id}/members`, { userId: ALEX.id });
    expect(again.status).toBe(200);
    expect(again.body.couch.members).toHaveLength(2);
    expect(count('select count(*) as n from couch_members where couch_id = ?', home.id)).toBe(2);
  });

  it('refuses adding people by id except by the owner, and odd ids', async () => {
    const home = await homeCouch(SAM);
    await call(SAM, 'POST', `/api/couches/${home.id}/members`, { userId: ALEX.id });
    const asMember = await call(ALEX, 'POST', `/api/couches/${home.id}/members`, { userId: ROBIN.id });
    expect(asMember.status).toBe(403);
    expect((await call(SAM, 'POST', `/api/couches/${home.id}/members`, { userId: SAM.id })).status).toBe(400);
    for (const userId of ['', ' ', 'a b', 'x'.repeat(101), 'usr_\u0000x', 42, null, ['usr_robin']]) {
      expect((await call(SAM, 'POST', `/api/couches/${home.id}/members`, { userId })).status, JSON.stringify(userId)).toBe(400);
    }
    expect((await call(SAM, 'POST', `/api/couches/${home.id}/members`, 'not json')).status).toBe(400);
    expect((await couch(SAM, home.id)).members.map((m) => m.userId)).toEqual([SAM.id, ALEX.id]);

    // Room for 20 people, counting invites.
    for (let i = 0; i < 18; i++) expect((await call(SAM, 'POST', `/api/couches/${home.id}/members`, { userId: `usr_p${i}` })).status).toBe(201);
    const full = await call(SAM, 'POST', `/api/couches/${home.id}/members`, { userId: ROBIN.id });
    expect(full.status).toBe(400);
    expect(full.body.error).toContain('up to 20');
    expect((await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: 'robin@example.com' })).status).toBe(400);
  });

  it('lets the owner remove someone and take back an invite', async () => {
    const home = await homeCouch(SAM);
    await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: 'alex@example.com' });
    await call(ALEX, 'GET', '/api/me');
    await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: 'robin@example.com' });
    const r = await call(SAM, 'DELETE', `/api/couches/${home.id}/invites/${encodeURIComponent('robin@example.com')}`);
    expect(r.body.couch.invites).toEqual([]);
    await call(ROBIN, 'GET', '/api/me');
    expect((await call(ROBIN, 'GET', `/api/couches/${home.id}`)).status).toBe(404);
    const removed = await call(SAM, 'DELETE', `/api/couches/${home.id}/members/${ALEX.id}`);
    expect(removed.body.couch.members.map((m: { name: string }) => m.name)).toEqual(['Sam Example']);
  });

  it('refuses bad invites', async () => {
    const home = await homeCouch(SAM);
    for (const email of ['', 'nope', 'sam@example.com', 'SAM@example.com']) {
      expect((await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email })).status).toBe(400);
    }
    for (let i = 0; i < 19; i++) await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: `p${i}@example.com` });
    expect((await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: 'one.more@example.com' })).status).toBe(400);
  });

  it('makes more couches, renames them, and deletes them with everything on them', async () => {
    const made = await call(SAM, 'POST', '/api/couches', { name: '  Date night  ' });
    expect(made.status).toBe(201);
    const id = made.body.couch.id;
    expect((await call(SAM, 'PATCH', `/api/couches/${id}`, { name: 'Date nights' })).body.couch.name).toBe('Date nights');
    await call(SAM, 'POST', `/api/couches/${id}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    await call(SAM, 'POST', `/api/couches/${id}/shows/gilmore-girls/watched`, { season: 1, episodes: [1, 2, 3], watched: true });
    await call(SAM, 'POST', `/api/couches/${id}/invites`, { email: 'alex@example.com' });
    expect((await call(SAM, 'DELETE', `/api/couches/${id}`)).status).toBe(204);
    for (const t of ['couches', 'couch_members', 'couch_invites', 'couch_shows', 'watched']) {
      expect(count(`select count(*) as n from ${t} where ${t === 'couches' ? 'id' : 'couch_id'} = ?`, id), t).toBe(0);
    }
    expect((await call(SAM, 'POST', '/api/couches', { name: '   ' })).status).toBe(400);
    expect(count('select count(*) as n from shows where id = ?', 'gilmore-girls')).toBe(1); // the catalog stays
  });
});

describe('episodes', () => {
  async function setup() {
    const home = await homeCouch(SAM);
    await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: 'alex@example.com' });
    await call(ALEX, 'GET', '/api/me');
    await call(SAM, 'POST', `/api/couches/${home.id}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    return `/api/couches/${home.id}/shows/gilmore-girls`;
  }

  it('marks and unmarks episodes and whole seasons', async () => {
    const base = await setup();
    let r = await call(SAM, 'POST', `${base}/watched`, { season: 1, episodes: [3], watched: true });
    expect(r.body.watched).toEqual({ s1: [3] });
    r = await call(SAM, 'POST', `${base}/watched`, { season: 8, episodes: [1, 2, 3, 4], watched: true });
    expect(r.body.watched).toEqual({ s1: [3], s8: [1, 2, 3, 4] });
    r = await call(SAM, 'POST', `${base}/watched`, { season: 8, episodes: [2], watched: false });
    expect(r.body.watched).toEqual({ s1: [3], s8: [1, 3, 4] });
    const all = Array.from({ length: 21 }, (_, i) => i + 1);
    r = await call(SAM, 'POST', `${base}/watched`, { season: 1, episodes: all, watched: true });
    expect(r.body.watched.s1).toEqual(all);
  });

  it("doesn't lose a tap when two people mark episodes at once", async () => {
    const base = await setup();
    await Promise.all([
      call(SAM, 'POST', `${base}/watched`, { season: 2, episodes: [1], watched: true }),
      call(ALEX, 'POST', `${base}/watched`, { season: 2, episodes: [2], watched: true }),
    ]);
    const r = await call(SAM, 'POST', `${base}/watched`, { season: 2, episodes: [3], watched: true });
    expect(r.body.watched).toEqual({ s2: [1, 2, 3] });
  });

  it('refuses episodes the show doesn\'t have', async () => {
    const base = await setup();
    for (const body of [
      { season: 0, episodes: [1], watched: true },
      { season: 9, episodes: [1], watched: true },
      { season: 8, episodes: [5], watched: true },
      { season: 1, episodes: [0], watched: true },
      { season: 1, episodes: [1.5], watched: true },
      { season: 1, episodes: [], watched: true },
      { season: 1, episodes: [1], watched: 'yes' },
      'not json',
    ]) {
      expect((await call(SAM, 'POST', `${base}/watched`, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(count('select count(*) as n from watched')).toBe(0);
    const notOnCouch = base.replace('gilmore-girls', 'nope');
    expect((await call(SAM, 'POST', `${notOnCouch}/watched`, { season: 1, episodes: [1], watched: true })).status).toBe(404);
  });

  it('saves a watch plan and a color, and checks them', async () => {
    const base = await setup();
    const plan = { start: '2026-09-21', from: 0, mode: 'rate', n: 4, per: 'week', end: null, view: 'week' };
    expect((await call(ALEX, 'PATCH', base, { plan, color: '#1FA59A' })).status).toBe(200);
    const home = (await homeCouch(SAM)).id;
    const s = (await couch(SAM, home)).shows[0]!;
    expect(s.plan).toEqual(plan);
    expect(s.color).toBe('#1FA59A');
    expect((await call(SAM, 'PATCH', base, { plan: { ...plan, from: 157 } })).status).toBe(400);
    expect((await call(SAM, 'PATCH', base, { plan: { ...plan, mode: 'end', end: '2026-01-01' } })).status).toBe(400);
    expect((await call(SAM, 'PATCH', base, { color: 'red' })).status).toBe(400);
    // Any color from the wheel, kept in capitals.
    expect((await call(SAM, 'PATCH', base, { color: '#3a7b5c' })).status).toBe(200);
    expect((await couch(SAM, home)).shows[0]!.color).toBe('#3A7B5C');
    expect((await call(SAM, 'PATCH', base, { color: '#fff' })).status).toBe(400);
    expect((await call(SAM, 'PATCH', base, { plan: null })).status).toBe(200);
    expect((await couch(SAM, home)).shows[0]!.plan).toBeNull();
  });

  it('removing a show from the couch removes its progress and the current pick', async () => {
    const base = await setup();
    await call(SAM, 'POST', `${base}/watched`, { season: 1, episodes: [1, 2], watched: true });
    expect((await call(SAM, 'DELETE', base)).status).toBe(204);
    const c = await couch(SAM, (await homeCouch(SAM)).id);
    expect(c.shows).toEqual([]);
    expect(c.currentShowId).toBeNull();
    expect(count('select count(*) as n from watched')).toBe(0);
  });
});

describe('the shared catalog', () => {
  it('starts with Gilmore Girls, episode titles and all', async () => {
    const r = await call(SAM, 'GET', '/api/shows?q=gilmore');
    expect(r.body.shows).toEqual([{ id: 'gilmore-girls', title: 'Gilmore Girls', year: 2000, seasonCount: 8, episodeCount: 157, poster: '4/11308.jpg' } satisfies ShowSummary]);
    const show = (await call(SAM, 'GET', '/api/shows/gilmore-girls')).body.show;
    expect(show.seasons[0].episodes[0]).toBe('Pilot');
    expect(show.seasons[7]).toEqual({ label: 'A Year in the Life', episodes: ['Winter', 'Spring', 'Summer', 'Fall'] });
    expect(show.canEdit).toBe(false);
  });

  it('also starts with Gravity Falls, episode titles and all', async () => {
    const r = await call(SAM, 'GET', '/api/shows?q=gravity');
    expect(r.body.shows).toEqual([{ id: 'gravity-falls', title: 'Gravity Falls', year: 2012, seasonCount: 2, episodeCount: 40, poster: '2/6140.jpg' } satisfies ShowSummary]);
    const show = (await call(SAM, 'GET', '/api/shows/gravity-falls')).body.show;
    expect(show.seasons[0].episodes[0]).toBe('Tourist Trapped');
    expect(show.seasons[1].episodes[19]).toBe('Weirdmageddon 3: Take Back The Falls');
  });

  it('lets anyone add a show that someone else can then pull in', async () => {
    const made = await call(SAM, 'POST', '/api/shows', { ...PARKS, title: '  Parks and Recreation ' });
    expect(made.status).toBe(201);
    expect(made.body.show.id).toMatch(/^parks-and-recreation-[a-z0-9]{6}$/);
    const found = await call(ALEX, 'GET', '/api/shows?q=parks%20and');
    expect(found.body.shows).toEqual([{ id: made.body.show.id, title: 'Parks and Recreation', year: 2009, seasonCount: 3, episodeCount: 46, poster: null }]);
    const alexHome = await homeCouch(ALEX);
    await call(ALEX, 'POST', `/api/couches/${alexHome.id}/shows`, { showId: made.body.show.id, color: '#4C7BEA' });
    const c = await couch(ALEX, alexHome.id);
    expect(c.shows[0]!.show.title).toBe('Parks and Recreation');
    expect(c.shows[0]!.show.canEdit).toBe(false);
  });

  it('points to the existing show instead of making a duplicate', async () => {
    const dup = await call(SAM, 'POST', '/api/shows', { title: 'gilmore girls!', seasons: [{ episodes: [''] }] });
    expect(dup.status).toBe(409);
    expect(dup.body.existing.id).toBe('gilmore-girls');
    // A different show with the same name, told apart by its year, is fine.
    expect((await call(SAM, 'POST', '/api/shows', { ...PARKS, title: 'The Office', year: 2001 })).status).toBe(201);
    expect((await call(SAM, 'POST', '/api/shows', { ...PARKS, title: 'The Office', year: 2005 })).status).toBe(201);
    expect((await call(SAM, 'POST', '/api/shows', { ...PARKS, title: 'The Office', year: null })).status).toBe(409);
  });

  it('lets only the person who added a show (or an admin) change it', async () => {
    const id = (await call(SAM, 'POST', '/api/shows', PARKS)).body.show.id;
    const longer = { ...PARKS, seasons: [...PARKS.seasons, { episodes: Array(22).fill('') }] };
    expect((await call(ALEX, 'PUT', `/api/shows/${id}`, longer)).status).toBe(403);
    expect((await call(SAM, 'PUT', `/api/shows/${id}`, longer)).body.show.seasons).toHaveLength(4);
    expect((await call(ALEX, 'PUT', '/api/shows/gilmore-girls', longer)).status).toBe(403);
    expect((await call(ADMIN, 'GET', '/api/shows/gilmore-girls')).body.show.canEdit).toBe(true);
  });

  it('refuses shows that make no sense', async () => {
    for (const body of [
      {},
      { title: '', seasons: [{ episodes: [''] }] },
      { title: '!!!', seasons: [{ episodes: [''] }] },
      { title: 'X', seasons: [] },
      { title: 'X', seasons: [{ episodes: [] }] },
      { title: 'X', seasons: [{ episodes: Array(301).fill('') }] },
      { title: 'X', year: 1800, seasons: [{ episodes: [''] }] },
      { title: 'x'.repeat(121), seasons: [{ episodes: [''] }] },
    ]) {
      expect((await call(SAM, 'POST', '/api/shows', body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
  });
});

describe('shows from TVmaze', () => {
  const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
  /** Stands in for TVmaze: what each request URL answers, and every request made. */
  function tvmaze(answers: Record<string, string | number | Error | (() => Response)>) {
    const calls: Request[] = [];
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      calls.push(req);
      const a = answers[req.url];
      if (a instanceof Error) throw a;
      if (typeof a === 'function') return a();
      if (typeof a === 'number') return new Response('nope', { status: a });
      if (a === undefined) return new Response('not found', { status: 404 });
      return new Response(a, { headers: { 'content-type': 'application/json' } });
    });
    return calls;
  }
  const SEARCH = 'https://api.tvmaze.com/search/shows?q=gravity%20falls';
  const SHOW = 'https://api.tvmaze.com/shows/396?embed=episodes';
  const POSTER = 'https://static.tvmaze.com/uploads/images/medium_portrait/2/6140.jpg';
  const LARGE_POSTER = 'https://static.tvmaze.com/uploads/images/original_untouched/2/6140.jpg';
  afterEach(() => void vi.unstubAllGlobals());
  /** Takes the seeded Gravity Falls out, as if no one had added it. */
  const emptyCatalog = () => raw.prepare("delete from shows where title_key = 'gravityfalls'").run();

  it('needs a sign-in, and asks TVmaze nothing without one', async () => {
    const calls = tvmaze({});
    for (const [m, path] of [['GET', '/api/web/shows?q=gravity'], ['GET', '/api/web/shows/396'], ['POST', '/api/web/shows/396']] as const) {
      expect((await call('anonymous', m, path)).status).toBe(401);
    }
    expect(calls).toEqual([]);
  });

  it('finds shows by name, sending TVmaze only the name, and points to the catalog copy', async () => {
    const calls = tvmaze({ [SEARCH]: fixture('tvmaze-search-gravity-falls.json') });
    const r = await call(SAM, 'GET', '/api/web/shows?q=gravity%20falls');
    expect(r.status).toBe(200);
    expect(r.body.shows).toEqual([
      { tvmazeId: 396, title: 'Gravity Falls', year: 2012, network: 'Disney XD', url: 'https://www.tvmaze.com/shows/396/gravity-falls', poster: '2/6140.jpg', showId: 'gravity-falls' } satisfies WebShow,
    ]);
    expect(calls.map((c) => c.url)).toEqual([SEARCH]);
    const sent = [...calls[0]!.headers.entries()].flat().join(' ');
    expect(sent).not.toMatch(/sam|example\.com|usr_/i);

    emptyCatalog();
    expect((await call(SAM, 'GET', '/api/web/shows?q=gravity%20falls')).body.shows[0].showId).toBeNull();
  });

  it('needs a name to look up', async () => {
    const calls = tvmaze({});
    expect((await call(SAM, 'GET', '/api/web/shows?q=%20!!%20')).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('adds a show in one tap, episode titles and all, and only once', async () => {
    emptyCatalog();
    tvmaze({ [SHOW]: fixture('tvmaze-show-396.json') });
    const r = await call(SAM, 'POST', '/api/web/shows/396');
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ show: { id: expect.stringMatching(/^gravity-falls-/), title: 'Gravity Falls', year: 2012, seasonCount: 2, episodeCount: 40, poster: '2/6140.jpg' }, created: true });
    const show = (await call(ALEX, 'GET', `/api/shows/${r.body.show.id}`)).body.show;
    expect(show.seasons[0].episodes[0]).toBe('Tourist Trapped');
    expect(show.seasons.map((x: { episodes: string[] }) => x.episodes.length)).toEqual([20, 20]);
    expect(JSON.stringify(show.seasons)).not.toContain("Dipper's Guide");
    expect(show.canEdit).toBe(false);
    expect(count('select count(*) as n from shows where tvmaze_id = 396 and created_by = ?', SAM.id)).toBe(1);

    // Anyone adding it again gets the same copy, without asking TVmaze.
    const calls = tvmaze({});
    const again = await call(ALEX, 'POST', '/api/web/shows/396');
    expect(again.body).toEqual({ show: r.body.show, created: false });
    expect(calls).toEqual([]);
    expect(count("select count(*) as n from shows where title_key = 'gravityfalls'")).toBe(1);
  });

  it('gives the catalog copy of a show someone typed in, instead of a second one', async () => {
    tvmaze({ [SHOW]: fixture('tvmaze-show-396.json') });
    const r = await call(SAM, 'POST', '/api/web/shows/396');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ show: { id: 'gravity-falls', title: 'Gravity Falls', year: 2012, seasonCount: 2, episodeCount: 40, poster: '2/6140.jpg' }, created: false });
    expect(count("select count(*) as n from shows where title_key = 'gravityfalls'")).toBe(1);
  });

  it('then goes on the couch like any catalog show', async () => {
    emptyCatalog();
    tvmaze({ [SHOW]: fixture('tvmaze-show-396.json') });
    const { show } = (await call(SAM, 'POST', '/api/web/shows/396')).body;
    const home = await homeCouch(SAM);
    expect((await call(SAM, 'POST', `/api/couches/${home.id}/shows`, { showId: show.id, color: '#EF5B6E' })).status).toBe(201);
    expect((await couch(SAM, home.id)).shows.map((s) => s.show.title)).toEqual(['Gravity Falls']);
  });

  it('looks up a show for the editor without saving anything', async () => {
    emptyCatalog();
    tvmaze({ [SHOW]: fixture('tvmaze-show-396.json') });
    const r = await call(SAM, 'GET', '/api/web/shows/396');
    expect(r.status).toBe(200);
    expect(r.body.show.title).toBe('Gravity Falls');
    expect(r.body.show.seasons.map((s: { episodes: string[] }) => s.episodes.length)).toEqual([20, 20]);
    expect(r.body.show.poster).toBe('2/6140.jpg');
    expect(count("select count(*) as n from shows where title_key = 'gravityfalls'")).toBe(0);
  });

  it("refuses a show TVmaze doesn't have, or has no episodes for yet", async () => {
    emptyCatalog();
    const calls = tvmaze({ 'https://api.tvmaze.com/shows/7?embed=episodes': JSON.stringify({ id: 7, name: 'Coming Soon', _embedded: { episodes: [] } }) });
    expect((await call(SAM, 'POST', '/api/web/shows/abc')).status).toBe(404);
    expect((await call(SAM, 'POST', '/api/web/shows/0')).status).toBe(404);
    expect(calls).toEqual([]);
    expect((await call(SAM, 'POST', '/api/web/shows/8')).status).toBe(404);
    const soon = await call(SAM, 'POST', '/api/web/shows/7');
    expect(soon.status).toBe(422);
    expect(soon.body.error).toContain('Coming Soon');
    expect((await call(SAM, 'GET', '/api/web/shows/7')).status).toBe(422);
    expect(count('select count(*) as n from shows where tvmaze_id in (7, 8)')).toBe(0);
  });

  it('serves TVmaze posters from this site, sending TVmaze nothing about the person', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    const calls = tvmaze({ [POSTER]: () => new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }) });
    const r = await call(SAM, 'GET', '/api/posters/2/6140.jpg');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
    expect(r.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect(r.bytes).toEqual(jpeg);
    expect(calls.map((c) => c.url)).toEqual([POSTER]);
    expect([...calls[0]!.headers.entries()].flat().join(' ')).not.toMatch(/sam|example\.com|usr_/i);
  });

  it('serves the large poster too, for a closer look before adding a show', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9]);
    const calls = tvmaze({ [LARGE_POSTER]: () => new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }) });
    const r = await call(SAM, 'GET', '/api/posters/large/2/6140.jpg');
    expect(r.status).toBe(200);
    expect(r.bytes).toEqual(jpeg);
    expect(calls.map((c) => c.url)).toEqual([LARGE_POSTER]);
    expect((await call('anonymous', 'GET', '/api/posters/large/2/6140.jpg')).status).toBe(401);
    for (const path of ['large/2/6140.gif', 'large/6140.jpg', 'large/x/6140.jpg', 'large/2/6140.jpg/x', 'large/..%2F2/6140.jpg', 'big/2/6140.jpg', 'large/large/2/6140.jpg']) {
      expect((await call(SAM, 'GET', `/api/posters/${path}`)).status, path).toBe(404);
    }
    expect(calls.length).toBe(1);
  });

  it('serves only TVmaze poster images, to signed-in people', async () => {
    const calls = tvmaze({});
    expect((await call('anonymous', 'GET', '/api/posters/2/6140.jpg')).status).toBe(401);
    for (const path of ['2/6140.gif', '2/6140', 'x/6140.jpg', 'original_untouched/6140.jpg', '2%2F6140.jpg', '2/..%2F6140.jpg', '2/6140.jpg/x', '2/%2e%2e%2f1.jpg', '1/2/3.jpg']) {
      expect((await call(SAM, 'GET', `/api/posters/${path}`)).status, path).toBe(404);
    }
    expect(calls).toEqual([]);
  });

  it('passes on a missing poster, and refuses anything that isn\'t a picture', async () => {
    tvmaze({ [POSTER]: 404 });
    expect((await call(SAM, 'GET', '/api/posters/2/6140.jpg')).status).toBe(404);
    for (const answer of [() => new Response('<html>', { headers: { 'content-type': 'text/html' } }), () => new Response('x'), 500, new TypeError('fetch failed')]) {
      tvmaze({ [POSTER]: answer });
      const r = await call(SAM, 'GET', '/api/posters/2/6140.jpg');
      expect(r.status).toBe(502);
      expect(r.headers.get('content-type')).toContain('json');
    }
  });

  it('keeps the poster with the show, on couches too', async () => {
    const home = await homeCouch(SAM);
    await call(SAM, 'POST', `/api/couches/${home.id}/shows`, { showId: 'gravity-falls', color: '#EF5B6E' });
    expect((await couch(SAM, home.id)).shows[0]!.show.poster).toBe('2/6140.jpg');
    expect((await call(SAM, 'GET', '/api/shows/gilmore-girls')).body.show.poster).toBe('4/11308.jpg');
  });

  it('lets the show editor set, keep and clear a TVmaze poster, and nothing else', async () => {
    const made = await call(SAM, 'POST', '/api/shows', { ...PARKS, poster: '1/2.jpg' });
    expect(made.status).toBe(201);
    expect(made.body.show.poster).toBe('1/2.jpg');
    const path = `/api/shows/${made.body.show.id}`;
    expect((await call(SAM, 'PUT', path, PARKS)).body.show.poster).toBe('1/2.jpg');
    expect((await call(SAM, 'GET', path)).body.show.poster).toBe('1/2.jpg');
    expect((await call(SAM, 'PUT', path, { ...PARKS, poster: '3/4.png' })).body.show.poster).toBe('3/4.png');
    expect((await call(SAM, 'PUT', path, { ...PARKS, poster: null })).body.show.poster).toBeNull();
    for (const poster of ['https://example.com/x.jpg', '../1/2.jpg', 'medium_portrait/1/2.jpg', 3]) {
      const r = await call(SAM, 'PUT', path, { ...PARKS, poster });
      expect(r.status).toBe(400);
      expect(r.body.error).toBe("That poster isn't one of TVmaze's.");
    }
    expect((await call(SAM, 'GET', path)).body.show.poster).toBeNull();
  });

  it('says so when TVmaze is down or busy', async () => {
    emptyCatalog();
    for (const answer of [new TypeError('fetch failed'), 429, 500, 'not json']) {
      tvmaze({ [SEARCH]: answer, [SHOW]: answer });
      for (const [m, path] of [['GET', '/api/web/shows?q=gravity%20falls'], ['POST', '/api/web/shows/396']] as const) {
        const r = await call(SAM, m, path);
        expect(r.status).toBe(502);
        expect(r.body.error).toMatch(/Couldn't reach TVmaze/);
      }
    }
    expect(count("select count(*) as n from shows where title_key = 'gravityfalls'")).toBe(0);
  });
});

describe('moving from the first Couch Log', () => {
  it('brings over a backup: the catalog copy, progress and the plan', async () => {
    const backup = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'old-backup.json'), 'utf8'));
    const home = await homeCouch(SAM);
    const r = await call(SAM, 'POST', `/api/couches/${home.id}/import`, { shows: backup });
    expect(r.status).toBe(200);
    expect(r.body.imported).toEqual(['Gilmore Girls', 'Bluey']);
    const c: Couch = r.body.couch;
    const gg = c.shows.find((s) => s.show.title === 'Gilmore Girls')!;
    expect(gg.show.id).toBe('gilmore-girls'); // matched the catalog, no copy made
    expect(gg.watched).toEqual({ s1: [1, 2, 3], s2: [1] });
    expect(gg.plan).toMatchObject({ start: '2026-09-21', mode: 'rate', n: 4 });
    expect(c.shows.find((s) => s.show.title === 'Bluey')!.show.canEdit).toBe(true);
    expect(c.currentShowId).toBe('gilmore-girls');
    expect(count('select count(*) as n from shows')).toBe(3);
    // Doing it twice changes nothing.
    await call(SAM, 'POST', `/api/couches/${home.id}/import`, { shows: backup });
    expect(count('select count(*) as n from watched')).toBe(5);
  });
});

describe('movies', () => {
  const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
  /** Stands in for TMDB: what each request URL answers, and every request made. */
  function tmdb(answers: Record<string, string | number | Error | (() => Response)>) {
    const calls: Request[] = [];
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      calls.push(req);
      const a = answers[req.url];
      if (a instanceof Error) throw a;
      if (typeof a === 'function') return a();
      if (typeof a === 'number') return new Response('nope', { status: a });
      if (a === undefined) return new Response('not found', { status: 404 });
      return new Response(a, { headers: { 'content-type': 'application/json' } });
    });
    return calls;
  }
  const TOKEN = 'test-token-not-real';
  const SEARCH = 'https://api.themoviedb.org/3/search/movie?query=fight%20club&include_adult=false&language=en-US&page=1';
  const STAR_WARS = 'https://api.themoviedb.org/3/movie/11?language=en-US';
  const POSTER = 'https://image.tmdb.org/t/p/w185/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg';
  const LARGE_POSTER = 'https://image.tmdb.org/t/p/w500/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg';
  const aboutSam = /sam|example\.com|usr_/i;
  beforeEach(() => void (extraEnv = { TMDB_TOKEN: TOKEN }));
  afterEach(() => void vi.unstubAllGlobals());

  /** Sam's couch with Alex on it too, and Star Wars in the catalog. */
  async function couchWithStarWars() {
    tmdb({ [STAR_WARS]: fixture('tmdb-movie-11.json') });
    const home = await homeCouch(SAM);
    await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: 'alex@example.com' });
    await call(ALEX, 'GET', '/api/me');
    const movieId: string = (await call(SAM, 'POST', '/api/web/movies/11')).body.movie.id;
    return { id: home.id, movieId, base: `/api/couches/${home.id}/movies/${movieId}` };
  }

  it('needs a sign-in, and asks TMDB nothing without one', async () => {
    const calls = tmdb({});
    for (const [m, path] of [['GET', '/api/movies?q=x'], ['POST', '/api/movies'], ['GET', '/api/web/movies?q=fight'], ['POST', '/api/web/movies/11'], ['GET', '/api/movie-posters/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg']] as const) {
      expect((await call('anonymous', m, path)).status, path).toBe(401);
    }
    expect(calls).toEqual([]);
  });

  it('finds movies on TMDB by name, sending only the name and the token, and leaves out adult titles', async () => {
    const calls = tmdb({ [SEARCH]: fixture('tmdb-search-fight-club.json') });
    const r = await call(SAM, 'GET', '/api/web/movies?q=fight%20club');
    expect(r.status).toBe(200);
    expect(r.body.movies[0]).toEqual({ tmdbId: 550, title: 'Fight Club', year: 1999, poster: 'pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg', url: 'https://www.themoviedb.org/movie/550', movieId: null } satisfies WebMovie);
    expect(r.body.movies.map((m: WebMovie) => m.title)).toEqual(['Fight Club', 'Zombie Fight Club', 'Florence Fight Club', 'Fight Club (Russian version)']);
    expect(r.body.movies[3]).toMatchObject({ year: null, poster: null });
    expect(calls.map((c) => c.url)).toEqual([SEARCH]);
    expect(calls[0]!.headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect([...calls[0]!.headers.entries()].flat().join(' ')).not.toMatch(aboutSam);

    // Once someone has typed it in, the result points to the catalog's copy.
    const typed = await call(ALEX, 'POST', '/api/movies', { title: 'Fight Club', year: 1999 });
    expect((await call(SAM, 'GET', '/api/web/movies?q=fight%20club')).body.movies[0].movieId).toBe(typed.body.movie.id);
  });

  it('needs a name to look up', async () => {
    const calls = tmdb({});
    expect((await call(SAM, 'GET', '/api/web/movies?q=%20!!%20')).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('says so when looking movies up is not set up, and typing one in still works', async () => {
    extraEnv = {};
    const calls = tmdb({});
    for (const [m, path] of [['GET', '/api/web/movies?q=fight'], ['POST', '/api/web/movies/11']] as const) {
      const r = await call(SAM, m, path);
      expect(r.status).toBe(503);
      expect(r.body.error).toContain('Type the movie in');
    }
    expect(calls).toEqual([]);
    expect((await call(SAM, 'POST', '/api/movies', { title: 'Home Movie' })).status).toBe(201);
  });

  it('adds a TMDB movie in one tap, with its runtime and poster, and only once', async () => {
    const calls = tmdb({ [STAR_WARS]: fixture('tmdb-movie-11.json') });
    const r = await call(SAM, 'POST', '/api/web/movies/11');
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ movie: { id: expect.stringMatching(/^star-wars-/), title: 'Star Wars', year: 1977, runtime: 121, poster: '6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg' }, created: true });
    const again = await call(ALEX, 'POST', '/api/web/movies/11');
    expect(again.status).toBe(200);
    expect(again.body).toEqual({ movie: r.body.movie, created: false });
    expect(calls).toHaveLength(1); // the second time, the catalog answered
    expect(count('select count(*) as n from movies where tmdb_id = 11')).toBe(1);
    expect((await call(ALEX, 'GET', '/api/movies?q=star')).body.movies).toEqual([r.body.movie]);
  });

  it('refuses a movie TMDB does not have, and odd ids without asking TMDB', async () => {
    const calls = tmdb({});
    expect((await call(SAM, 'POST', '/api/web/movies/12')).status).toBe(404);
    expect(calls).toHaveLength(1);
    for (const id of ['0', '-1', 'abc', '1e3', '1234567890']) {
      expect((await call(SAM, 'POST', `/api/web/movies/${id}`)).status, id).toBe(404);
    }
    expect(calls).toHaveLength(1);
    expect(count('select count(*) as n from movies')).toBe(0);
  });

  it('points to the existing movie instead of making a duplicate, unless the years differ', async () => {
    const first = await call(SAM, 'POST', '/api/movies', { title: 'Little Women', year: 2019 });
    expect(first.status).toBe(201);
    const dup = await call(ALEX, 'POST', '/api/movies', { title: '  little women ' });
    expect(dup.status).toBe(409);
    expect(dup.body.existing).toEqual(first.body.movie);
    expect((await call(ALEX, 'POST', '/api/movies', { title: 'Little Women', year: 1994 })).status).toBe(201);
    for (const bad of [{ title: '' }, { title: 'X', year: 1700 }, { title: 'X', runtime: 5000 }, { title: 'X', poster: '../../etc/passwd' }, { title: 'X', poster: 'https://example.com/a.jpg' }]) {
      expect((await call(SAM, 'POST', '/api/movies', bad)).status, JSON.stringify(bad)).toBe(400);
    }
  });

  it('puts movies on a couch, where anyone on it logs each time they watch one, rewatches and all', async () => {
    const { id, movieId, base } = await couchWithStarWars();
    const added = await call(ALEX, 'POST', `/api/couches/${id}/movies`, { movieId });
    expect(added.status).toBe(201);
    expect(added.body.couch.movies).toEqual([{ movie: expect.objectContaining({ id: movieId, title: 'Star Wars' }), addedAt: expect.any(String), watches: [] }]);
    await call(SAM, 'POST', `/api/couches/${id}/movies`, { movieId }); // adding it twice keeps one
    expect((await couch(SAM, id)).movies).toHaveLength(1);

    expect((await call(SAM, 'POST', `${base}/watches`, { on: '2025-05-04' })).status).toBe(201);
    const second = await call(ALEX, 'POST', `${base}/watches`, { on: '2026-01-02' });
    const watches = second.body.couch.movies[0].watches;
    expect(watches.map((w: { on: string }) => w.on)).toEqual(['2026-01-02', '2025-05-04']); // newest first

    const moved = await call(ALEX, 'PATCH', `${base}/watches/${watches[1].id}`, { on: '2026-03-01' });
    expect(moved.body.couch.movies[0].watches.map((w: { on: string }) => w.on)).toEqual(['2026-03-01', '2026-01-02']);
    const undone = await call(SAM, 'DELETE', `${base}/watches/${watches[0].id}`);
    expect(undone.body.couch.movies[0].watches.map((w: { on: string }) => w.on)).toEqual(['2026-03-01']);
    expect((await call(SAM, 'PATCH', `${base}/watches/${watches[0].id}`, { on: '2026-03-01' })).status).toBe(404);
  });

  it('refuses days that are not dates or have not happened yet, and movies not on the couch', async () => {
    const { id, movieId, base } = await couchWithStarWars();
    expect((await call(SAM, 'POST', `${base}/watches`, { on: '2026-01-01' })).status).toBe(404);
    await call(SAM, 'POST', `/api/couches/${id}/movies`, { movieId });
    const future = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    for (const on of [future, '2026-02-30', 'yesterday', '', null, '1850-01-01']) {
      expect((await call(SAM, 'POST', `${base}/watches`, { on })).status, String(on)).toBe(400);
    }
    expect((await call(SAM, 'POST', `/api/couches/${id}/movies`, { movieId: 'nope' })).status).toBe(404);
    expect((await call(SAM, 'POST', `/api/couches/${id}/movies`, {})).status).toBe(400);
    expect(count('select count(*) as n from movie_watches')).toBe(0);
  });

  it('keeps everyone else out of a couch\'s movies, and lets only the owner remove one', async () => {
    const { id, movieId, base } = await couchWithStarWars();
    await call(SAM, 'POST', `/api/couches/${id}/movies`, { movieId });
    const watch = (await call(SAM, 'POST', `${base}/watches`, { on: '2026-01-01' })).body.couch.movies[0].watches[0];
    for (const [method, path, body] of [
      ['POST', `/api/couches/${id}/movies`, { movieId }],
      ['DELETE', base],
      ['POST', `${base}/watches`, { on: '2026-01-02' }],
      ['PATCH', `${base}/watches/${watch.id}`, { on: '2026-01-02' }],
      ['DELETE', `${base}/watches/${watch.id}`],
    ] as const) {
      expect((await call(ROBIN, method, path, body)).status, `${method} ${path}`).toBe(404);
    }
    expect((await call(ALEX, 'DELETE', base)).status).toBe(403);
    expect((await couch(SAM, id)).movies[0].watches).toEqual([{ id: watch.id, on: '2026-01-01' }]);

    const removed = await call(SAM, 'DELETE', base);
    expect(removed.status).toBe(200);
    expect(removed.body.couch.movies).toEqual([]);
    expect(count('select count(*) as n from movie_watches')).toBe(0);
    expect(count('select count(*) as n from movies where id = ?', movieId)).toBe(1); // the catalog stays
  });

  it('deleting a couch deletes its movies and viewings', async () => {
    const { id, movieId, base } = await couchWithStarWars();
    const other = (await call(SAM, 'POST', '/api/couches', { name: 'Date night' })).body.couch.id;
    for (const c of [id, other]) await call(SAM, 'POST', `/api/couches/${c}/movies`, { movieId });
    await call(SAM, 'POST', `${base}/watches`, { on: '2026-01-01' });
    await call(SAM, 'POST', `/api/couches/${other}/movies/${movieId}/watches`, { on: '2026-01-01' });
    expect((await call(SAM, 'DELETE', `/api/couches/${id}`)).status).toBe(204);
    expect(count('select count(*) as n from couch_movies where couch_id = ?', id)).toBe(0);
    expect(count('select count(*) as n from movie_watches where couch_id = ?', id)).toBe(0);
    expect(count('select count(*) as n from movie_watches where couch_id = ?', other)).toBe(1);
  });

  it('serves TMDB posters from this site, sending TMDB neither the token nor anything about the person', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    const calls = tmdb({ [POSTER]: () => new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }) });
    const r = await call(SAM, 'GET', '/api/movie-posters/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
    expect(r.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect(r.bytes).toEqual(jpeg);
    expect(calls.map((c) => c.url)).toEqual([POSTER]);
    const sent = [...calls[0]!.headers.entries()].flat().join(' ');
    expect(sent).not.toMatch(aboutSam);
    expect(sent).not.toContain(TOKEN);
  });

  it('serves the large TMDB poster too, without the token', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9]);
    const calls = tmdb({ [LARGE_POSTER]: () => new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }) });
    const r = await call(SAM, 'GET', '/api/movie-posters/large/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg');
    expect(r.status).toBe(200);
    expect(r.bytes).toEqual(jpeg);
    expect(calls.map((c) => c.url)).toEqual([LARGE_POSTER]);
    expect([...calls[0]!.headers.entries()].flat().join(' ')).not.toContain(TOKEN);
    for (const file of ['large/short.jpg', 'large/6FfCtAuVAW8XJjZ7eWeLibRLWTw.gif', 'large/a/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg', 'big/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg']) {
      expect((await call(SAM, 'GET', `/api/movie-posters/${file}`)).status, file).toBe(404);
    }
    expect(calls.length).toBe(1);
  });

  it('serves only TMDB poster images', async () => {
    const calls = tmdb({});
    for (const file of ['6FfCtAuVAW8XJjZ7eWeLibRLWTw.gif', 'short.jpg', '..%2F6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg', '%2e%2e%2fabcdefghij.jpg', 'abc-defghij.jpg', 'a/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg', '6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg%3Fx']) {
      expect((await call(SAM, 'GET', `/api/movie-posters/${file}`)).status, file).toBe(404);
    }
    expect(calls).toEqual([]);
    for (const answer of [() => new Response('<html>', { headers: { 'content-type': 'text/html' } }), 500, new TypeError('fetch failed')]) {
      tmdb({ [POSTER]: answer });
      expect((await call(SAM, 'GET', '/api/movie-posters/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg')).status).toBe(502);
    }
  });

  it('says so when TMDB is down, busy or refuses the token', async () => {
    for (const answer of [500, 429, 401, new TypeError('fetch failed'), () => new Response('not json', { headers: { 'content-type': 'application/json' } })]) {
      tmdb({ [SEARCH]: answer });
      const r = await call(SAM, 'GET', '/api/web/movies?q=fight%20club');
      expect(r.status).toBe(502);
      expect(r.body.error).toContain('TMDB');
      expect(r.body.error).not.toContain(TOKEN);
    }
  });
});

describe("the home: watchlist, ratings and history", () => {
  /** Sam's couch with Alex on it, and the TVmaze stand-in that answers for Gilmore Girls. */
  async function setup() {
    const home = await homeCouch(SAM);
    await call(SAM, 'POST', `/api/couches/${home.id}/invites`, { email: 'alex@example.com' });
    await call(ALEX, 'GET', '/api/me');
    return `/api/couches/${home.id}`;
  }
  const GILMORE = 'https://api.tvmaze.com/shows/525?embed=episodes';
  function tvmaze(answer: string | Error) {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      calls.push(req.url);
      if (answer instanceof Error) throw answer;
      return req.url === GILMORE ? new Response(answer, { headers: { 'content-type': 'application/json' } }) : new Response('not found', { status: 404 });
    });
    return calls;
  }
  afterEach(() => void vi.unstubAllGlobals());
  /** Marks every episode of a show on the couch, so it's finished. */
  async function finish(base: string, showId: string) {
    const c = await couch(SAM, base.split('/').pop()!);
    const cs = c.shows.find((s) => s.show.id === showId)!;
    for (const [i, season] of cs.show.seasons.entries()) {
      await call(SAM, 'POST', `${base}/shows/${showId}/watched`, { season: i + 1, episodes: season.episodes.map((_, e) => e + 1), watched: true });
    }
  }

  it('puts a show on the watchlist without making it the current show, and starts it later', async () => {
    const base = await setup();
    const r = await call(SAM, 'POST', `${base}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E', queued: true });
    expect(r.status).toBe(201);
    expect(r.body.couch.shows[0].queued).toBe(true);
    expect(r.body.couch.currentShowId).toBeNull();
    expect((await call(ALEX, 'PATCH', `${base}/shows/gilmore-girls`, { queued: false })).status).toBe(200);
    expect((await couch(SAM, base.split('/').pop()!)).shows[0].queued).toBe(false);
    // Added the usual way, a show isn't queued.
    const gf = await call(SAM, 'POST', `${base}/shows`, { showId: 'gravity-falls', color: '#4C7BEA' });
    expect(gf.body.couch.shows.find((s: { show: { id: string } }) => s.show.id === 'gravity-falls').queued).toBe(false);
    expect((await call(SAM, 'POST', `${base}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E', queued: 'yes' })).status).toBe(400);
    expect((await call(SAM, 'PATCH', `${base}/shows/gilmore-girls`, { queued: 1 })).status).toBe(400);
  });

  it("keeps each person's stars for shows and movies on the couch, and takes them back", async () => {
    const base = await setup();
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    const movieId: string = (await call(SAM, 'POST', '/api/movies', { title: 'A Test Movie', year: 2020 })).body.movie.id;
    await call(SAM, 'POST', `${base}/movies`, { movieId });
    await finish(base, 'gilmore-girls');

    expect((await call(SAM, 'PUT', `${base}/ratings`, { kind: 'show', id: 'gilmore-girls', stars: 7 })).status).toBe(200);
    await call(ALEX, 'PUT', `${base}/ratings`, { kind: 'show', id: 'gilmore-girls', stars: 10 });
    const r = await call(ALEX, 'PUT', `${base}/ratings`, { kind: 'movie', id: movieId, stars: 3 });
    expect(r.body.ratings).toEqual([
      { kind: 'show', id: 'gilmore-girls', userId: SAM.id, stars: 7 },
      { kind: 'show', id: 'gilmore-girls', userId: ALEX.id, stars: 10 },
      { kind: 'movie', id: movieId, userId: ALEX.id, stars: 3 },
    ]);
    await call(SAM, 'PUT', `${base}/ratings`, { kind: 'show', id: 'gilmore-girls', stars: 8 }); // changes Sam's, not Alex's
    await call(ALEX, 'PUT', `${base}/ratings`, { kind: 'movie', id: movieId, stars: null });
    expect((await couch(SAM, base.split('/').pop()!)).ratings).toEqual([
      { kind: 'show', id: 'gilmore-girls', userId: SAM.id, stars: 8 },
      { kind: 'show', id: 'gilmore-girls', userId: ALEX.id, stars: 10 },
    ]);
  });

  it('refuses odd stars, things not on the couch, and people not on it', async () => {
    const base = await setup();
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    for (const stars of [0, 11, 3.5, '5', undefined]) {
      expect((await call(SAM, 'PUT', `${base}/ratings`, { kind: 'show', id: 'gilmore-girls', stars })).status).toBe(400);
    }
    expect((await call(SAM, 'PUT', `${base}/ratings`, { kind: 'book', id: 'gilmore-girls', stars: 5 })).status).toBe(400);
    expect((await call(SAM, 'PUT', `${base}/ratings`, { kind: 'show', id: 'gravity-falls', stars: 5 })).status).toBe(404);
    expect((await call(SAM, 'PUT', `${base}/ratings`, { kind: 'movie', id: 'gilmore-girls', stars: 5 })).status).toBe(404);
    expect((await call(ROBIN, 'PUT', `${base}/ratings`, { kind: 'show', id: 'gilmore-girls', stars: 5 })).status).toBe(404);
    expect(count('select count(*) as n from ratings')).toBe(0);
  });

  it('drops the stars with the show, the person, or the couch', async () => {
    const base = await setup();
    const id = base.split('/').pop()!;
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gravity-falls', color: '#4C7BEA' });
    await finish(base, 'gilmore-girls');
    await finish(base, 'gravity-falls');
    for (const who of [SAM, ALEX]) for (const show of ['gilmore-girls', 'gravity-falls']) await call(who, 'PUT', `${base}/ratings`, { kind: 'show', id: show, stars: 6 });
    await call(SAM, 'DELETE', `${base}/shows/gravity-falls`);
    expect(count('select count(*) as n from ratings')).toBe(2);
    await call(SAM, 'DELETE', `${base}/members/${ALEX.id}`);
    expect((await couch(SAM, id)).ratings).toEqual([{ kind: 'show', id: 'gilmore-girls', userId: SAM.id, stars: 6 }]);
    await call(SAM, 'DELETE', base);
    expect(count('select count(*) as n from ratings')).toBe(0);
  });

  it('gives a show stars only once every episode is watched', async () => {
    const base = await setup();
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gravity-falls', color: '#4C7BEA' });
    await call(SAM, 'POST', `${base}/shows/gravity-falls/watched`, { season: 1, episodes: [1, 2], watched: true });
    const early = await call(SAM, 'PUT', `${base}/ratings`, { kind: 'show', id: 'gravity-falls', stars: 8 });
    expect(early.status).toBe(409);
    expect(early.body.error).toMatch(/Finish the show/);
    // Taking stars back is always allowed.
    expect((await call(SAM, 'PUT', `${base}/ratings`, { kind: 'show', id: 'gravity-falls', stars: null })).status).toBe(200);
    await finish(base, 'gravity-falls');
    expect((await call(ALEX, 'PUT', `${base}/ratings`, { kind: 'show', id: 'gravity-falls', stars: 8 })).status).toBe(200);
    expect(count('select count(*) as n from ratings')).toBe(1);
  });

  it("keeps each person's stars for episodes they've watched, and drops them when the episode is unmarked", async () => {
    const base = await setup();
    const id = base.split('/').pop()!;
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    const ep = (season: number, episode: number, stars: number | null) => ({ showId: 'gilmore-girls', season, episode, stars });

    const unwatched = await call(SAM, 'PUT', `${base}/episode-ratings`, ep(1, 1, 8));
    expect(unwatched.status).toBe(409);
    expect(unwatched.body.error).toMatch(/Mark the episode watched/);

    await call(SAM, 'POST', `${base}/shows/gilmore-girls/watched`, { season: 1, episodes: [1, 2, 3], watched: true });
    expect((await call(SAM, 'PUT', `${base}/episode-ratings`, ep(1, 1, 8))).status).toBe(200);
    await call(ALEX, 'PUT', `${base}/episode-ratings`, ep(1, 1, 5));
    await call(SAM, 'PUT', `${base}/episode-ratings`, ep(1, 2, 3));
    const r = await call(SAM, 'PUT', `${base}/episode-ratings`, ep(1, 1, 9)); // changes Sam's, not Alex's
    expect(r.body.episodeRatings).toEqual([
      { showId: 'gilmore-girls', season: 1, episode: 1, userId: SAM.id, stars: 9 },
      { showId: 'gilmore-girls', season: 1, episode: 1, userId: ALEX.id, stars: 5 },
      { showId: 'gilmore-girls', season: 1, episode: 2, userId: SAM.id, stars: 3 },
    ]);
    await call(SAM, 'PUT', `${base}/episode-ratings`, ep(1, 2, null));
    expect((await couch(ALEX, id)).episodeRatings).toHaveLength(2);

    for (const bad of [ep(1, 3, 0), ep(1, 3, 11), ep(1, 3, 4.5), { showId: 'gilmore-girls', season: '1', episode: 3, stars: 4 }, { season: 1, episode: 3, stars: 4 }]) {
      expect((await call(SAM, 'PUT', `${base}/episode-ratings`, bad)).status).toBe(400);
    }
    expect((await call(ROBIN, 'PUT', `${base}/episode-ratings`, ep(1, 3, 4))).status).toBe(404);

    // Unmarking an episode takes everyone's ratings for it.
    await call(SAM, 'POST', `${base}/shows/gilmore-girls/watched`, { season: 1, episodes: [1], watched: false });
    expect(count('select count(*) as n from episode_ratings')).toBe(0);
  });

  it('drops episode ratings with the show, the person, or the couch', async () => {
    const base = await setup();
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gravity-falls', color: '#4C7BEA' });
    for (const show of ['gilmore-girls', 'gravity-falls']) {
      await call(SAM, 'POST', `${base}/shows/${show}/watched`, { season: 1, episodes: [1], watched: true });
      for (const who of [SAM, ALEX]) await call(who, 'PUT', `${base}/episode-ratings`, { showId: show, season: 1, episode: 1, stars: 6 });
    }
    expect(count('select count(*) as n from episode_ratings')).toBe(4);
    await call(SAM, 'DELETE', `${base}/shows/gravity-falls`);
    expect(count('select count(*) as n from episode_ratings')).toBe(2);
    await call(SAM, 'DELETE', `${base}/members/${ALEX.id}`);
    expect(count('select count(*) as n from episode_ratings')).toBe(1);
    await call(SAM, 'DELETE', base);
    expect(count('select count(*) as n from episode_ratings')).toBe(0);
  });

  it('gives the couch its history, newest first with who marked each, and keeps TVmaze episode lengths', async () => {
    const calls = tvmaze(JSON.stringify({ id: 525, name: 'Gilmore Girls', averageRuntime: 44, runtime: 60 }));
    const base = await setup();
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    await call(SAM, 'POST', `${base}/shows/gilmore-girls/watched`, { season: 1, episodes: [1, 2], watched: true });
    raw.prepare(`update watched set at = '2026-01-01T20:00:00.000Z'`).run();
    await call(ALEX, 'POST', `${base}/shows/gilmore-girls/watched`, { season: 1, episodes: [3], watched: true });

    const r = await call(ALEX, 'GET', `${base}/history`);
    expect(r.status).toBe(200);
    expect(r.body.history.episodes.map((e: { season: number; episode: number; by: string }) => [e.season, e.episode, e.by])).toEqual([
      [1, 3, ALEX.id],
      [1, 2, SAM.id],
      [1, 1, SAM.id],
    ]);
    expect(r.body.history.episodes[2]).toEqual({ showId: 'gilmore-girls', season: 1, episode: 1, by: SAM.id, at: '2026-01-01T20:00:00.000Z' });
    expect(r.body.history.runtimes).toEqual({ 'gilmore-girls': 44 });
    expect(calls).toEqual([GILMORE]);
    await call(SAM, 'GET', `${base}/history`);
    expect(calls).toHaveLength(1); // kept, not asked again
    expect((await call(ROBIN, 'GET', `${base}/history`)).status).toBe(404);
  });

  it("still answers when TVmaze is down, and doesn't ask again about a show it has no length for", async () => {
    const base = await setup();
    await call(SAM, 'POST', `${base}/shows`, { showId: 'gilmore-girls', color: '#EF5B6E' });
    tvmaze(new Error('down'));
    let r = await call(SAM, 'GET', `${base}/history`);
    expect(r.status).toBe(200);
    expect(r.body.history).toEqual({ episodes: [], runtimes: { 'gilmore-girls': null } });
    const calls = tvmaze(JSON.stringify({ id: 525, name: 'Gilmore Girls' }));
    r = await call(SAM, 'GET', `${base}/history`);
    expect(r.body.history.runtimes).toEqual({ 'gilmore-girls': null });
    await call(SAM, 'GET', `${base}/history`);
    expect(calls).toHaveLength(1);
  });
});

describe('finding couches through groups', () => {
  // Sam owns the couches. Alex and Jo share the family group with Sam; Robin is only in
  // friends; Lee has no groups (a new account).
  const OWNER = { ...SAM, groups: ['family'] };
  const FAM = { ...ALEX, groups: ['family', 'friends'] };
  const JO = { id: 'usr_jo', name: 'Jo Example', email: 'jo@example.com', groups: ['family'] };
  const FRIEND = { ...ROBIN, groups: ['friends'] };
  const LEE = { id: 'usr_lee', name: 'Lee Example', email: 'lee@example.com', groups: [] as string[] };

  /** Sam's couch, set to `visibility`, after Sam has opened Couch Log (which saves Sam's groups). */
  async function ownersCouch(visibility: 'private' | 'invite' | 'open', as = OWNER): Promise<string> {
    const id = (await homeCouch(as)).id;
    expect((await call(as, 'PATCH', `/api/couches/${id}`, { visibility })).body.couch.visibility).toBe(visibility);
    return id;
  }
  const found = async (as: Person) => (await call(as, 'GET', '/api/discover')).body.couches as FoundCouch[];
  /** Only this couch, from what someone finds (their own home couches show up for each other too). */
  const foundOne = async (as: Person, id: string) => (await found(as)).filter((c) => c.id === id);

  it('starts your own first couch private, and every couch you start after it as invite', async () => {
    const home = (await homeCouch(OWNER)).id;
    const made = (await call(OWNER, 'POST', '/api/couches', { name: 'Date night' })).body.couch.id;
    expect((await couch(OWNER, home)).visibility).toBe('private');
    expect((await couch(OWNER, made)).visibility).toBe('invite');
    expect((await found(FAM)).map((c) => [c.id, c.visibility])).toEqual([[made, 'invite']]);
  });

  it('keeps a private couch to the people on it', async () => {
    const id = await ownersCouch('private');
    expect((await couch(OWNER, id)).visibility).toBe('private');
    expect(await found(FAM)).toEqual([]);
    expect((await call(FAM, 'POST', `/api/couches/${id}/join`)).status).toBe(404);
    expect((await call(FAM, 'GET', `/api/couches/${id}`)).status).toBe(404);
    expect(count('select count(*) as n from couch_requests')).toBe(0);
  });

  it('shows invite and open couches only to people in a group with the owner', async () => {
    const id = await ownersCouch('open');
    expect(await found(FAM)).toEqual([{ id, name: "Sam's couch", visibility: 'open', ownerId: SAM.id, people: 1, requested: false }]);
    expect(await found(JO)).toHaveLength(1);
    // Not in a group with Sam: no couch, and joining is a 404 like a couch that doesn't exist.
    // Someone in no group is told so, for the page to explain the empty list.
    expect((await call(LEE, 'GET', '/api/discover')).body).toEqual({ couches: [], inGroups: false });
    expect((await call(FRIEND, 'GET', '/api/discover')).body).toEqual({ couches: [], inGroups: true });
    for (const outsider of [FRIEND, LEE]) {
      expect(await found(outsider)).toEqual([]);
      expect((await call(outsider, 'POST', `/api/couches/${id}/join`)).status).toBe(404);
    }
    // Sam doesn't find their own couch, and nobody finds a couch they're on.
    expect(await found(OWNER)).toEqual([]);
    expect(count('select count(*) as n from couch_members where couch_id = ?', id)).toBe(1);
  });

  it('uses the owner\'s groups from their last visit and the finder\'s groups now', async () => {
    const id = await ownersCouch('invite');
    expect(await found(FAM)).toHaveLength(1);
    // Alex out of the family group (and friends): Sam's couch is gone for them.
    expect(await found({ ...FAM, groups: [] })).toEqual([]);
    expect((await call({ ...FAM, groups: ['friends'] }, 'POST', `/api/couches/${id}/join`)).status).toBe(404);
    // Sam moves from family to friends: family no longer finds it, friends do.
    await call({ ...OWNER, groups: ['friends'] }, 'GET', '/api/me');
    expect(await found(JO)).toEqual([]);
    expect((await found(FRIEND)).map((c) => c.id)).toEqual([id]);
  });

  it('lets people in the group join an open couch in one tap', async () => {
    const id = await ownersCouch('open');
    const r = await call(FAM, 'POST', `/api/couches/${id}/join`);
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ joined: true, couch: { id, name: "Sam's couch", role: 'member', people: 2, requests: 0 } });
    const c = await couch(FAM, id);
    expect(c.members.map((m) => [m.name, m.role])).toEqual([
      ['Sam Example', 'owner'],
      ['Alex Example', 'member'],
    ]);
    // A member sees no requests or invites, and can't change who can find it.
    expect(c.requests).toEqual([]);
    expect((await call(FAM, 'PATCH', `/api/couches/${id}`, { visibility: 'private' })).status).toBe(403);
    expect(await found(FAM)).toEqual([]);
    // Joining again changes nothing.
    expect((await call(FAM, 'POST', `/api/couches/${id}/join`)).status).toBe(200);
    expect(count('select count(*) as n from couch_members where couch_id = ?', id)).toBe(2);
  });

  it('makes people ask to join an invite couch, and lets the owner say yes or no', async () => {
    const id = await ownersCouch('invite');
    await call(FAM, 'GET', '/api/me');
    await call(JO, 'GET', '/api/me');

    const asked = await call(FAM, 'POST', `/api/couches/${id}/join`);
    expect(asked.status).toBe(202);
    expect(asked.body).toEqual({ joined: false, requested: true });
    expect((await call(FAM, 'POST', `/api/couches/${id}/join`)).status).toBe(200); // asking twice is one request
    expect(await call(JO, 'POST', `/api/couches/${id}/join`)).toMatchObject({ status: 202 });
    expect(count('select count(*) as n from couch_requests where couch_id = ?', id)).toBe(2);

    // Asking doesn't let them in.
    expect((await call(FAM, 'GET', `/api/couches/${id}`)).status).toBe(404);
    expect(await foundOne(FAM, id)).toEqual([expect.objectContaining({ id, visibility: 'invite', requested: true })]);
    // The owner sees who's asking, on the couch and in their list of couches.
    expect((await couch(OWNER, id)).requests).toEqual([ALEX.id, JO.id]);
    expect((await homeCouch(OWNER)).requests).toBe(2);

    // Only the owner answers, and only the owner sees who's asking.
    await call(OWNER, 'POST', `/api/couches/${id}/members`, { userId: ROBIN.id });
    expect((await call(FRIEND, 'POST', `/api/couches/${id}/requests/${ALEX.id}`)).status).toBe(403);
    expect((await call(FRIEND, 'DELETE', `/api/couches/${id}/requests/${ALEX.id}`)).status).toBe(403);
    expect((await couch(FRIEND, id)).requests).toEqual([]);
    expect((await call(LEE, 'POST', `/api/couches/${id}/requests/${ALEX.id}`)).status).toBe(404);

    // Yes: Alex is on the couch.
    const yes = await call(OWNER, 'POST', `/api/couches/${id}/requests/${ALEX.id}`);
    expect(yes.status).toBe(200);
    expect(yes.body.couch.members.map((m: { userId: string }) => m.userId)).toContain(ALEX.id);
    expect(yes.body.couch.requests).toEqual([JO.id]);
    expect((await call(FAM, 'GET', `/api/couches/${id}`)).status).toBe(200);
    expect((await call(OWNER, 'POST', `/api/couches/${id}/requests/${ALEX.id}`)).status).toBe(404); // nothing left to answer

    // No: Jo isn't, and can ask again later.
    const no = await call(OWNER, 'DELETE', `/api/couches/${id}/requests/${JO.id}`);
    expect(no.body.couch.requests).toEqual([]);
    expect((await call(JO, 'GET', `/api/couches/${id}`)).status).toBe(404);
    expect(await foundOne(JO, id)).toEqual([expect.objectContaining({ id, requested: false })]);
  });

  it('lets people take back a request', async () => {
    const id = await ownersCouch('invite');
    await call(FAM, 'POST', `/api/couches/${id}/join`);
    expect((await call(FAM, 'DELETE', `/api/couches/${id}/join`)).status).toBe(204);
    expect((await couch(OWNER, id)).requests).toEqual([]);
  });

  it('clears a request when the owner adds the person another way', async () => {
    const id = await ownersCouch('invite');
    await call(FAM, 'POST', `/api/couches/${id}/join`);
    await call(OWNER, 'POST', `/api/couches/${id}/members`, { userId: ALEX.id });
    expect((await couch(OWNER, id)).requests).toEqual([]);

    await call(JO, 'POST', `/api/couches/${id}/join`);
    await call(OWNER, 'POST', `/api/couches/${id}/invites`, { email: JO.email });
    await call(JO, 'GET', '/api/me'); // joins by the email invite
    expect((await couch(OWNER, id)).requests).toEqual([]);
  });

  it('drops requests and hides the couch when it goes private', async () => {
    const id = await ownersCouch('invite');
    await call(FAM, 'POST', `/api/couches/${id}/join`);
    await call(OWNER, 'PATCH', `/api/couches/${id}`, { visibility: 'private' });
    expect((await couch(OWNER, id)).requests).toEqual([]);
    expect(await found(FAM)).toEqual([]);
    expect((await call(FAM, 'POST', `/api/couches/${id}/join`)).status).toBe(404);
  });

  it('refuses odd visibilities, and full couches', async () => {
    const id = await ownersCouch('private');
    for (const visibility of ['public', '', null, 3]) {
      expect((await call(OWNER, 'PATCH', `/api/couches/${id}`, { visibility })).status).toBe(400);
    }
    expect((await couch(OWNER, id)).visibility).toBe('private');

    await call(OWNER, 'PATCH', `/api/couches/${id}`, { visibility: 'open' });
    const add = raw.prepare(`insert into couch_members (couch_id, user_id, name, role, joined_at) values (?, ?, '', 'member', '2026-12-01')`);
    for (let i = 1; i < LIMITS.peoplePerCouch; i++) add.run(id, `usr_filler${i}`);
    const r = await call(FAM, 'POST', `/api/couches/${id}/join`);
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/full/);
  });

  it('deleting a couch deletes its requests', async () => {
    const id = await ownersCouch('invite');
    await call(FAM, 'POST', `/api/couches/${id}/join`);
    expect((await call(OWNER, 'DELETE', `/api/couches/${id}`)).status).toBe(204);
    expect(count('select count(*) as n from couch_requests')).toBe(0);
  });
});
