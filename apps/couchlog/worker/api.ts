/**
 * The API under /api/*. Everything needs a signed-in person (the app is public so anyone
 * can sign in, but nothing here works without a sign-in).
 *
 * - The catalog (`shows`) is shared by everyone: anyone can add a show; the person who
 *   added it, and admins, can change it.
 * - A couch is a room. Only its members can see or change it. Anyone on it can mark
 *   episodes, add shows, make plans and pick the current show. The owner renames it,
 *   adds and removes people, removes shows and deletes it.
 * - People are keyed by user.id. Email is used only to match the owner's invites.
 * - /api/web/shows looks shows up on TVmaze, so a show can join the catalog, episode
 *   titles and all, in one tap (worker/tvmaze.ts). /api/posters serves TVmaze's posters
 *   from this site.
 * - The home (worker/history.ts): /api/couches/<id>/history is the couch's
 *   watch history for its diary and stats; /api/couches/<id>/ratings and
 *   /episode-ratings are each person's stars for shows, movies and episodes.
 * - Movies (worker/movies.ts): /api/movies is the movie catalog, /api/web/movies looks
 *   movies up on TMDB, /api/movie-posters serves TMDB's posters, and
 *   /api/couches/<id>/movies is a couch's movies and each time they watched one.
 * - Finding couches (worker/sharing.ts): an owner can make a couch findable by people in
 *   a group with them (invite or open). /api/discover lists those couches,
 *   /api/couches/<id>/join joins or asks to join, and /api/couches/<id>/requests/<user>
 *   is the owner saying yes or no.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { LIMITS, type Couch, type CouchShow, type CouchSummary, type Member, type Plan, type Season, type Show, type ShowSummary, type Watched } from '../shared/types';
import { POSTER_PATH, runtimeOf, toShowInput, toWebShow, type WebShow } from '../shared/tvmaze';
import { normalizeEmail, titleKey, validateColor, validateCouchName, validatePlan, validateShow, validateVisibility, type ShowInput } from '../shared/validate';
import type { Env } from './env';
import { couchEpisodeRatings, couchRatings, episodeRatingStatement, history, ratingStatement, setEpisodeRating, setRating } from './history';
import { error, json, newId, noContent, now, readJson } from './http';
import { addMovieToCouch, addWatch, addWebMovie, changeWatch, couchMovies, couchMovieStatements, createMovie, moviePoster, removeMovieFromCouch, removeWatch, searchMovies, searchWebMovies } from './movies';
import { answerRequest, cancelRequest, findCouches, joinCouch, saveGroupsStatements } from './sharing';
import { TmdbNotSetUp, TmdbUnavailable } from './tmdb';
import { fetchPoster, searchTvmaze, tvmazeShow, TvmazeUnavailable } from './tvmaze';

export type Role = 'owner' | 'member';
export type Ctx = { env: Env; db: D1Database; user: WebeckeUser };

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  if (!user) return error('Sign in first.', 401);
  const ctx: Ctx = { env, db: env.DB, user };
  const { pathname } = new URL(request.url);
  const m = request.method;
  const parts = pathname.replace(/\/+$/, '').split('/').slice(2).map(safeDecode);
  if (parts.some((p) => p === null)) return error('Not found', 404);
  const [a, b, c, d, e, f] = parts as string[];
  if (parts.length > 6) return error('Not found', 404);

  try {
    if (a === 'me' && !b && m === 'GET') return await me(ctx);
    if (a === 'discover' && !b && m === 'GET') return await findCouches(ctx);

    if (a === 'shows') {
      if (!b && m === 'GET') return await searchShows(ctx, new URL(request.url).searchParams.get('q') ?? '');
      if (!b && m === 'POST') return await createShow(ctx, await readJson(request));
      if (b && !c && m === 'GET') return await getShow(ctx, b);
      if (b && !c && m === 'PUT') return await updateShow(ctx, b, await readJson(request));
    }

    if (a === 'posters' && b === 'large' && c && d && !e && m === 'GET') return await poster(`${c}/${d}`, true);
    if (a === 'posters' && b && c && !d && m === 'GET') return await poster(`${b}/${c}`);
    if (a === 'movie-posters' && b === 'large' && c && !d && m === 'GET') return await moviePoster(c, true);
    if (a === 'movie-posters' && b && !c && m === 'GET') return await moviePoster(b);

    if (a === 'movies' && !b) {
      if (m === 'GET') return await searchMovies(ctx, new URL(request.url).searchParams.get('q') ?? '');
      if (m === 'POST') return await createMovie(ctx, await readJson(request));
    }
    if (a === 'web' && b === 'movies') {
      if (!c && m === 'GET') return await searchWebMovies(ctx, new URL(request.url).searchParams.get('q') ?? '');
      if (c && !d && m === 'POST') return await addWebMovie(ctx, c);
    }

    if (a === 'web' && b === 'shows') {
      if (!c && m === 'GET') return await searchWeb(ctx, new URL(request.url).searchParams.get('q') ?? '');
      if (c && !d && m === 'GET') return await webShow(c);
      if (c && !d && m === 'POST') return await addFromWeb(ctx, c);
    }

    if (a === 'couches') {
      if (!b && m === 'POST') return await createCouch(ctx, await readJson(request));
      if (!b) return error('Not found', 404);
      // Joining comes before the member check: the person isn't on the couch yet.
      if (c === 'join' && !d && m === 'POST') return await joinCouch(ctx, b);
      if (c === 'join' && !d && m === 'DELETE') return await cancelRequest(ctx, b);
      const role = await roleIn(ctx, b);
      if (!role) return error("That couch doesn't exist, or you're not on it.", 404);

      if (!c && m === 'GET') return json({ couch: await loadCouch(ctx, b, role) });
      if (!c && m === 'PATCH') return await patchCouch(ctx, b, role, await readJson(request));
      if (!c && m === 'DELETE') return await deleteCouch(ctx, b, role);
      if (c === 'invites' && !d && m === 'POST') return await invite(ctx, b, role, await readJson(request));
      if (c === 'invites' && d && !e && m === 'DELETE') return await uninvite(ctx, b, role, d);
      if (c === 'members' && !d && m === 'POST') return await addMember(ctx, b, role, await readJson(request));
      if (c === 'members' && d && !e && m === 'DELETE') return await removeMember(ctx, b, role, d);
      if (c === 'requests' && d && !e && m === 'POST') return await answerRequest(ctx, b, role, d, true);
      if (c === 'requests' && d && !e && m === 'DELETE') return await answerRequest(ctx, b, role, d, false);
      if (c === 'import' && !d && m === 'POST') return await importOld(ctx, b, await readJson(request));
      if (c === 'shows' && !d && m === 'POST') return await addToCouch(ctx, b, await readJson(request));
      if (c === 'shows' && d && !e && m === 'PATCH') return await patchCouchShow(ctx, b, d, await readJson(request));
      if (c === 'shows' && d && !e && m === 'DELETE') return await removeFromCouch(ctx, b, role, d);
      if (c === 'shows' && d && e === 'watched' && !f && m === 'POST') return await markWatched(ctx, b, d, await readJson(request));
      if (c === 'history' && !d && m === 'GET') return await history(ctx, b);
      if (c === 'ratings' && !d && m === 'PUT') return await setRating(ctx, b, await readJson(request));
      if (c === 'episode-ratings' && !d && m === 'PUT') return await setEpisodeRating(ctx, b, await readJson(request));
      if (c === 'movies' && !d && m === 'POST') return await addMovieToCouch(ctx, b, role, await readJson(request));
      if (c === 'movies' && d && !e && m === 'DELETE') return await removeMovieFromCouch(ctx, b, role, d);
      if (c === 'movies' && d && e === 'watches' && !f && m === 'POST') return await addWatch(ctx, b, role, d, await readJson(request));
      if (c === 'movies' && d && e === 'watches' && f && m === 'PATCH') return await changeWatch(ctx, b, role, d, f, await readJson(request));
      if (c === 'movies' && d && e === 'watches' && f && m === 'DELETE') return await removeWatch(ctx, b, role, d, f);
    }
  } catch (err) {
    if (err instanceof TmdbNotSetUp) return error("Looking up movies isn't set up yet. Type the movie in instead.", 503);
    if (err instanceof TmdbUnavailable) {
      console.error('tmdb', pathname, err.message);
      return error("Couldn't reach TMDB just now. Try again in a minute, or type the movie in.", 502);
    }
    if (err instanceof TvmazeUnavailable) {
      console.error('tvmaze', pathname, err.message);
      return error("Couldn't reach TVmaze just now. Try again in a minute, or add the show by hand.", 502);
    }
    console.error('api error', pathname, err);
    return error('Something went wrong on our end. Try again in a moment.', 500);
  }
  return error('Not found', 404);
}

function safeDecode(s: string): string | null {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'My';

/* ---------- people and couches ---------- */

