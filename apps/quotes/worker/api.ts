/**
 * The quote board API. Anyone signed in can read every quote and the shared list of
 * people. Every change answers with the whole board as it now is.
 *
 *   GET    /api/quotes            → Board
 *   POST   /api/quotes            QuoteInput → Board & { id }
 *   PUT    /api/quotes/:id        QuoteInput; only whoever pinned it
 *   DELETE /api/quotes/:id        only whoever pinned it
 *   POST   /api/quotes/:id/share  → Board & { code, pictured }: its public link, made if it has none
 *   PUT    /api/quotes/:id/share/picture  a PNG for chats to show with the link
 *   DELETE /api/quotes/:id/share  turns the link off; only whoever pinned the quote
 *   PATCH  /api/people/:id        { name }: rename
 *   POST   /api/people/:id/link   { userId }: they have an account; their quotes move to it
 *   DELETE /api/people/:id        only with no quotes
 *
 * The people routes are for people who are just a name, and only whoever added them or
 * an app admin.
 */
import type { WebeckeUser } from '@webecke/sdk';
import {
  MAX_NAME_LENGTH,
  MAX_QUOTE_LENGTH,
  MAX_PARTS,
  MIN_SAID_ON,
  cleanName,
  isDay,
  isQuoteColor,
  type Board,
  type QuoteInput,
  type QuotePart,
  type Speaker,
} from '../shared/quotes';
import type { Env } from './env';
import { hasPicture, newCode, savePicture } from './share';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const fail = (status: number, error: string) => json({ error }, status);

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 128 && !/[\s,]/.test(v);

type QuoteRow = { id: string; quote: string; saidBy: string; color: string; saidOn: string | null; createdBy: string; createdAt: string; shared: number };
type PersonRow = { id: string; userId: string | null; name: string | null; addedBy: string };

const mayManage = (person: PersonRow, user: WebeckeUser) => person.userId === null && (person.addedBy === user.id || user.role === 'admin');

async function board(db: D1Database, user: WebeckeUser): Promise<Board> {
  const [quotes, parts, people] = await db.batch<any>([
    db.prepare(
      `select id, quote, said_by as saidBy, color, said_on as saidOn, created_by as createdBy, created_at as createdAt,
         exists (select 1 from share_links where quote_id = quotes.id) as shared
       from quotes order by created_at desc, id desc limit 2000`,
    ),
    db.prepare('select quote_id as quoteId, text, person_id as personId from quote_parts order by position'),
    db.prepare('select id, user_id as userId, name, added_by as addedBy from people order by name collate nocase, id'),
  ]);
  const partsOf = new Map<string, QuotePart[]>();
  const quotesBy = new Map<string, Set<string>>();
  for (const { quoteId, text, personId } of parts!.results as { quoteId: string; text: string; personId: string }[]) {
    partsOf.set(quoteId, [...(partsOf.get(quoteId) ?? []), { text, person: personId, saidBy: null }]);
    quotesBy.set(personId, (quotesBy.get(personId) ?? new Set()).add(quoteId));
  }
  return {
    quotes: (quotes!.results as QuoteRow[]).map((row) => ({
        id: row.id,
        parts: partsOf.get(row.id) ?? [{ text: row.quote, person: null, saidBy: row.saidBy }],
        color: isQuoteColor(row.color) ? row.color : 'yellow',
        saidOn: row.saidOn,
        createdAt: row.createdAt,
        mine: row.createdBy === user.id,
        shared: row.shared === 1,
      })),
    people: (people!.results as PersonRow[]).map((row) => ({
      id: row.id,
      userId: row.userId,
      name: row.name,
      quotes: quotesBy.get(row.id)?.size ?? 0,
      canManage: mayManage(row, user),
    })),
  };
}

function checkSpeaker(raw: unknown): Speaker | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as { id?: unknown; userId?: unknown; name?: unknown };
  if (isId(s.id)) return { id: s.id };
  if (isId(s.userId)) return { userId: s.userId };
  const name = cleanName(s.name);
  return name ? { name } : null;
}

