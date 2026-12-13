/**
 * The Slick theme's show picker: a shelf of posters, Letterboxd-style, in place of the
 * pill tabs. Each poster shows how far along the couch is and what's up next, so a couch
 * watching several shows at once can see them all at a glance: a row that scrolls on
 * phones, a grid wider up. The show being watched now
 * comes first, then shows in progress, then finished ones, then the couch's movies (if any).
 */
import { cn } from '@webecke/ui';
import { Check, Clapperboard, Play, Plus } from 'lucide-react';
import { shortCode, stats } from '../../shared/progress';
import { PALETTE, type Couch } from '../../shared/types';
import { Poster, showPoster } from './Poster';

export function PosterShelf({
  couch,
  selected,
  adding,
  onPick,
  onAdd,
  movies,
}: {
  couch: Couch;
  /** The open show, or null when another view (like Add a show) is open. */
  selected: string | null;
  adding: boolean;
  onPick: (showId: string) => void;
  onAdd: () => void;
  /** The couch's movies as one tile, once it has any. */
  movies?: { watched: number; total: number; on: boolean; onPick: () => void } | null;
}) {
  const items = couch.shows.map((s, i) => {
    const st = stats(s.show, s.watched);
    const current = s.show.id === couch.currentShowId;
    // Now watching, then in progress, then not started, then finished; couch order within each.
    const rank = current ? 0 : !st.next ? 3 : st.watched > 0 ? 1 : 2;
    return { s, st, current, rank, i };
  });
  items.sort((a, b) => a.rank - b.rank || a.i - b.i);
  const going = items.filter((x) => x.st.next && x.st.watched > 0).length;

  return (
    <nav aria-label="Shows" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">On the couch</h2>
        <p className="text-muted-foreground text-xs tabular-nums">
          {couch.shows.length} {couch.shows.length === 1 ? 'show' : 'shows'}
          {going > 0 && ` · ${going} in progress`}
        </p>
      </div>
      <ul className="cl-shelf -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pt-1 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-x-4 sm:gap-y-5 sm:overflow-visible sm:px-0">
        {items.map(({ s, st, current }) => {
          const color = (PALETTE.find((x) => x.c === s.color) ?? PALETTE[0]).c;
          const on = s.show.id === selected;
          const pct = st.pct;
          return (
            <li key={s.show.id} className="w-[30%] max-w-32 min-w-24 shrink-0 snap-start sm:w-auto sm:max-w-none sm:min-w-0">
              <button
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => onPick(s.show.id)}
                className="group flex w-full flex-col gap-1.5 text-left"
                // The show's color, for its ring and progress bar.
                style={{ ['--tile' as string]: color }}
              >
                <span className={cn('cl-shelf-poster relative block aspect-[2/3] w-full overflow-hidden rounded-lg', on && 'is-on')}>
                  <Poster src={showPoster(s.show.poster)} title={s.show.title} size="fill" />
                  {current && (
                    <span className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase backdrop-blur-sm">
                      <Play className="size-2.5 fill-current" aria-hidden /> Now
                    </span>
                  )}
                  {/* The percentage over a shade at the poster's foot, and a bar along its edge. */}
                  <span className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2 pt-8 pb-2.5 text-white">
                    <span className="font-heading text-xl leading-none font-bold tabular-nums">
                      {pct}
                      <span className="text-xs font-semibold opacity-80">%</span>
                    </span>
                    {!st.next && <Check className="size-4" strokeWidth={3} aria-label="Finished" />}
                  </span>
                  <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                    <span className="block h-full bg-[var(--tile)]" style={{ width: `${pct}%` }} />
                  </span>
                </span>
                <span className="line-clamp-2 text-sm leading-tight font-semibold">{s.show.title}</span>
                <span className="text-muted-foreground -mt-1 text-xs tabular-nums">{st.next ? `Next ${shortCode(s.show, st.next)}` : 'Finished'}</span>
                {current && <span className="sr-only">(watching now)</span>}
              </button>
            </li>
          );
        })}
        {movies && (
          <li className="w-[30%] max-w-32 min-w-24 shrink-0 snap-start sm:w-auto sm:max-w-none sm:min-w-0">
            <button type="button" aria-current={movies.on ? 'page' : undefined} onClick={movies.onPick} className="group flex w-full flex-col gap-1.5 text-left">
              <span className={cn('cl-shelf-poster bg-muted text-muted-foreground relative grid aspect-[2/3] w-full place-content-center overflow-hidden rounded-lg', movies.on && 'is-on')}>
                <Clapperboard className="size-10" aria-hidden />
              </span>
              <span className="text-sm leading-tight font-semibold">Movies</span>
              <span className="text-muted-foreground -mt-1 text-xs tabular-nums">
                {movies.watched} of {movies.total} watched
              </span>
            </button>
          </li>
        )}
        <li className="w-[30%] max-w-32 min-w-24 shrink-0 snap-start sm:w-auto sm:max-w-none sm:min-w-0">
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
