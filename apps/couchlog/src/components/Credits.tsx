/**
 * Where show and movie info comes from. TVmaze's data is CC BY-SA and asks for a link;
 * TMDB asks for its logo and its notice in a credits section
 * (https://www.themoviedb.org/about/logos-attribution, https://developer.themoviedb.org/docs/faq).
 */
import { TMDB_NOTICE, TMDB_URL } from '../../shared/tmdb';
import { TVMAZE_URL } from '../../shared/tvmaze';
import tmdbLogo from '../assets/tmdb.svg';

const link = 'underline underline-offset-4';

export function Credits() {
  return (
    <footer className="text-muted-foreground mt-auto flex flex-col gap-2 border-t pt-4 text-sm">
      <p>
        Show info and posters from{' '}
        <a href={TVMAZE_URL} target="_blank" rel="noopener noreferrer" className={link}>
          TVmaze
        </a>
        . Movie info and posters from{' '}
        <a href={TMDB_URL} target="_blank" rel="noopener noreferrer" className={link}>
          TMDB
        </a>
        .
      </p>
      <div className="flex items-center gap-3">
        <a href={TMDB_URL} target="_blank" rel="noopener noreferrer" className="shrink-0 py-3" aria-label="TMDB, The Movie Database">
          <img src={tmdbLogo} alt="" className="h-3.5 w-auto" />
        </a>
        <p className="text-xs">{TMDB_NOTICE}</p>
      </div>
    </footer>
  );
}
