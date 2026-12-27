/**
 * Pen Pals' books in the database (migrations/0042, 0043). Everything that changes a book goes
 * through `save`: its first statement moves the book from the version that was read to the
 * next, marked with this change's own stamp, and every other statement writes only if the
 * book has that stamp. So when two changes race (a double tap, both people at once), one
 * lands whole and the other writes nothing.
 */
import { guesserOf, isDone, toAct, type Book, type Drawing, type Phase } from '../../shared/penpals/game';
import type { Sketch } from '../../shared/sketch';
import { seatStatements } from '../seats';

interface BookRow {
  id: string;
  a_id: string;
  b_id: string | null;
  streak: number;
  best: number;
  points: number;
  version: number;
  created_at: string;
  updated_at: string;
}
interface DrawingRow {
  n: number;
  artist_id: string;
  phase: Phase;
  words: string;
  pick: number | null;
  sketch: string;
  guesses: string;
  hints: number;
  note: string | null;
  done_at: string | null;
}

export const toBook = (r: BookRow): Book => ({
  id: r.id,
  a: r.a_id,
  b: r.b_id,
  streak: r.streak,
  best: r.best,
  points: r.points,
  version: r.version,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
export const toDrawing = (r: DrawingRow): Drawing => ({
  n: r.n,
  artist: r.artist_id,
  phase: r.phase,
  words: JSON.parse(r.words) as string[],
  pick: r.pick,
  sketch: JSON.parse(r.sketch) as Sketch,
  guesses: JSON.parse(r.guesses) as string[],
  hints: r.hints,
  note: r.note,
  doneAt: r.done_at,
});

export interface Open {
  book: Book;
  /** The drawing being made or guessed. */
  now: Drawing;
  /** The one before it, unless it was deleted. */
  last: Drawing | null;
}

/** A book with its drawing now and the one before, or null. It doesn't check who's asking. */
export async function readBook(db: D1Database, id: string): Promise<Open | null> {
  const [book, rows] = await db.batch<BookRow & DrawingRow>([
    db.prepare('select * from penpals_books where id = ?').bind(id),
    db.prepare('select * from penpals_drawings where book_id = ? order by n desc limit 2').bind(id),
  ]);
  const [b, now, before] = [book!.results[0], rows!.results[0], rows!.results[1]];
  if (!b || !now) return null;
  return { book: toBook(b), now: toDrawing(now), last: before && before.n === now.n - 1 ? toDrawing(before) : null };
}

/** The words this pair has had lately, picked or not. */
export async function recentWords(db: D1Database, id: string): Promise<Set<string>> {
  const rows = await db.prepare('select words, pick from penpals_drawings where book_id = ? order by n desc limit 60').bind(id).all<{ words: string; pick: number | null }>();
  // The last few turns' words all, then only the ones drawn.
  return new Set(rows.results.flatMap((r, i) => (JSON.parse(r.words) as string[]).filter((_, w) => i < 10 || w === r.pick)));
}

/** A finished drawing's page, or the next drawing: everything but `sketch` is small. */
function drawingRow(db: D1Database, book: Book, d: Drawing, stamp: string): D1PreparedStatement {
  return db
    .prepare(
      `insert into penpals_drawings (book_id, n, artist_id, phase, words, pick, sketch, guesses, hints, note, created_at, done_at)
       select ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? where exists (select 1 from penpals_books where id = ? and stamp = ?)
       on conflict (book_id, n) do update set phase = excluded.phase, pick = excluded.pick, sketch = excluded.sketch,
         guesses = excluded.guesses, hints = excluded.hints, note = excluded.note, done_at = excluded.done_at`,
    )
    .bind(book.id, d.n, d.artist, d.phase, JSON.stringify(d.words), d.pick, JSON.stringify(d.sketch), JSON.stringify(d.guesses), d.hints, d.note, book.updatedAt, d.doneAt, book.id, stamp);
}

/** Its seats, for Your games: the same rows every turn-based game writes. */
function seats(db: D1Database, book: Book, now: Drawing): D1PreparedStatement[] {
  const act = toAct(book, now);
  return seatStatements(db, {
    game: 'penpals',
    ref: book.id,
    phase: book.b === null ? 'waiting' : 'playing',
    version: book.version,
    createdAt: book.createdAt,
    updatedAt: book.updatedAt,
    players: book.b === null ? 1 : 2,
    seats: [book.a, book.b].flatMap((id) => (id === null ? [] : [{ userId: id, yourMove: act === id }])),
  });
}

/** The drawing after this one: the guesser's turn to draw. */
export function nextDrawing(book: Book, done: Drawing, words: string[]): Drawing {
  return blank(done.n + 1, guesserOf(book, done)!, words);
}
export const blank = (n: number, artist: string, words: string[]): Drawing => ({ n, artist, phase: 'pick', words, pick: null, sketch: [], guesses: [], hints: 0, note: null, doneAt: null });

/** Opens a new book. Throws if the pair has one already, or this person has a link waiting (the unique indexes). */
export async function createBook(db: D1Database, book: Book, first: Drawing): Promise<void> {
  const stamp = crypto.randomUUID();
  await db.batch([
    db
      .prepare('insert into penpals_books (id, a_id, b_id, version, stamp, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?)')
      .bind(book.id, book.a, book.b, book.version, stamp, book.createdAt, book.updatedAt),
    drawingRow(db, book, first, stamp),
    ...seats(db, book, first),
  ]);
}

/**
 * Saves a change to a book read at `before`: the book, the drawing it changed, and, if
 * that finished it, the next one. Returns the book as it is now, or null if something else
 * changed it first (read it again).
 */
export async function save(db: D1Database, before: Book, after: Book, changed: Drawing, next: Drawing | null, at: string): Promise<Book | null> {
  const stamp = crypto.randomUUID();
  const book: Book = { ...after, version: before.version + 1, updatedAt: at };
  const [won] = await db.batch([
    db
      .prepare('update penpals_books set b_id = ?, streak = ?, best = ?, points = ?, version = ?, stamp = ?, updated_at = ? where id = ? and version = ?')
      .bind(book.b, book.streak, book.best, book.points, book.version, stamp, at, book.id, before.version),
    drawingRow(db, book, changed, stamp),
    ...(next ? [drawingRow(db, book, next, stamp)] : []),
    // A loser's seats carry a version already written, so they change nothing.
    ...seats(db, book, next ?? changed),
  ]);
  return won!.meta.changes ? book : null;
}

/** Deletes a finished drawing for good, both people's. False if it isn't there, or isn't finished. */
export async function deleteDrawing(db: D1Database, id: string, n: number): Promise<boolean> {
  const r = await db.prepare(`delete from penpals_drawings where book_id = ? and n = ? and phase in ('solved', 'gaveup')`).bind(id, n).run();
  return r.meta.changes > 0;
}

/** Finished drawings, newest first, before drawing `before`. */
export async function finished(db: D1Database, id: string, before: number, limit: number): Promise<Drawing[]> {
  const rows = await db
    .prepare(`select * from penpals_drawings where book_id = ? and n < ? and phase in ('solved', 'gaveup') order by n desc limit ?`)
    .bind(id, before, limit)
    .all<DrawingRow>();
  return rows.results.map(toDrawing).filter(isDone);
}
