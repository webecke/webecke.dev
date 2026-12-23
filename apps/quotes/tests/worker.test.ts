// The Worker through its real entry (webeckeApp), against a real SQLite database
// with the migrations applied. Locally, WEBECKE_DEV_USER stands in for whoever the
// gate would have signed in.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Quote } from '../shared/quotes';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { testDb } from './d1';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

const SAM = { id: 'usr_sam', name: 'Sam Example', email: 'sam@example.com', groups: ['family'] };
const ALEX = { id: 'usr_alex', name: 'Alex Example', email: 'alex@example.com', groups: ['family'] };
type Person = typeof SAM | 'anonymous';

let db: D1Database;
let raw: ReturnType<typeof testDb>['raw'];
beforeEach(() => ({ db, raw } = testDb()));
afterEach(() => raw.close());

async function call(as: Person, method: string, path: string, body?: unknown, host = 'http://localhost:8787') {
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

describe('Quote Board', () => {
  it('turns away anyone the gate didn\'t sign in, without touching the database', async () => {
    for (const path of ['/', '/api/quotes']) {
      const res = await worker.fetch!(
        new Request(`https://quotes.webecke.dev${path}`) as Request<unknown, IncomingRequestCfProperties>,
        { DB: db, ASSETS: assets } as unknown as Env,
        ctx,
      );
      expect(res.status).not.toBe(200);
    }
    expect(count('select count(*) as n from quotes')).toBe(0);

    const signedOut = await call('anonymous', 'GET', '/api/quotes');
    expect(signedOut.status).toBe(401);
    expect(count('select count(*) as n from quotes')).toBe(0);
  });

  it('serves its icons and manifest to anyone, since phones fetch them without cookies', async () => {
    for (const path of ['/icons/icon-180.png', '/icons/manifest.webmanifest']) {
      const res = await worker.fetch!(
        new Request(`https://quotes.webecke.dev${path}`) as Request<unknown, IncomingRequestCfProperties>,
        { DB: db, ASSETS: assets } as unknown as Env,
        ctx,
      );
      expect(res.status, path).toBe(200);
    }
    for (const path of ['/iconsx/a.png', '/icons.png', '/']) {
      const res = await worker.fetch!(
        new Request(`https://quotes.webecke.dev${path}`) as Request<unknown, IncomingRequestCfProperties>,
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
    const formAction = headers.get('content-security-policy')!.split(';').map((d) => d.trim()).find((d) => d.startsWith('form-action'));
    expect(formAction?.split(/\s+/)).toEqual(['form-action', "'self'", 'https://account.webecke.dev']);
  });

  it('lists quotes newest first, with canDelete only for the person who pinned them', async () => {
    raw.prepare('insert into quotes (id, quote, said_by, color, created_by, created_at) values (?, ?, ?, ?, ?, ?)').run(
      'q-old',
      'Older line',
      'Sam Example',
      'yellow',
      SAM.id,
      '2026-01-01T00:00:00.000Z',
    );
    raw.prepare('insert into quotes (id, quote, said_by, color, created_by, created_at) values (?, ?, ?, ?, ?, ?)').run(
      'q-new',
      'Newer line',
      'Alex Example',
      'mint',
      ALEX.id,
      '2026-02-01T00:00:00.000Z',
    );

    const sam = await call(SAM, 'GET', '/api/quotes');
    expect(sam.status).toBe(200);
    expect(sam.headers.get('cache-control')).toBe('no-store');
    expect(sam.body.quotes.map((q: Quote) => q.id)).toEqual(['q-new', 'q-old']);
    expect(sam.body.quotes[0]).toEqual({
      id: 'q-new',
      quote: 'Newer line',
      saidBy: 'Alex Example',
      color: 'mint',
      createdAt: '2026-02-01T00:00:00.000Z',
      canDelete: false,
    });
    expect(sam.body.quotes[1].canDelete).toBe(true);

    const alex = await call(ALEX, 'GET', '/api/quotes');
    expect(alex.body.quotes[0].canDelete).toBe(true);
    expect(alex.body.quotes[1].canDelete).toBe(false);
  });

  it('pins a quote under the signed-in person and returns 201', async () => {
    const created = await call(SAM, 'POST', '/api/quotes', {
      quote: '  Stay curious.  ',
      saidBy: '  Sam Example  ',
      color: 'pink',
    });
    expect(created.status).toBe(201);
    expect(created.body.quote.quote).toBe('Stay curious.');
    expect(created.body.quote.saidBy).toBe('Sam Example');
    expect(created.body.quote.color).toBe('pink');
    expect(created.body.quote.canDelete).toBe(true);
    expect(created.body.quote.id).toMatch(/^[0-9a-f-]{36}$/);

    const row = raw.prepare('select created_by as createdBy, quote, said_by as saidBy, color from quotes where id = ?').get(created.body.quote.id) as {
      createdBy: string;
      quote: string;
      saidBy: string;
      color: string;
    };
    expect(row).toEqual({ createdBy: SAM.id, quote: 'Stay curious.', saidBy: 'Sam Example', color: 'pink' });

    const listed = await call(ALEX, 'GET', '/api/quotes');
    expect(listed.body.quotes).toHaveLength(1);
    expect(listed.body.quotes[0].canDelete).toBe(false);
  });

  it('defaults the color to yellow when none is sent', async () => {
    const created = await call(SAM, 'POST', '/api/quotes', { quote: 'Hello', saidBy: 'Sam Example' });
    expect(created.status).toBe(201);
    expect(created.body.quote.color).toBe('yellow');
  });

  it('refuses empty, too-long, or invalid quotes without writing a row', async () => {
    const bad = [
      { quote: '   ', saidBy: 'Sam Example', color: 'yellow' },
      { quote: 'x'.repeat(501), saidBy: 'Sam Example', color: 'yellow' },
      { quote: 'Hello', saidBy: '   ', color: 'yellow' },
      { quote: 'Hello', saidBy: 'x'.repeat(101), color: 'yellow' },
      { quote: 'Hello', saidBy: 'Sam Example', color: 'orange' },
      { quote: 'Hello', saidBy: 'Sam Example', color: 1 },
      { nope: 1 },
      'not json',
    ];
    for (const body of bad) {
      const { status } = await call(SAM, 'POST', '/api/quotes', body);
      expect(status, JSON.stringify(body)).toBe(400);
    }
    expect(count('select count(*) as n from quotes')).toBe(0);
  });

  it('lets a person remove a quote they pinned', async () => {
    const created = await call(SAM, 'POST', '/api/quotes', { quote: 'Mine', saidBy: 'Sam Example', color: 'blue' });
    const id = created.body.quote.id as string;
    const removed = await call(SAM, 'DELETE', `/api/quotes/${id}`);
    expect(removed.status).toBe(204);
    expect(count('select count(*) as n from quotes')).toBe(0);
  });

  it('refuses to remove someone else\'s quote, and 404s a missing one', async () => {
    const created = await call(SAM, 'POST', '/api/quotes', { quote: 'Mine', saidBy: 'Sam Example', color: 'peach' });
    const id = created.body.quote.id as string;

    const stolen = await call(ALEX, 'DELETE', `/api/quotes/${id}`);
    expect(stolen.status).toBe(403);
    expect(count('select count(*) as n from quotes')).toBe(1);

    const missing = await call(SAM, 'DELETE', '/api/quotes/0b6f2a9e-4c1d-4e8b-9a77-2f4f1c3d5e6a');
    expect(missing.status).toBe(404);
  });

  it('answers 404 for unknown API paths', async () => {
    const { status } = await call(SAM, 'GET', '/api/nope');
    expect(status).toBe(404);
  });
});
