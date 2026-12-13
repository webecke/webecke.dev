/**
 * Movies: the shared movie catalog, looking movies up on TMDB, and each couch's movies
 * with every time they watched one.
 *
 * - The catalog (`movies`) is shared like shows: anyone can add a movie, typed in or
 *   from TMDB, and a TMDB movie is only added once.
 * - Anyone on a couch can add movies and mark, re-date or unmark a viewing. Only the
 *   owner removes a movie from the couch, as with shows.
 */
import { MOVIE_POSTER_FILE, toMovieInput, toWebMovie, type MovieInput, type WebMovie } from '../shared/tmdb';
import { LIMITS, type CouchMovie, type Movie, type MovieWatch } from '../shared/types';
import { titleKey, validateMovie, validateWatchDate } from '../shared/validate';
import { loadCouch, type Ctx, type Role } from './api';
import { error, json, newId, now } from './http';
import { fetchMoviePoster, searchTmdb, tmdbMovie } from './tmdb';

const MOVIE = `select id, title, year, runtime, poster from movies`;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/* ---------- a couch's movies, for loadCouch() ---------- */

/** The two queries loadCouch() adds to its batch. */
export function couchMovieStatements(db: D1Database, couchId: string): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `select m.id, m.title, m.year, m.runtime, m.poster, cm.added_at from couch_movies cm join movies m on m.id = cm.movie_id
         where cm.couch_id = ? order by cm.added_at, m.id`,
      )
      .bind(couchId),
    db.prepare('select id, movie_id, watched_on from movie_watches where couch_id = ? order by watched_on desc, at desc').bind(couchId),
  ];
}

export function couchMovies(moviesRes: D1Result, watchesRes: D1Result): CouchMovie[] {
  const watches = new Map<string, MovieWatch[]>();
  for (const w of watchesRes.results as { id: string; movie_id: string; watched_on: string }[]) {
    const list = watches.get(w.movie_id) ?? [];
    list.push({ id: w.id, on: w.watched_on });
    watches.set(w.movie_id, list);
  }
  return (moviesRes.results as (Movie & { added_at: string })[]).map(({ added_at, ...movie }) => ({ movie, addedAt: added_at, watches: watches.get(movie.id) ?? [] }));
}

/* ---------- the catalog ---------- */

export async function searchMovies({ db }: Ctx, raw: string): Promise<Response> {
  const key = titleKey(raw.slice(0, LIMITS.title));
  const { results } = await db
    .prepare(
      `select m.id, m.title, m.year, m.runtime, m.poster, (select count(*) from couch_movies cm where cm.movie_id = m.id) as couches
       from movies m where m.title_key like ? order by (m.title_key like ?) desc, couches desc, m.title limit 30`,
    )
    .bind(`%${key}%`, `${key}%`)
    .all<Movie & { couches: number }>();
  return json({ movies: results.map((r): Movie => ({ id: r.id, title: r.title, year: r.year, runtime: r.runtime, poster: r.poster })) });
}

/** Another movie with the same name, unless both have different years. */
async function findDuplicate(db: D1Database, input: { title: string; year: number | null }): Promise<Movie | null> {
  return db
    .prepare(`${MOVIE} where title_key = ? and (year is null or ? is null or year = ?) limit 1`)
    .bind(titleKey(input.title), input.year, input.year)
    .first<Movie>();
}

const slugify = (title: string) =>
  title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'movie';

async function insertMovie({ db, user }: Ctx, input: MovieInput, tmdbId: number | null): Promise<Movie> {
  const id = `${slugify(input.title)}-${newId().slice(0, 6).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`;
  const t = now();
  await db
    .prepare(
      `insert into movies (id, title, title_key, year, runtime, poster, tmdb_id, created_by, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, input.title, titleKey(input.title), input.year, input.runtime, input.poster, tmdbId, user.id, t, t)
    .run();
  return { id, ...input };
}

/** A movie typed in by hand. */
export async function createMovie(ctx: Ctx, body: unknown): Promise<Response> {
  const input = validateMovie(body);
  if (!input.ok) return error(input.error);
  const dup = await findDuplicate(ctx.db, input.value);
  if (dup) {
    return json({ error: `${dup.title}${dup.year ? ` (${dup.year})` : ''} is already in the catalog. Add that one, or give this movie its year if it's a different one.`, existing: dup }, 409);
  }
  return json({ movie: await insertMovie(ctx, input.value, null) }, 201);
}

/* ---------- movies from TMDB ---------- */

function tmdbIdOf(raw: string): number | null {
  const n = Number(raw);
  return /^\d{1,9}$/.test(raw) && n > 0 ? n : null;
}

export async function searchWebMovies(ctx: Ctx, raw: string): Promise<Response> {
  const q = raw.trim().slice(0, LIMITS.title);
  if (!titleKey(q)) return error('Type the name of a movie to look up.');
  const found = (await searchTmdb(ctx.env.TMDB_TOKEN, q)).slice(0, 8).map((m) => toWebMovie(m)).filter((m) => titleKey(m.title));
  const movies: WebMovie[] = [];
  for (const m of found) {
    const linked = await ctx.db.prepare('select id from movies where tmdb_id = ?').bind(m.tmdbId).first<{ id: string }>();
    movies.push({ ...m, movieId: linked?.id ?? (await findDuplicate(ctx.db, m))?.id ?? null });
  }
  return json({ movies });
}