export async function roleIn({ db, user }: Ctx, couchId: string): Promise<Role | null> {
  const row = await db.prepare('select role from couch_members where couch_id = ? and user_id = ?').bind(couchId, user.id).first<{ role: Role }>();
  return row?.role ?? null;
}

/** Each person's own couch has an id made from their user id, so making it twice at once can't make two. */
async function homeCouchId(userId: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('couchlog-home:' + userId)));
  return 'home-' + btoa(String.fromCharCode(...hash.slice(0, 12))).replace(/\+/g, '-').replace(/\//g, '_');
}

async function listCouches({ db, user }: Ctx): Promise<CouchSummary[]> {
  const { results } = await db
    .prepare(
      `select c.id, c.name, m.role, (select count(*) from couch_members x where x.couch_id = c.id) as people,
         case when m.role = 'owner' then (select count(*) from couch_requests r where r.couch_id = c.id) else 0 end as requests
       from couch_members m join couches c on c.id = m.couch_id
       where m.user_id = ? order by c.created_at, c.id`,
    )
    .bind(user.id)
    .all<CouchSummary>();
  return results;
}

/**
 * Who's signed in and their couches. Joins any couches they were added to by email,
 * keeps their name, picture and groups current, and makes their own couch on the first
 * visit.
 */
async function me(ctx: Ctx): Promise<Response> {
  const { db, user } = ctx;
  const t = now();
  const email = normalizeEmail(user.email);
  const statements: D1PreparedStatement[] = [
    db.prepare('update couch_members set name = ?, picture = ? where user_id = ?').bind(user.name, user.picture, user.id),
  ];
  if (email.ok) {
    statements.push(
      db
        .prepare(
          `insert or ignore into couch_members (couch_id, user_id, name, picture, role, joined_at)
           select i.couch_id, ?, ?, ?, 'member', ? from couch_invites i join couches c on c.id = i.couch_id where i.email = ?`,
        )
        .bind(user.id, user.name, user.picture, t, email.value),
      db.prepare('delete from couch_invites where email = ?').bind(email.value),
    );
  }
  statements.push(
    // Anything they asked to join and are on now (added another way) needs no answer.
    db.prepare('delete from couch_requests where user_id = ? and couch_id in (select couch_id from couch_members where user_id = ?)').bind(user.id, user.id),
    ...saveGroupsStatements(db, user),
  );
  await db.batch(statements);

  let couches = await listCouches(ctx);
  if (!couches.length) {
    const id = await homeCouchId(user.id);
    await db.batch([
      // Your own first couch starts private; couches you start later start as invite.
      db.prepare(`insert or ignore into couches (id, name, owner_id, created_at, visibility) values (?, ?, ?, ?, 'private')`).bind(id, `${firstName(user.name)}'s couch`, user.id, t),
      db
        .prepare(`insert or ignore into couch_members (couch_id, user_id, name, picture, role, joined_at) values (?, ?, ?, ?, 'owner', ?)`)
        .bind(id, user.id, user.name, user.picture, t),
    ]);
    couches = await listCouches(ctx);
  }
  return json({ couches });
}

