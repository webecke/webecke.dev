/**
 * A show's poster from TVmaze (served from this site, see worker/tvmaze.ts), or a tile with
 * its first letter for shows without one. Always the same size, so lists don't jump while
 * posters load.
 */
import { useState } from 'react';
import { posterSrc } from '../../shared/tvmaze';

const SIZES = {
  sm: 'h-14 w-10 rounded-md text-lg', // lists: 40 × 56
  lg: 'h-17 w-12 rounded-md text-xl sm:h-33 sm:w-24 sm:rounded-lg sm:text-3xl', // the show's card: 48 × 68 on phones, 96 × 132 wider
  fill: 'size-full text-4xl', // fills its box: the Slick theme's poster shelf
} as const;

export function Poster({ poster, title, size = 'sm', className = '' }: { poster: string | null; title: string; size?: keyof typeof SIZES; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const box = `${SIZES[size]} shrink-0 overflow-hidden ${className}`;
  if (poster && failed !== poster) {
    return <img src={posterSrc(poster)} alt="" loading="lazy" decoding="async" className={`${box} bg-muted object-cover`} onError={() => setFailed(poster)} />;
  }
  const letter = title.trim().match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? '';
  return (
    <span aria-hidden className={`${box} bg-muted text-muted-foreground font-heading grid place-content-center font-bold`}>
      {letter}
    </span>
  );
}
