/**
 * The couch's movies: what's still to watch, and what you've watched with the day you
 * watched it. "Watched" marks today in one tap; tap a movie to change the day, log a
 * rewatch, or take a viewing back.
 */
import { Button, Dialog, Input, Label } from '@webecke/ui';
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatRuntime } from '../../shared/tmdb';
import type { CouchMovie, Movie, MovieWatch } from '../../shared/types';
import type { Actions } from '../lib/useCouchLog';
import { moviePoster, Poster } from './Poster';
import { TapAgain } from './TapAgain';

/** Today on this phone, as YYYY-MM-DD. */
export function today(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** "2026-12-12" → "Dec 12" this year, "Dec 12, 2025" before. */
export function formatDay(on: string): string {
  const d = new Date(`${on}T12:00:00`);
  const thisYear = on.slice(0, 4) === today().slice(0, 4);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(thisYear ? {} : { year: 'numeric' }) });
}

export const meta = (m: Movie) => [m.year, formatRuntime(m.runtime)].filter(Boolean).join(' · ');
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
/** Viewings not yet saved have a made-up id; they can't be changed until they land. */
const saving = (w: MovieWatch) => w.id.startsWith('new-');

export function MoviesView({
  movies,
  isOwner,
  actions,
  toast,
  onAdd,
}: {
  movies: CouchMovie[];
  isOwner: boolean;
  actions: Actions;
  toast: (m: string) => void;
  onAdd: () => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const toWatch = movies.filter((m) => m.watches.length === 0);
  const watched = movies.filter((m) => m.watches.length > 0).sort((a, b) => b.watches[0]!.on.localeCompare(a.watches[0]!.on));
  const open = movies.find((m) => m.movie.id === openId) ?? null;

  function watchToday(cm: CouchMovie) {
    actions.addWatch(cm.movie.id, today());
    toast(`✓ Watched ${cm.movie.title} today`);
  }

  return (
    <section aria-labelledby="movies-h" className="cl-card bg-card shadow-card flex flex-col gap-5 rounded-xl border p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="movies-h" className="text-3xl font-bold">
            Movies
          </h2>
          <p className="text-muted-foreground mt-1 text-sm tabular-nums">
            {watched.length} watched · {toWatch.length} to watch
          </p>
        </div>
        <Button variant="outline" onClick={onAdd}>
          <Plus /> Add a movie
        </Button>
      </div>

      {toWatch.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">To watch</h3>
          <ul className="flex flex-col gap-2">
            {toWatch.map((cm) => (
              <li key={cm.movie.id} className="flex items-center gap-2 rounded-lg border p-2">
                <MovieButton movie={cm.movie} detail={meta(cm.movie)} onClick={() => setOpenId(cm.movie.id)} />
                <Button variant="outline" onClick={() => watchToday(cm)} aria-label={`We watched ${cm.movie.title} today`}>
                  <Check /> Watched
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {watched.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Watched</h3>
          <ul className="flex flex-col gap-2">
            {watched.map((cm) => (
              <li key={cm.movie.id} className="flex items-center gap-2 rounded-lg border p-2">
                <MovieButton
                  movie={cm.movie}
                  detail={`${formatDay(cm.watches[0]!.on)}${cm.watches.length > 1 ? ` · ${times(cm.watches.length)}` : ''}`}
                  onClick={() => setOpenId(cm.movie.id)}
                />
                <Check className="text-muted-foreground mx-2 size-5 shrink-0" aria-hidden />
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog open={!!open} onClose={() => setOpenId(null)} title={open?.movie.title ?? ''} description={open ? meta(open.movie) || undefined : undefined}>
        {open && <MoviePanel key={open.movie.id} cm={open} isOwner={isOwner} actions={actions} toast={toast} onClose={() => setOpenId(null)} />}
      </Dialog>
    </section>
  );
}

function MovieButton({ movie, detail, onClick }: { movie: Movie; detail: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
      <Poster src={moviePoster(movie.poster)} title={movie.title} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-semibold break-words">{movie.title}</span>
        <span className="text-muted-foreground block text-sm tabular-nums">{detail || ' '}</span>
      </span>
    </button>
  );
}

/** One movie: log a viewing on any day, change or take back the ones logged, or (owner) remove it. */
export function MoviePanel({ cm, isOwner, actions, toast, onClose }: { cm: CouchMovie; isOwner: boolean; actions: Actions; toast: (m: string) => void; onClose: () => void }) {
  const [on, setOn] = useState(today());
  const max = today();
  const seen = cm.watches.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="watched-on">{seen ? 'Watched it again?' : 'When did you watch it?'}</Label>
        <div className="flex flex-wrap gap-2">
          <Input id="watched-on" type="date" value={on} max={max} onChange={(e) => setOn(e.target.value)} className="w-auto min-w-40 flex-1" />
          <Button
            disabled={!on || on > max}
            onClick={() => {
              actions.addWatch(cm.movie.id, on);
              toast(`✓ Watched ${cm.movie.title} ${on === max ? 'today' : `on ${formatDay(on)}`}`);
              onClose();
            }}
          >
            {seen ? <RotateCcw /> : <Check />} {seen ? 'Log a rewatch' : 'We watched it'}
          </Button>
        </div>
      </div>

      {seen && (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Watched {times(cm.watches.length)}</h3>
          <ul className="flex flex-col gap-2">
            {cm.watches.map((w) => (
              <Viewing key={w.id} w={w} max={max} title={cm.movie.title} actions={actions} movieId={cm.movie.id} />
            ))}
          </ul>
        </div>
      )}

      {isOwner && (
        <TapAgain
          className="self-start"
          label="Remove from this couch"
          armedLabel={`Tap again to remove ${cm.movie.title}`}
          onConfirm={async () => {
            onClose();
            if (await actions.removeMovie(cm.movie.id)) toast(`${cm.movie.title} removed`);
          }}
        />
      )}
    </div>
  );
}

function Viewing({ w, max, title, movieId, actions }: { w: MovieWatch; max: string; title: string; movieId: string; actions: Actions }) {
  const [draft, setDraft] = useState(w.on);
  useEffect(() => setDraft(w.on), [w.on]);
  const changed = draft !== w.on && !!draft && draft <= max;
  return (
    <li className="flex flex-wrap items-center gap-2">
      <Input type="date" aria-label={`Day you watched ${title}`} value={draft} max={max} disabled={saving(w)} onChange={(e) => setDraft(e.target.value)} className="w-auto min-w-40 flex-1" />
      {changed && (
        <Button variant="outline" onClick={() => actions.changeWatch(movieId, w.id, draft)}>
          Save
        </Button>
      )}
      <Button variant="ghost" size="icon" disabled={saving(w)} onClick={() => actions.removeWatch(movieId, w.id)} aria-label={`Take back the viewing on ${formatDay(w.on)}`}>
        <Trash2 />
      </Button>
    </li>
  );
}