async function createCouch(ctx: Ctx, body: unknown): Promise<Response> {
  const { db, user } = ctx;
  const name = validateCouchName(isObj(body) ? body.name : undefined);
  if (!name.ok) return error(name.error);
  const count = await db.prepare('select count(*) as n from couch_members where user_id = ?').bind(user.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= LIMITS.couchesPerPerson) return error(`You can be on up to ${LIMITS.couchesPerPerson} couches.`);
  const id = newId();
  const t = now();
  await db.batch([
    db.prepare(`insert into couches (id, name, owner_id, created_at, visibility) values (?, ?, ?, ?, 'invite')`).bind(id, name.value, user.id, t),
    db
      .prepare(`insert into couch_members (couch_id, user_id, name, picture, role, joined_at) values (?, ?, ?, ?, 'owner', ?)`)
      .bind(id, user.id, user.name, user.picture, t),
  ]);
  return json({ couch: { id, name: name.value, role: 'owner', people: 1, requests: 0 } satisfies CouchSummary }, 201);
}

interface CouchShowRow {
  show_id: string;
  title: string;
  year: number | null;
  seasons: string;
  created_by: string | null;
  poster: string | null;
  color: string;
  plan: string | null;
  added_at: string;
  queued: number;
}

export async function loadCouch(ctx: Ctx, couchId: string, role: Role): Promise<Couch> {
  const { db, user } = ctx;
  const [couchRes, membersRes, invitesRes, requestsRes, showsRes, watchedRes, ratingsRes, episodeRatingsRes, moviesRes, movieWatchesRes] = await db.batch([
    db.prepare('select id, name, visibility, current_show_id from couches where id = ?').bind(couchId),
    db.prepare(`select user_id, name, picture, role from couch_members where couch_id = ? order by role = 'owner' desc, joined_at`).bind(couchId),
    db.prepare('select email from couch_invites where couch_id = ? order by created_at').bind(couchId),
    db.prepare('select user_id from couch_requests where couch_id = ? order by created_at, user_id').bind(couchId),
    db
      .prepare(
        `select cs.show_id, s.title, s.year, s.seasons, s.created_by, s.poster, cs.color, cs.plan, cs.added_at, cs.queued
         from couch_shows cs join shows s on s.id = cs.show_id where cs.couch_id = ? order by cs.added_at, cs.show_id`,
      )
      .bind(couchId),
    db.prepare('select show_id, season, episode from watched where couch_id = ? order by season, episode').bind(couchId),
    ratingStatement(db, couchId),
    episodeRatingStatement(db, couchId),
    ...couchMovieStatements(db, couchId),
  ]);
  const couch = couchRes!.results[0] as { id: string; name: string; visibility: Couch['visibility']; current_show_id: string | null };
  const watchedBy = new Map<string, Watched>();
  for (const r of watchedRes!.results as { show_id: string; season: number; episode: number }[]) {
    const w = watchedBy.get(r.show_id) ?? {};
    (w['s' + r.season] ??= []).push(r.episode);
    watchedBy.set(r.show_id, w);
  }
  const shows: CouchShow[] = (showsRes!.results as unknown as CouchShowRow[]).map((r) => ({
    show: { id: r.show_id, title: r.title, year: r.year, seasons: JSON.parse(r.seasons) as Season[], poster: r.poster, canEdit: canEditShow(user, r.created_by) },
    color: r.color,
    plan: r.plan ? (JSON.parse(r.plan) as Plan) : null,
    watched: watchedBy.get(r.show_id) ?? {},
    addedAt: r.added_at,
    queued: !!r.queued,
  }));
  const members: Member[] = (membersRes!.results as { user_id: string; name: string; picture: string | null; role: Role }[]).map((r) => ({
    userId: r.user_id,
    name: r.name,
    picture: r.picture,
    role: r.role,
  }));
  return {
    id: couch.id,
    name: couch.name,
    role,
    visibility: couch.visibility,
    currentShowId: couch.current_show_id,
    members,
    // Only the owner manages invites and requests, so only the owner sees them.
    invites: role === 'owner' ? (invitesRes!.results as { email: string }[]).map((r) => r.email) : [],
    requests: role === 'owner' ? (requestsRes!.results as { user_id: string }[]).map((r) => r.user_id) : [],
    shows,
    movies: couchMovies(moviesRes!, movieWatchesRes!),
    ratings: couchRatings(ratingsRes!),
    episodeRatings: couchEpisodeRatings(episodeRatingsRes!),
  };
}

