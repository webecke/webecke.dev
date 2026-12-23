// The Worker through its real entry (webeckeApp), on a real SQLite database with the
// migrations applied (tests/d1.ts), as the gate would reach it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_ATTACHMENTS, MAX_MESSAGE, MAX_PERSON_SCREENSHOTS, MAX_PROGRESS, MAX_PROGRESS_TEXT, MAX_SCREENSHOT_BYTES, type RequestDetail, type RequestSummary } from '../shared/build';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { applyMigration, testDb } from './d1';

const BOT_TOKEN = 'test-bot-token-0123456789abcdef';
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

interface Person {
  email: string;
  role?: 'admin' | 'member';
}
const SAM: Person = { email: 'sam@example.com' };
const ALEX: Person = { email: 'alex@example.com' };
const ADMIN: Person = { email: 'admin@example.com', role: 'admin' };
const devUser = (p: Person) => JSON.stringify({ id: `dev:${p.email}`, name: 'Sam Example', email: p.email, groups: ['builders'], role: p.role ?? 'member' });

let db: D1Database;
let waits: Promise<unknown>[];
let webhook: ReturnType<typeof vi.fn>;
let extraEnv: Partial<Env>;

beforeEach(() => {
  db = testDb().db;
  waits = [];
  extraEnv = { BOT_TOKEN, BOT_WEBHOOK_URL: 'https://hooks.example.com/routine/abc', BOT_WEBHOOK_TOKEN: 'hook-secret' };
  webhook = vi.fn(async () => new Response('ok'));
  vi.stubGlobal('fetch', webhook);
});
afterEach(() => vi.unstubAllGlobals());

const ctx = () => ({ waitUntil: (p: Promise<unknown>) => waits.push(p), passThroughOnException() {}, props: {} }) as unknown as ExecutionContext;

async function send(request: Request, person?: Person) {
  const env = { DB: db, ASSETS: assets, ...extraEnv, ...(person ? { WEBECKE_DEV_USER: devUser(person) } : {}) } as unknown as Env;
  const res = await worker.fetch!(request as Request<unknown, IncomingRequestCfProperties>, env, ctx());
  await Promise.all(waits);
  return res;
}

/** Locally, WEBECKE_DEV_USER stands in for whoever the gate would have signed in. */
const local = (path: string, init?: RequestInit) => new Request(`http://localhost:8787${path}`, init);
const post = (body: unknown) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const asJson = async <T>(res: Response) => (await res.json()) as T;

async function newRequest(person: Person = SAM, body: Record<string, unknown> = {}) {
  const res = await send(local('/api/requests', post({ title: 'A timer for Mafia', target: 'games', body: 'Add a 2 minute timer to the day vote.', ...body })), person);
  expect(res.status).toBe(201);
  return (await asJson<{ id: string }>(res)).id;
}

const detail = async (id: string, person: Person = SAM) => asJson<RequestDetail>(await send(local(`/api/requests/${id}`), person));

/** The bot's door, from outside (no gate cookie, no dev user: a production host). */
let rpcId = 0;
async function mcp(method: string, params?: unknown, headers: Record<string, string> = { authorization: `Bearer ${BOT_TOKEN}` }) {
  return send(new Request('https://build.webecke.dev/mcp', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }) }));
}
async function tool(name: string, args: Record<string, unknown>) {
  const res = await mcp('tools/call', { name, arguments: args });
  expect(res.status).toBe(200);
  const body = await asJson<{ result: { isError?: boolean; content: { text: string }[]; structuredContent?: Record<string, unknown> } }>(res);
  return body.result;
}

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3]);
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

describe('who gets in', () => {
  it("turns away anyone the gate didn't sign in, without touching the database", async () => {
    for (const path of ['/', '/api/requests']) {
      expect((await send(new Request(`https://build.webecke.dev${path}`))).status, path).not.toBe(200);
    }
  });

  it('serves its icons to anyone, since phones fetch them without cookies', async () => {
    expect((await send(new Request('https://build.webecke.dev/icons/icon-180.png'))).status).toBe(200);
  });

  it('serves the page with its security headers', async () => {
    const res = await send(local('/'), SAM);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.headers.get('content-security-policy')).toContain('form-action \'self\' https://account.webecke.dev');
  });
});

