// The Worker through its real entry (webeckeApp), against a real SQLite database
// with the migrations applied. Locally, WEBECKE_DEV_USER stands in for whoever the
// gate would have signed in.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ProjectState } from '../shared/stitchcast';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { testDb } from './d1';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

const SAM = { id: 'usr_sam', name: 'Sam Example', email: 'sam@example.com', groups: ['family'] };
const ALEX = { id: 'usr_alex', name: 'Alex Example', email: 'alex@example.com', groups: ['family'] };
type Caller = typeof SAM | 'anonymous';

let db: D1Database;
let raw: ReturnType<typeof testDb>['raw'];
beforeEach(() => ({ db, raw } = testDb()));
afterEach(() => raw.close());

async function call(as: Caller, method: string, path: string, body?: unknown, host = 'http://localhost:8787') {
  const env = {
    DB: db,
    ASSETS: assets,
    WEBECKE_DEV_USER: as === 'anonymous' ? 'anonymous' : JSON.stringify(as),
  } as unknown as Env;
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await worker.fetch!(new Request(host + path, init) as Request<unknown, IncomingRequestCfProperties>, env, ctx);
  const text = await res.text();
  return {
    status: res.status,
    body: (text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null) as any,
    headers: res.headers,
  };
}

const count = (sql: string, ...args: (string | number)[]) => (raw.prepare(sql).get(...args) as { n: number }).n;

async function createBlanket(as: Caller = SAM, name = 'Porch blanket') {
  const res = await call(as, 'POST', '/api/projects', { name, year: 2026, stitchesPerRow: 150, rowsPerDay: 1 });
  expect(res.status).toBe(201);
  return res.body as ProjectState;
}

