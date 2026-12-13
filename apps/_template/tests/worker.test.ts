// The Worker through its real entry (webeckeApp), as the gate would reach it.
import { describe, expect, it } from 'vitest';
import worker from '../worker/index';
import type { Env } from '../worker/env';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

/** A stand-in for D1 that records each statement and its values. */
function fakeDb(rows: unknown[] = []) {
  const calls: { sql: string; args: unknown[] }[] = [];
  const db = {
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => {
        calls.push({ sql, args });
        return { all: async () => ({ results: rows }), run: async () => ({ meta: { changes: 1 } }) };
      },
    }),
  } as unknown as D1Database;
  return { db, calls };
}

const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;
const devUser = (email: string) => JSON.stringify({ id: `dev:${email}`, name: 'Sam Example', email, groups: ['family'] });

async function call(request: Request, { user = 'sam@example.com', rows = [] as unknown[] } = {}) {
  const { db, calls } = fakeDb(rows);
  const env = { DB: db, ASSETS: assets, WEBECKE_DEV_USER: devUser(user) } as unknown as Env;
  const res = await worker.fetch!(request as Request<unknown, IncomingRequestCfProperties>, env, ctx);
  return { res, calls };
}

/** Locally, WEBECKE_DEV_USER stands in for whoever the gate would have signed in. */
const local = (path: string, init?: RequestInit) => new Request(`http://localhost:8787${path}`, init);
const post = (body: unknown) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

describe('the template app', () => {
  it('turns away anyone the gate didn\'t sign in, without touching the database', async () => {
    for (const path of ['/', '/api/notes']) {
      const { res, calls } = await call(new Request(`https://template.webecke.dev${path}`));
      expect(res.status).not.toBe(200);
      expect(calls).toHaveLength(0);
    }
  });

  it('serves its icons and manifest to anyone, since phones fetch them without cookies', async () => {
    for (const path of ['/icons/icon-180.png', '/icons/manifest.webmanifest']) {
      const { res, calls } = await call(new Request(`https://template.webecke.dev${path}`));
      expect(res.status, path).toBe(200);
      expect(calls).toHaveLength(0);
    }
    // Only what's under /icons/: not a look-alike path, and not the page.
    for (const path of ['/iconsx/a.png', '/icons.png', '/']) {
      expect((await call(new Request(`https://template.webecke.dev${path}`))).res.status, path).not.toBe(200);
    }
  });

  it('serves the page with its security headers', async () => {
    const { res } = await call(local('/'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('lets Sign out reach account.webecke.dev', async () => {
    // Sign out POSTs a form to the gate, which redirects to account.webecke.dev/logout.
    // Browsers apply form-action to that redirect too: without Account here, the
    // browser blocks it and Sign out does nothing.
    const { res } = await call(local('/'));
    const formAction = res.headers.get('content-security-policy')!.split(';').map((d) => d.trim()).find((d) => d.startsWith('form-action'));
    expect(formAction?.split(/\s+/)).toEqual(['form-action', "'self'", 'https://account.webecke.dev']);
  });

  it('lists only the signed-in person\'s notes', async () => {
    const { res, calls } = await call(local('/api/notes'), { rows: [{ id: 'n1', body: 'hi', createdAt: '2026-01-01' }] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ notes: [{ id: 'n1', body: 'hi', createdAt: '2026-01-01' }] });
    expect(calls[0]!.sql).toMatch(/where user_id = \?/);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('saves a note under the person\'s id, and each person has their own', async () => {
    const sam = await call(local('/api/notes', post({ body: '  Call Grandma  ' })));
    expect(sam.res.status).toBe(201);
    const [id, userId, body] = sam.calls[0]!.args;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(body).toBe('Call Grandma');
    const list = await call(local('/api/notes'));
    expect(list.calls[0]!.args).toEqual([userId]);
    const alex = await call(local('/api/notes'), { user: 'alex@example.com' });
    expect(alex.calls[0]!.args).not.toEqual([userId]);
  });

  it('refuses an empty or too-long note', async () => {
    for (const body of [{ body: '   ' }, { body: 'x'.repeat(501) }, { nope: 1 }, 'not json']) {
      const { res, calls } = await call(local('/api/notes', post(body)));
      expect(res.status).toBe(400);
      expect(calls).toHaveLength(0);
    }
  });

  it('deletes only the person\'s own note', async () => {
    const id = '0b6f2a9e-4c1d-4e8b-9a77-2f4f1c3d5e6a';
    const { res, calls } = await call(local(`/api/notes/${id}`, { method: 'DELETE' }));
    expect(res.status).toBe(204);
    expect(calls[0]!.sql).toMatch(/where id = \? and user_id = \?/);
    expect(calls[0]!.args[0]).toBe(id);
    expect(calls[0]!.args).toHaveLength(2);
  });

  it('answers 404 for unknown API paths', async () => {
    const { res } = await call(local('/api/nope'));
    expect(res.status).toBe(404);
  });
});