describe('builders', () => {
  it('starts a request with its first message, and wakes the bot with only the id', async () => {
    const id = await newRequest();
    const d = await detail(id);
    expect(d.request).toMatchObject({ title: 'A timer for Mafia', target: 'games', status: 'queued', botTurn: true, userId: 'dev:sam@example.com' });
    expect(d.messages).toMatchObject([{ author: 'person', body: 'Add a 2 minute timer to the day vote.' }]);
    expect(d.mine).toBe(true);

    expect(webhook).toHaveBeenCalledTimes(1);
    const [url, init] = webhook.mock.calls[0]! as [URL, RequestInit];
    expect(String(url)).toBe('https://hooks.example.com/routine/abc');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer hook-secret');
    const sent = JSON.parse(init.body as string);
    expect(sent).toMatchObject({ event: 'created', request_id: id, url: `http://localhost:8787/r/${id}` });
    // What the builder wrote never travels in the webhook.
    expect(init.body).not.toContain('timer to the day vote');
  });

  it('takes a new app as the target', async () => {
    const id = await newRequest(SAM, { target: 'new' });
    expect((await detail(id)).request.target).toBe('new');
  });

  it('refuses a request without a name, a description or a valid app', async () => {
    for (const body of [{ title: '' }, { title: 'x'.repeat(121) }, { target: 'Games!' }, { target: '../gate' }, { body: '' }, { body: 'x'.repeat(MAX_MESSAGE + 1) }]) {
      const res = await send(local('/api/requests', post({ title: 'T', target: 'games', body: 'B', ...body })), SAM);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect((await send(local('/api/requests', { method: 'POST', body: 'not json' }), SAM)).status).toBe(400);
    expect(webhook).not.toHaveBeenCalled();
  });

  it('has no cap on how many requests a builder makes', async () => {
    for (let i = 0; i < 10; i++) await newRequest();
    const { requests } = await asJson<{ requests: RequestSummary[] }>(await send(local('/api/requests'), SAM));
    expect(requests).toHaveLength(10);
  });

  it('lists only your own requests', async () => {
    const mine = await newRequest(SAM);
    await newRequest(ALEX);
    const { requests } = await asJson<{ requests: RequestSummary[] }>(await send(local('/api/requests'), SAM));
    expect(requests.map((r) => r.id)).toEqual([mine]);
  });

  it("shows everyone's requests to admins only", async () => {
    await newRequest(SAM);
    await newRequest(ALEX);
    expect((await send(local('/api/requests?scope=all'), SAM)).status).toBe(403);
    const { requests } = await asJson<{ requests: RequestSummary[] }>(await send(local('/api/requests?scope=all'), ADMIN));
    expect(requests).toHaveLength(2);
  });

  it("hides someone else's request (not found, not forbidden), but lets admins look", async () => {
    const id = await newRequest(SAM);
    expect((await send(local(`/api/requests/${id}`), ALEX)).status).toBe(404);
    const seen = await detail(id, ADMIN);
    expect(seen.request.id).toBe(id);
    expect(seen.mine).toBe(false);
  });

  it('lets only the asker ship, even an admin', async () => {
    const id = await newRequest(SAM);
    for (const path of ['messages', 'ship']) {
      expect((await send(local(`/api/requests/${id}/${path}`, post({ body: 'hi' })), ALEX)).status, path).toBe(404);
    }
    await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
    await tool('set_status', { id, status: 'review' });
    expect((await send(local(`/api/requests/${id}/ship`, post({})), ADMIN)).status).toBe(403);
    expect((await detail(id)).request).toMatchObject({ status: 'review', approvedAt: null });
  });

  describe('admins writing on someone else’s request', () => {
    it('records who wrote each message, for the page and (without names) for the bot', async () => {
      const id = await newRequest(SAM);
      await tool('post_message', { id, text: 'How long should it be?', status: 'question' });
      webhook.mockClear();
      const res = await send(local(`/api/requests/${id}/messages`, post({ body: 'Make it 90 seconds, please.' })), ADMIN);
      expect(res.status).toBe(201);
      await send(local(`/api/requests/${id}/messages`, post({ body: 'Sounds good to me.' })), SAM);

      const d = await detail(id);
      expect(d.messages.map((m) => [m.author, m.userId])).toEqual([
        ['person', `dev:${SAM.email}`],
        ['bot', null],
        ['person', `dev:${ADMIN.email}`],
        ['person', `dev:${SAM.email}`],
      ]);
      // Hands the turn to the bot and wakes it, like a reply.
      expect(d.request.botTurn).toBe(true);
      expect(JSON.parse(webhook.mock.calls[0]![1].body as string)).toMatchObject({ event: 'message', request_id: id });

      const got = (await tool('get_request', { id })).structuredContent as { messages: { from: string; text: string }[] };
      expect(got.messages.map((m) => m.from)).toEqual(['builder', 'you', 'admin', 'builder']);
      // The admin by first name (dev users are all "Sam Example"); the builder never.
      expect(got.messages[2]).toMatchObject({ from: 'admin', name: 'Sam' });
      expect(got.messages.filter((m) => 'name' in m)).toHaveLength(1);
      expect(JSON.stringify(got)).not.toContain('example.com');
      expect(JSON.stringify(got)).not.toContain('Example');
    });

    it("an admin's own request is theirs: their messages are the builder's", async () => {
      const id = await newRequest(ADMIN);
      await send(local(`/api/requests/${id}/messages`, post({ body: 'One more thing.' })), ADMIN);
      const got = (await tool('get_request', { id })).structuredContent as { messages: { from: string }[] };
      expect(got.messages.map((m) => m.from)).toEqual(['builder', 'builder']);
    });

    it("never takes back the asker's Ship it", async () => {
      const id = await newRequest(SAM);
      await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
      await tool('set_status', { id, status: 'review' });
      await send(local(`/api/requests/${id}/ship`, post({})), SAM);
      const approvedAt = (await detail(id)).request.approvedAt;
      expect(approvedAt).not.toBeNull();

      expect((await send(local(`/api/requests/${id}/messages`, post({ body: 'Nice one.' })), ADMIN)).status).toBe(201);
      expect((await detail(id)).request).toMatchObject({ status: 'shipping', approvedAt, botTurn: true });
      expect((await tool('get_request', { id })).structuredContent).toMatchObject({ status: 'shipping', approved: true });

      // The bot can still stop the ship because of it, and the approval goes with it.
      await tool('post_message', { id, text: 'An admin asked me to change the color first.', status: 'review' });
      expect((await detail(id)).request).toMatchObject({ status: 'review', approvedAt: null });
    });

    it('in review, leaves the status where it is', async () => {
      const id = await newRequest(SAM);
      await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
      await tool('post_message', { id, text: 'Have a look.', status: 'review' });
      await send(local(`/api/requests/${id}/messages`, post({ body: 'Could the button be bigger?' })), ADMIN);
      expect((await detail(id)).request).toMatchObject({ status: 'review', botTurn: true });
    });

    it('can’t write on a finished request, or past the cap, or an empty message', async () => {
      const id = await newRequest(SAM);
      expect((await send(local(`/api/requests/${id}/messages`, post({ body: '  ' })), ADMIN)).status).toBe(400);
      expect((await send(local(`/api/requests/${id}/messages`, post({ body: 'x'.repeat(MAX_MESSAGE + 1) })), ADMIN)).status).toBe(400);
      await send(local(`/api/requests/${id}/close`, post({})), SAM);
      expect((await send(local(`/api/requests/${id}/messages`, post({ body: 'Hello?' })), ADMIN)).status).toBe(409);
    });
  });

  it('a reply hands the turn to the bot and wakes it', async () => {
    const id = await newRequest();
    await tool('post_message', { id, text: 'How long should it be?', status: 'question' });
    expect((await detail(id)).request.botTurn).toBe(false);
    webhook.mockClear();
    const res = await send(local(`/api/requests/${id}/messages`, post({ body: 'Two minutes.' })), SAM);
    expect(res.status).toBe(201);
    expect((await detail(id)).request.botTurn).toBe(true);
    expect(JSON.parse(webhook.mock.calls[0]![1].body as string)).toMatchObject({ event: 'message', request_id: id });
  });

  it('ships only what is in review with a pull request, and records the approval', async () => {
    const id = await newRequest();
    expect((await send(local(`/api/requests/${id}/ship`, post({})), SAM)).status).toBe(409);
    await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
    await tool('set_status', { id, status: 'review' });
    const res = await send(local(`/api/requests/${id}/ship`, post({})), SAM);
    expect(res.status).toBe(200);
    const after = await asJson<RequestDetail>(res);
    expect(after.request.status).toBe('shipping');
    expect(after.request.approvedAt).not.toBeNull();
    expect(after.request.botTurn).toBe(true);
  });

  describe('closing without shipping', () => {
    async function inReview(person: Person = SAM) {
      const id = await newRequest(person);
      await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
      await tool('set_status', { id, status: 'review' });
      webhook.mockClear();
      return id;
    }

    it('hands the bot its pull request to close, records who closed it, and then takes no more', async () => {
      const id = await inReview();
      const res = await send(local(`/api/requests/${id}/close`, post({})), SAM);
      expect(res.status).toBe(200);
      expect((await asJson<RequestDetail>(res)).request).toMatchObject({ status: 'cancelled', botTurn: true, closedBy: `dev:${SAM.email}` });
      expect(JSON.parse(webhook.mock.calls[0]![1].body as string)).toMatchObject({ event: 'cancel', request_id: id });
      expect((await tool('get_request', { id })).structuredContent).toMatchObject({ status: 'cancelled', closed_by: 'builder', pr_number: 140 });
      expect((await send(local(`/api/requests/${id}/messages`, post({ body: 'wait' })), SAM)).status).toBe(409);
      expect((await send(local(`/api/requests/${id}/ship`, post({})), SAM)).status).toBe(409);
      expect((await send(local(`/api/requests/${id}/close`, post({})), SAM)).status).toBe(409);
    });

    it('leaves the bot out when it has nothing to clean up', async () => {
      const id = await newRequest();
      webhook.mockClear();
      const res = await send(local(`/api/requests/${id}/close`, post({})), SAM);
      expect((await asJson<RequestDetail>(res)).request).toMatchObject({ status: 'cancelled', botTurn: false });
      expect(webhook).not.toHaveBeenCalled();
      const pending = (await tool('list_pending', {})).structuredContent as { requests: { id: string }[] };
      expect(pending.requests.map((r) => r.id)).not.toContain(id);
    });

    it('still tells the bot when it was mid-work with nothing linked yet', async () => {
      const id = await newRequest();
      await tool('post_progress', { id, text: 'Reading the Games app' });
      webhook.mockClear();
      const res = await send(local(`/api/requests/${id}/close`, post({})), SAM);
      expect((await asJson<RequestDetail>(res)).request).toMatchObject({ status: 'cancelled', botTurn: true });
      expect(webhook).toHaveBeenCalledTimes(1);
    });

    it('lets an admin close anyone’s, and says so to the bot, but nobody else', async () => {
      const id = await inReview(SAM);
      expect((await send(local(`/api/requests/${id}/close`, post({})), ALEX)).status).toBe(404);
      const res = await send(local(`/api/requests/${id}/close`, post({})), ADMIN);
      expect(res.status).toBe(200);
      expect((await asJson<RequestDetail>(res)).mine).toBe(false);
      expect((await detail(id)).request).toMatchObject({ status: 'cancelled', closedBy: `dev:${ADMIN.email}` });
      expect((await tool('get_request', { id })).structuredContent).toMatchObject({ closed_by: 'admin' });
    });

    it('won’t close what is already finished', async () => {
      const live = await inReview();
      await send(local(`/api/requests/${live}/ship`, post({})), SAM);
      await tool('set_status', { id: live, status: 'live' });
      const declined = await newRequest();
      await tool('post_message', { id: declined, text: 'That app isn’t open to builders.', status: 'declined' });
      for (const id of [live, declined]) {
        expect((await send(local(`/api/requests/${id}/close`, post({})), SAM)).status).toBe(409);
        expect((await send(local(`/api/requests/${id}/close`, post({})), ADMIN)).status).toBe(409);
      }
      expect((await detail(live)).request).toMatchObject({ status: 'live', closedBy: null });
    });

    it('still answers to its old name, cancel', async () => {
      const id = await inReview();
      const res = await send(local(`/api/requests/${id}/cancel`, post({})), SAM);
      expect((await asJson<RequestDetail>(res)).request).toMatchObject({ status: 'cancelled', closedBy: `dev:${SAM.email}` });
    });

    it('keeps names and emails out of the list', async () => {
      const id = await inReview();
      await send(local(`/api/requests/${id}/close`, post({})), SAM);
      const { requests } = await asJson<{ requests: RequestSummary[] }>(await send(local('/api/requests'), SAM));
      expect(requests[0]).not.toHaveProperty('closedBy');
    });
  });

  it('still saves the request when the webhook is down or not set up', async () => {
    webhook.mockRejectedValueOnce(new Error('down'));
    const a = await newRequest();
    extraEnv = { BOT_TOKEN };
    const b = await newRequest();
    for (const id of [a, b]) expect((await detail(id)).request.botTurn).toBe(true);
    expect(webhook).toHaveBeenCalledTimes(1);
  });

  it('only calls an https webhook', async () => {
    extraEnv = { BOT_TOKEN, BOT_WEBHOOK_URL: 'http://hooks.example.com/x' };
    await newRequest();
    expect(webhook).not.toHaveBeenCalled();
  });
});

describe("the bot's door (/mcp)", () => {
  it('is shut when no token is set up', async () => {
    extraEnv = {};
    expect((await mcp('tools/list')).status).toBe(503);
  });

  it('needs the exact token', async () => {
    for (const auth of [undefined, 'Bearer', `Bearer ${BOT_TOKEN}x`, `Bearer ${BOT_TOKEN.slice(0, -1)}`, BOT_TOKEN, `Basic ${BOT_TOKEN}`]) {
      const res = await mcp('tools/list', undefined, auth ? { authorization: auth } : {});
      expect(res.status, String(auth)).toBe(401);
    }
  });

  it('refuses browsers, even with the token', async () => {
    const res = await mcp('tools/list', undefined, { authorization: `Bearer ${BOT_TOKEN}`, origin: 'https://evil.example.com' });
    expect(res.status).toBe(403);
  });

  it("doesn't let a signed-in builder in without the token", async () => {
    const res = await send(local('/mcp', post({ jsonrpc: '2.0', id: 1, method: 'tools/list' })), SAM);
    expect(res.status).toBe(401);
  });

  it('takes POSTs only, one message at a time', async () => {
    const get = await send(new Request('https://build.webecke.dev/mcp', { headers: { authorization: `Bearer ${BOT_TOKEN}` } }));
    expect(get.status).toBe(405);
    const batch = await send(new Request('https://build.webecke.dev/mcp', { method: 'POST', headers: { authorization: `Bearer ${BOT_TOKEN}` }, body: '[]' }));
    expect(batch.status).toBe(400);
    expect((await send(new Request('https://build.webecke.dev/mcp/x', { method: 'POST', headers: { authorization: `Bearer ${BOT_TOKEN}` } }))).status).toBe(404);
  });

  it('introduces itself and lists its tools', async () => {
    const init = await asJson<{ result: { protocolVersion: string; instructions: string } }>(await mcp('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'grok', version: '1' } }));
    expect(init.result.protocolVersion).toBe('2025-03-26');
    expect(init.result.instructions).toContain('docs/builders.md');
    const notified = await send(new Request('https://build.webecke.dev/mcp', { method: 'POST', headers: { authorization: `Bearer ${BOT_TOKEN}` }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) }));
    expect(notified.status).toBe(202);
    const list = await asJson<{ result: { tools: { name: string }[] } }>(await mcp('tools/list'));
    expect(list.result.tools.map((t) => t.name).sort()).toEqual(['get_request', 'get_screenshot', 'link_pr', 'list_pending', 'post_message', 'post_progress', 'post_screenshot', 'set_status']);
    expect((await asJson<{ error: { code: number } }>(await mcp('nope'))).error.code).toBe(-32601);
  });

  it('lists what waits on it, and the conversation, without names or emails', async () => {
    const id = await newRequest();
    const pending = await tool('list_pending', {});
    expect(pending.structuredContent).toMatchObject({ requests: [{ id, title: 'A timer for Mafia', target: 'games', status: 'queued', approved: false }] });
    const got = await tool('get_request', { id });
    expect(got.structuredContent).toMatchObject({ id, target: 'games', waiting_on_you: true, messages: [{ from: 'builder', text: 'Add a 2 minute timer to the day vote.' }] });
    expect(JSON.stringify(got)).not.toContain('sam@example.com');
    expect(JSON.stringify(got)).not.toContain('dev:sam');
  });

  it('answering hands the turn back, and its first answer starts the work', async () => {
    const id = await newRequest();
    const r = await tool('post_message', { id, text: 'On it!' });
    expect(r.isError).toBeFalsy();
    const d = await detail(id);
    expect(d.request).toMatchObject({ status: 'working', botTurn: false });
    expect(d.messages.at(-1)).toMatchObject({ author: 'bot', body: 'On it!' });
    expect((await tool('list_pending', {})).structuredContent).toEqual({ requests: [] });
  });

  it("can't take the builder's part: no shipping or cancelling, no live before Ship it", async () => {
    const id = await newRequest();
    for (const status of ['shipping', 'cancelled', 'queued', 'nonsense']) {
      expect((await tool('set_status', { id, status })).isError, status).toBe(true);
      expect((await tool('post_message', { id, text: 'x', status })).isError, status).toBe(true);
    }
    expect((await tool('set_status', { id, status: 'live' })).isError).toBe(true);
    expect((await tool('set_status', { id, status: 'review' })).isError).toBe(true); // no pull request yet
    expect((await detail(id)).request.status).toBe('queued');
  });

  it('goes live only after Ship it', async () => {
    const id = await newRequest();
    await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
    await tool('set_status', { id, status: 'review' });
    expect((await tool('set_status', { id, status: 'live' })).isError).toBe(true);
    await send(local(`/api/requests/${id}/ship`, post({})), SAM);
    expect((await tool('get_request', { id })).structuredContent).toMatchObject({ approved: true, status: 'shipping' });
    expect((await tool('set_status', { id, status: 'live' })).isError).toBeFalsy();
    expect((await detail(id)).request.status).toBe('live');
  });

  describe('Ship it covers only what the builder saw', () => {
    async function shipped() {
      const id = await newRequest();
      await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
      await tool('set_status', { id, status: 'review' });
      await send(local(`/api/requests/${id}/ship`, post({})), SAM);
      return id;
    }
    const approved = async (id: string) => ((await tool('get_request', { id })).structuredContent as { approved: boolean }).approved;

    it('is taken back when the builder writes again', async () => {
      const id = await shipped();
      await send(local(`/api/requests/${id}/messages`, post({ body: 'Wait, make it 20 seconds.' })), SAM);
      expect(await approved(id)).toBe(false);
      expect((await detail(id)).request.status).toBe('review');
      expect((await tool('set_status', { id, status: 'live' })).isError).toBe(true);
    });

    it.each(['working', 'question', 'review'])('is taken back when the bot goes back to %s', async (status) => {
      const id = await shipped();
      await tool('post_message', { id, text: 'One more change.', status });
      expect(await approved(id)).toBe(false);
    });

    it('is taken back by set_status too', async () => {
      const id = await shipped();
      await tool('set_status', { id, status: 'working' });
      expect(await approved(id)).toBe(false);
    });

    it('is taken back by a different pull request, but not by the same one again', async () => {
      const id = await shipped();
      await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
      expect(await approved(id)).toBe(true);
      await tool('link_pr', { id, branch: 'build/mafia-timer-2', pr_number: 141 });
      expect(await approved(id)).toBe(false);
    });

    it('stays through a plain message from the bot', async () => {
      const id = await shipped();
      await tool('post_message', { id, text: 'Waiting for the checks.' });
      expect(await approved(id)).toBe(true);
    });
  });

  describe('progress notes', () => {
    it('show the builder what the bot is doing, without handing the turn back', async () => {
      const id = await newRequest();
      const r = await tool('post_progress', { id, text: 'Reading the Games app' });
      expect(r.isError).toBeFalsy();
      expect(r.structuredContent).toMatchObject({ ok: true, status: 'working' });
      const d = await detail(id);
      // The first one starts the work, and it's still the bot's turn.
      expect(d.request).toMatchObject({ status: 'working', botTurn: true });
      expect(d.progress).toMatchObject([{ body: 'Reading the Games app' }]);
      // They aren't messages: the conversation is just the builder's request.
      expect(d.messages).toHaveLength(1);
      expect((await tool('list_pending', {})).structuredContent).toMatchObject({ requests: [{ id }] });
      expect((await tool('get_request', { id })).structuredContent).toMatchObject({ progress: [{ text: 'Reading the Games app' }] });
    });

    it('keep the turn with the builder when it is theirs, and leave Ship it alone', async () => {
      const id = await newRequest();
      await tool('post_message', { id, text: 'On it!', status: 'working' });
      await tool('post_progress', { id, text: 'Writing the timer' });
      expect((await detail(id)).request).toMatchObject({ status: 'working', botTurn: false });

      await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
      await tool('set_status', { id, status: 'review' });
      await send(local(`/api/requests/${id}/ship`, post({})), SAM);
      expect((await tool('post_progress', { id, text: 'Waiting for the checks to pass' })).isError).toBeFalsy();
      expect((await tool('get_request', { id })).structuredContent).toMatchObject({ status: 'shipping', approved: true });
    });

    it("are refused while it's the builder's turn, and once it's finished", async () => {
      const id = await newRequest();
      await tool('post_message', { id, text: 'Which round?', status: 'question' });
      expect((await tool('post_progress', { id, text: 'Still thinking' })).isError).toBe(true);
      await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
      await tool('set_status', { id, status: 'review' });
      expect((await tool('post_progress', { id, text: 'Still thinking' })).isError).toBe(true);
      await send(local(`/api/requests/${id}/cancel`, post({})), SAM);
      expect((await tool('post_progress', { id, text: 'Still thinking' })).isError).toBe(true);
      expect((await detail(id)).progress).toEqual([]);
    });

    it('are short, and only so many', async () => {
      const id = await newRequest();
      for (const text of ['', '   ', 'x'.repeat(MAX_PROGRESS_TEXT + 1)]) {
        expect((await tool('post_progress', { id, text })).isError, JSON.stringify(text)).toBe(true);
      }
      expect((await tool('post_progress', { id: 'not-an-id', text: 'Hi' })).isError).toBe(true);
      for (let i = 0; i < MAX_PROGRESS; i++) await tool('post_progress', { id, text: `Step ${i}` });
      expect((await tool('post_progress', { id, text: 'One more' })).isError).toBe(true);
      expect((await detail(id)).progress).toHaveLength(MAX_PROGRESS);
    });

    it('are seen only by the builder (and admins)', async () => {
      const id = await newRequest();
      await tool('post_progress', { id, text: 'Reading the Games app' });
      expect((await send(local(`/api/requests/${id}`), ALEX)).status).toBe(404);
      expect((await detail(id, ADMIN)).progress).toMatchObject([{ body: 'Reading the Games app' }]);
    });
  });

  it('stops at a close, but may say a last word', async () => {
    const id = await newRequest();
    await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
    await send(local(`/api/requests/${id}/close`, post({})), SAM);
    expect((await detail(id)).request.botTurn).toBe(true);
    for (const status of ['working', 'review', 'live']) expect((await tool('set_status', { id, status })).isError, status).toBe(true);
    expect((await tool('link_pr', { id, branch: 'b' })).isError).toBe(true);
    expect((await tool('post_progress', { id, text: 'Still going' })).isError).toBe(true);
    expect((await tool('post_message', { id, text: 'Closed the pull request without merging it.' })).isError).toBeFalsy();
    expect((await detail(id)).request).toMatchObject({ status: 'cancelled', botTurn: false });
  });

  it('may mark a request closed while shipping as live, if it had already merged', async () => {
    const id = await newRequest();
    await tool('link_pr', { id, branch: 'build/mafia-timer', pr_number: 140 });
    await tool('set_status', { id, status: 'review' });
    await send(local(`/api/requests/${id}/ship`, post({})), SAM);
    await send(local(`/api/requests/${id}/close`, post({})), SAM);
    expect((await tool('get_request', { id })).structuredContent).toMatchObject({ status: 'cancelled', approved: true });
    expect((await tool('set_status', { id, status: 'working' })).isError).toBe(true);
    expect((await tool('post_message', { id, text: 'It had already merged, so it’s live.', status: 'live' })).isError).toBeFalsy();
    expect((await detail(id)).request).toMatchObject({ status: 'live', botTurn: false });
    expect((await tool('set_status', { id, status: 'working' })).isError).toBe(true);
  });

  it('checks branch names and pull request numbers', async () => {
    const id = await newRequest();
    for (const args of [{ branch: '../x' }, { branch: 'a b' }, { branch: '/abs' }, { branch: 'ok', pr_number: -1 }, { branch: 'ok', pr_number: 1.5 }, { branch: 'ok', pr_number: '12' }]) {
      expect((await tool('link_pr', { id, ...args })).isError, JSON.stringify(args)).toBe(true);
    }
    expect((await tool('link_pr', { id, branch: 'build/mafia-timer' })).isError).toBeFalsy();
    expect((await detail(id)).request).toMatchObject({ branch: 'build/mafia-timer', prNumber: null });
  });

  it("says so for a request that doesn't exist", async () => {
    for (const id of ['nope', '00000000-0000-0000-0000-000000000000']) expect((await tool('get_request', { id })).isError).toBe(true);
    expect((await asJson<{ error: { code: number } }>(await mcp('tools/call', { name: 'drop_tables', arguments: {} }))).error.code).toBe(-32602);
  });

  it('posts screenshots that only the builder (and admins) can see', async () => {
    const id = await newRequest();
    const r = await tool('post_screenshot', { id, image_base64: b64(PNG), caption: 'The timer on a phone' });
    expect(r.isError).toBeFalsy();
    const d = await detail(id);
    expect(d.screenshots).toMatchObject([{ caption: 'The timer on a phone' }]);
    const path = `/api/requests/${id}/screenshots/${d.screenshots[0]!.id}`;
    const img = await send(local(path), SAM);
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(PNG);
    expect((await send(local(path), ADMIN)).status).toBe(200);
    expect((await send(local(path), ALEX)).status).toBe(404);
    expect((await send(new Request(`https://build.webecke.dev${path}`))).status).not.toBe(200);
  });

  it('takes only real PNG, JPEG or WebP images, and not too big', async () => {
    const id = await newRequest();
    const svg = new TextEncoder().encode('<svg onload="alert(1)"/>');
    for (const image of [b64(svg), 'not base64!', b64(new Uint8Array([1, 2, 3]))]) {
      expect((await tool('post_screenshot', { id, image_base64: image, caption: 'x' })).isError).toBe(true);
    }
    const big = new Uint8Array(MAX_SCREENSHOT_BYTES + 10);
    big.set(PNG);
    let s = '';
    for (let i = 0; i < big.length; i += 8192) s += String.fromCharCode(...big.subarray(i, i + 8192));
    const res = await mcp('tools/call', { name: 'post_screenshot', arguments: { id, image_base64: btoa(s), caption: 'big' } });
    const body = await asJson<{ result?: { isError: boolean } }>(res);
    expect(res.status === 413 || body.result?.isError === true).toBe(true);
    expect((await detail(id)).screenshots).toEqual([]);
  });
});

describe("builders' screenshots", () => {
  const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46]);
  /** A form, as the page sends when screenshots are attached. */
  function form(fields: Record<string, string>, files: (Uint8Array | string)[] = []) {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.append(k, v);
    files.forEach((b, i) => (typeof b === 'string' ? f.append('screenshot', b) : f.append('screenshot', new Blob([b.slice()], { type: 'image/png' }), `s${i}.png`)));
    return { method: 'POST', body: f };
  }
  const reply = (id: string, body: string, files: (Uint8Array | string)[] = [], person = SAM) => send(local(`/api/requests/${id}/messages`, form({ body }, files)), person);

  it('come with a new request, under its first message, for the asker, admins and the bot only', async () => {
    const res = await send(local('/api/requests', form({ title: 'The timer is cut off', target: 'games', body: 'See how the timer runs off the edge?' }, [PNG, JPEG])), SAM);
    expect(res.status).toBe(201);
    const { id } = await asJson<{ id: string }>(res);
    const d = await detail(id);
    expect(d.screenshots).toHaveLength(2);
    expect(d.screenshots.every((s) => s.author === 'person' && s.messageId === d.messages[0]!.id && s.caption === '')).toBe(true);
    const [png, jpeg] = d.screenshots;
    const img = await send(local(`/api/requests/${id}/screenshots/${jpeg!.id}`), SAM);
    expect(img.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(JPEG);
    expect((await send(local(`/api/requests/${id}/screenshots/${png!.id}`), ADMIN)).status).toBe(200);
    expect((await send(local(`/api/requests/${id}/screenshots/${png!.id}`), ALEX)).status).toBe(404);
  });

  it('can be a reply on their own, which hands the turn to the bot', async () => {
    const id = await newRequest();
    await tool('post_message', { id, text: 'Does it look right?', status: 'question' });
    webhook.mockClear();
    expect((await reply(id, '', [PNG])).status).toBe(201);
    const d = await detail(id);
    expect(d.request.botTurn).toBe(true);
    expect(d.messages.at(-1)).toMatchObject({ author: 'person', body: '' });
    expect(d.screenshots).toMatchObject([{ author: 'person', messageId: d.messages.at(-1)!.id }]);
    expect(webhook).toHaveBeenCalledOnce();
    // Neither words nor a picture is nothing to send.
    expect((await reply(id, '  ')).status).toBe(400);
  });

  it('takes only real PNG, JPEG or WebP pictures, a few at a time, and saves nothing otherwise', async () => {
    const id = await newRequest();
    const before = await detail(id);
    const svg = new TextEncoder().encode('<svg onload="alert(1)"/>');
    const big = new Uint8Array(MAX_SCREENSHOT_BYTES + 10);
    big.set(PNG);
    const tooMany = Array.from({ length: MAX_ATTACHMENTS + 1 }, () => PNG);
    for (const files of [[svg], [PNG, new Uint8Array([1, 2, 3])], ['not a file'], [big], tooMany]) {
      const res = await reply(id, 'look', files);
      expect([400, 413], `${files.length} files`).toContain(res.status);
    }
    const after = await detail(id);
    expect(after.messages).toHaveLength(before.messages.length);
    expect(after.screenshots).toEqual([]);
  });

  it(`stops at ${MAX_PERSON_SCREENSHOTS} on a request, without eating into the bot's`, async () => {
    const id = await newRequest();
    for (let i = 0; i < MAX_PERSON_SCREENSHOTS / MAX_ATTACHMENTS; i++) {
      expect((await reply(id, `look ${i}`, Array.from({ length: MAX_ATTACHMENTS }, () => PNG))).status).toBe(201);
    }
    expect((await reply(id, 'one more', [PNG])).status).toBe(409);
    expect((await tool('post_screenshot', { id, image_base64: b64(PNG), caption: 'Mine' })).isError).toBeFalsy();
  });

  it('the asker and admins send them, and nobody else, and not on a finished request', async () => {
    const id = await newRequest();
    expect((await reply(id, 'look', [PNG], ALEX)).status).toBe(404);
    expect((await reply(id, 'From an admin', [PNG], ADMIN)).status).toBe(201);
    const got = (await tool('get_request', { id })).structuredContent as {
      messages: { from: string; screenshots?: string[] }[];
      screenshots: { id: string; from: string }[];
    };
    expect(got.screenshots).toMatchObject([{ from: 'admin' }]);
    expect(got.messages.at(-1)).toMatchObject({ from: 'admin', screenshots: [got.screenshots[0]!.id] });
    await send(local(`/api/requests/${id}/close`, { method: 'POST' }), SAM);
    expect((await reply(id, 'look', [PNG])).status).toBe(409);
    expect((await detail(id)).screenshots).toHaveLength(1);
  });

  it('the bot sees which message they came with, and can look at each', async () => {
    const id = await newRequest();
    await reply(id, 'This button is under the header', [JPEG]);
    await tool('post_screenshot', { id, image_base64: b64(PNG), caption: 'The fix' });
    const got = (await tool('get_request', { id })).structuredContent as {
      messages: { from: string; screenshots?: string[] }[];
      screenshots: { id: string; from: string; message_id: string | null }[];
    };
    const mine = got.screenshots.find((s) => s.from === 'builder')!;
    expect(got.messages.at(-1)!.screenshots).toEqual([mine.id]);
    expect(got.messages[0]!.screenshots).toBeUndefined();
    expect(got.screenshots.find((s) => s.from === 'you')).toMatchObject({ message_id: null });

    const look = (await tool('get_screenshot', { id, screenshot_id: mine.id })) as unknown as { isError?: boolean; content: { type: string; data?: string; mimeType?: string }[] };
    expect(look.isError).toBeFalsy();
    expect(look.content.find((c) => c.type === 'image')).toEqual({ type: 'image', data: b64(JPEG), mimeType: 'image/jpeg' });
  });

  it("the bot can't look at another request's screenshots, or one that doesn't exist", async () => {
    const id = await newRequest();
    await reply(id, 'look', [PNG]);
    const shotId = (await detail(id)).screenshots[0]!.id;
    const other = await newRequest(ALEX);
    for (const args of [{ id: other, screenshot_id: shotId }, { id, screenshot_id: '00000000-0000-0000-0000-000000000000' }, { id, screenshot_id: 'nope' }]) {
      expect((await tool('get_screenshot', args)).isError).toBe(true);
    }
  });

  it("marks screenshots from before as the bot's", async () => {
    const { db: old, raw } = testDb('0004_builder_screenshots.sql');
    db = old;
    // Made by hand: the Worker of today writes columns that later migrations add.
    const id = '22222222-2222-2222-2222-222222222222';
    raw.prepare("insert into requests (id, user_id, title, target, status, bot_turn, created_at, updated_at) values (?, 'u-old', 'Old', 'games', 'review', 0, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')").run(id);
    raw.prepare("insert into screenshots (id, request_id, caption, content_type, bytes, created_at) values (?, ?, 'Old', 'image/png', ?, '2026-01-01T00:00:00Z')").run(
      '11111111-1111-1111-1111-111111111111',
      id,
      PNG,
    );
    applyMigration(raw, '0004_builder_screenshots.sql');
    applyMigration(raw, '0005_add_message_sender.sql');
    expect((await detail(id, ADMIN)).screenshots).toContainEqual(expect.objectContaining({ caption: 'Old', author: 'bot', messageId: null }));
  });
});

describe('migration 0005 (who wrote each message)', () => {
  it("gives messages from before it the asker's id, and leaves the bot's empty", () => {
    const { raw } = testDb('0005_add_message_sender.sql');
    const at = '2026-12-01T00:00:00.000Z';
    raw.prepare("insert into requests (id, user_id, title, target, status, bot_turn, created_at, updated_at) values ('r1', 'u-sam', 'A timer', 'games', 'review', 0, ?, ?)").run(at, at);
    raw.prepare("insert into messages (id, request_id, author, body, created_at) values ('m1', 'r1', 'person', 'Add a timer.', ?), ('m2', 'r1', 'bot', 'Done.', ?)").run(at, at);
    applyMigration(raw, '0005_add_message_sender.sql');
    expect(raw.prepare('select id, user_id, sender_name from messages order by id').all()).toEqual([
      { id: 'm1', user_id: 'u-sam', sender_name: null },
      { id: 'm2', user_id: null, sender_name: null },
    ]);
  });
});
