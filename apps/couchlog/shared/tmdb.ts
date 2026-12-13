/**
 * Movies from TMDB, The Movie Database (https://developer.themoviedb.org): turning its
 * answers into Couch Log's shapes. The Worker does the fetching (worker/tmdb.ts); this
 * part has no network, so the page and the tests use it too.
 *
 * TMDB asks for its logo and this notice in a credits section (src/components/Credits.tsx).
 */
import { LIMITS } from './types';

export const TMDB_NOTICE = 'This product uses the TMDB API but is not endorsed or certified by TMDB.';
export const TMDB_URL = 'https://www.themoviedb.org';

/** The parts of a TMDB movie (search result or details) this app reads. */
export interface TmdbMovie {
  id: number;
  title?: string | null;
  release_date?: string | null;
  poster_path?: string | null;
  runtime?: number | null;
  adult?: boolean | null;
}

/** A TMDB search result, as the page shows it. */
export interface WebMovie {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  url: string;
  /** The catalog's copy, if it already has this movie. */
  movieId: string | null;
}

/** What a movie in the catalog is made of. */
export interface MovieInput {
  title: string;
  year: number | null;
  runtime: number | null;
  poster: string | null;
}

/**
 * Posters are TMDB's w185 images (185 × 278). The catalog keeps only the file name; the
 * Worker fetches the image and serves it from this site, so phones never contact TMDB.
 */
export const MOVIE_POSTER_BASE = 'https://image.tmdb.org/t/p/w185/';
/** The same poster at 500 wide, for a closer look before adding a movie. */
export const MOVIE_POSTER_LARGE_BASE = 'https://image.tmdb.org/t/p/w500/';
export const MOVIE_POSTER_FILE = /^[A-Za-z0-9]{8,64}\.(?:jpg|jpeg|png)$/;
export const moviePosterSrc = (file: string) => `/api/movie-posters/${file}`;
export const largeMoviePosterSrc = (file: string) => `/api/movie-posters/large/${file}`;

const clean = (s: unknown) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '');

function yearOf(date: unknown): number | null {
  const y = typeof date === 'string' ? Number(date.slice(0, 4)) : NaN;
  return Number.isInteger(y) && y >= 1880 && y <= 2100 ? y : null;
}

/** "/pB8B….jpg" → "pB8B….jpg", or null if missing or odd. */
export function moviePosterOf(m: Pick<TmdbMovie, 'poster_path'>): string | null {
  const p = typeof m.poster_path === 'string' ? m.poster_path.replace(/^\//, '') : '';
  return MOVIE_POSTER_FILE.test(p) ? p : null;
}

export function toWebMovie(m: TmdbMovie, movieId: string | null = null): WebMovie {
  return {
    tmdbId: m.id,
    title: clean(m.title).slice(0, LIMITS.title),
    year: yearOf(m.release_date),
    poster: moviePosterOf(m),
    url: `${TMDB_URL}/movie/${m.id}`,
    movieId,
  };
}

export function toMovieInput(m: TmdbMovie): MovieInput {
  const runtime = Number(m.runtime);
  return {
    title: clean(m.title).slice(0, LIMITS.title),
    year: yearOf(m.release_date),
    runtime: Number.isInteger(runtime) && runtime > 0 && runtime < 1000 ? runtime : null,
    poster: moviePosterOf(m),
  };
}

/** 107 → "1h 47m"; 45 → "45m". */
export function formatRuntime(minutes: number | null): string | null {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
}
