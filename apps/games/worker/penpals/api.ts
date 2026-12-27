/**
 * Pen Pals' API, under /api/penpals/ (all signed in). A book is only for the two people in
 * it: for anyone else it isn't there, except that a link nobody has joined yet says who
 * sent it.
 *
 * - GET    books                    your books
 * - POST   books                    { invite: [person] }: a book with them (the one you have, if there is
 *                                   one), and they draw first; {}: a link to send, and you draw first
 * - GET    books/<id>               the book as you may see it, or an invitation
 * - POST   books/<id>/join          take the empty place
 * - POST   books/<id>/pick          { n, i }: the word to draw
 * - POST   books/<id>/send          { n, sketch, note? }: `note` is a clue in the artist's words
 * - POST   books/<id>/note          { n, text }: that clue, written or changed while they guess
 * - POST   books/<id>/guess         { n, text } → { right, close, book }
 * - POST   books/<id>/hint, /giveup { n }
 * - GET    books/<id>/drawings      the sketchbook, newest first (?before=<n> for more)
 * - DELETE books/<id>/drawings/<n>  a finished drawing, for good
 * - GET    books/<id>/socket        a WebSocket: each other's strokes, live (live.ts)
 *
 * `n` is the drawing a page is looking at, so a double tap or a page that's behind can't
 * act on the next one.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { BOOK_ID, GUESSES, MAX_BOOKS, PAGE, guesserOf, isDone, isMember, move, pageOf, toAct, view, type Book, type BookCard, type Drawing, type Invitation, type Move } from '../../shared/penpals/game';
import { offer } from '../../shared/penpals/words';
import { parseSketch } from '../../shared/sketch';
import type { Env } from '../env';
import { bad, fail, json } from '../http';
import { readInvite } from '../invite';
import { fit, sendTurnNotices, turnNotices, type TurnNotice, type TurnTable } from '../turns';
import { secureRandom } from '../venue/wire';
import { MEMBER_HEADER } from './object';
import { blank, createBook, deleteDrawing, finished, nextDrawing, readBook, recentWords, save, toBook, type Open } from './store';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
const newId = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
const firstName = (user: WebeckeUser) => user.name.trim().split(/\s+/)[0]?.slice(0, 40) || 'Your pen pal';
const NOT_HERE = 'That book isn’t here.';
const BUSY = 'Something else changed just then. Try again.';
/** The largest body taken: a full drawing with room to spare. */
const MAX_BODY = 100_000;

export async function handlePenPals(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.slice('/api/penpals/'.length).split('/');
  const method = request.method;
  if (path[0] !== 'books' || path.length > 4) return fail('Not found', 404);
  if (!user) return fail('Sign in to play Pen Pals.', 401);
  const at = now.toISOString();

  if (path.length === 1) {
    if (method === 'GET') return json(await cards(env.DB, user.id));
    if (method === 'POST') return start(env, user, await body(request), at);
    return fail('Method not allowed', 405);
  }

  const id = path[1]!;
  const open = BOOK_ID.test(id) ? await readBook(env.DB, id) : null;
  if (!open) return fail(NOT_HERE, 404);
  const what = path[2];
  if (!isMember(open.book, user.id)) {
    if (open.book.b !== null) return fail(NOT_HERE, 404);
    if (method === 'GET' && !what) return json({ invite: true, id, from: open.book.a } satisfies Invitation);
    if (method === 'POST' && what === 'join' && path.length === 3) return join(env, user, open, at);
    return fail(NOT_HERE, 404);
  }

  if (what === 'drawings') {
    if (path.length === 3 && method === 'GET') {
      const before = Number(url.searchParams.get('before') ?? open.now.n + 1);
      if (!Number.isInteger(before)) return bad('That page doesn’t exist.');
      return json((await finished(env.DB, id, before, PAGE)).map(pageOf));
    }
    if (path.length === 4 && method === 'DELETE') {
      if (!/^[1-9]\d{0,8}$/.test(path[3]!) || !(await deleteDrawing(env.DB, id, Number(path[3])))) return fail('That drawing isn’t here.', 404);
      await tell(env, open.book);
      return json({ ok: true });
    }
    return fail('Not found', 404);
  }
  if (path.length > 3) return fail('Not found', 404);
  if (method === 'GET') {
    if (!what) return json(view(open.book, open.now, open.last, user.id));
    if (what !== 'socket') return fail('Not found', 404);
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('Connect with a WebSocket.', 426);
    // A fresh request, so nothing the browser sent but the upgrade reaches the object.
    return live(env, id).fetch('https://penpals/socket', { headers: { upgrade: 'websocket', [MEMBER_HEADER]: user.id } });
  }
  if (method !== 'POST') return fail('Method not allowed', 405);
  // Joined already (a second tap): the book as it is.
  if (what === 'join') return json(view(open.book, open.now, open.last, user.id));
  const sent = await body(request);
  const m = readMove(what, sent);
  if (!m) return bad('That didn’t make sense.');
  return act(env, user, open, Number(sent!.n), m, now);
}

