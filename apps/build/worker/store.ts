/**
 * The database, for both doors into it: builders (worker/api.ts, signed in through the
 * gate) and the bot (worker/mcp.ts, with its token). Callers decide who may do what;
 * this file only reads and writes.
 */
import { CLOSED_STATUSES, type BuildRequest, type Message, type ProgressNote, type RequestSummary, type Screenshot, type Status } from '../shared/build';

interface RequestRow {
  id: string;
  user_id: string;
  title: string;
  target: string;
  status: Status;
  bot_turn: number;
  branch: string | null;
  pr_number: number | null;
  approved_at: string | null;
  closed_by: string | null;
  created_at: string;
  updated_at: string;
}

const REQUEST_COLUMNS = 'id, user_id, title, target, status, bot_turn, branch, pr_number, approved_at, closed_by, created_at, updated_at';

function toRequest(r: RequestRow): BuildRequest {
  return {
    id: r.id,
    userId: r.user_id,
    title: r.title,
    target: r.target,
    status: r.status,
    botTurn: r.bot_turn === 1,
    prNumber: r.pr_number,
    branch: r.branch,
    approvedAt: r.approved_at,
    closedBy: r.closed_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const toSummary = ({ branch: _b, approvedAt: _a, closedBy: _c, ...rest }: BuildRequest): RequestSummary => rest;

export const now = () => new Date().toISOString();

export async function getRequest(db: D1Database, id: string): Promise<BuildRequest | null> {
  const row = await db.prepare(`select ${REQUEST_COLUMNS} from requests where id = ?`).bind(id).first<RequestRow>();
  return row ? toRequest(row) : null;
}

/** One person's requests, or (userId null) everyone's: admins only, checked by the caller. */
export async function listRequests(db: D1Database, userId: string | null, limit = 100): Promise<RequestSummary[]> {
  const stmt = userId
    ? db.prepare(`select ${REQUEST_COLUMNS} from requests where user_id = ? order by updated_at desc limit ?`).bind(userId, limit)
    : db.prepare(`select ${REQUEST_COLUMNS} from requests order by updated_at desc limit ?`).bind(limit);
  const { results } = await stmt.all<RequestRow>();
  return results.map((r) => toSummary(toRequest(r)));
}

/** Requests waiting on the bot, oldest first. */
export async function listPending(db: D1Database, limit = 50): Promise<BuildRequest[]> {
  const { results } = await db
    .prepare(`select ${REQUEST_COLUMNS} from requests where bot_turn = 1 order by updated_at asc limit ?`)
    .bind(limit)
    .all<RequestRow>();
  return results.map(toRequest);
}

export async function countRecentRequests(db: D1Database, userId: string, since: string): Promise<number> {
  const row = await db.prepare('select count(*) as n from requests where user_id = ? and created_at >= ?').bind(userId, since).first<{ n: number }>();
  return row?.n ?? 0;
}

export async function countMessages(db: D1Database, requestId: string): Promise<number> {
  const row = await db.prepare('select count(*) as n from messages where request_id = ?').bind(requestId).first<{ n: number }>();
  return row?.n ?? 0;
}

export async function countScreenshots(db: D1Database, requestId: string): Promise<number> {
  const row = await db.prepare('select count(*) as n from screenshots where request_id = ?').bind(requestId).first<{ n: number }>();
  return row?.n ?? 0;
}

export async function countProgress(db: D1Database, requestId: string): Promise<number> {
  const row = await db.prepare('select count(*) as n from progress where request_id = ?').bind(requestId).first<{ n: number }>();
  return row?.n ?? 0;
}

export async function getProgress(db: D1Database, requestId: string): Promise<ProgressNote[]> {
  const { results } = await db
    .prepare('select id, body, created_at as createdAt from progress where request_id = ? order by created_at asc, rowid asc')
    .bind(requestId)
    .all<ProgressNote>();
  return results;
}

export async function getMessages(db: D1Database, requestId: string): Promise<Message[]> {
  const { results } = await db
    .prepare('select id, author, user_id as userId, body, created_at as createdAt from messages where request_id = ? order by created_at asc, rowid asc')
    .bind(requestId)
    .all<Message>();
  return results;
}

/** The conversation for the bot: each message with an admin's first name, if an admin wrote it. */
export async function getMessagesForBot(db: D1Database, requestId: string): Promise<(Message & { senderName: string | null })[]> {
  const { results } = await db
    .prepare('select id, author, user_id as userId, sender_name as senderName, body, created_at as createdAt from messages where request_id = ? order by created_at asc, rowid asc')
    .bind(requestId)
    .all<Message & { senderName: string | null }>();
  return results;
}

export async function getScreenshots(db: D1Database, requestId: string): Promise<Screenshot[]> {
  const { results } = await db
    .prepare('select id, caption, created_at as createdAt from screenshots where request_id = ? order by created_at asc, rowid asc')
    .bind(requestId)
    .all<Screenshot>();
  return results;
}

export async function getScreenshotBytes(db: D1Database, requestId: string, id: string): Promise<{ contentType: string; bytes: ArrayBuffer } | null> {
  const row = await db
    .prepare('select content_type, bytes from screenshots where id = ? and request_id = ?')
    .bind(id, requestId)
    .first<{ content_type: string; bytes: ArrayBuffer | number[] }>();
  if (!row) return null;
  const bytes = row.bytes instanceof ArrayBuffer ? row.bytes : new Uint8Array(row.bytes).buffer;
  return { contentType: row.content_type, bytes };
}

/** A new request and its first message, in one batch (D1 has no transactions). */
export async function createRequest(db: D1Database, r: { id: string; userId: string; title: string; target: string; body: string }): Promise<void> {
  const at = now();
  await db.batch([
    db
      .prepare('insert into requests (id, user_id, title, target, status, bot_turn, created_at, updated_at) values (?, ?, ?, ?, ?, 1, ?, ?)')
      .bind(r.id, r.userId, r.title, r.target, 'queued', at, at),
    db
      .prepare('insert into messages (id, request_id, author, user_id, body, created_at) values (?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), r.id, 'person', r.userId, r.body, at),
  ]);
}

/**
 * Statuses that mean new work is coming (or a question about it): a Ship it from before
 * doesn't cover it, so they clear the approval.
 */
const UNAPPROVES: readonly Status[] = ['working', 'question', 'review'];

/** Who's writing: the bot, the builder who asked, or a webecke admin on their request. */
export type Sender = { author: 'bot' } | { author: 'person'; userId: string; asker: true } | { author: 'person'; userId: string; asker: false; name: string | null };

/**
 * A message, and the request's turn and status, together. A person's message hands the
 * turn to the bot; the bot's hands it back. `status` changes it too, if given (the bot's
 * only).
 *
 * Ship it covers what the builder had seen: a message from them afterwards takes it back
 * (shipping goes back to review), and so does the bot setting a status in UNAPPROVES. An
 * admin's message never does: Ship it isn't theirs to give or take. It wakes the bot and
 * leaves the status and the approval as they were.
 */
export async function addMessage(db: D1Database, requestId: string, from: Sender, body: string, status?: Status): Promise<Message> {
  const userId = from.author === 'person' ? from.userId : null;
  // Only an admin's name is kept, for the bot (see migrations/0004).
  const senderName = from.author === 'person' && !from.asker ? from.name : null;
  const message: Message = { id: crypto.randomUUID(), author: from.author, userId, body, createdAt: now() };
  const at = message.createdAt;
  let update: D1PreparedStatement;
  if (from.author === 'person' && from.asker) {
    update = db
      .prepare("update requests set bot_turn = 1, approved_at = null, status = case when status = 'shipping' then 'review' else status end, updated_at = ? where id = ?")
      .bind(at, requestId);
  } else if (from.author === 'person') {
    update = db.prepare('update requests set bot_turn = 1, updated_at = ? where id = ?').bind(at, requestId);
  } else if (status) {
    update = db
      .prepare(`update requests set bot_turn = 0, status = ?, approved_at = ${UNAPPROVES.includes(status) ? 'null' : 'approved_at'}, updated_at = ? where id = ?`)
      .bind(status, at, requestId);
  } else {
    update = db.prepare('update requests set bot_turn = 0, updated_at = ? where id = ?').bind(at, requestId);
  }
  await db.batch([
    db
      .prepare('insert into messages (id, request_id, author, user_id, sender_name, body, created_at) values (?, ?, ?, ?, ?, ?, ?)')
      .bind(message.id, requestId, from.author, userId, senderName, body, at),
    update,
  ]);
  return message;
}

/** A new status. `approved` records Ship it; a status in UNAPPROVES clears it. */
export async function setStatus(db: D1Database, requestId: string, status: Status, opts: { botTurn: boolean; approved?: boolean }): Promise<void> {
  const at = now();
  const approvedAt = opts.approved ? '?' : UNAPPROVES.includes(status) ? 'null' : 'approved_at';
  const binds = opts.approved ? [status, opts.botTurn ? 1 : 0, at, at, requestId] : [status, opts.botTurn ? 1 : 0, at, requestId];
  await db.prepare(`update requests set status = ?, bot_turn = ?, approved_at = ${approvedAt}, updated_at = ? where id = ?`).bind(...binds).run();
}

/**
 * Closes a request without shipping it, in one statement so it can't close twice or close
 * something that just finished. `botTurn`: whether the bot has anything to clean up (a
 * branch or pull request). Ship it stays recorded, so a bot that had already merged can
 * still mark it live. Returns false if it was already finished.
 */
export async function closeRequest(db: D1Database, requestId: string, by: string, botTurn: boolean): Promise<boolean> {
  const result = await db
    .prepare(`update requests set status = 'cancelled', closed_by = ?, bot_turn = ?, updated_at = ? where id = ? and status not in (${CLOSED_STATUSES.map(() => '?').join(', ')})`)
    .bind(by, botTurn ? 1 : 0, now(), requestId, ...CLOSED_STATUSES)
    .run();
  return result.meta.changes > 0;
}

export async function linkPr(db: D1Database, requestId: string, branch: string, prNumber: number | null): Promise<void> {
  // Ship it was for the pull request the builder saw; a different one needs a new one.
  await db
    .prepare('update requests set branch = ?, approved_at = case when pr_number is ? then approved_at else null end, pr_number = ?, updated_at = ? where id = ?')
    .bind(branch, prNumber, prNumber, now(), requestId)
    .run();
}

export async function addScreenshot(db: D1Database, requestId: string, s: { caption: string; contentType: string; bytes: Uint8Array }): Promise<Screenshot> {
  const shot: Screenshot = { id: crypto.randomUUID(), caption: s.caption, createdAt: now() };
  await db.batch([
    db
      .prepare('insert into screenshots (id, request_id, caption, content_type, bytes, created_at) values (?, ?, ?, ?, ?, ?)')
      .bind(shot.id, requestId, s.caption, s.contentType, s.bytes, shot.createdAt),
    db.prepare('update requests set updated_at = ? where id = ?').bind(shot.createdAt, requestId),
  ]);
  return shot;
}

/**
 * A progress note from the bot. It keeps the turn where it is and leaves Ship it alone;
 * the first sign of life on a new request moves it from queued to working.
 */
export async function addProgress(db: D1Database, requestId: string, body: string): Promise<ProgressNote> {
  const note: ProgressNote = { id: crypto.randomUUID(), body, createdAt: now() };
  await db.batch([
    db.prepare('insert into progress (id, request_id, body, created_at) values (?, ?, ?, ?)').bind(note.id, requestId, body, note.createdAt),
    db
      .prepare("update requests set status = case when status = 'queued' then 'working' else status end, updated_at = ? where id = ?")
      .bind(note.createdAt, requestId),
  ]);
  return note;
}
