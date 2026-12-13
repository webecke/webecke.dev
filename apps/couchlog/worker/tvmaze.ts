/**
 * Calls to TVmaze's public API (no key). Only the show name someone typed, or a TVmaze
 * show id, is sent: nothing about the person. Answers are cached at Cloudflare's edge for
 * an hour, which also keeps us well under TVmaze's rate limit (about 20 calls every 10
 * seconds).
 */
import type { TvmazeShow } from '../shared/tvmaze';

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
