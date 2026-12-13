/**
 * Shows and episode titles from TVmaze (https://www.tvmaze.com/api): turning its answers
 * into Couch Log's shapes. The Worker does the fetching (worker/tvmaze.ts); this part has
 * no network, so the page and the tests use it too.
 *
 * TVmaze's data is CC BY-SA: wherever it shows up, the page credits TVmaze.
 */
import { LIMITS, type Season } from './types';
import type { ShowInput } from './validate';

/** The parts of a TVmaze show this app reads. */
export interface TvmazeShow {
  id: number;
  name: string;
  url?: string | null;
  image?: { medium?: string | null } | null;
  premiered?: string | null;
  /** Minutes: the usual episode length, and the average over its episodes. */
  runtime?: number | null;
  averageRuntime?: number | null;
  network?: { name?: string | null } | null;
  webChannel?: { name?: string | null } | null;
  _embedded?: { episodes?: TvmazeEpisode[] | null } | null;
}

export interface TvmazeEpisode {
  name?: string | null;
  season?: number | null;
  number?: number | null;
  type?: string | null;
}

/** A TVmaze search result, as the page shows it. */
export interface WebShow {
  tvmazeId: number;
  title: string;
  year: number | null;
  /** Where it aired: "Disney Channel", "Netflix"… */
  network: string | null;
  /** The show's page on TVmaze: the credit TVmaze's license asks for. */
  url: string;
  /** Its poster, as a path for posterSrc(). */
  poster: string | null;
  /** The catalog's copy, if it already has this show. */
  showId: string | null;
}

export const TVMAZE_CREDIT = 'Show and episode info from TVmaze';
export const TVMAZE_URL = 'https://www.tvmaze.com';

/**
 * Posters are TVmaze's medium-size portrait images. The catalog keeps only the end of the
 * address ("2/6140.jpg"); the Worker fetches the image and serves it from this site, so
 * people's phones never contact TVmaze.
 */
export const POSTER_BASE = 'https://static.tvmaze.com/uploads/images/medium_portrait/';
/** The same poster, as big as TVmaze has it (same path), for a closer look before adding a show. */
export const POSTER_LARGE_BASE = 'https://static.tvmaze.com/uploads/images/original_untouched/';
export const POSTER_PATH = /^\d{1,6}\/\d{1,12}\.(?:jpg|jpeg|png)$/;
/** Where the page loads a poster from. */
export const posterSrc = (poster: string) => `/api/posters/${poster}`;
export const largePosterSrc = (poster: string) => `/api/posters/large/${poster}`;

/** A TVmaze show's poster path, or null if it has none (or it's somewhere unexpected). */
export function posterOf(show: Pick<TvmazeShow, 'image'>): string | null {
  const url = show.image?.medium;
  if (typeof url !== 'string' || !url.startsWith(POSTER_BASE)) return null;
  const path = url.slice(POSTER_BASE.length);
  return POSTER_PATH.test(path) ? path : null;
}

/** A show's episode length in minutes, or null when TVmaze doesn't say (or says something odd). */
export function runtimeOf(show: Pick<TvmazeShow, 'runtime' | 'averageRuntime'>): number | null {
  for (const m of [show.averageRuntime, show.runtime]) if (typeof m === 'number' && Number.isInteger(m) && m >= 1 && m <= 600) return m;
  return null;
}

const clean = (s: unknown) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '');

function yearOf(premiered: unknown): number | null {
  const y = typeof premiered === 'string' ? Number(premiered.slice(0, 4)) : NaN;
  return Number.isInteger(y) && y >= 1930 && y <= 2100 ? y : null;
}

export function toWebShow(show: TvmazeShow, showId: string | null = null): WebShow {
  return {
    tvmazeId: show.id,
    title: clean(show.name).slice(0, LIMITS.title),
    year: yearOf(show.premiered),
    network: clean(show.network?.name ?? show.webChannel?.name) || null,
    url: typeof show.url === 'string' && show.url.startsWith(`${TVMAZE_URL}/`) ? show.url : `${TVMAZE_URL}/shows/${show.id}`,
    poster: posterOf(show),
    showId,
  };
}

/** What TVmaze calls an episode before it has a name. */
const PLACEHOLDER = /^(tba|tbd|tba\.|episode \d+)$/i;

/**
 * A TVmaze show with its episodes → a catalog show. Seasons go in TVmaze's order (some
 * shows number them by year, like 2015, so they're renumbered from 1). Specials and
 * episodes without a number are left out: Couch Log tracks the numbered episodes.
 * Placeholder names ("TBA", "Episode 4") become blank, like a title no one has typed.
 */
export function toShowInput(show: TvmazeShow): ShowInput {
  const bySeason = new Map<number, { number: number; name: string }[]>();
  for (const e of show._embedded?.episodes ?? []) {
    if (!e || (e.type && e.type !== 'regular')) continue;
    const season = Number(e.season);
    const number = Number(e.number);
    if (!Number.isInteger(season) || !Number.isInteger(number) || e.number == null || e.season == null) continue;
    const list = bySeason.get(season) ?? [];
    const name = clean(e.name);
    list.push({ number, name: PLACEHOLDER.test(name) ? '' : name.slice(0, LIMITS.episodeTitle) });
    bySeason.set(season, list);
  }
  const seasons: Season[] = [...bySeason.entries()]
    .sort(([a], [b]) => a - b)
    .slice(0, LIMITS.seasons)
    .map(([, eps]) => ({ episodes: eps.sort((a, b) => a.number - b.number).slice(0, LIMITS.episodesPerSeason).map((e) => e.name) }));
  return { title: clean(show.name).slice(0, LIMITS.title), year: yearOf(show.premiered), seasons, poster: posterOf(show) };
}

/**
 * Fills a show's episode titles from TVmaze's copy. When the seasons line up (same number
 * of seasons and episodes in each), only titles change: names someone typed stay unless
 * TVmaze has one, and special names stay. When they don't line up, TVmaze's seasons
 * replace them, and `reshaped` says so.
 */
export function fillSeasons(current: Season[], web: Season[]): { seasons: Season[]; reshaped: boolean } {
  const sameShape = current.length === web.length && current.every((s, i) => s.episodes.length === web[i]!.episodes.length);
  if (!sameShape) return { seasons: web.map((s) => ({ ...s, episodes: [...s.episodes] })), reshaped: true };
  return {
    seasons: current.map((s, i) => {
      const filled: Season = { episodes: s.episodes.map((t, k) => web[i]!.episodes[k] || t) };
      if (s.label) filled.label = s.label;
      return filled;
    }),
    reshaped: false,
  };
}