async function patchCouch(ctx: Ctx, couchId: string, role: Role, body: unknown): Promise<Response> {
  const { db } = ctx;
  if (!isObj(body)) return error('Send what to change.');
  if ('name' in body) {
    if (role !== 'owner') return error('Only the couch owner can rename it.', 403);
    const name = validateCouchName(body.name);
    if (!name.ok) return error(name.error);
    await db.prepare('update couches set name = ? where id = ?').bind(name.value, couchId).run();
  }
  if ('visibility' in body) {
    if (role !== 'owner') return error('Only the couch owner can change who can find it.', 403);
    const visibility = validateVisibility(body.visibility);
    if (!visibility.ok) return error(visibility.error);
    const statements = [db.prepare('update couches set visibility = ? where id = ?').bind(visibility.value, couchId)];
    // Nobody can find a private couch, so nobody is left waiting on one.
    if (visibility.value === 'private') statements.push(db.prepare('delete from couch_requests where couch_id = ?').bind(couchId));
    await db.batch(statements);
  }
  if ('currentShowId' in body) {
    const sid = body.currentShowId;
    if (sid === null) {
      await db.prepare('update couches set current_show_id = null where id = ?').bind(couchId).run();
    } else if (typeof sid === 'string') {
      // Only a show that's on this couch.
      const res = await db
        .prepare('update couches set current_show_id = ? where id = ? and exists (select 1 from couch_shows where couch_id = ? and show_id = ?)')
        .bind(sid, couchId, couchId, sid)
        .run();
      if (!res.meta.changes) return error("That show isn't on this couch.");
    } else return error('Pick a show.');
  }
  return json({ couch: await loadCouch(ctx, couchId, role) });
}

async function deleteCouch({ db }: Ctx, couchId: string, role: Role): Promise<Response> {
  if (role !== 'owner') return error('Only the couch owner can delete it.', 403);
  await db.batch([
    db.prepare('delete from watched where couch_id = ?').bind(couchId),
    db.prepare('delete from couch_shows where couch_id = ?').bind(couchId),
    db.prepare('delete from movie_watches where couch_id = ?').bind(couchId),
    db.prepare('delete from couch_movies where couch_id = ?').bind(couchId),
    db.prepare('delete from ratings where couch_id = ?').bind(couchId),
    db.prepare('delete from episode_ratings where couch_id = ?').bind(couchId),
    db.prepare('delete from couch_invites where couch_id = ?').bind(couchId),
    db.prepare('delete from couch_requests where couch_id = ?').bind(couchId),
    db.prepare('delete from couch_members where couch_id = ?').bind(couchId),
    db.prepare('delete from couches where id = ?').bind(couchId),
  ]);
  return noContent();
}

export async function roomFor(db: D1Database, couchId: string): Promise<boolean> {
  const counts = await db
    .prepare('select (select count(*) from couch_members where couch_id = ?) + (select count(*) from couch_invites where couch_id = ?) as n')
    .bind(couchId, couchId)
    .first<{ n: number }>();
  return (counts?.n ?? 0) < LIMITS.peoplePerCouch;
}

/** A webecke.dev account id, as the SDK's people search gives it. */
const PERSON_ID = /^[\x21-\x7e]{1,100}$/;

/**
 * The owner adds someone they found with the SDK's people search (`usePeopleSearch`), by
 * their account id. They're on the couch at once. Their name and picture come from the
 * SDK on the page; the copy here is filled in the next time they open Couch Log.
 */
async function addMember(ctx: Ctx, couchId: string, role: Role, body: unknown): Promise<Response> {
  const { db, user } = ctx;
  if (role !== 'owner') return error('Only the couch owner can add people.', 403);
  const userId = isObj(body) ? body.userId : undefined;
  if (typeof userId !== 'string' || !PERSON_ID.test(userId)) return error('Pick someone to add.');
  if (userId === user.id) return error("You're already on this couch.");
  const already = await db.prepare('select 1 from couch_members where couch_id = ? and user_id = ?').bind(couchId, userId).first();
  if (!already) {
    if (!(await roomFor(db, couchId))) return error(`A couch can have up to ${LIMITS.peoplePerCouch} people.`);
    await db.batch([
      db.prepare(`insert or ignore into couch_members (couch_id, user_id, name, picture, role, joined_at) values (?, ?, '', null, 'member', ?)`).bind(couchId, userId, now()),
      db.prepare('delete from couch_requests where couch_id = ? and user_id = ?').bind(couchId, userId),
    ]);
  }
  return json({ couch: await loadCouch(ctx, couchId, role) }, already ? 200 : 201);
}

