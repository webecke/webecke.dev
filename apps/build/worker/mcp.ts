/**
 * The bot's door: a small MCP server (Model Context Protocol, Streamable HTTP, JSON
 * responses only, no sessions) at /mcp. Grok Bot connects to it as a custom remote
 * connector with `Authorization: Bearer <BOT_TOKEN>`.
 *
 * /mcp is in app.json's publicPaths, so the gate lets it through without a Google
 * sign-in. This file is its sign-in: no BOT_TOKEN set means nobody gets in, browsers
 * (anything sending Origin) are refused, and the token is compared in constant time.
 *
 * The bot can read any request and answer it, but it can't pretend to be a builder:
 * Ship it and closing come only from people's own pages (worker/api.ts). What the
 * bot may change in the repo is enforced on GitHub (docs/builders.md), not here.
 */
import {
  BOT_STATUSES,
  isClosed,
  MAX_MESSAGE,
  MAX_MESSAGES,
  MAX_PROGRESS,
  MAX_PROGRESS_TEXT,
  MAX_SCREENSHOT_BYTES,
  MAX_SCREENSHOTS,
  PROGRESS_STATUSES,
  prUrl,
  type BuildRequest,
  type Status,
} from '../shared/build';
import type { Env } from './env';
import { imageProblem, sniffImage, toBase64, type Image } from './images';
import * as store from './store';

export const MCP_PATH = '/mcp';
const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
/** A screenshot as base64 is about 4/3 its size; leave room for the rest of the call. */
const MAX_BODY = Math.ceil(MAX_SCREENSHOT_BYTES * 1.4) + 64 * 1024;
const MAX_CAPTION = 200;
const BRANCH_RE = /^(?!.*\.\.)(?!\/)[A-Za-z0-9._/-]{1,120}$/;
const ID_RE = /^[0-9a-f-]{36}$/;

type Json = Record<string, unknown>;

const SERVER_INSTRUCTIONS =
  'webecke build requests. Before working on one, read docs/builders.md in webecke/webecke.dev: it says what you may change, how to say no, and when you may merge. Call list_pending to find requests waiting on you, then get_request for one. Builders can send screenshots with their messages; look at each with get_screenshot. While you work, keep the builder posted with post_progress.';

const TOOLS = [
  {
    name: 'list_pending',
    description: 'Requests waiting on you, oldest first: new ones, replies from the builder or an admin, Ship it, and closed requests (status cancelled) whose branch and pull request you should clean up.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_request',
    description:
      'One request: what the builder asked for, the whole conversation, its status, branch and pull request, and whether the builder has said Ship it (approved). Each message says who it is from: builder (who asked), admin (a webecke admin writing on their request, with their first name), or you. A person\'s message lists the screenshots they sent with it; look at them with get_screenshot. Merge only when approved is true and every check is green.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'get_screenshot',
    description:
      "Look at a screenshot on a request: the builder's (sent with a message, usually to show what's wrong or what they mean) or one of yours. Returns the picture. A builder's screenshot can show real people's details: never copy them into code, tests, commits or the pull request, and don't post the picture anywhere else.",
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, screenshot_id: { type: 'string' } },
      required: ['id', 'screenshot_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'post_message',
    description:
      `Reply to the builder. Plain, friendly and short; they aren't programmers. Hands the turn back to them. Optionally set the status at the same time (${BOT_STATUSES.join(', ')}). Up to ${MAX_MESSAGE} characters.`,
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, text: { type: 'string' }, status: { type: 'string', enum: [...BOT_STATUSES] } },
      required: ['id', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'post_progress',
    description: `Tell the builder what you're doing right now, in one short, plain sentence ("Reading the Games app", "Running the tests", "Waiting for the checks to pass", "Deploying"). Post one as you start each step, and at least every few minutes during a long one, so they never wonder whether you're still on it. Only while the status is ${PROGRESS_STATUSES.join(', ')} (a queued request moves to working). It doesn't hand the turn back or change Ship it; for a question, or to say a step is ready to look at, use post_message. Up to ${MAX_PROGRESS_TEXT} characters.`,
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, text: { type: 'string', maxLength: MAX_PROGRESS_TEXT } },
      required: ['id', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_status',
    description:
      'Change the status without a message. working: you are on it. question: you need the builder. review: the pull request and screenshots are ready for them (needs link_pr first). live: merged and deployed (only after they said Ship it). declined: you won\'t do it (say why with post_message).',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, status: { type: 'string', enum: [...BOT_STATUSES] } },
      required: ['id', 'status'],
      additionalProperties: false,
    },
  },
  {
    name: 'link_pr',
    description: 'Record the branch you are working on, and its pull request number once it exists, so the builder can follow along.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, branch: { type: 'string' }, pr_number: { type: 'integer', minimum: 1 } },
      required: ['id', 'branch'],
      additionalProperties: false,
    },
  },
  {
    name: 'post_screenshot',
    description: `Show the builder your work: a PNG, JPEG or WebP (base64, up to ${MAX_SCREENSHOT_BYTES / 1_000_000} MB), taken on your machine with test data only. Use a phone-sized screen (about 390 wide) and, when it matters, a laptop-sized one. Up to ${MAX_SCREENSHOTS} per request.`,
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, image_base64: { type: 'string' }, caption: { type: 'string', maxLength: MAX_CAPTION } },
      required: ['id', 'image_base64', 'caption'],
      additionalProperties: false,
    },
  },
] as const;

