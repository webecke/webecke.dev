/**
 * The poster shelf across the top: every show the couch is watching and every movie on it, as
 * posters in a row that scrolls sideways, Letterboxd-style. A show's poster shows how far
 * along the couch is and what's up next; a movie's, whether it's been watched. The show
 * being watched now comes first, then shows in progress, not started and finished, then
 * movies to watch and the ones watched, latest first. Shows on the watchlist wait on the
 * home's Watchlist tab instead. Tap a poster to open it; Home goes back to the stats,
 * diary and watchlist.
 */
import { Button, cn } from '@webecke/ui';
import { ArrowLeft, Check, Play, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { shortCode, stats } from '../../shared/progress';
import { normalizeColor } from '../../shared/color';
import { PALETTE, type Couch } from '../../shared/types';
import { formatDay } from './MoviesView';
import { moviePoster, Poster, showPoster } from './Poster';

export type Picked = { kind: 'show' | 'movie'; id: string } | null;

export function PosterShelf({
  couch,
  picked,
  adding,
  onPick,
  onAdd,
  onHome,
}: {
  couch: Couch;
  /** The open show or movie, or null at home or while adding. */
  picked: Picked;
  adding: boolean;
  onPick: (p: NonNullable<Picked>) => void;
  onAdd: () => void;
  /** Back to the home (stats, diary, watchlist); null when already there. */
  onHome: (() => void) | null;
}) {
  const shows = couch.shows
    .filter((s) => !s.queued)
    .map((s, i) => {
      const st = stats(s.show, s.watched);
      const current = s.show.id === couch.currentShowId;
      // Now watching, then in progress, then not started, then finished; couch order within each.
      const rank = current ? 0 : !st.next ? 3 : st.watched > 0 ? 1 : 2;
      return { s, st, current, rank, i };
    })
    .sort((a, b) => a.rank - b.rank || a.i - b.i);
  const movies = [...couch.movies].sort((a, b) => {
    const wa = a.watches[0]?.on ?? '';
    const wb = b.watches[0]?.on ?? '';
    return !wa !== !wb ? (wa ? 1 : -1) : wb.localeCompare(wa) || a.addedAt.localeCompare(b.addedAt);
  });
  const going = shows.filter((x) => x.st.next && x.st.watched > 0).length;
  const count = [
    shows.length && `${shows.length} ${shows.length === 1 ? 'show' : 'shows'}`,
    going && `${going} in progress`,
    movies.length && `${movies.length} ${movies.length === 1 ? 'movie' : 'movies'}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <nav aria-label="Shows and movies" className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        {onHome ? (
          <Button variant="ghost" onClick={onHome} className="-ml-3">
            <ArrowLeft /> Home
          </Button>
        ) : (
          <h2 className="text-sm font-semibold">On the couch</h2>
        )}
        <p className="text-muted-foreground text-xs tabular-nums">{count}</p>
      </div>
      <ul className="cl-shelf -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pt-1 pb-2 sm:mx-0 sm:gap-4 sm:px-0">
        {shows.map(({ s, st, current }) => (
          <ShelfItem
            key={s.show.id}
            on={picked?.kind === 'show' && picked.id === s.show.id}
            color={normalizeColor(s.color) ?? PALETTE[0].c}
            onPick={() => onPick({ kind: 'show', id: s.show.id })}
            poster={<Poster src={showPoster(s.show.poster)} title={s.show.title} size="fill" />}
            badge={current ? 'Now' : null}
            foot={
              <>
                <span className="font-heading text-xl leading-none font-bold tabular-nums">
                  {st.pct}
                  <span className="text-xs font-semibold opacity-80">%</span>
                </span>
                {!st.next && <Check className="size-4" strokeWidth={3} aria-label="Finished" />}
              </>
            }
            progress={st.pct}
            title={s.show.title}
            detail={st.next ? `Next ${shortCode(s.show, st.next)}` : 'Finished'}
            extra={current ? '(watching now)' : null}
          />
        ))}
        {movies.map((cm) => {
          const last = cm.watches[0];
          return (
            <ShelfItem
              key={cm.movie.id}
              on={picked?.kind === 'movie' && picked.id === cm.movie.id}
              color="var(--brand-accent)"
              onPick={() => onPick({ kind: 'movie', id: cm.movie.id })}
              poster={<Poster src={moviePoster(cm.movie.poster)} title={cm.movie.title} size="fill" />}
              badge={null}
              foot={last ? <Check className="size-5" strokeWidth={3} aria-label="Watched" /> : <span className="text-xs font-bold tracking-wide uppercase">To watch</span>}
              progress={last ? 100 : 0}
              title={cm.movie.title}
              detail={last ? `Watched ${formatDay(last.on)}` : ['Movie', cm.movie.year].filter(Boolean).join(' · ')}
              extra={null}
            />
          );
        })}
        <li className="w-[30%] max-w-32 min-w-24 shrink-0 snap-start sm:w-32 sm:max-w-none">
          <button
            type="button"
            aria-current={adding ? 'page' : undefined}
            onClick={onAdd}
            className="text-muted-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground hover:text-foreground flex aspect-[2/3] w-full flex-col items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-dashed text-sm font-semibold"
          >
            <Plus className="size-6" aria-hidden />
            Add
          </button>
        </li>
      </ul>
    </nav>
  );
}

function ShelfItem(p: {
  on: boolean;
  color: string;
  onPick: () => void;
  poster: ReactNode;
  badge: string | null;
  foot: ReactNode;
  progress: number;
  title: string;
  detail: string;
  extra: string | null;
}) {
  return (
    <li className="w-[30%] max-w-32 min-w-24 shrink-0 snap-start sm:w-32 sm:max-w-none">
      <button
        type="button"
        aria-current={p.on ? 'page' : undefined}
        onClick={p.onPick}
        className="group flex w-full flex-col gap-1.5 text-left"
        // Its color, for the ring and the progress bar.
        style={{ ['--tile' as string]: p.color }}
      >
        <span className={cn('cl-shelf-poster relative block aspect-[2/3] w-full overflow-hidden rounded-lg', p.on && 'is-on')}>
          {p.poster}
          {p.badge && (
            <span className="cl-badge absolute top-1.5 left-1.5 flex items-center gap-1 rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase backdrop-blur-sm">
              <Play className="size-2.5 fill-current" aria-hidden /> {p.badge}
            </span>
          )}
          {/* What it shows over a shade at the poster's foot, and a bar along its edge. */}
          <span className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2 pt-8 pb-2.5 text-white">{p.foot}</span>
          <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <span className="block h-full bg-[var(--tile)]" style={{ width: `${p.progress}%` }} />
          </span>
        </span>
        <span className="line-clamp-2 text-sm leading-tight font-semibold">{p.title}</span>
        <span className="text-muted-foreground -mt-1 text-xs tabular-nums">{p.detail}</span>
        {p.extra && <span className="sr-only">{p.extra}</span>}
      </button>
    </li>
  );
}
