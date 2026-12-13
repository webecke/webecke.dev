/**
 * Calls to TVmaze's public API (no key) and its poster images. Only the show name
 * someone typed, a TVmaze show id or a poster's path is sent: nothing about the person.
 * Answers are cached at Cloudflare's edge for an hour (posters for a year), which also
 * keeps us well under TVmaze's rate limit (about 20 calls every 10 seconds).
 */
import { POSTER_BASE, POSTER_LARGE_BASE, type TvmazeShow } from '../shared/tvmaze';

const API = 'https://api.tvmaze.com';

/** TVmaze didn't answer usefully: it's down, slow, or limiting us. */
export class TvmazeUnavailable extends Error {}

async function get<T>(path: string): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(API + path, {
      headers: { accept: 'application/json', 'user-agent': 'couchlog.webecke.dev' },
      signal: AbortSignal.timeout(8000),
      cf: { cacheTtl: 3600, cacheEverything: true },
    });
  } catch (err) {
    throw new TvmazeUnavailable(String(err));
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new TvmazeUnavailable(`TVmaze answered ${res.status}`);
  try {
    return (await res.json()) as T;
  } catch (err) {
    throw new TvmazeUnavailable(String(err));
  }
}

/** Shows whose names match, best first. */
export async function searchTvmaze(q: string): Promise<TvmazeShow[]> {
  const results = await get<{ show?: TvmazeShow }[]>(`/search/shows?q=${encodeURIComponent(q)}`);
  return (Array.isArray(results) ? results : []).map((r) => r?.show).filter((s): s is TvmazeShow => !!s && Number.isInteger(s.id) && typeof s.name === 'string');
}

/** One show with its episodes, or null if TVmaze has no such show. */
export async function tvmazeShow(id: number): Promise<TvmazeShow | null> {
  const show = await get<TvmazeShow>(`/shows/${id}?embed=episodes`);
  return show && Number.isInteger(show.id) && typeof show.name === 'string' ? show : null;
}

/** Posters are at most this big; TVmaze's medium ones are around 30 KB, its large ones a few hundred. */
const POSTER_MAX = 4_000_000;

/**
 * A poster (its path checked by the caller against POSTER_PATH), or null if TVmaze has
 * no such image. Kept in Cloudflare's cache for a year: an image at an address never
 * changes.
 */
export async function fetchPoster(path: string, large = false): Promise<{ body: ArrayBuffer; type: string } | null> {
  let res: Response;
  try {
    res = await fetch((large ? POSTER_LARGE_BASE : POSTER_BASE) + path, {
      headers: { accept: 'image/*', 'user-agent': 'couchlog.webecke.dev' },
      signal: AbortSignal.timeout(8000),
      cf: { cacheTtl: 31_536_000, cacheEverything: true },
    });
  } catch (err) {
    throw new TvmazeUnavailable(String(err));
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new TvmazeUnavailable(`TVmaze answered ${res.status} for a poster`);
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!['image/jpeg', 'image/png'].includes(type)) throw new TvmazeUnavailable(`poster came back as ${type || 'nothing'}`);
  const body = await res.arrayBuffer();
  if (body.byteLength > POSTER_MAX) throw new TvmazeUnavailable('poster too big');
  return { body, type };
}
