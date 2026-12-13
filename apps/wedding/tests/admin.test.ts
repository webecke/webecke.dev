// /admin through the real Worker entry (webeckeApp), as the gate would reach it.
import { describe, expect, it } from 'vitest';
import worker from '../worker/index';
import { ADMIN_GROUP, isWeddingAdmin } from '../server/admin';
import type { Env } from '../server/env';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

function fakeDb() {
  const writes: unknown[][] = [];
  const db = {
    prepare: (sql: string) => ({
      all: async () => ({ results: [] }),
      bind: (...args: unknown[]) => ({ run: async () => { writes.push([sql, ...args]); return { meta: { changes: 1 } }; } }),
    }),
  } as unknown as D1Database;
  return { db, writes };
}

/** On wedding.webecke.dev nobody is signed in unless the gate sends a token. */
const live = (path: string, init?: RequestInit) => new Request(`https://wedding.webecke.dev${path}`, init);
/** Locally, WEBECKE_DEV_USER stands in for whoever the gate would have signed in. */
const local = (path: string, init?: RequestInit) => new Request(`http://localhost:8788${path}`, init);
const devUser = (groups: string[], role = 'member') => JSON.stringify({ name: 'Dev', email: 'dev@example.com', groups, role });

async function call(request: Request, env: Partial<Env> = {}) {
  const { db, writes } = fakeDb();
  const res = await worker.fetch!(request as Request<unknown, IncomingRequestCfProperties>, { DB: db, ...env } as Env, ctx);
  return { res, writes };
}

const saveTick = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'id-1', processed: true }) };

describe('wedding admin', () => {
  it('sends someone who isn\'t signed in to sign-in, and back to the same page', async () => {
    const { res } = await call(live('/admin?all=1'));
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/_webecke/login?return=%2Fadmin%3Fall%3D1');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it("won't save a tick or export for someone who isn't signed in", async () => {
    const tick = await call(live('/admin/processed', saveTick));
    expect(tick.res.status).toBe(401);
    expect(tick.writes).toHaveLength(0);
    expect((await call(live('/admin/export'))).res.status).toBe(302);
  });

  it('turns away signed-in people outside wedding-admins', async () => {
    const env = { WEBECKE_DEV_USER: devUser(['family']) };
    const { res } = await call(local('/admin'), env);
    expect(res.status).toBe(403);
    expect(await res.text()).toContain(ADMIN_GROUP);
    const tick = await call(local('/admin/processed', saveTick), env);
    expect(tick.res.status).toBe(403);
    expect(tick.writes).toHaveLength(0);
  });

  it('lets wedding-admins in: the list, the CSV and saving ticks', async () => {
    const env = { WEBECKE_DEV_USER: devUser(['family', ADMIN_GROUP]) };
    const page = await call(local('/admin'), env);
    expect(page.res.status).toBe(200);
    expect(page.res.headers.get('content-type')).toContain('text/html');
    expect((await call(local('/admin/export'), env)).res.headers.get('content-type')).toContain('text/csv');
    const tick = await call(local('/admin/processed', saveTick), env);
    expect(tick.res.status).toBe(200);
    expect(tick.writes).toHaveLength(1);
  });

  it('has a Sign out button that signs out through the platform', async () => {
    const env = { WEBECKE_DEV_USER: devUser(['family', ADMIN_GROUP]) };
    const html = await (await call(local('/admin'), env)).res.text();
    expect(html).toContain('<form method="post" action="/_webecke/logout?return=%2F">');
    // Locally the SDK stands in for the gate's sign-out: back to the home page, signed out.
    const out = await call(local('/_webecke/logout?return=%2F', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } }), env);
    expect(out.res.status).toBe(303);
    expect(out.res.headers.get('location')).toBe('/');
  });

  it('lets webecke.dev admins in too', async () => {
    expect((await call(local('/admin'), { WEBECKE_DEV_USER: devUser([], 'admin') })).res.status).toBe(200);
    expect(isWeddingAdmin(null)).toBe(false);
  });

  it('the form needs the human check from guests (the SDK stands in for the gate locally)', async () => {
    const guest = { WEBECKE_DEV_USER: 'anonymous' };
    const form = (headers: Record<string, string> = {}) =>
      local('/api/invite', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers },
        body: JSON.stringify({ householdName: 'The Jensens', street1: '1 Main St', city: 'Lindon', state: 'UT', postalCode: '84042' }),
      });
    const refused = await call(form(), guest);
    expect(refused.res.status).toBe(403);
    expect(refused.writes).toHaveLength(0);
    const saved = await call(form({ 'x-webecke-human': 'XXXX.DUMMY.TOKEN.XXXX' }), guest);
    expect(saved.res.status).toBe(201);
    expect(saved.writes).toHaveLength(1);
  });
});