async function invite(ctx: Ctx, couchId: string, role: Role, body: unknown): Promise<Response> {
  const { db, user } = ctx;
  if (role !== 'owner') return error('Only the couch owner can add people.', 403);
  const email = normalizeEmail(isObj(body) ? body.email : undefined);
  if (!email.ok) return error(email.error);
  if (email.value === user.email.toLowerCase()) return error("You're already on this couch.");
  if (!(await roomFor(db, couchId))) return error(`A couch can have up to ${LIMITS.peoplePerCouch} people.`);
  await db
    .prepare('insert or ignore into couch_invites (couch_id, email, invited_by, created_at) values (?, ?, ?, ?)')
    .bind(couchId, email.value, user.id, now())
    .run();
  return json({ couch: await loadCouch(ctx, couchId, role) }, 201);
}

async function uninvite(ctx: Ctx, couchId: string, role: Role, rawEmail: string): Promise<Response> {
  if (role !== 'owner') return error('Only the couch owner can change who\'s on it.', 403);
  await ctx.db.prepare('delete from couch_invites where couch_id = ? and email = ?').bind(couchId, rawEmail.trim().toLowerCase()).run();
  return json({ couch: await loadCouch(ctx, couchId, role) });
}

/** The owner removes someone, or a member leaves (userId is their own). */
async function removeMember(ctx: Ctx, couchId: string, role: Role, userId: string): Promise<Response> {
  const { db, user } = ctx;
  const self = userId === user.id;
  if (self && role === 'owner') return error("The owner can't leave their couch. Delete it instead.");
  if (!self && role !== 'owner') return error('Only the couch owner can remove people.', 403);
  // `role = 'member'`: the owner can never be removed. Their stars go with them.
  await db.batch([
    db.prepare(`delete from couch_members where couch_id = ? and user_id = ? and role = 'member'`).bind(couchId, userId),
    db.prepare('delete from ratings where couch_id = ? and user_id = ?').bind(couchId, userId),
    db.prepare('delete from episode_ratings where couch_id = ? and user_id = ?').bind(couchId, userId),
  ]);
  return self ? noContent() : json({ couch: await loadCouch(ctx, couchId, role) });
}

/* ---------- shows on a couch ---------- */

async function addToCouch(ctx: Ctx, couchId: string, body: unknown): Promise<Response> {
  const { db, user } = ctx;
  if (!isObj(body) || typeof body.showId !== 'string') return error('Pick a show.');
  const color = validateColor(body.color);
  if (!color.ok) return error(color.error);
  const show = await db.prepare('select id from shows where id = ?').bind(body.showId).first();
  if (!show) return error("That show isn't in the catalog.", 404);
  if ('queued' in body && typeof body.queued !== 'boolean') return error('Say whether it goes on the watchlist.');
  const queued = body.queued === true;
  const count = await db.prepare('select count(*) as n from couch_shows where couch_id = ?').bind(couchId).first<{ n: number }>();
  if ((count?.n ?? 0) >= LIMITS.showsPerCouch) return error(`A couch can have up to ${LIMITS.showsPerCouch} shows.`);
  const statements = [
    db
      .prepare('insert or ignore into couch_shows (couch_id, show_id, color, plan, added_by, added_at, queued) values (?, ?, ?, null, ?, ?, ?)')
      .bind(couchId, body.showId, color.value, user.id, now(), queued ? 1 : 0),
  ];
  // The first show on a couch becomes the one they're watching, unless it's for later.
  if (!queued) statements.push(db.prepare('update couches set current_show_id = ? where id = ? and current_show_id is null').bind(body.showId, couchId));
  await db.batch(statements);
  return json({ couch: await loadCouch(ctx, couchId, (await roleIn(ctx, couchId))!) }, 201);
}

async function couchShowSeasons(db: D1Database, couchId: string, showId: string): Promise<Season[] | null> {
  const row = await db
    .prepare('select s.seasons from couch_shows cs join shows s on s.id = cs.show_id where cs.couch_id = ? and cs.show_id = ?')
    .bind(couchId, showId)
    .first<{ seasons: string }>();
  return row ? (JSON.parse(row.seasons) as Season[]) : null;
}

