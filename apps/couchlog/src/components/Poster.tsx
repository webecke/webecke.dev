/**
 * A show's or movie's poster (served from this site: TVmaze's through worker/tvmaze.ts,
 * TMDB's through worker/tmdb.ts), or a tile with its first letter when there's none. Always the same size, so lists don't jump while
 * posters load.
 */
import { useState } from 'react';
import { largeMoviePosterSrc, moviePosterSrc } from '../../shared/tmdb';
import { largePosterSrc, posterSrc } from '../../shared/tvmaze';

const SIZES = {
  sm: 'h-14 w-10 rounded-md text-lg', // lists: 40 × 56
  lg: 'h-17 w-12 rounded-md text-xl sm:h-33 sm:w-24 sm:rounded-lg sm:text-3xl', // the show's card: 48 × 68 on phones, 96 × 132 wider
  fill: 'size-full text-4xl', // fills its box: the poster shelf
} as const;

/** Where a show's poster (a TVmaze path) or a movie's (a TMDB file) is served. */
export const showPoster = (p: string | null) => (p ? posterSrc(p) : null);
export const moviePoster = (f: string | null) => (f ? moviePosterSrc(f) : null);
/** The same posters, bigger: for a closer look (PosterZoom). */
export const largeShowPoster = (p: string | null) => (p ? largePosterSrc(p) : null);
export const largeMoviePoster = (f: string | null) => (f ? largeMoviePosterSrc(f) : null);

export function Poster({ src, title, size = 'sm', className = '' }: { src: string | null; title: string; size?: keyof typeof SIZES; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const box = `${SIZES[size]} shrink-0 overflow-hidden ${className}`;
  if (src && failed !== src) {
    return <img src={src} alt="" loading="lazy" decoding="async" className={`${box} bg-muted object-cover`} onError={() => setFailed(src)} />;
  }
  const letter = title.trim().match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? '';
  return (
    <span aria-hidden className={`${box} bg-muted text-muted-foreground font-heading grid place-content-center font-bold`}>
      {letter}
    </span>
  );
}
