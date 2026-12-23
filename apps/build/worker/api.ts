/**
 * The builders' API under /api/*. Only people in the builders group (and webecke
 * admins) get past the gate (app.json). Everyone sees and acts on their own requests;
 * admins can also look at everyone's, write on them and close them without shipping,
 * but only the person who asked can ship. Each message records who wrote it.
 */
import type { WebeckeUser } from '@webecke/sdk';
import {
  isClosed,
  MAX_ATTACHMENTS,
  MAX_MESSAGE,
  MAX_MESSAGES,
  MAX_PERSON_SCREENSHOTS,
  MAX_SCREENSHOT_BYTES,
  MAX_TITLE,
  NEW_APP,
  SLUG_RE,
  type BuildRequest,
  type RequestDetail,
} from '../shared/build';
import type { Env } from './env';
import { imageProblem, sniffImage, type Image } from './images';
import { notifyBot, type BotEvent } from './notify';
import * as store from './store';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const ID = '([0-9a-f-]{36})';
const isAdmin = (user: WebeckeUser) => user.role === 'admin';

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const body = await request.json().catch(() => null);
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

const firstName = (name: string | undefined) => name?.trim().split(/\s+/)[0]?.slice(0, 40) || null;

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** A whole upload: every screenshot a message can carry, and room for its text. */
const MAX_UPLOAD = MAX_ATTACHMENTS * MAX_SCREENSHOT_BYTES + 64 * 1024;

/** What the page sent: its fields, and any screenshots attached. */
type Sent = { fields: Record<string, unknown>; shots: Image[] } | { error: string; status: number };

/**
 * A new request or a reply. Plain JSON, or a form (multipart) when the builder attached
 * screenshots: its text fields, and up to MAX_ATTACHMENTS files named `screenshot`, each a
 * real PNG, JPEG or WebP under MAX_SCREENSHOT_BYTES. The page shrinks pictures to fit first.
 */