async function patchCouchShow({ db }: Ctx, couchId: string, showId: string, body: unknown): Promise<Response> {
  if (!isObj(body)) return error('Send what to change.');
  const seasons = await couchShowSeasons(db, couchId, showId);
  if (!seasons) return error("That show isn't on this couch.", 404);
  const statements: D1PreparedStatement[] = [];
  if ('color' in body) {
    const color = validateColor(body.color);
    if (!color.ok) return error(color.error);
    statements.push(db.prepare('update couch_shows set color = ? where couch_id = ? and show_id = ?').bind(color.value, couchId, showId));
  }
  let plan: Plan | null | undefined;
  if ('plan' in body) {
    const total = seasons.reduce((n, s) => n + s.episodes.length, 0);
    const p = validatePlan(body.plan, total);
    if (!p.ok) return error(p.error);
    plan = p.value;
    statements.push(db.prepare('update couch_shows set plan = ? where couch_id = ? and show_id = ?').bind(plan ? JSON.stringify(plan) : null, couchId, showId));
  }
  if ('queued' in body) {
    if (typeof body.queued !== 'boolean') return error('Say whether it goes on the watchlist.');
    statements.push(db.prepare('update couch_shows set queued = ? where couch_id = ? and show_id = ?').bind(body.queued ? 1 : 0, couchId, showId));
  }
  if (statements.length) await db.batch(statements);
  return json({ ok: true, ...(plan !== undefined ? { plan } : {}) });
}

async function removeFromCouch({ db }: Ctx, couchId: string, role: Role, showId: string): Promise<Response> {
  if (role !== 'owner') return error('Only the couch owner can remove a show.', 403);
  await db.batch([
    db.prepare('delete from watched where couch_id = ? and show_id = ?').bind(couchId, showId),
    db.prepare('delete from couch_shows where couch_id = ? and show_id = ?').bind(couchId, showId),
    db.prepare('update couches set current_show_id = null where id = ? and current_show_id = ?').bind(couchId, showId),
    db.prepare(`delete from ratings where couch_id = ? and kind = 'show' and item_id = ?`).bind(couchId, showId),
    db.prepare('delete from episode_ratings where couch_id = ? and show_id = ?').bind(couchId, showId),
  ]);
  return noContent();
}

async function readWatched(db: D1Database, couchId: string, showId: string): Promise<Watched> {
  const { results } = await db
    .prepare('select season, episode from watched where couch_id = ? and show_id = ? order by season, episode')
    .bind(couchId, showId)
    .all<{ season: number; episode: number }>();
  const w: Watched = {};
  for (const r of results) (w['s' + r.season] ??= []).push(r.episode);
  return w;
}

/** Marks or unmarks episodes of one season: { season: 1, episodes: [3] or [1..22], watched: true }. */
async function markWatched({ db, user }: Ctx, couchId: string, showId: string, body: unknown): Promise<Response> {
  if (!isObj(body) || typeof body.watched !== 'boolean' || !Array.isArray(body.episodes)) return error('Say which episodes.');
  const seasons = await couchShowSeasons(db, couchId, showId);
  if (!seasons) return error("That show isn't on this couch.", 404);
  const season = Number(body.season);
  if (!Number.isInteger(season) || season < 1 || season > seasons.length) return error('That season isn\'t in this show.');
  const n = seasons[season - 1]!.episodes.length;
  const eps = [...new Set(body.episodes as unknown[])];
  if (!eps.length || eps.length > n || !eps.every((e) => Number.isInteger(e) && (e as number) >= 1 && (e as number) <= n)) {
    return error("Those episodes aren't in this season.");
  }
  // One statement either way (D1 caps the values bound to a statement, so the list goes as JSON).
  if (body.watched) {
    await db
      .prepare(
        `insert or ignore into watched (couch_id, show_id, season, episode, by_user, at)
         select ?, ?, ?, value, ?, ? from json_each(?)`,
      )
      .bind(couchId, showId, season, user.id, now(), JSON.stringify(eps))
      .run();
  } else {
    // An episode no longer watched can't keep its ratings.
    await db.batch(
      ['watched', 'episode_ratings'].map((table) =>
        db.prepare(`delete from ${table} where couch_id = ? and show_id = ? and season = ? and episode in (select value from json_each(?))`).bind(couchId, showId, season, JSON.stringify(eps)),
      ),
    );
  }
  return json({ watched: await readWatched(db, couchId, showId) });
}

/* ---------- the catalog ---------- */

const canEditShow = (user: WebeckeUser, createdBy: string | null) => user.role === 'admin' || (createdBy !== null && createdBy === user.id);

interface ShowRow {
  id: string;
  title: string;
  year: number | null;
  seasons: string;
  created_by: string | null;
  poster: string | null;
}

function toShow(user: WebeckeUser, r: ShowRow): Show {
  return { id: r.id, title: r.title, year: r.year, seasons: JSON.parse(r.seasons) as Season[], poster: r.poster, canEdit: canEditShow(user, r.created_by) };
}

async function searchShows({ db }: Ctx, q: string): Promise<Response> {
  const key = titleKey(q.slice(0, LIMITS.title));
  const { results } = await db
    .prepare(
      `select s.id, s.title, s.year, json_array_length(s.seasons) as seasonCount, s.episode_count as episodeCount, s.poster,
         (select count(*) from couch_shows cs where cs.show_id = s.id) as couches
       from shows s where s.title_key like ? order by (s.title_key like ?) desc, couches desc, s.title limit 30`,
    )
    .bind(`%${key}%`, `${key}%`)
    .all<ShowSummary & { couches: number }>();
  return json({ shows: results.map(({ couches: _, ...s }) => s) });
}

async function getShow({ db, user }: Ctx, id: string): Promise<Response> {
  const row = await db.prepare('select id, title, year, seasons, created_by, poster from shows where id = ?').bind(id).first<ShowRow>();
  return row ? json({ show: toShow(user, row) }) : error("That show isn't in the catalog.", 404);
}

