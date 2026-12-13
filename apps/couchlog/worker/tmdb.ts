/**
 * Calls to TMDB's API (https://developer.themoviedb.org) and its poster images. Only the
 * movie name someone typed, a TMDB movie id or a poster's file name is sent: nothing
 * about the person. The token is a secret (env.TMDB_TOKEN). Answers are cached at
 * Cloudflare's edge for an hour, posters for a year.
 */
import { MOVIE_POSTER_BASE, MOVIE_POSTER_LARGE_BASE, type TmdbMovie } from '../shared/tmdb';

const API = 'https://api.themoviedb.org/3';

/** TMDB didn't answer usefully: it's down, slow, or limiting us. */
export class TmdbUnavailable extends Error {}
/** No TMDB token is set, so movies can only be typed in by hand. */
export class TmdbNotSetUp extends Error {}

async function get<T>(token: string | undefined, path: string): Promise<T | null> {
  if (!token) throw new TmdbNotSetUp();
  let res: Response;
  try {
    res = await fetch(API + path, {
      headers: { accept: 'application/json', authorization: `Bearer ${token}`, 'user-agent': 'couchlog.webecke.dev' },
      signal: AbortSignal.timeout(8000),
      cf: { cacheTtl: 3600, cacheEverything: true },
    });
  } catch (err) {
    throw new TmdbUnavailable(String(err));
  }
  if (res.status === 404) return null;
  // 401: the token is wrong or was revoked. Logged, and people see "couldn't reach".
  if (!res.ok) throw new TmdbUnavailable(`TMDB answered ${res.status}`);
  try {
    return (await res.json()) as T;
  } catch (err) {
    throw new TmdbUnavailable(String(err));
  }
}

const isMovie = (m: unknown): m is TmdbMovie => !!m && typeof m === 'object' && Number.isInteger((m as TmdbMovie).id) && typeof (m as TmdbMovie).title === 'string';

/** Movies whose names match, best first. Adult titles are left out. */
export async function searchTmdb(token: string | undefined, q: string): Promise<TmdbMovie[]> {
  const r = await get<{ results?: unknown[] }>(token, `/search/movie?query=${encodeURIComponent(q)}&include_adult=false&language=en-US&page=1`);
  return (Array.isArray(r?.results) ? r.results : []).filter(isMovie).filter((m) => !m.adult);
}

/** One movie's details (with its runtime), or null if TMDB has no such movie. */
export async function tmdbMovie(token: string | undefined, id: number): Promise<TmdbMovie | null> {
  const m = await get<unknown>(token, `/movie/${id}?language=en-US`);
  return isMovie(m) && !m.adult ? m : null;
}

const POSTER_MAX = 2_000_000;

/** A poster (its file name checked by the caller), small or large, or null if TMDB has no such image. Needs no token. */
export async function fetchMoviePoster(file: string, large = false): Promise<{ body: ArrayBuffer; type: string } | null> {
  let res: Response;
  try {
    res = await fetch((large ? MOVIE_POSTER_LARGE_BASE : MOVIE_POSTER_BASE) + file, {
      headers: { accept: 'image/*', 'user-agent': 'couchlog.webecke.dev' },
      signal: AbortSignal.timeout(8000),
      cf: { cacheTtl: 31_536_000, cacheEverything: true },
    });
  } catch (err) {
    throw new TmdbUnavailable(String(err));
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new TmdbUnavailable(`TMDB answered ${res.status} for a poster`);
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!['image/jpeg', 'image/png'].includes(type)) throw new TmdbUnavailable(`poster came back as ${type || 'nothing'}`);
  const body = await res.arrayBuffer();
  if (body.byteLength > POSTER_MAX) throw new TmdbUnavailable('poster too big');
  return { body, type };
}