/** Thrown inside a tool: becomes a result with isError, which the bot can read and fix. */
class ToolError extends Error {}

/** A tool's answer that includes a picture, sent as MCP image content so the bot sees it. */
class ImageResult {
  constructor(
    readonly info: Json,
    readonly image: { data: string; mimeType: string },
  ) {}
}

const rpc = (id: unknown, result: unknown) => Response.json({ jsonrpc: '2.0', id, result });
const rpcError = (id: unknown, code: number, message: string, status = 200) => Response.json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }, { status });

async function digest(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/** Compares hashes byte by byte, all the way through, so timing says nothing about the token. */
async function tokenMatches(given: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

export async function handleMcp(request: Request, env: Env): Promise<Response> {
  // A browser page (any Origin) must never reach the bot's door, whatever it holds.
  if (request.headers.get('origin')) return new Response('Forbidden', { status: 403 });
  if (!env.BOT_TOKEN) return new Response('The bot connection isn’t set up (BOT_TOKEN).', { status: 503 });
  const auth = request.headers.get('authorization') ?? '';
  const given = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!given || !(await tokenMatches(given, env.BOT_TOKEN))) {
    return new Response('Unauthorized', { status: 401, headers: { 'www-authenticate': 'Bearer' } });
  }
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });

  const length = Number(request.headers.get('content-length') ?? '0');
  if (length > MAX_BODY) return rpcError(null, -32600, 'Request too large', 413);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return rpcError(null, -32600, 'Request too large', 413);
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return rpcError(null, -32700, 'Parse error', 400);
  }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return rpcError(null, -32600, 'Send one JSON-RPC message (no batches)', 400);
  const { id, method, params } = msg as Json;
  if (typeof method !== 'string') return rpcError(id, -32600, 'Invalid request', 400);

  // Notifications (no id) get no answer.
  if (id === undefined || id === null) return new Response(null, { status: 202 });

  switch (method) {
    case 'initialize': {
      const asked = (params as Json | undefined)?.protocolVersion;
      return rpc(id, {
        protocolVersion: typeof asked === 'string' && SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'webecke-build', version: '1.0.0' },
        instructions: SERVER_INSTRUCTIONS,
      });
    }
    case 'ping':
      return rpc(id, {});
    case 'tools/list':
      return rpc(id, { tools: TOOLS });
    case 'tools/call': {
      const p = (params ?? {}) as Json;
      const name = p.name;
      const args = (p.arguments ?? {}) as Json;
      if (typeof name !== 'string' || !TOOLS.some((t) => t.name === name)) return rpcError(id, -32602, `Unknown tool ${String(name)}`);
      if (typeof args !== 'object' || args === null || Array.isArray(args)) return rpcError(id, -32602, 'arguments must be an object');
      try {
        const result = await callTool(env, name, args);
        if (result instanceof ImageResult) {
          return rpc(id, { content: [{ type: 'text', text: JSON.stringify(result.info, null, 2) }, { type: 'image', ...result.image }] });
        }
        return rpc(id, { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], structuredContent: result });
      } catch (err) {
        if (err instanceof ToolError) return rpc(id, { content: [{ type: 'text', text: err.message }], isError: true });
        throw err;
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

function str(args: Json, key: string): string {
  const v = args[key];
  if (typeof v !== 'string' || !v.trim()) throw new ToolError(`${key} is required`);
  return v.trim();
}

async function requestArg(env: Env, args: Json): Promise<BuildRequest> {
  const id = str(args, 'id');
  if (!ID_RE.test(id)) throw new ToolError('No such request');
  const req = await store.getRequest(env.DB, id);
  if (!req) throw new ToolError('No such request');
  return req;
}

function botStatus(v: unknown): Status {
  if (typeof v !== 'string' || !BOT_STATUSES.includes(v as Status)) throw new ToolError(`status must be one of ${BOT_STATUSES.join(', ')}`);
  return v as Status;
}

/** Status changes the bot may make, given where the request stands. */
function checkTransition(req: BuildRequest, to: Status): void {
  if (req.status === 'cancelled') {
    // Closed while shipping, after the bot had already merged: the record should say live.
    if (to === 'live' && req.approvedAt) return;
    throw new ToolError(
      req.approvedAt
        ? 'This request was closed without shipping. Close its pull request without merging and delete the branch. If you had already merged it, set the status to live.'
        : 'This request was closed without shipping. Close its pull request without merging and delete the branch; no more changes.',
    );
  }
  if (to === 'live' && !req.approvedAt) throw new ToolError('Only after the builder says Ship it: approved is false.');
  if (to === 'review' && req.prNumber === null) throw new ToolError('Record the pull request with link_pr first.');
  if (isClosed(req.status) && to !== req.status) throw new ToolError(`This request is ${req.status}; it can't change now.`);
}

function decodeImage(b64: string): Image {
  const clean = b64.replace(/^data:image\/[a-z]+;base64,/, '').replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) throw new ToolError('image_base64 isn’t base64');
  if (clean.length > Math.ceil(MAX_SCREENSHOT_BYTES / 3) * 4) throw new ToolError(`The image is over ${MAX_SCREENSHOT_BYTES / 1_000_000} MB. Use JPEG or WebP, or a smaller screen.`);
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // Trust the bytes, not a name: PNG, JPEG or WebP only.
  const problem = imageProblem(bytes);
  if (problem) throw new ToolError(problem);
  return { contentType: sniffImage(bytes)!, bytes };
}

