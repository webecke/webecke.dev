// The Worker through its real entry (webeckeApp), against a real SQLite database
// with the migrations applied. Locally, WEBECKE_DEV_USER stands in for whoever the
// gate would have signed in.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Person, Quote } from '../shared/quotes';
import { layOut } from '../src/pictureLayout';
import { shareMessage } from '../src/share';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { applyMigration, testDb } from './d1';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

const SAM = { id: 'usr_sam', name: 'Sam Example', email: 'sam@example.com', groups: ['family'] };
const ALEX = { id: 'usr_alex', name: 'Alex Example', email: 'alex@example.com', groups: ['family'] };
const ADMIN = { id: 'usr_admin', name: 'Admin Example', email: 'admin@example.com', groups: ['family'], role: 'admin' };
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

  const ids = (r: { body: any }) => (r.body.quotes as Quote[]).map((q) => q.id);
  const person = (r: { body: any }, name: string) => (r.body.people as Person[]).find((p) => p.name === name)!;
  const part = (text: unknown, speaker?: unknown) => ({ text, speaker });
  const said = (text: string, person: string) => ({ text, person, saidBy: null });
  const pin = (as: Caller, over: object = {}) => call(as, 'POST', '/api/quotes', { parts: [part('Hello', { name: 'Grandma Jo' })], ...over });

  it('pins a back-and-forth: parts in order, one speaker each, with a date and a color', async () => {
    const r = await pin(SAM, { parts: [part('  Who ate the pie?  ', { userId: ALEX.id }), part('Not me.', { name: ' Grandma   Jo ' }), part('Hm.', { userId: ALEX.id })], color: 'pink', saidOn: '1998-07-04' });
    expect(r.status).toBe(201);
    const [alex, jo] = [(r.body.people as Person[]).find((p) => p.userId === ALEX.id)!, person(r, 'Grandma Jo')];
    expect(r.body.quotes).toEqual([
      { id: r.body.id, parts: [said('Who ate the pie?', alex.id), said('Not me.', jo.id), said('Hm.', alex.id)], color: 'pink', saidOn: '1998-07-04', createdAt: expect.any(String), mine: true, shared: false },
    ]);
    // Account names are looked up when shown, never stored.
    expect(alex).toEqual({ id: alex.id, userId: ALEX.id, name: null, quotes: 1, canManage: false });
    expect(jo).toEqual({ id: jo.id, userId: null, name: 'Grandma Jo', quotes: 1, canManage: true });

    const other = await call(ALEX, 'GET', '/api/quotes');
    expect(other.headers.get('cache-control')).toBe('no-store');
    expect(other.body.quotes[0].mine).toBe(false);
    expect(person(other, 'Grandma Jo').canManage).toBe(false);
  });

  it('defaults to yellow and no date', async () => {
    const r = await pin(SAM);
    expect(r.body.quotes[0]).toMatchObject({ color: 'yellow', saidOn: null });
  });

  it('shares one list: the same name, account or id is the same person', async () => {
    const jo = person(await pin(SAM), 'Grandma Jo');
    const r = await pin(ALEX, { parts: [part('a', { name: 'grandma jo' }), part('b', { id: jo.id }), part('c', { userId: SAM.id }), part('d', { userId: SAM.id })] });
    expect(r.status).toBe(201);
    expect(r.body.people).toHaveLength(2);
    expect(person(r, 'Grandma Jo').quotes).toBe(2);
    const samId = (r.body.people as Person[]).find((p) => p.userId === SAM.id)!.id;
    expect((r.body.quotes as Quote[]).find((q) => q.id === r.body.id)!.parts.map((p) => p.person)).toEqual([jo.id, jo.id, samId, samId]);
  });

  it('refuses bad quotes without writing anything', async () => {
    const jo = { name: 'Jo' };
    const parts = [part('Hello', jo)];
    const nextWeek = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
    const bad = [
      {},
      { quote: 'Hello', saidBy: 'Jo' },
      { parts: [] },
      { parts: 'Hello' },
      { parts: [null] },
      { parts: [part('   ', jo)] },
      { parts: [part('x'.repeat(501), jo)] },
      { parts: [part('Hello')] },
      { parts: [part('Hello', { name: '  ' })] },
      { parts: [part('Hello', { name: 'x'.repeat(101) })] },
      { parts: [part('Hello', { userId: 5 })] },
      { parts: [part('Hello', [jo, { name: 'Bo' }])] }, // one speaker a part
      { parts: [part('Hello', jo), part('', jo)] },
      { parts: [part('Hello', jo), part('Hi')] },
      { parts: Array.from({ length: 11 }, () => part('Hello', jo)) },
      { parts, color: 'orange' },
      { parts, saidOn: '2026-02-30' },
      { parts, saidOn: 'yesterday' },
      { parts, saidOn: '0026-01-01' },
      { parts, saidOn: nextWeek },
      'not json',
    ];
    for (const body of bad) expect((await call(SAM, 'POST', '/api/quotes', body)).status, JSON.stringify(body)).toBe(400);
    // Someone who isn't on the list undoes the whole save, new names included.
    expect((await pin(SAM, { parts: [part('a', { name: 'New' }), part('b', { id: 'nobody' })] })).status).toBe(409);
    expect(count('select (select count(*) from quotes) + (select count(*) from people) as n')).toBe(0);
  });

  it('lets only whoever pinned a quote edit it', async () => {
    const { id } = (await pin(SAM)).body;
    const edit = { parts: [part('Better', { name: 'Uncle Bo' })], color: 'mint', saidOn: '2020-02-29' };
    expect((await call(ALEX, 'PUT', `/api/quotes/${id}`, edit)).status).toBe(403);
    expect((await call(ADMIN, 'PUT', `/api/quotes/${id}`, edit)).status).toBe(403);
    expect((await call(SAM, 'PUT', '/api/quotes/nope', edit)).status).toBe(404);
    expect((await call(SAM, 'PUT', `/api/quotes/${id}`, { ...edit, parts: [] })).status).toBe(400);
    // A failed save keeps the old speakers.
    expect((await call(SAM, 'PUT', `/api/quotes/${id}`, { ...edit, parts: [part('x', { id: 'nobody' })] })).status).toBe(409);
    const before = await call(SAM, 'GET', '/api/quotes');
    expect(before.body.quotes[0]).toMatchObject({ parts: [said('Hello', person(before, 'Grandma Jo').id)] });

    const r = await call(SAM, 'PUT', `/api/quotes/${id}`, edit);
    expect(r.status).toBe(200);
    expect(r.body.quotes[0]).toMatchObject({ color: 'mint', saidOn: '2020-02-29', parts: [said('Better', person(r, 'Uncle Bo').id)] });
    expect(person(r, 'Grandma Jo').quotes).toBe(0);
  });

  it('lets only whoever pinned a quote remove it, and keeps its people on the list', async () => {
    const { id } = (await pin(SAM)).body;
    expect((await call(ALEX, 'DELETE', `/api/quotes/${id}`)).status).toBe(403);
    expect((await call(SAM, 'DELETE', '/api/quotes/nope')).status).toBe(404);
    const r = await call(SAM, 'DELETE', `/api/quotes/${id}`);
    expect(r.status).toBe(200);
    expect(ids(r)).toEqual([]);
    expect(person(r, 'Grandma Jo').quotes).toBe(0);
  });

  it('lets only whoever added a name, or an admin, rename, link or remove it', async () => {
    const jo = person(await pin(SAM), 'Grandma Jo');
    for (const [method, path, body] of [['PATCH', '', { name: 'X' }], ['POST', '/link', { userId: ALEX.id }], ['DELETE', '', undefined]] as const) {
      expect((await call(ALEX, method, `/api/people/${jo.id}${path}`, body)).status, method).toBe(403);
      expect((await call(SAM, method, `/api/people/nope${path}`, body)).status, method).toBe(404);
    }
    expect((await call(SAM, 'PATCH', `/api/people/${jo.id}`, { name: ' ' })).status).toBe(400);
    expect(person(await call(SAM, 'PATCH', `/api/people/${jo.id}`, { name: 'Grandma Joan' }), 'Grandma Joan').id).toBe(jo.id);
    expect(person(await call(ADMIN, 'PATCH', `/api/people/${jo.id}`, { name: 'grandma joan' }), 'grandma joan').id).toBe(jo.id);

    await pin(SAM, { parts: [part('Hi', { name: 'Uncle Bo' })] });
    expect((await call(SAM, 'PATCH', `/api/people/${jo.id}`, { name: 'uncle bo' })).status).toBe(409);
  });

  it('removes a name only once it has no quotes', async () => {
    const pinned = await pin(SAM);
    const jo = person(pinned, 'Grandma Jo');
    expect((await call(SAM, 'DELETE', `/api/people/${jo.id}`)).status).toBe(409);
    await call(SAM, 'DELETE', `/api/quotes/${pinned.body.id}`);
    const r = await call(SAM, 'DELETE', `/api/people/${jo.id}`);
    expect(r.status).toBe(200);
    expect(r.body.people).toEqual([]);
  });

  it('links a name to an account, moving quotes over even when both are on one', async () => {
    const both = (await pin(SAM, { parts: [part('a', { name: 'Grandma Jo' }), part('b', { userId: ALEX.id })] })).body.id;
    const only = await pin(SAM);
    const jo = person(only, 'Grandma Jo');
    expect((await call(SAM, 'POST', `/api/people/${jo.id}/link`, {})).status).toBe(400);
    const r = await call(SAM, 'POST', `/api/people/${jo.id}/link`, { userId: ALEX.id });
    expect(r.status).toBe(200);
    expect(r.body.people).toEqual([{ id: expect.any(String), userId: ALEX.id, name: null, quotes: 2, canManage: false }]);
    const alexId = r.body.people[0].id;
    expect(new Map((r.body.quotes as Quote[]).map((q) => [q.id, q.parts]))).toEqual(new Map([[both, [said('a', alexId), said('b', alexId)]], [only.body.id, [said('Hello', alexId)]]]));
    // Accounts can't be renamed here, even by an admin.
    expect((await call(ADMIN, 'PATCH', `/api/people/${alexId}`, { name: 'X' })).status).toBe(403);
  });

  it('links a name to an account that wasn\'t on the list yet', async () => {
    const jo = person(await pin(SAM), 'Grandma Jo');
    const r = await call(SAM, 'POST', `/api/people/${jo.id}/link`, { userId: ALEX.id });
    expect(r.body.people).toHaveLength(1);
    expect(r.body.quotes[0].parts).toEqual([said('Hello', r.body.people[0].id)]);
  });

  it('keeps quotes from before the shared list, one person per name', async () => {
    raw.close();
    ({ db, raw } = testDb('0001_create_quotes.sql'));
    const old = raw.prepare("insert into quotes (id, quote, said_by, color, created_by, created_at) values (?, 'Hi', ?, 'mint', ?, ?)");
    old.run('q2', 'grandma jo', ALEX.id, '2026-02-01T00:00:00.000Z');
    old.run('q1', 'Grandma Jo', SAM.id, '2026-01-01T00:00:00.000Z');
    old.run('q3', 'Uncle Bo', ALEX.id, '2026-03-01T00:00:00.000Z');
    applyMigration(raw, '0002_people_and_dates.sql');
    applyMigration(raw, '0003_share_links.sql');
    applyMigration(raw, '0004_share_pictures.sql');
    // Pinned by the old code just after the migration ran.
    old.run('q4', 'Late Name', SAM.id, '2026-04-01T00:00:00.000Z');

    const r = await call(SAM, 'GET', '/api/quotes');
    expect(ids(r)).toEqual(['q4', 'q3', 'q2', 'q1']);
    const jo = person(r, 'Grandma Jo');
    expect(jo).toMatchObject({ quotes: 2, canManage: true });
    expect(person(r, 'Uncle Bo')).toMatchObject({ quotes: 1, canManage: false });
    expect(r.body.quotes[3]).toMatchObject({ parts: [said('Hi', jo.id)], saidOn: null, createdAt: '2026-01-01T00:00:00.000Z' });
    expect(r.body.quotes[0]).toMatchObject({ parts: [{ text: 'Hi', person: null, saidBy: 'Late Name' }] });
  });

  describe('sharing', () => {
    /** Someone with no sign-in at all, as the gate passes them on for a public path. */
    async function visit(path: string, method = 'GET') {
      const res = await worker.fetch!(
        new Request(`https://quotes.webecke.dev${path}`, { method }) as Request<unknown, IncomingRequestCfProperties>,
        { DB: db, ASSETS: assets } as unknown as Env,
        ctx,
      );
      return { status: res.status, headers: res.headers, html: await res.text() };
    }
    const share = (as: Caller, id: string) => call(as, 'POST', `/api/quotes/${id}/share`);

    it('gives a quote one link that anyone can open, showing only that quote', async () => {
      await pin(SAM, { parts: [part('Private words', { name: 'Uncle Bo' })] });
      const { id } = (await pin(SAM, { parts: [part('Who ate the pie?', { userId: ALEX.id }), part('Not me.', { name: 'Grandma Jo' })], color: 'pink', saidOn: '1998-07-04' })).body;
      const r = await share(ALEX, id); // not only whoever pinned it
      expect(r.status).toBe(200);
      expect(r.body.code).toMatch(/^[A-Za-z0-9]{10}$/);
      expect((r.body.quotes as Quote[]).map((q) => q.shared).sort()).toEqual([false, true]);
      expect((await share(SAM, id)).body.code).toBe(r.body.code);

      const { status, headers, html } = await visit(`/q/${r.body.code}`);
      expect(status).toBe(200);
      for (const shown of ['Who ate the pie?', 'Not me.', '— Grandma Jo', 'Jul 4, 1998', 'class="pink"', 'property="og:title" content="“Who ate the pie?”"']) expect(html).toContain(shown);
      for (const hidden of ['Private words', 'Uncle Bo', 'usr_', id, 'Alex', 'Sam']) expect(html).not.toContain(hidden);
      expect(headers.get('cache-control')).toBe('no-store');
      expect(headers.get('x-robots-tag')).toContain('noindex');
      expect(headers.get('content-security-policy')).toContain("default-src 'none'");
    });

    it('escapes what people typed', async () => {
      const { id } = (await pin(SAM, { parts: [part('<script>alert("1")</script>', { name: '"><img src=x>' })] })).body;
      const { html } = await visit(`/q/${(await share(SAM, id)).body.code}`);
      expect(html).not.toContain('<script');
      expect(html).not.toContain('<img');
      expect(html).toContain('&#60;script&#62;');
    });

    it('lets only whoever pinned it turn the link off, for good', async () => {
      const { id } = (await pin(SAM)).body;
      const { code } = (await share(ALEX, id)).body;
      for (const other of [ALEX, ADMIN]) expect((await call(other, 'DELETE', `/api/quotes/${id}/share`)).status).toBe(403);
      expect((await visit(`/q/${code}`)).status).toBe(200);
      const off = await call(SAM, 'DELETE', `/api/quotes/${id}/share`);
      expect(off.status).toBe(200);
      expect(off.body.quotes[0].shared).toBe(false);
      expect((await visit(`/q/${code}`)).status).toBe(404);
      expect((await share(SAM, id)).body.code).not.toBe(code);
      expect((await visit(`/q/${code}`)).status).toBe(404);
    });

    it('drops the link with the quote', async () => {
      const { id } = (await pin(SAM)).body;
      const { code } = (await share(SAM, id)).body;
      await call(SAM, 'DELETE', `/api/quotes/${id}`);
      const gone = await visit(`/q/${code}`);
      expect(gone.status).toBe(404);
      expect(gone.html).not.toContain('Hello');
      expect((await share(SAM, id)).status).toBe(404);
      expect((await call(SAM, 'DELETE', `/api/quotes/${id}/share`)).status).toBe(404);
    });

    it('opens nothing else to people who aren\'t signed in', async () => {
      const { id } = (await pin(SAM)).body;
      for (const path of ['/q', '/q/', '/q/abc', `/q/${id}`, '/q/aaaaaaaaaa', '/q/aaaaaaaaaa/x']) {
        const r = await visit(path);
        expect(r.status, path).toBe(404);
        expect(r.html, path).not.toContain('Hello');
      }
      expect((await visit('/q/aaaaaaaaaa', 'POST')).status).toBe(405);
      for (const method of ['POST', 'DELETE']) expect((await visit(`/api/quotes/${id}/share`, method)).status).toBe(401);
      for (const path of ['/quotes', '/', '/api/quotes']) expect((await visit(path)).status, path).toBe(401);
      expect(count('select count(*) as n from share_links')).toBe(0);
    });

    it('shares a quote from before parts', async () => {
      raw.prepare("insert into quotes (id, quote, said_by, color, created_by, created_at) values ('old', 'Hi', 'Late Name', 'mint', ?, '2026-04-01T00:00:00.000Z')").run(SAM.id);
      const { html } = await visit(`/q/${(await share(SAM, 'old')).body.code}`);
      expect(html).toContain('<blockquote>Hi</blockquote><figcaption>— Late Name</figcaption>');
    });

    describe('preview picture', () => {
      /** The start of a PNG: signature, then the header with its size. */
      const png = (width = 1200, height = 630, length = 100) => {
        const bytes = new Uint8Array(length);
        bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
        new DataView(bytes.buffer).setUint32(16, width);
        new DataView(bytes.buffer).setUint32(20, height);
        return bytes;
      };
      async function upload(id: string, body: Uint8Array<ArrayBuffer>, as: Caller = SAM) {
        const env = { DB: db, ASSETS: assets, WEBECKE_DEV_USER: as === 'anonymous' ? as : JSON.stringify(as) } as unknown as Env;
        const request = new Request(`http://localhost:8787/api/quotes/${id}/share/picture`, { method: 'PUT', body, headers: { 'content-type': 'image/png' } });
        return (await worker.fetch!(request as Request<unknown, IncomingRequestCfProperties>, env, ctx)).status;
      }

      it('shows with the link while it matches the quote, and the icon after an edit', async () => {
        const { id } = (await pin(SAM)).body;
        const before = (await share(SAM, id)).body;
        expect(before.pictured).toBe(false);
        expect((await visit(`/q/${before.code}`)).html).toContain('/icons/icon-512.png');
        expect((await visit(`/q/${before.code}.png`)).status).toBe(404);

        expect(await upload(id, png())).toBe(204);
        expect((await share(ALEX, id)).body.pictured).toBe(true);
        const { html } = await visit(`/q/${before.code}`);
        expect(html).toContain(`property="og:image" content="https://quotes.webecke.dev/q/${before.code}.png"`);
        expect(html).toContain('property="og:title" content="Said by Grandma Jo"');
        const picture = await visit(`/q/${before.code}.png`);
        expect(picture.status).toBe(200);
        expect(picture.headers.get('content-type')).toBe('image/png');
        expect(picture.headers.get('x-content-type-options')).toBe('nosniff');

        await call(SAM, 'PUT', `/api/quotes/${id}`, { parts: [part('Better', { name: 'Grandma Jo' })] });
        expect((await visit(`/q/${before.code}.png`)).status).toBe(404);
        expect((await visit(`/q/${before.code}`)).html).toContain('/icons/icon-512.png');
        expect((await share(SAM, id)).body.pictured).toBe(false);
        expect(await upload(id, png())).toBe(204);
        expect((await visit(`/q/${before.code}.png`)).status).toBe(200);
      });

      it('goes when the link does', async () => {
        const { id } = (await pin(SAM)).body;
        const { code } = (await share(SAM, id)).body;
        await upload(id, png());
        await call(SAM, 'DELETE', `/api/quotes/${id}/share`);
        expect((await visit(`/q/${code}.png`)).status).toBe(404);
        expect(count('select count(*) as n from share_pictures')).toBe(0);
      });

      it('takes only a PNG of the right size, from someone signed in, for a quote with a link', async () => {
        const { id } = (await pin(SAM)).body;
        expect(await upload(id, png())).toBe(404);
        await share(SAM, id);
        const html = new Uint8Array(new TextEncoder().encode('<script>alert(1)</script>'.repeat(5)));
        for (const bad of [html, new Uint8Array(0), png(1200, 631), png(20000, 630), png(1200, 630, 1_000_001)]) expect(await upload(id, bad)).toBe(400);
        expect(await upload(id, png(), 'anonymous')).toBe(401);
        expect(count('select count(*) as n from share_pictures')).toBe(0);
      });

      it('fits the words: big when short, smaller when long, cut with … when they can\'t fit', () => {
        const measure = (text: string, size: number) => text.length * size * 0.55;
        const short = layOut([{ text: 'Hi', name: 'Jo' }], 1000, 450, measure);
        expect(short.lines.map((l) => l.text)).toEqual(['Hi', '— Jo']);
        const long = layOut([{ text: 'some words '.repeat(12), name: null }], 1000, 450, measure);
        expect(long.lines[0]!.size).toBeLessThan(short.lines[0]!.size);
        const huge = layOut([{ text: 'x'.repeat(300), name: null }, { text: 'some words '.repeat(45), name: 'Jo' }], 1000, 450, measure);
        expect(huge.lines.at(-1)!.text).toMatch(/…$/);
        for (const { lines, height } of [short, long, huge]) {
          expect(height).toBeLessThanOrEqual(450);
          for (const l of lines) expect(measure(l.text, l.size)).toBeLessThanOrEqual(1000);
        }
      });
    });

    it('writes the text to send: each part, who said it, then the link', () => {
      const parts = [{ text: 'Who ate the pie?', name: 'Alex' }, { text: 'Not me.', name: 'Someone' }];
      expect(shareMessage(parts, 'x7Kp2mQa9R', 'https://quotes.webecke.dev')).toBe('“Who ate the pie?” — Alex\n“Not me.”\nhttps://quotes.webecke.dev/q/x7Kp2mQa9R');
    });
  });

  it('answers 404 for unknown API paths', async () => {
    const { status } = await call(SAM, 'GET', '/api/nope');
    expect(status).toBe(404);
  });
});