/** Another show with the same name, unless both have different years. */
async function findDuplicate(db: D1Database, input: ShowInput, exceptId?: string): Promise<ShowSummary | null> {
  const row = await db
    .prepare(
      `select id, title, year, json_array_length(seasons) as seasonCount, episode_count as episodeCount, poster from shows
       where title_key = ? and id != ? and (year is null or ? is null or year = ?) limit 1`,
    )
    .bind(titleKey(input.title), exceptId ?? '', input.year, input.year)
    .first<ShowSummary>();
  return row ?? null;
}

const slugify = (title: string) =>
  title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'show';

async function insertShow(db: D1Database, user: WebeckeUser, input: ShowInput, tvmazeId: number | null = null, runtime: number | null = null): Promise<string> {
  const id = `${slugify(input.title)}-${newId().slice(0, 6).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`;
  const t = now();
  await db
    .prepare(
      `insert into shows (id, title, title_key, year, seasons, episode_count, created_by, created_at, updated_at, tvmaze_id, poster, runtime)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, input.title, titleKey(input.title), input.year, JSON.stringify(input.seasons), input.seasons.reduce((n, s) => n + s.episodes.length, 0), user.id, t, t, tvmazeId, input.poster ?? null, runtime)
    .run();
  return id;
}

async function createShow({ db, user }: Ctx, body: unknown): Promise<Response> {
  const input = validateShow(body);
  if (!input.ok) return error(input.error);
  const dup = await findDuplicate(db, input.value);
  if (dup) {
    return json({ error: `${dup.title}${dup.year ? ` (${dup.year})` : ''} is already in the catalog. Add that one, or give this show its year if it's a different one.`, existing: dup }, 409);
  }
  const id = await insertShow(db, user, input.value);
  return json({ show: { id, ...input.value, poster: input.value.poster ?? null, canEdit: true } satisfies Show }, 201);
}

async function updateShow({ db, user }: Ctx, id: string, body: unknown): Promise<Response> {
  const row = await db.prepare('select created_by, poster from shows where id = ?').bind(id).first<{ created_by: string | null; poster: string | null }>();
  if (!row) return error("That show isn't in the catalog.", 404);
  if (!canEditShow(user, row.created_by)) return error('Only the person who added this show can change it.', 403);
  const input = validateShow(body);
  if (!input.ok) return error(input.error);
  const dup = await findDuplicate(db, input.value, id);
  if (dup) return json({ error: `${dup.title}${dup.year ? ` (${dup.year})` : ''} is already in the catalog.`, existing: dup }, 409);
  const v = input.value;
  // Left out means "keep the poster it has".
  const poster = v.poster === undefined ? row.poster : v.poster;
  await db
    .prepare('update shows set title = ?, title_key = ?, year = ?, seasons = ?, episode_count = ?, poster = ?, updated_at = ? where id = ?')
    .bind(v.title, titleKey(v.title), v.year, JSON.stringify(v.seasons), v.seasons.reduce((n, s) => n + s.episodes.length, 0), poster, now(), id)
    .run();
  return json({ show: { id, ...v, poster, canEdit: true } satisfies Show });
}

/* ---------- shows from TVmaze ---------- */

const SUMMARY = `select id, title, year, json_array_length(seasons) as seasonCount, episode_count as episodeCount, poster from shows`;

/**
 * A TVmaze poster, served from this site: only paths shaped like TVmaze's poster images,
 * so this can't be used to fetch anything else. Posters never change at an address, so
 * phones may keep them. `large` is the same poster as big as TVmaze has it.
 */
async function poster(path: string, large = false): Promise<Response> {
  if (!POSTER_PATH.test(path)) return error('Not found', 404);
  const img = await fetchPoster(path, large);
  if (!img) return error('Not found', 404);
  return new Response(img.body, { headers: { 'content-type': img.type, 'cache-control': 'private, max-age=31536000, immutable' } });
}

/** A TVmaze show id from the path, or null. */
function tvmazeIdOf(raw: string): number | null {
  const n = Number(raw);
  return /^\d{1,9}$/.test(raw) && n > 0 ? n : null;
}

/** The catalog's copy of a TVmaze show: one added from it, or one with the same name and year. */
async function catalogCopy(db: D1Database, web: { tvmazeId: number; title: string; year: number | null }): Promise<ShowSummary | null> {
  const linked = await db.prepare(`${SUMMARY} where tvmaze_id = ?`).bind(web.tvmazeId).first<ShowSummary>();
  return linked ?? (await findDuplicate(db, { title: web.title, year: web.year, seasons: [] }));
}

async function searchWeb({ db }: Ctx, raw: string): Promise<Response> {
  const q = raw.trim().slice(0, LIMITS.title);
  if (!titleKey(q)) return error('Type the name of a show to look up.');
  const found = (await searchTvmaze(q)).slice(0, 8).map((s) => toWebShow(s)).filter((s) => titleKey(s.title));
  const shows: WebShow[] = [];
  for (const s of found) shows.push({ ...s, showId: (await catalogCopy(db, s))?.id ?? null });
  return json({ shows });
}