async function readSent(request: Request): Promise<Sent> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.startsWith('multipart/form-data')) {
    const fields = await readJson(request);
    return fields ? { fields, shots: [] } : { error: 'Send JSON.', status: 400 };
  }
  if (Number(request.headers.get('content-length') ?? '0') > MAX_UPLOAD) return { error: 'That’s too much to send at once.', status: 413 };
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { error: 'Couldn’t read that. Try again.', status: 400 };
  }
  const fields: Record<string, unknown> = {};
  const files: File[] = [];
  for (const [key, value] of form.entries()) {
    if (key === 'screenshot') {
      if (typeof value === 'string') return { error: 'A screenshot must be a picture.', status: 400 };
      files.push(value);
    } else if (typeof value === 'string') fields[key] = value;
  }
  if (files.length > MAX_ATTACHMENTS) return { error: `Up to ${MAX_ATTACHMENTS} screenshots at a time.`, status: 400 };
  const shots: Image[] = [];
  for (const file of files) {
    if (file.size > MAX_SCREENSHOT_BYTES) return { error: `A screenshot is over ${MAX_SCREENSHOT_BYTES / 1_000_000} MB.`, status: 413 };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const problem = imageProblem(bytes);
    if (problem) return { error: problem, status: 400 };
    shots.push({ contentType: sniffImage(bytes)!, bytes });
  }
  return { fields, shots };
}

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null, ctx: ExecutionContext): Promise<Response> {
  // Builders only (app.json); the SDK has already turned everyone else away.
  if (!user) return json({ error: 'Sign in first.' }, 401);
  const url = new URL(request.url);
  const { pathname } = url;
  const wake = (event: BotEvent, id: string) => ctx.waitUntil(notifyBot(env, event, id, url.origin));

  if (pathname === '/api/requests' && request.method === 'GET') {
    const everyone = url.searchParams.get('scope') === 'all';
    if (everyone && !isAdmin(user)) return json({ error: 'Only webecke admins can see everyone’s requests.' }, 403);
    return json({ requests: await store.listRequests(env.DB, everyone ? null : user.id) });
  }

  if (pathname === '/api/requests' && request.method === 'POST') {
    const sent = await readSent(request);
    if ('error' in sent) return json({ error: sent.error }, sent.status);
    const title = text(sent.fields.title);
    const target = text(sent.fields.target);
    const first = text(sent.fields.body);
    if (!title || title.length > MAX_TITLE) return json({ error: `Give it a name, up to ${MAX_TITLE} characters.` }, 400);
    if (target !== NEW_APP && !SLUG_RE.test(target)) return json({ error: 'Pick an app, or a new one.' }, 400);
    if (!first || first.length > MAX_MESSAGE) return json({ error: `Describe what you want, up to ${MAX_MESSAGE} characters.` }, 400);
    const id = crypto.randomUUID();
    await store.createRequest(env.DB, { id, userId: user.id, title, target, body: first, shots: sent.shots });
    wake('created', id);
    return json({ id }, 201);
  }

  const one = pathname.match(new RegExp(`^/api/requests/${ID}(/.*)?$`));
  if (!one) return json({ error: 'Not found' }, 404);
  const [, id, rest = ''] = one;
  const req = await store.getRequest(env.DB, id!);
  const mine = req?.userId === user.id;
  // Someone else's request is "not found", not "forbidden": ids don't leak.
  if (!req || (!mine && !isAdmin(user))) return json({ error: 'Not found' }, 404);

  if (rest === '' && request.method === 'GET') {
    return json(await detailOf(env, req, mine));
  }

  const shot = rest.match(new RegExp(`^/screenshots/${ID}$`));
  if (shot && request.method === 'GET') {
    const found = await store.getScreenshotBytes(env.DB, req.id, shot[1]!);
    if (!found) return json({ error: 'Not found' }, 404);
    return new Response(found.bytes, {
      headers: {
        'content-type': found.contentType,
        'cache-control': 'private, max-age=86400, immutable',
        'content-disposition': 'inline',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  if (request.method !== 'POST') return json({ error: 'Not found' }, 404);

  // Closing without shipping: the asker, or an admin tidying up someone else's request.
  // `/cancel` is its old name; pages loaded before the rename still use it.
  if (rest === '/close' || rest === '/cancel') {
    if (isClosed(req.status)) return json({ error: 'This request is already finished.' }, 409);
    // The bot gets the turn only when it may have something to clean up: a branch or pull
    // request, or work under way that hasn't been linked yet. Otherwise it's done here.
    const botHasWork = req.branch !== null || req.prNumber !== null || (req.botTurn && req.status !== 'queued');
    if (!(await store.closeRequest(env.DB, req.id, user.id, botHasWork))) return json({ error: 'This request is already finished.' }, 409);
    if (botHasWork) wake('cancel', req.id);
    return json(await detailAfter(env, req.id, mine));
  }

  // Writing: the asker, or an admin on someone else's request. Each message records who
  // wrote it, and an admin's doesn't take back the asker's Ship it (store.addMessage).
  if (rest === '/messages') {
    if (!mine && !isAdmin(user)) return json({ error: 'Only the person who asked can do that.' }, 403);
    const sent = await readSent(request);
    if ('error' in sent) return json({ error: sent.error }, sent.status);
    // Words, a screenshot, or both: a picture of what's wrong can say it on its own.
    const body = text(sent.fields.body);
    if ((!body && !sent.shots.length) || body.length > MAX_MESSAGE) return json({ error: `Write something, up to ${MAX_MESSAGE} characters.` }, 400);
    if (isClosed(req.status)) return json({ error: 'This request is finished. Start a new one.' }, 409);
    if ((await store.countMessages(env.DB, req.id)) >= MAX_MESSAGES) return json({ error: 'This conversation is full. Start a new request.' }, 409);
    if (sent.shots.length && (await store.countScreenshots(env.DB, req.id, 'person')) + sent.shots.length > MAX_PERSON_SCREENSHOTS) {
      return json({ error: `That’s more than ${MAX_PERSON_SCREENSHOTS} screenshots on this request, the most there can be.` }, 409);
    }
    // An admin's first name goes with their message so the bot can say who asked.
    const from: store.Sender = mine ? { author: 'person', userId: user.id, asker: true } : { author: 'person', userId: user.id, asker: false, name: firstName(user.name) };
    const message = await store.addMessage(env.DB, req.id, from, body, undefined, sent.shots);
    wake('message', req.id);
    return json({ message }, 201);
  }

  // Shipping is the asker's alone, even for admins.
  if (!mine) return json({ error: 'Only the person who asked can do that.' }, 403);

  if (rest === '/ship') {
    if (req.status !== 'review' || req.prNumber === null) return json({ error: 'There’s nothing ready to ship yet.' }, 409);
    await store.setStatus(env.DB, req.id, 'shipping', { botTurn: true, approved: true });
    wake('ship', req.id);
    return json(await detailAfter(env, req.id, mine));
  }

  return json({ error: 'Not found' }, 404);
}

async function detailOf(env: Env, request: BuildRequest, mine: boolean): Promise<RequestDetail> {
  const [messages, screenshots, progress] = await Promise.all([
    store.getMessages(env.DB, request.id),
    store.getScreenshots(env.DB, request.id),
    store.getProgress(env.DB, request.id),
  ]);
  return { request, messages, screenshots, progress, mine };
}

async function detailAfter(env: Env, id: string, mine: boolean): Promise<RequestDetail> {
  return detailOf(env, (await store.getRequest(env.DB, id)) as BuildRequest, mine);
}