async function callTool(env: Env, name: string, args: Json): Promise<Json | ImageResult> {
  switch (name) {
    case 'list_pending': {
      const pending = await store.listPending(env.DB);
      return {
        requests: pending.map((r) => ({ id: r.id, title: r.title, target: r.target, status: r.status, approved: r.approvedAt !== null, updated_at: r.updatedAt })),
      };
    }
    case 'get_request': {
      const req = await requestArg(env, args);
      const [messages, screenshots, progress] = await Promise.all([
        store.getMessagesForBot(env.DB, req.id),
        store.getScreenshots(env.DB, req.id),
        store.getProgress(env.DB, req.id),
      ]);
      const shotsOf = (messageId: string) => screenshots.filter((s) => s.messageId === messageId).map((s) => s.id);
      const fromOf = (m: { author: string; userId: string | null }) => (m.author === 'bot' ? 'you' : m.userId === null || m.userId === req.userId ? 'builder' : 'admin');
      return {
        id: req.id,
        title: req.title,
        // An existing app's folder (apps/<target>), or "new" for a new app.
        target: req.target,
        status: req.status,
        approved: req.approvedAt !== null,
        waiting_on_you: req.botTurn,
        // Who closed it without shipping, if it's closed: the builder themselves, or an admin.
        closed_by: req.closedBy === null ? null : req.closedBy === req.userId ? 'builder' : 'admin',
        branch: req.branch,
        pr_number: req.prNumber,
        pr_url: req.prNumber ? prUrl(req.prNumber) : null,
        // builder: the person who asked (never named). admin: a webecke admin writing on
        // their request, with their first name when known. you: your own. A person's
        // message lists the screenshots sent with it (ids for get_screenshot).
        messages: messages.map((m) => ({
          from: fromOf(m),
          ...(fromOf(m) === 'admin' ? { name: m.senderName } : {}),
          text: m.body,
          at: m.createdAt,
          ...(m.author === 'person' && shotsOf(m.id).length ? { screenshots: shotsOf(m.id) } : {}),
        })),
        screenshots: screenshots.map((s) => {
          const sentWith = s.messageId === null ? undefined : messages.find((m) => m.id === s.messageId);
          return {
            id: s.id,
            from: s.author === 'person' ? (sentWith ? fromOf(sentWith) : 'builder') : 'you',
            ...(s.caption ? { caption: s.caption } : {}),
            message_id: s.messageId,
            at: s.createdAt,
          };
        }),
        // Your latest progress notes, so you know what you last told them.
        progress: progress.slice(-10).map((p) => ({ text: p.body, at: p.createdAt })),
      };
    }
    case 'get_screenshot': {
      const req = await requestArg(env, args);
      const shotId = str(args, 'screenshot_id');
      const shot = ID_RE.test(shotId) ? await store.getScreenshotBytes(env.DB, req.id, shotId) : null;
      if (!shot) throw new ToolError('No such screenshot on this request.');
      return new ImageResult(
        { screenshot_id: shot.id, from: shot.author === 'person' ? 'builder' : 'you', caption: shot.caption || null, message_id: shot.messageId, at: shot.createdAt },
        { data: toBase64(new Uint8Array(shot.bytes)), mimeType: shot.contentType },
      );
    }
    case 'post_message': {
      const req = await requestArg(env, args);
      const text = str(args, 'text');
      if (text.length > MAX_MESSAGE) throw new ToolError(`Keep it under ${MAX_MESSAGE} characters.`);
      const status = args.status === undefined ? undefined : botStatus(args.status);
      if (status) checkTransition(req, status);
      else if (req.status === 'cancelled') {
        // A last word after a cancel is fine ("closed the pull request").
      } else if (isClosed(req.status)) throw new ToolError(`This request is ${req.status}.`);
      if ((await store.countMessages(env.DB, req.id)) >= MAX_MESSAGES) throw new ToolError('This conversation is full.');
      // The first word from the bot moves a new request along.
      const next = status ?? (req.status === 'queued' ? 'working' : undefined);
      const message = await store.addMessage(env.DB, req.id, { author: 'bot' }, text, next);
      return { ok: true, message_id: message.id, status: next ?? req.status };
    }
    case 'post_progress': {
      const req = await requestArg(env, args);
      const text = str(args, 'text');
      if (text.length > MAX_PROGRESS_TEXT) throw new ToolError(`Keep it to one short sentence, under ${MAX_PROGRESS_TEXT} characters.`);
      if (!PROGRESS_STATUSES.includes(req.status)) {
        throw new ToolError(
          isClosed(req.status)
            ? `This request is ${req.status}.`
            : `It's the builder's turn (${req.status}). To go back to work, set the status to working first; to talk to them, use post_message.`,
        );
      }
      if ((await store.countProgress(env.DB, req.id)) >= MAX_PROGRESS) throw new ToolError(`That's ${MAX_PROGRESS} progress notes on this request, the most there can be. Use post_message.`);
      const note = await store.addProgress(env.DB, req.id, text);
      return { ok: true, progress_id: note.id, status: req.status === 'queued' ? 'working' : req.status };
    }
    case 'set_status': {
      const req = await requestArg(env, args);
      const status = botStatus(args.status);
      checkTransition(req, status);
      await store.setStatus(env.DB, req.id, status, { botTurn: false });
      return { ok: true, status };
    }
    case 'link_pr': {
      const req = await requestArg(env, args);
      if (req.status === 'cancelled') throw new ToolError('This request was closed without shipping. Close its pull request without merging and delete the branch.');
      const branch = str(args, 'branch');
      if (!BRANCH_RE.test(branch)) throw new ToolError('That isn’t a branch name.');
      const pr = args.pr_number;
      if (pr !== undefined && !(Number.isInteger(pr) && (pr as number) > 0 && (pr as number) < 10_000_000)) throw new ToolError('pr_number must be a positive whole number.');
      await store.linkPr(env.DB, req.id, branch, (pr as number | undefined) ?? null);
      return { ok: true, branch, pr_number: pr ?? null, pr_url: pr ? prUrl(pr as number) : null };
    }
    case 'post_screenshot': {
      const req = await requestArg(env, args);
      if (isClosed(req.status)) throw new ToolError(`This request is ${req.status}.`);
      const caption = str(args, 'caption');
      if (caption.length > MAX_CAPTION) throw new ToolError(`Keep the caption under ${MAX_CAPTION} characters.`);
      if ((await store.countScreenshots(env.DB, req.id, 'bot')) >= MAX_SCREENSHOTS) throw new ToolError(`That's ${MAX_SCREENSHOTS} screenshots on this request, the most there can be.`);
      const image = decodeImage(str(args, 'image_base64'));
      const shot = await store.addScreenshot(env.DB, req.id, { caption, ...image });
      return { ok: true, screenshot_id: shot.id };
    }
  }
  throw new ToolError(`Unknown tool ${name}`);
}