/** The quote as sent, checked; or what's wrong with it. */
function checkQuote(raw: unknown): QuoteInput | string {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<keyof QuoteInput, unknown>;
  if (!Array.isArray(body.parts) || body.parts.length === 0) return 'Write the quote first.';
  if (body.parts.length > MAX_PARTS) return `A quote can have at most ${MAX_PARTS} parts.`;
  const parts: QuoteInput['parts'] = [];
  for (const raw of body.parts as ({ text?: unknown; speaker?: unknown } | null)[]) {
    const text = typeof raw?.text === 'string' ? raw.text.trim() : '';
    if (!text) return 'Write what was said in every part.';
    if (text.length > MAX_QUOTE_LENGTH) return `Keep each part under ${MAX_QUOTE_LENGTH} characters.`;
    const speaker = checkSpeaker(raw?.speaker);
    if (!speaker) return 'Pick who said every part.';
    parts.push({ text, speaker });
  }
  const color = body.color ?? 'yellow';
  if (!isQuoteColor(color)) return 'Pick a sticky-note color.';
  const saidOn = body.saidOn ?? null;
  if (saidOn !== null) {
    if (!isDay(saidOn) || saidOn < MIN_SAID_ON) return 'Pick a real date.';
    // "Today" is up to 14 hours ahead of UTC.
    const latest = new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10);
    if (saidOn > latest) return 'Pick a date that has already happened.';
  }
  return { parts, color, saidOn };
}

/** Writes a quote's parts, adding any speakers who are new to the list. For a batch. */
function addParts(db: D1Database, quoteId: string, parts: QuoteInput['parts'], user: WebeckeUser, now: string): D1PreparedStatement[] {
  return parts.flatMap(({ text, speaker: s }, position) => {
    if ('id' in s) {
      // The foreign key refuses someone no longer on the list, which undoes the batch.
      return [db.prepare('insert into quote_parts (quote_id, position, text, person_id) values (?, ?, ?, ?)').bind(quoteId, position, text, s.id)];
    }
    const [column, match, value] = 'userId' in s ? ['user_id', 'user_id = ?', s.userId] : ['name', 'name = ? collate nocase', s.name];
    return [
      db.prepare(`insert or ignore into people (id, ${column}, added_by, created_at) values (?, ?, ?, ?)`).bind(crypto.randomUUID(), value, user.id, now),
      db.prepare(`insert into quote_parts (quote_id, position, text, person_id) select ?, ?, ?, id from people where ${match}`).bind(quoteId, position, text, value),
    ];
  });
}

