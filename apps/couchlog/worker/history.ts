/**
 * What the Slick theme's home shows beyond the couch itself:
 *
 * - GET /api/couches/<id>/history: every episode the couch marked, who marked it and when
 *   (newest first), and each show's episode length, for the diary and the stats. Movie
 *   viewings are already on the couch. Shows from TVmaze added before episode lengths were
 *   kept get theirs here, a few at a time.
 * - PUT /api/couches/<id>/ratings: your stars for a show or movie on the couch.
 */
import { LIMITS, type EpisodeWatch, type History, type Rating } from '../shared/types';
import { runtimeOf } from '../shared/tvmaze';
import type { Ctx } from './api';
import { error, json, now } from './http';
import { tvmazeShow } from './tvmaze';

/** Shows whose episode length is fetched from TVmaze per history request, at most. */
const BACKFILL = 3;

export function ratingStatement(db: D1Database, couchId: string): D1PreparedStatement {
  return db.prepare('select kind, item_id, user_id, stars from ratings where couch_id = ? order by rowid').bind(couchId);
}

export function couchRatings(res: D1Result): Rating[] {
  return (res.results as { kind: Rating['kind']; item_id: string; user_id: string; stars: number }[]).map((r) => ({ kind: r.kind, id: r.item_id, userId: r.user_id, stars: r.stars }));
}

/** The episode lengths TVmaze knows for older shows on this couch (0: TVmaze doesn't say, so it isn't asked again). */
async function backfillRuntimes(db: D1Database, couchId: string) {
  const { results } = await db
    .prepare(
      `select s.id, s.tvmaze_id from couch_shows cs join shows s on s.id = cs.show_id
       where cs.couch_id = ? and s.runtime is null and s.tvmaze_id is not null limit ?`,
    )
    .bind(couchId, BACKFILL)
    .all<{ id: string; tvmaze_id: number }>();
  await Promise.all(
    results.map(async (r) => {
      try {
        const show = await tvmazeShow(r.tvmaze_id);
        if (show)
          await db
            .prepare('update shows set runtime = ? where id = ? and runtime is null')
            .bind(runtimeOf(show) ?? 0, r.id)
            .run();
      } catch {
        // TVmaze is down or busy: try again another time; the stats estimate meanwhile.
      }
    }),
  );
}

export async function history({ db }: Ctx, couchId: string): Promise<Response> {
  await backfillRuntimes(db, couchId);
  const [episodesRes, runtimesRes] = await db.batch([
    db.prepare('select show_id, season, episode, by_user, at from watched where couch_id = ? order by at desc, show_id, season desc, episode desc limit ?').bind(couchId, LIMITS.history),
    db.prepare('select cs.show_id, s.runtime from couch_shows cs join shows s on s.id = cs.show_id where cs.couch_id = ?').bind(couchId),
  ]);
  const episodes = (episodesRes!.results as { show_id: string; season: number; episode: number; by_user: string; at: string }[]).map(
    (r): EpisodeWatch => ({ showId: r.show_id, season: r.season, episode: r.episode, by: r.by_user, at: r.at }),
  );
  const runtimes: History['runtimes'] = {};
  for (const r of runtimesRes!.results as { show_id: string; runtime: number | null }[]) runtimes[r.show_id] = r.runtime || null;
  return json({ history: { episodes, runtimes } satisfies History });
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** { kind: 'show' | 'movie', id, stars: 1–10 (half stars), or null to take your rating back }. */
export async function setRating({ db, user }: Ctx, couchId: string, body: unknown): Promise<Response> {
  if (!isObj(body) || (body.kind !== 'show' && body.kind !== 'movie') || typeof body.id !== 'string') return error('Say what to rate.');
  const { kind, id } = body;
  const stars = body.stars;
  if (stars !== null && !(Number.isInteger(stars) && (stars as number) >= 1 && (stars as number) <= 10)) return error('Stars go from a half to 5, in halves.');
  const onCouch =
    kind === 'show'
      ? await db.prepare('select 1 from couch_shows where couch_id = ? and show_id = ?').bind(couchId, id).first()
      : await db.prepare('select 1 from couch_movies where couch_id = ? and movie_id = ?').bind(couchId, id).first();
  if (!onCouch) return error(`That ${kind} isn't on this couch.`, 404);
  if (stars === null) {
    await db.prepare('delete from ratings where couch_id = ? and kind = ? and item_id = ? and user_id = ?').bind(couchId, kind, id, user.id).run();
  } else {
    await db
      .prepare(
        `insert into ratings (couch_id, kind, item_id, user_id, stars, at) values (?, ?, ?, ?, ?, ?)
         on conflict (couch_id, kind, item_id, user_id) do update set stars = excluded.stars, at = excluded.at`,
      )
      .bind(couchId, kind, id, user.id, stars, now())
      .run();
  }
  return json({ ratings: couchRatings(await ratingStatement(db, couchId).all()) });
}
