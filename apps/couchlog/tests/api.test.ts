// The API through the Worker's real entry (webeckeApp), against a real SQLite database
// with the migrations applied. Locally, WEBECKE_DEV_USER stands in for whoever the gate
// would have signed in.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebShow } from '../shared/tvmaze';
import type { Couch, CouchSummary, ShowSummary } from '../shared/types';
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
type Person = typeof SAM | typeof ADMIN | 'anonymous';

async function call(as: Person, method: string, path: string, body?: unknown, host = 'http://localhost:8787') {
  const env = { DB: db, ASSETS: assets, WEBECKE_DEV_USER: as === 'anonymous' ? 'anonymous' : JSON.stringify(as) } as unknown as Env;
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
    expect(a.body.couches).toEqual([{ id: expect.stringMatching(/^home-/), name: "Sam's couch", role: 'owner', people: 1 }]);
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
    expect(alex.body.couches).toEqual([{ id: home.id, name: "Sam's couch", role: 'member', people: 2 }]);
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