/** Runs a batch; false if it pointed at a quote or person that's gone (nothing is saved). */
async function runBatch(db: D1Database, statements: D1PreparedStatement[]): Promise<boolean> {
  try {
    await db.batch(statements);
    return true;
  } catch (err) {
    if (/FOREIGN KEY/i.test(String(err))) return false;
    throw err;
  }
}
const STALE = 'The board changed since you opened it. Reload the page and try again.';

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  // This app is for signed-in people only (app.json), so the SDK has already turned
  // everyone else away. Checking again costs nothing.
  if (!user) return fail(401, 'Sign in first.');
  const db = env.DB;
  const { method } = request;
  const { pathname } = new URL(request.url);

  if (pathname === '/api/quotes' && method === 'GET') return json(await board(db, user));

  if (pathname === '/api/quotes' && method === 'POST') {
    const input = checkQuote(await request.json().catch(() => null));
    if (typeof input === 'string') return fail(400, input);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const saved = await runBatch(db, [
      db
        .prepare(`insert into quotes (id, quote, said_by, color, said_on, created_by, created_at) values (?, '', '', ?, ?, ?, ?)`)
        .bind(id, input.color, input.saidOn, user.id, now),
      ...addParts(db, id, input.parts, user, now),
    ]);
    return saved ? json({ id, ...(await board(db, user)) }, 201) : fail(409, STALE);
  }

  const oneQuote = pathname.match(/^\/api\/quotes\/([^/]+)$/);
  if (oneQuote && (method === 'PUT' || method === 'DELETE')) {
    const id = oneQuote[1]!;
    const row = await db.prepare('select created_by as createdBy from quotes where id = ?').bind(id).first<{ createdBy: string }>();
    if (!row) return fail(404, 'That quote is gone.');
    if (row.createdBy !== user.id) return fail(403, `You can only ${method === 'PUT' ? 'edit' : 'remove'} quotes you pinned.`);

    if (method === 'DELETE') {
      await db.prepare('delete from quotes where id = ? and created_by = ?').bind(id, user.id).run();
      return json(await board(db, user));
    }
    const input = checkQuote(await request.json().catch(() => null));
    if (typeof input === 'string') return fail(400, input);
    const saved = await runBatch(db, [
      db
        .prepare(`update quotes set quote = '', said_by = '', color = ?, said_on = ? where id = ? and created_by = ?`)
        .bind(input.color, input.saidOn, id, user.id),
      db.prepare('delete from quote_parts where quote_id = ?').bind(id),
      ...addParts(db, id, input.parts, user, new Date().toISOString()),
    ]);
    return saved ? json(await board(db, user)) : fail(409, STALE);
  }

  const share = pathname.match(/^\/api\/quotes\/([^/]+)\/share$/);
  if (share && method === 'POST') {
    const id = share[1]!;
    // One link per quote: whoever shares it next, or at the same moment, gets the same one.
    await db
      .prepare('insert or ignore into share_links (code, quote_id, shared_by, created_at) select ?, id, ?, ? from quotes where id = ?')
      .bind(newCode(), user.id, new Date().toISOString(), id)
      .run();
    const link = await db.prepare('select code from share_links where quote_id = ?').bind(id).first<{ code: string }>();
    return link ? json({ code: link.code, pictured: await hasPicture(db, link.code), ...(await board(db, user)) }) : fail(404, 'That quote is gone.');
  }
  const picture = pathname.match(/^\/api\/quotes\/([^/]+)\/share\/picture$/);
  if (picture && method === 'PUT') {
    const link = await db.prepare('select code from share_links where quote_id = ?').bind(picture[1]!).first<{ code: string }>();
    if (!link) return fail(404, 'That quote has no link.');
    return (await savePicture(db, link.code, request)) ? new Response(null, { status: 204 }) : fail(400, 'That picture can’t be used.');
  }
  if (share && method === 'DELETE') {
    const id = share[1]!;
    const row = await db.prepare('select created_by as createdBy from quotes where id = ?').bind(id).first<{ createdBy: string }>();
    if (!row) return fail(404, 'That quote is gone.');
    if (row.createdBy !== user.id) return fail(403, 'Only whoever pinned the quote can turn its link off.');
    await db.prepare('delete from share_links where quote_id = ?').bind(id).run();
    return json(await board(db, user));
  }

  const onePerson = pathname.match(/^\/api\/people\/([^/]+)(\/link)?$/);
  if (onePerson) {
    const id = onePerson[1]!;
    const action = onePerson[2] ? (method === 'POST' ? 'link' : null) : method === 'PATCH' ? 'rename' : method === 'DELETE' ? 'remove' : null;
    if (!action) return fail(404, 'Not found');
    const person = await db.prepare('select id, user_id as userId, name, added_by as addedBy from people where id = ?').bind(id).first<PersonRow>();
    if (!person) return fail(404, 'That person is no longer on the list.');
    if (!mayManage(person, user)) {
      return fail(403, person.userId === null ? 'Only whoever added them, or an admin, can change them.' : 'People with accounts change their own name on account.webecke.dev.');
    }

    if (action === 'remove') {
      const { meta } = await db
        .prepare('delete from people where id = ? and user_id is null and not exists (select 1 from quote_parts where person_id = people.id)')
        .bind(id)
        .run();
      return meta.changes ? json(await board(db, user)) : fail(409, 'They have quotes on the board, so they stay on the list.');
    }

    const body = (await request.json().catch(() => null)) as { name?: unknown; userId?: unknown } | null;
    if (action === 'rename') {
      const name = cleanName(body?.name);
      if (!name) return fail(400, `Names need 1 to ${MAX_NAME_LENGTH} characters.`);
      // `or ignore`: the name is taken, so nothing changes.
      const { meta } = await db.prepare('update or ignore people set name = ? where id = ? and user_id is null').bind(name, id).run();
      return meta.changes ? json(await board(db, user)) : fail(409, `${name} is already on the list.`);
    }

    const userId = body?.userId;
    if (!isId(userId)) return fail(400, 'Pick their account.');
    // The account may already be on the list: move the quotes over, then drop the name. Every step does nothing if the name has just gone.
    await db.batch([
      db
        .prepare('insert or ignore into people (id, user_id, added_by, created_at) select ?, ?, ?, ? where exists (select 1 from people where id = ?)')
        .bind(crypto.randomUUID(), userId, user.id, new Date().toISOString(), id),
      db.prepare('update quote_parts set person_id = (select id from people where user_id = ?) where person_id = ?').bind(userId, id),
      db.prepare('delete from people where id = ?').bind(id),
    ]);
    return json(await board(db, user));
  }

  return fail(404, 'Not found');
}