describe('StitchCast', () => {
  it("turns away anyone the gate didn't sign in, without touching the database", async () => {
    for (const path of ['/', '/api/projects']) {
      const res = await worker.fetch!(
        new Request(`https://stitchcast.webecke.dev${path}`) as Request<unknown, IncomingRequestCfProperties>,
        { DB: db, ASSETS: assets } as unknown as Env,
        ctx,
      );
      expect(res.status).not.toBe(200);
    }
    expect(count('select count(*) as n from projects')).toBe(0);

    const signedOut = await call('anonymous', 'GET', '/api/projects');
    expect(signedOut.status).toBe(401);
    expect(count('select count(*) as n from projects')).toBe(0);
  });

  it('serves its icons and manifest to anyone, since phones fetch them without cookies', async () => {
    for (const path of ['/icons/icon-180.png', '/icons/manifest.webmanifest']) {
      const res = await worker.fetch!(
        new Request(`https://stitchcast.webecke.dev${path}`) as Request<unknown, IncomingRequestCfProperties>,
        { DB: db, ASSETS: assets } as unknown as Env,
        ctx,
      );
      expect(res.status, path).toBe(200);
    }
    for (const path of ['/iconsx/a.png', '/icons.png', '/']) {
      const res = await worker.fetch!(
        new Request(`https://stitchcast.webecke.dev${path}`) as Request<unknown, IncomingRequestCfProperties>,
        { DB: db, ASSETS: assets } as unknown as Env,
        ctx,
      );
      expect(res.status, path).not.toBe(200);
    }
  });

  it('serves the page with its security headers', async () => {
    const { status, headers } = await call(SAM, 'GET', '/');
    expect(status).toBe(200);
    expect(headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('lets Sign out reach account.webecke.dev', async () => {
    const { headers } = await call(SAM, 'GET', '/');
    const formAction = headers
      .get('content-security-policy')!
      .split(';')
      .map((d) => d.trim())
      .find((d) => d.startsWith('form-action'));
    expect(formAction?.split(/\s+/)).toEqual(['form-action', "'self'", 'https://account.webecke.dev']);
  });

  it('creates a shared blanket and seeds a 10-band yarn key', async () => {
    const state = await createBlanket();
    expect(state.project.name).toBe('Porch blanket');
    expect(state.project.createdBy).toBe(SAM.id);
    expect(state.project.stitchesPerRow).toBe(150);
    expect(state.ranges).toHaveLength(10);
    expect(state.ranges[0]).toMatchObject({ yarnName: 'Deep Navy', minTemp: null, maxTemp: 29, dayCount: 0 });
    expect(state.ranges[9]).toMatchObject({ yarnName: 'Crimson', minTemp: 110, maxTemp: null });
    expect(JSON.stringify(state)).not.toMatch(/@example\.com/);
    expect(count('select count(*) as n from yarn_ranges')).toBe(10);
  });

  it('lets another family member see and log on the same blanket', async () => {
    const created = await createBlanket(SAM);
    const list = await call(ALEX, 'GET', '/api/projects');
    expect(list.status).toBe(200);
    expect(list.body.projects).toHaveLength(1);
    expect(list.body.projects[0].id).toBe(created.project.id);

    const logged = await call(ALEX, 'POST', `/api/projects/${created.project.id}/entries`, {
      entryDate: '2026-06-01',
      highTemp: 72,
      crocheted: false,
    });
    expect(logged.status).toBe(201);
    expect(logged.body.entries).toHaveLength(1);
    expect(logged.body.entries[0]).toMatchObject({ highTemp: 72, rowsCount: 1, crocheted: false, updatedBy: ALEX.id });
    expect(logged.body.ranges.find((r: { yarnName: string }) => r.yarnName === 'Peach').dayCount).toBe(1);
    expect(logged.body.stats).toMatchObject({ daysLogged: 1, daysQueued: 1, rowsQueued: 1, stitchesCrocheted: 0 });
  });

  it('keeps one entry per day and lets anyone mark it crocheted later', async () => {
    const created = await createBlanket();
    const id = created.project.id;
    const first = await call(SAM, 'POST', `/api/projects/${id}/entries`, { entryDate: '2026-07-04', highTemp: 88, rowsCount: 2, crocheted: 0 });
    expect(first.status).toBe(201);
    const dup = await call(ALEX, 'POST', `/api/projects/${id}/entries`, { entryDate: '2026-07-04', highTemp: 90 });
    expect(dup.status).toBe(409);

    const entryId = first.body.entries[0].id as string;
    const toggled = await call(ALEX, 'PATCH', `/api/projects/${id}/entries/${entryId}`, { crocheted: true });
    expect(toggled.status).toBe(200);
    expect(toggled.body.entries[0].crocheted).toBe(true);
    expect(toggled.body.stats).toMatchObject({ daysCrocheted: 1, rowsCrocheted: 2, stitchesCrocheted: 300 });
  });

  it('adds, edits, and removes yarn bands', async () => {
    const created = await createBlanket();
    const id = created.project.id;
    const added = await call(SAM, 'POST', `/api/projects/${id}/ranges`, {
      minTemp: 65,
      maxTemp: 68,
      yarnName: 'Terracotta Heather',
      colorHex: '#c46',
    });
    expect(added.status).toBe(201);
    expect(added.body.ranges).toHaveLength(11);
    const custom = added.body.ranges.find((r: { yarnName: string }) => r.yarnName === 'Terracotta Heather');
    expect(custom.colorHex).toBe('#CC4466');

    const edited = await call(ALEX, 'PUT', `/api/projects/${id}/ranges/${custom.id}`, {
      minTemp: 65,
      maxTemp: 68,
      yarnName: 'Clay',
      colorHex: '#B85C38',
    });
    expect(edited.body.ranges.find((r: { id: string }) => r.id === custom.id).yarnName).toBe('Clay');

    const removed = await call(SAM, 'DELETE', `/api/projects/${id}/ranges/${custom.id}`);
    expect(removed.body.ranges).toHaveLength(10);
  });

  it('refuses bad project, yarn, and day input', async () => {
    expect((await call(SAM, 'POST', '/api/projects', { name: '  ', year: 2026 })).status).toBe(400);
    const created = await createBlanket();
    const id = created.project.id;
    expect((await call(SAM, 'POST', `/api/projects/${id}/ranges`, { yarnName: 'X', colorHex: 'red', minTemp: 1, maxTemp: 2 })).status).toBe(400);
    expect((await call(SAM, 'POST', `/api/projects/${id}/ranges`, { yarnName: 'X', colorHex: '#112233', minTemp: 10, maxTemp: 2 })).status).toBe(400);
    expect((await call(SAM, 'POST', `/api/projects/${id}/entries`, { entryDate: '2026-13-40', highTemp: 70 })).status).toBe(400);
    expect((await call(SAM, 'POST', `/api/projects/${id}/entries`, { entryDate: '2026-07-01', highTemp: 70.5 })).status).toBe(400);
  });

  it('updates project details and stores only user ids', async () => {
    const created = await createBlanket();
    const saved = await call(ALEX, 'PUT', `/api/projects/${created.project.id}`, {
      name: 'Kitchen throw',
      year: 2027,
      stitchesPerRow: 120,
      rowsPerDay: 2,
      yarnWeight: 'Worsted #4',
      hookSize: '5.0 mm (H)',
      notes: 'Evenings on the couch',
    });
    expect(saved.status).toBe(200);
    expect(saved.body.project).toMatchObject({
      name: 'Kitchen throw',
      year: 2027,
      stitchesPerRow: 120,
      rowsPerDay: 2,
      yarnWeight: 'Worsted #4',
      hookSize: '5.0 mm (H)',
      createdBy: SAM.id,
    });
    const row = raw.prepare('select created_by as createdBy from projects').get() as { createdBy: string };
    expect(row.createdBy).toBe(SAM.id);
  });

  it('answers 404 for unknown API paths', async () => {
    const { status } = await call(SAM, 'GET', '/api/nope');
    expect(status).toBe(404);
  });

  it('marks earlier waiting days crocheted when a later day is marked crocheted', async () => {
    const created = await createBlanket();
    const id = created.project.id;
    for (const [entryDate, crocheted] of [
      ['2026-01-01', false],
      ['2026-01-02', false],
      ['2026-01-03', false],
    ] as const) {
      const logged = await call(SAM, 'POST', `/api/projects/${id}/entries`, { entryDate, highTemp: 40, crocheted });
      expect(logged.status).toBe(201);
    }
    const later = (await call(SAM, 'GET', `/api/projects/${id}`)).body.entries.find((e: { entryDate: string }) => e.entryDate === '2026-01-03');
    const patched = await call(ALEX, 'PATCH', `/api/projects/${id}/entries/${later.id}`, { crocheted: true });
    expect(patched.status).toBe(200);
    expect(patched.body.entries.map((e: { entryDate: string; crocheted: boolean }) => [e.entryDate, e.crocheted])).toEqual([
      ['2026-01-01', true],
      ['2026-01-02', true],
      ['2026-01-03', true],
    ]);

    const again = await createBlanket(SAM, 'Second blanket');
    const sid = again.project.id;
    await call(SAM, 'POST', `/api/projects/${sid}/entries`, { entryDate: '2026-02-01', highTemp: 41, crocheted: false });
    await call(SAM, 'POST', `/api/projects/${sid}/entries`, { entryDate: '2026-02-02', highTemp: 42, crocheted: false });
    const second = (await call(SAM, 'GET', `/api/projects/${sid}`)).body.entries.find((e: { entryDate: string }) => e.entryDate === '2026-02-02');
    const put = await call(SAM, 'PUT', `/api/projects/${sid}/entries/${second.id}`, {
      entryDate: '2026-02-02',
      highTemp: 42,
      rowsCount: 1,
      crocheted: true,
    });
    expect(put.status).toBe(200);
    expect(put.body.entries.map((e: { crocheted: boolean }) => e.crocheted)).toEqual([true, true]);
  });

  it('marks later crocheted days as needing crochet when an earlier day is marked not crocheted', async () => {
    const created = await createBlanket();
    const id = created.project.id;
    for (const entryDate of ['2026-01-01', '2026-01-02', '2026-01-03']) {
      const logged = await call(SAM, 'POST', `/api/projects/${id}/entries`, { entryDate, highTemp: 50, crocheted: true });
      expect(logged.status).toBe(201);
    }
    const earlier = (await call(SAM, 'GET', `/api/projects/${id}`)).body.entries.find((e: { entryDate: string }) => e.entryDate === '2026-01-01');
    const patched = await call(ALEX, 'PATCH', `/api/projects/${id}/entries/${earlier.id}`, { crocheted: false });
    expect(patched.status).toBe(200);
    expect(patched.body.entries.map((e: { entryDate: string; crocheted: boolean }) => [e.entryDate, e.crocheted])).toEqual([
      ['2026-01-01', false],
      ['2026-01-02', false],
      ['2026-01-03', false],
    ]);

    const other = await createBlanket(SAM, 'Put blanket');
    const oid = other.project.id;
    for (const entryDate of ['2026-03-01', '2026-03-02', '2026-03-03']) {
      await call(SAM, 'POST', `/api/projects/${oid}/entries`, { entryDate, highTemp: 55, crocheted: true });
    }
    const middle = (await call(SAM, 'GET', `/api/projects/${oid}`)).body.entries.find((e: { entryDate: string }) => e.entryDate === '2026-03-02');
    const put = await call(SAM, 'PUT', `/api/projects/${oid}/entries/${middle.id}`, {
      entryDate: '2026-03-02',
      highTemp: 55,
      rowsCount: 1,
      crocheted: false,
    });
    expect(put.status).toBe(200);
    expect(put.body.entries.map((e: { entryDate: string; crocheted: boolean }) => [e.entryDate, e.crocheted])).toEqual([
      ['2026-03-01', true],
      ['2026-03-02', false],
      ['2026-03-03', false],
    ]);
  });

  it('keeps crocheted days in order when a new day is logged', async () => {
    const created = await createBlanket();
    const id = created.project.id;
    await call(SAM, 'POST', `/api/projects/${id}/entries`, { entryDate: '2026-01-01', highTemp: 36, crocheted: false });
    await call(SAM, 'POST', `/api/projects/${id}/entries`, { entryDate: '2026-01-02', highTemp: 38, crocheted: false });
    const laterDone = await call(SAM, 'POST', `/api/projects/${id}/entries`, { entryDate: '2026-01-03', highTemp: 44, crocheted: true });
    expect(laterDone.status).toBe(201);
    expect(laterDone.body.entries.map((e: { entryDate: string; crocheted: boolean }) => [e.entryDate, e.crocheted])).toEqual([
      ['2026-01-01', true],
      ['2026-01-02', true],
      ['2026-01-03', true],
    ]);

    const earlierWaiting = await call(SAM, 'POST', `/api/projects/${id}/entries`, { entryDate: '2025-12-31', highTemp: 33, crocheted: false });
    expect(earlierWaiting.status).toBe(201);
    expect(earlierWaiting.body.entries.map((e: { entryDate: string; crocheted: boolean }) => [e.entryDate, e.crocheted])).toEqual([
      ['2025-12-31', false],
      ['2026-01-01', false],
      ['2026-01-02', false],
      ['2026-01-03', false],
    ]);
  });
});