/** Puts a TMDB movie in the catalog and answers with the catalog's copy: the new one, or the one already there. */
export async function addWebMovie(ctx: Ctx, raw: string): Promise<Response> {
  const tmdbId = tmdbIdOf(raw);
  if (!tmdbId) return error("TMDB doesn't have that movie.", 404);
  const linked = await ctx.db.prepare(`${MOVIE} where tmdb_id = ?`).bind(tmdbId).first<Movie>();
  if (linked) return json({ movie: linked, created: false });

  const found = await tmdbMovie(ctx.env.TMDB_TOKEN, tmdbId);
  if (!found) return error("TMDB doesn't have that movie.", 404);
  const input = validateMovie(toMovieInput(found));
  if (!input.ok) return error(`TMDB's details for that movie are incomplete. Type it in instead.`, 422);
  const dup = await findDuplicate(ctx.db, input.value);
  if (dup) return json({ movie: dup, created: false });
  try {
    return json({ movie: await insertMovie(ctx, input.value, tmdbId), created: true }, 201);
  } catch (err) {
    // Someone else added it at the same moment: use theirs.
    const theirs = await ctx.db.prepare(`${MOVIE} where tmdb_id = ?`).bind(tmdbId).first<Movie>();
    if (theirs) return json({ movie: theirs, created: false });
    throw err;
  }
}

/** A TMDB poster, served from this site: only file names shaped like TMDB's. `large` is 500 wide. */
export async function moviePoster(file: string, large = false): Promise<Response> {
  if (!MOVIE_POSTER_FILE.test(file)) return error('Not found', 404);
  const img = await fetchMoviePoster(file, large);
  if (!img) return error('Not found', 404);
  return new Response(img.body, { headers: { 'content-type': img.type, 'cache-control': 'private, max-age=31536000, immutable' } });
}

/* ---------- movies on a couch ---------- */

const couchJson = async (ctx: Ctx, couchId: string, role: Role, status = 200) => json({ couch: await loadCouch(ctx, couchId, role) }, status);

export async function addMovieToCouch(ctx: Ctx, couchId: string, role: Role, body: unknown): Promise<Response> {
  const { db, user } = ctx;
  if (!isObj(body) || typeof body.movieId !== 'string') return error('Pick a movie.');
  const movie = await db.prepare('select id from movies where id = ?').bind(body.movieId).first();
  if (!movie) return error("That movie isn't in the catalog.", 404);
  const count = await db.prepare('select count(*) as n from couch_movies where couch_id = ?').bind(couchId).first<{ n: number }>();
  if ((count?.n ?? 0) >= LIMITS.moviesPerCouch) return error(`A couch can have up to ${LIMITS.moviesPerCouch} movies.`);
  await db.prepare('insert or ignore into couch_movies (couch_id, movie_id, added_by, added_at) values (?, ?, ?, ?)').bind(couchId, body.movieId, user.id, now()).run();
  return couchJson(ctx, couchId, role, 201);
}

export async function removeMovieFromCouch(ctx: Ctx, couchId: string, role: Role, movieId: string): Promise<Response> {
  if (role !== 'owner') return error('Only the couch owner can remove a movie.', 403);
  await ctx.db.batch([
    ctx.db.prepare('delete from movie_watches where couch_id = ? and movie_id = ?').bind(couchId, movieId),
    ctx.db.prepare('delete from couch_movies where couch_id = ? and movie_id = ?').bind(couchId, movieId),
    ctx.db.prepare(`delete from ratings where couch_id = ? and kind = 'movie' and item_id = ?`).bind(couchId, movieId),
  ]);
  return couchJson(ctx, couchId, role);
}

const onWatchDate = (body: unknown) => validateWatchDate(isObj(body) ? body.on : undefined);

/** The couch watched it (again), on a day. */
export async function addWatch(ctx: Ctx, couchId: string, role: Role, movieId: string, body: unknown): Promise<Response> {
  const { db, user } = ctx;
  const on = onWatchDate(body);
  if (!on.ok) return error(on.error);
  const row = await db
    .prepare('select (select count(*) from movie_watches where couch_id = ?1 and movie_id = ?2) as n from couch_movies where couch_id = ?1 and movie_id = ?2')
    .bind(couchId, movieId)
    .first<{ n: number }>();
  if (!row) return error("That movie isn't on this couch.", 404);
  if (row.n >= LIMITS.watchesPerMovie) return error(`You can log a movie up to ${LIMITS.watchesPerMovie} times.`);
  await db
    .prepare('insert into movie_watches (id, couch_id, movie_id, watched_on, by_user, at) values (?, ?, ?, ?, ?, ?)')
    .bind(newId(), couchId, movieId, on.value, user.id, now())
    .run();
  return couchJson(ctx, couchId, role, 201);
}

export async function changeWatch(ctx: Ctx, couchId: string, role: Role, movieId: string, watchId: string, body: unknown): Promise<Response> {
  const on = onWatchDate(body);
  if (!on.ok) return error(on.error);
  const res = await ctx.db
    .prepare('update movie_watches set watched_on = ? where id = ? and couch_id = ? and movie_id = ?')
    .bind(on.value, watchId, couchId, movieId)
    .run();
  if (!res.meta.changes) return error('That viewing is gone. Reload and try again.', 404);
  return couchJson(ctx, couchId, role);
}

export async function removeWatch(ctx: Ctx, couchId: string, role: Role, movieId: string, watchId: string): Promise<Response> {
  await ctx.db.prepare('delete from movie_watches where id = ? and couch_id = ? and movie_id = ?').bind(watchId, couchId, movieId).run();
  return couchJson(ctx, couchId, role);
}
