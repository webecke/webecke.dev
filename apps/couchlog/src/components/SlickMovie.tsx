/**
 * One movie, opened from the Slick theme's shelf, watchlist or diary: its poster and
 * details, your stars and the couch's, and the viewings (the same panel as the movie list's
 * dialog: log one on any day, change or take one back, or, for the owner, remove it).
 */
import type { ReactNode } from 'react';
import type { CouchMovie } from '../../shared/types';
import type { Actions } from '../lib/useCouchLog';
import { formatDay, meta, MoviePanel } from './MoviesView';
import { moviePoster, Poster } from './Poster';

export function SlickMovie({ cm, isOwner, actions, toast, onDone, rating }: { cm: CouchMovie; isOwner: boolean; actions: Actions; toast: (m: string) => void; onDone: () => void; rating: ReactNode }) {
  const last = cm.watches[0];
  return (
    <div className="flex flex-col gap-4">
      <section aria-label={cm.movie.title} className="cl-hero cl-card bg-card shadow-card relative flex gap-4 overflow-hidden rounded-xl border p-4 pt-6 sm:gap-6 sm:p-6 sm:pt-7">
        <span className="cl-shelf-poster block aspect-[2/3] w-24 shrink-0 overflow-hidden rounded-lg sm:w-32">
          <Poster src={moviePoster(cm.movie.poster)} title={cm.movie.title} size="fill" />
        </span>
        <div className="flex min-w-0 flex-col gap-1 self-center">
          <p className="text-muted-foreground text-xs font-bold tracking-wider uppercase">Movie</p>
          <h2 className="text-3xl leading-tight font-bold text-balance break-words sm:text-4xl">{cm.movie.title}</h2>
          {meta(cm.movie) && <p className="text-muted-foreground text-sm tabular-nums">{meta(cm.movie)}</p>}
          <p className="text-sm font-medium">{last ? `Watched ${formatDay(last.on)}${cm.watches.length > 1 ? ` · ${cm.watches.length} times` : ''}` : 'On the watchlist'}</p>
        </div>
      </section>
      {rating}
      <section className="cl-card bg-card shadow-card rounded-xl border p-4 sm:p-6">
        <MoviePanel key={cm.movie.id} cm={cm} isOwner={isOwner} actions={actions} toast={toast} onClose={onDone} />
      </section>
    </div>
  );
}