const live = (env: Env, id: string) => env.PENPALS_LIVE.get(env.PENPALS_LIVE.idFromName(id));

async function body(request: Request): Promise<Record<string, unknown> | null> {
  const text = await request.text().catch(() => '');
  if (text.length > MAX_BODY) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const short = (v: unknown): v is string => typeof v === 'string' && v.length <= 400;

function readMove(what: string | undefined, b: Record<string, unknown> | null): Move | null {
  if (!b || !Number.isInteger(b.n)) return null;
  switch (what) {
    case 'pick':
      return Number.isInteger(b.i) ? { t: 'pick', i: b.i as number } : null;
    case 'send': {
      const sketch = parseSketch(b.sketch);
      if (b.note !== undefined && !short(b.note)) return null;
      return sketch && { t: 'send', sketch, note: (b.note as string | undefined) ?? '' };
    }
    case 'note':
      return short(b.text) ? { t: 'note', text: b.text } : null;
    case 'guess':
      return short(b.text) ? { t: 'guess', text: b.text } : null;
    case 'hint':
    case 'giveup':
      return { t: what };
  }
  return null;
}

async function cards(db: D1Database, me: string): Promise<BookCard[]> {
  type Row = Parameters<typeof toBook>[0] & { artist_id: string; phase: Drawing['phase'] };
  const rows = await db
    .prepare(
      `select b.*, d.artist_id, d.phase from penpals_books b
       join penpals_drawings d on d.book_id = b.id and d.n = (select max(n) from penpals_drawings where book_id = b.id)
       where b.a_id = ? or b.b_id = ? order by b.updated_at desc limit ${MAX_BOOKS * 2}`,
    )
    .bind(me, me)
    .all<Row>();
  return rows.results.map((r) => {
    const b = toBook(r);
    const yourTurn = toAct(b, { artist: r.artist_id, phase: r.phase } as Drawing) === me;
    return { id: b.id, other: b.a === me ? b.b : b.a, yourTurn, todo: yourTurn ? (r.phase === 'guess' ? 'guess' : 'draw') : null, streak: b.streak, points: b.points, updatedAt: b.updatedAt };
  });
}

/** The book these two have, or this person's link still waiting (`other` null). */
const existing = (db: D1Database, me: string, other: string | null) =>
  (other === null
    ? db.prepare('select id from penpals_books where a_id = ? and b_id is null').bind(me)
    : db.prepare('select id from penpals_books where (a_id = ? and b_id = ?) or (a_id = ? and b_id = ?)').bind(me, other, other, me)
  ).first<{ id: string }>();

async function start(env: Env, user: WebeckeUser, sent: Record<string, unknown> | null, at: string): Promise<Response> {
  if (!sent) return bad('That didn’t make sense.');
  const invited = readInvite(sent, { max: 1, self: user.id });
  if ('error' in invited) return bad(invited.error);
  const friend = invited[0] ?? null;
  const have = await existing(env.DB, user.id, friend?.id ?? null);
  if (have) return json({ id: have.id });
  const count = await env.DB.prepare('select count(*) as n from penpals_books where a_id = ?').bind(user.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_BOOKS) return fail(`You’ve started ${MAX_BOOKS} books. That’s the most one person can.`, 429);
  const book: Book = { id: newId(), a: user.id, b: friend?.id ?? null, streak: 0, best: 0, points: 0, version: 1, createdAt: at, updatedAt: at };
  // Whoever you pick draws first, as in every game started this way; with a link, you do.
  const first = blank(1, friend?.id ?? user.id, offer(new Set(), secureRandom));
  try {
    await createBook(env.DB, book, first);
  } catch (error) {
    // Started twice at once: the other one landed.
    const other = await existing(env.DB, user.id, friend?.id ?? null);
    if (!other) throw error;
    return json({ id: other.id });
  }
  if (friend) {
    const notices = turnNotices({ game: 'penpals', before: null, after: table(book, first), mover: firstName(user), startedBy: user.id, online: new Set() });
    await sendTurnNotices(env, { game: 'penpals', ref: book.id, notices });
  }
  return json({ id: book.id }, 201);
}

async function join(env: Env, user: WebeckeUser, open: Open, at: string): Promise<Response> {
  // They share a book already: that one, and this link goes on waiting.
  const have = await existing(env.DB, user.id, open.book.a);
  if (have) return json({ id: have.id });
  let book: Book | null = null;
  try {
    book = await save(env.DB, open.book, { ...open.book, b: user.id }, open.now, null, at);
  } catch (error) {
    if (!(await existing(env.DB, user.id, open.book.a))) throw error;
  }
  if (!book) {
    const now = await readBook(env.DB, open.book.id);
    if (now && isMember(now.book, user.id)) return json({ id: now.book.id });
    // The one who sent it may have changed it (picked a word) just then: the link still works.
    return now && now.book.b === null ? fail(BUSY, 409) : fail('Someone else joined this book first.', 409);
  }
  const name = firstName(user);
  await tell(env, book, [{ userId: book.a, title: fit(`${name} joined your Pen Pals book`, 'Someone joined your Pen Pals book') }]);
  return json({ id: book.id });
}

/** One move, saved, told to both pages, and notified. Tried again if the other person changed the book meanwhile. */
async function act(env: Env, user: WebeckeUser, read: Open, n: number, m: Move, now: Date): Promise<Response> {
  let open: Open | null = read;
  for (let tries = 0; open && tries < 4; tries++) {
    const r = move(open.book, open.now, user.id, n, m, now.toISOString());
    if ('error' in r) return fail(r.error, 409);
    const next = isDone(r.drawing) ? nextDrawing(r.book, r.drawing, offer(await recentWords(env.DB, open.book.id), secureRandom)) : null;
    const book = await save(env.DB, open.book, r.book, r.drawing, next, now.toISOString());
    if (book) {
      await tell(env, book, notices(open, book, r.drawing, next, user));
      const mine = view(book, next ?? r.drawing, next ? r.drawing : open.last, user.id);
      return json(m.t === 'guess' ? { right: r.right, close: r.close ?? false, book: mine } : { book: mine });
    }
    open = await readBook(env.DB, open.book.id);
  }
  return fail(BUSY, 409);
}

/** A book as turn notifications see it. */
const table = (b: Book, d: Drawing): TurnTable => ({
  phase: b.b === null ? 'waiting' : 'playing',
  seats: [b.a, b.b].flatMap((id) => (id === null ? [] : [{ userId: id, name: '', toAct: toAct(b, d) === id, place: null }])),
});

/** Who to tell about a move. Never the word: a lock screen may be the guesser's. */
function notices(before: Open, book: Book, d: Drawing, next: Drawing | null, user: WebeckeUser): TurnNotice[] {
  const name = firstName(user);
  if (next) {
    const [named, plain] = d.phase === 'solved' ? [`${name} guessed your drawing in Pen Pals`, 'Your drawing was guessed in Pen Pals'] : d.guesses.length >= GUESSES ? [`${name} ran out of guesses in Pen Pals`, 'They ran out of guesses in Pen Pals'] : [`${name} gave up on your drawing in Pen Pals`, 'They gave up on your drawing in Pen Pals'];
    return [{ userId: d.artist, title: fit(named, plain) }];
  }
  const guesser = guesserOf(book, d);
  // The first clue written while they guess; changing it stays quiet.
  if (guesser && before.now.phase === 'guess' && d.note && !before.now.note) return [{ userId: guesser, title: fit(`${name} left you a clue in Pen Pals`, 'There’s a clue for you in Pen Pals') }];
  return turnNotices({ game: 'penpals', before: table(before.book, before.now), after: table(book, d), mover: name, online: new Set() });
}

/** Tells the open pages the book changed, and sends the notifications to whoever hasn't got it open. Never throws: it's saved already. */
async function tell(env: Env, book: Book, to: TurnNotice[] = []): Promise<void> {
  let online: string[] = [];
  try {
    online = await live(env, book.id).changed(book.version);
  } catch (error) {
    console.error('Pen Pals: telling the open pages failed; they catch up when they next look', error);
  }
  const notices = to.filter((x) => !online.includes(x.userId));
  if (notices.length) await sendTurnNotices(env, { game: 'penpals', ref: book.id, notices });
}
