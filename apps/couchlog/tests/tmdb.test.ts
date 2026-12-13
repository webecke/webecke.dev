/// <reference types="node" />
// Turning TMDB's answers into catalog movies, and checking movies and viewing days. The
// fixtures are trimmed copies of TMDB's documented examples (a search for "fight club",
// and Star Wars, movie 11), with one adult title mixed in.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatRuntime, moviePosterOf, toMovieInput, toWebMovie, type TmdbMovie } from '../shared/tmdb';
import { validateMovie, validateWatchDate } from '../shared/validate';

const fixture = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8'));
const SEARCH: { results: TmdbMovie[] } = fixture('tmdb-search-fight-club.json');
const STAR_WARS: TmdbMovie = fixture('tmdb-movie-11.json');

describe('a TMDB movie', () => {
  it('becomes a search result with its year, poster file and link', () => {
    expect(toWebMovie(SEARCH.results[0]!)).toEqual({ tmdbId: 550, title: 'Fight Club', year: 1999, poster: 'pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg', url: 'https://www.themoviedb.org/movie/550', movieId: null });
    expect(toWebMovie(SEARCH.results[3]!)).toMatchObject({ title: 'Fight Club (Russian version)', year: null, poster: null });
  });

  it('becomes a catalog movie with its runtime', () => {
    expect(toMovieInput(STAR_WARS)).toEqual({ title: 'Star Wars', year: 1977, runtime: 121, poster: '6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg' });
    for (const runtime of [0, -5, 1000, 1.5, null]) expect(toMovieInput({ ...STAR_WARS, runtime }).runtime, String(runtime)).toBeNull();
    expect(toMovieInput({ id: 1, title: ' A\u0000B ' }).title).toBe('A B');
  });

  it('keeps only poster paths shaped like TMDB\'s', () => {
    for (const p of ['/../secret.jpg', '/abcdefgh.gif', 'https://example.com/abcdefgh.jpg', '/short.jpg', '/abc/defghijk.jpg', '/abcdefgh.jpg?x=1', '', null]) {
      expect(moviePosterOf({ poster_path: p }), String(p)).toBeNull();
    }
    expect(moviePosterOf({ poster_path: '/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg' })).toBe('pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg');
  });

  it('shows its runtime in hours and minutes', () => {
    expect(formatRuntime(121)).toBe('2h 1m');
    expect(formatRuntime(120)).toBe('2h');
    expect(formatRuntime(45)).toBe('45m');
    expect(formatRuntime(null)).toBeNull();
  });
});

describe('checking movies', () => {
  it('takes a name, and a year, runtime and TMDB poster if known', () => {
    expect(validateMovie({ title: '  Up  ' })).toEqual({ ok: true, value: { title: 'Up', year: null, runtime: null, poster: null } });
    expect(validateMovie({ title: 'Up', year: 2009, runtime: 96, poster: 'abcdefgh.jpg' })).toMatchObject({ ok: true });
    for (const bad of [{}, { title: ' ' }, { title: 'Up', year: 1800 }, { title: 'Up', year: '2009x' }, { title: 'Up', runtime: 0 }, { title: 'Up', poster: '2/6140.jpg' }, null, 'Up']) {
      expect(validateMovie(bad).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it('takes a viewing day that has happened, allowing for time zones', () => {
    const now = Date.parse('2026-12-13T05:00:00Z');
    expect(validateWatchDate('2026-12-13', now)).toEqual({ ok: true, value: '2026-12-13' });
    expect(validateWatchDate('2026-12-14', now).ok).toBe(true); // already the 14th somewhere
    expect(validateWatchDate('2026-12-16', now)).toEqual({ ok: false, error: "That day hasn't happened yet." });
    for (const bad of ['2026-02-30', '2026-13-01', '12/13/2026', '1899-12-31', '', 20261213, null]) {
      expect(validateWatchDate(bad, now).ok, String(bad)).toBe(false);
    }
  });
});