/** A TVmaze show as a catalog show, for filling in the show editor. Nothing is saved. */
async function webShow(raw: string): Promise<Response> {
  const id = tvmazeIdOf(raw);
  const show = id ? await tvmazeShow(id) : null;
  if (!show) return error("TVmaze doesn't have that show.", 404);
  const input = toShowInput(show);
  if (!input.seasons.length) return error(`TVmaze doesn't list any episodes for ${input.title} yet.`, 422);
  return json({ show: input });
}

/**
 * Puts a TVmaze show in the catalog, episode titles and all, and answers with the
 * catalog's copy: the new one, or the one already there.
 */
async function addFromWeb({ db, user }: Ctx, raw: string): Promise<Response> {
  const tvmazeId = tvmazeIdOf(raw);
  if (!tvmazeId) return error("TVmaze doesn't have that show.", 404);
  const linked = await db.prepare(`${SUMMARY} where tvmaze_id = ?`).bind(tvmazeId).first<ShowSummary>();
  if (linked) return json({ show: linked, created: false });

  const show = await tvmazeShow(tvmazeId);
  if (!show) return error("TVmaze doesn't have that show.", 404);
  const input = validateShow(toShowInput(show));
  if (!input.ok) return error(`TVmaze doesn't list the episodes for ${show.name} yet. Add it by hand instead.`, 422);
  const dup = await findDuplicate(db, input.value);
  if (dup) return json({ show: dup, created: false });

  let id: string;
  try {
    id = await insertShow(db, user, input.value, tvmazeId, runtimeOf(show));
  } catch (err) {
    // Someone else added it at the same moment: use theirs.
    const theirs = await db.prepare(`${SUMMARY} where tvmaze_id = ?`).bind(tvmazeId).first<ShowSummary>();
    if (theirs) return json({ show: theirs, created: false });
    throw err;
  }
  const v = input.value;
  const summary: ShowSummary = { id, title: v.title, year: v.year, seasonCount: v.seasons.length, episodeCount: v.seasons.reduce((n, s) => n + s.episodes.length, 0), poster: v.poster ?? null };
  return json({ show: summary, created: true }, 201);
}

/* ---------- moving from the first Couch Log ---------- */

/**
 * Takes the first Couch Log's data ({ "<id>": { title, color, seasons, watched, plan } })
 * and puts each show on this couch: the catalog's copy if it has one with the same name
 * and episode counts, otherwise a new catalog show. Progress and plans come along.
 */
async function importOld(ctx: Ctx, couchId: string, body: unknown): Promise<Response> {
  const { db, user } = ctx;
  const data = isObj(body) && isObj(body.shows) ? body.shows : null;
  if (!data) return error("That doesn't look like a Couch Log backup.");
  const entries = Object.values(data).filter(isObj);
  if (!entries.length || entries.length > 10) return error('A backup can bring in 1 to 10 shows.');
  const imported: string[] = [];
  for (const old of entries) {
    const input = validateShow(old);
    if (!input.ok) return error(`${typeof old.title === 'string' ? old.title : 'A show'}: ${input.error}`);
    const counts = JSON.stringify(input.value.seasons.map((s) => s.episodes.length));
    const { results } = await db.prepare('select id, seasons from shows where title_key = ?').bind(titleKey(input.value.title)).all<{ id: string; seasons: string }>();
    const match = results.find((r) => JSON.stringify((JSON.parse(r.seasons) as Season[]).map((s) => s.episodes.length)) === counts);
    const showId = match?.id ?? (await insertShow(db, user, input.value));
    const color = validateColor(old.color);
    const total = input.value.seasons.reduce((n, s) => n + s.episodes.length, 0);
    const plan = validatePlan(old.plan ?? null, total);
    const t = now();
    const statements: D1PreparedStatement[] = [
      db
        .prepare('insert or ignore into couch_shows (couch_id, show_id, color, plan, added_by, added_at) values (?, ?, ?, null, ?, ?)')
        .bind(couchId, showId, color.ok ? color.value : '#EF5B6E', user.id, t),
      db.prepare('update couches set current_show_id = ? where id = ? and current_show_id is null').bind(showId, couchId),
    ];
    if (plan.ok && plan.value) {
      statements.push(db.prepare('update couch_shows set plan = ? where couch_id = ? and show_id = ?').bind(JSON.stringify(plan.value), couchId, showId));
    }
    const watched = isObj(old.watched) ? old.watched : {};
    input.value.seasons.forEach((s, si) => {
      const list = watched['s' + (si + 1)];
      const eps = Array.isArray(list) ? [...new Set(list)].filter((e): e is number => Number.isInteger(e) && e >= 1 && e <= s.episodes.length) : [];
      if (!eps.length) return;
      statements.push(
        db
          .prepare(`insert or ignore into watched (couch_id, show_id, season, episode, by_user, at) select ?, ?, ?, value, ?, ? from json_each(?)`)
          .bind(couchId, showId, si + 1, user.id, t, JSON.stringify(eps)),
      );
    });
    await db.batch(statements);
    imported.push(input.value.title);
  }
  return json({ imported, couch: await loadCouch(ctx, couchId, (await roleIn(ctx, couchId))!) });
}
