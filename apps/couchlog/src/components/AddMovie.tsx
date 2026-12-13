/**
 * Adding a movie to the couch: search the catalog everyone shares first. If it isn't
 * there, look it up on TMDB and add it in one tap, or type in its name and year.
 */
import { Alert, AlertDescription, Button, cn, Input, Label } from '@webecke/ui';
import { Check, ExternalLink, Globe, LoaderCircle, Plus, Search } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatRuntime, TMDB_URL, type WebMovie } from '../../shared/tmdb';
import { LIMITS, type Movie } from '../../shared/types';
import { api, ApiError } from '../api';
import type { Actions } from '../lib/useCouchLog';
import { largeMoviePoster, moviePoster } from './Poster';
import { PosterZoom } from './PosterZoom';

export function AddMovie({
  first,
  onCouch,
  actions,
  onAdded,
  onCancel,
  toast,
}: {
  first: boolean;
  onCouch: Set<string>;
  actions: Actions;
  onAdded: () => void;
  onCancel?: () => void;
  toast: (m: string) => void;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Movie[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [web, setWeb] = useState<string | null>(null);
  const [addingWeb, setAddingWeb] = useState<number | null>(null);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    let live = true;
    setWeb(null);
    setSearching(true);
    const t = setTimeout(() => {
      api<{ movies: Movie[] }>(`/api/movies?q=${encodeURIComponent(q.trim())}`)
        .then((r) => live && (setResults(r.movies), setErr(null)))
        .catch((e: Error) => live && setErr(e.message))
        .finally(() => live && setSearching(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  async function add(m: { id: string; title: string }) {
    setAdding(m.id);
    const ok = await actions.addMovie(m.id);
    setAdding(null);
    if (ok) {
      toast(`${m.title} added. Enjoy the show!`);
      onAdded();
    }
  }

  /** A TMDB movie: into the catalog if it isn't there yet, then onto the couch. */
  async function addWeb(w: WebMovie) {
    setErr(null);
    setAddingWeb(w.tmdbId);
    try {
      const movieId = w.movieId ?? (await api<{ movie: Movie }>(`/api/web/movies/${w.tmdbId}`, { method: 'POST' })).movie.id;
      if (await actions.addMovie(movieId)) {
        toast(`${w.title} added. Enjoy the show!`);
        onAdded();
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setAddingWeb(null);
    }
  }

  if (typing) return <TypeMovie initialTitle={q.trim()} onCancel={() => setTyping(false)} onPick={add} />;

  return (
    <section className="cl-card bg-card shadow-card flex flex-col gap-4 rounded-xl border p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold">{first ? 'Start with a movie' : 'Add a movie'}</h2>
        <p className="text-muted-foreground">
          {first ? "Nothing's on this couch yet. Find a movie, add it, then mark it when you watch it." : 'Find it in the catalog everyone shares, or look it up online.'}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="mq">Find a movie</Label>
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" aria-hidden />
          <Input id="mq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. The Princess Bride" autoComplete="off" enterKeyHint="search" className="pl-10" autoFocus />
        </div>
      </div>

      {err && (
        <Alert variant="destructive">
          <AlertDescription>{err}</AlertDescription>
        </Alert>
      )}
      <div aria-live="polite" className="flex flex-col gap-2">
        {results === null ? (
          <p className="text-muted-foreground flex items-center gap-2 py-4">
            <LoaderCircle className="size-5 animate-spin" /> Looking…
          </p>
        ) : results.length === 0 ? (
          <p className="text-muted-foreground py-2">{q.trim() ? `No one has added “${q.trim()}” yet.` : 'No movies in the catalog yet.'}</p>
        ) : (
          <>
            {!q.trim() && <p className="text-muted-foreground text-sm">Popular on Couch Log</p>}
            <ul className="flex flex-col gap-2">
              {results.map((m) => (
                <MovieRow
                  key={m.id}
                  title={m.title}
                  poster={m.poster}
                  detail={[m.year, formatRuntime(m.runtime)].filter(Boolean).join(' · ')}
                  done={onCouch.has(m.id)}
                  busy={adding === m.id}
                  disabled={adding !== null}
                  label={`Add ${m.title}${m.year ? ` (${m.year})` : ''}`}
                  onAdd={() => add(m)}
                />
              ))}
            </ul>
          </>
        )}
        {searching && results !== null && <span className="sr-only">Searching…</span>}
      </div>

      {q.trim() &&
        (web === null ? (
          <Button variant="secondary" className="self-start" onClick={() => setWeb(q.trim())}>
            <Globe /> Look up “{q.trim()}” online
          </Button>
        ) : (
          <div className="flex flex-col gap-2 border-t pt-4">
            <p className="font-semibold">On TMDB</p>
            <WebMovies query={web} busy={addingWeb} onCouch={onCouch} onPick={addWeb} />
          </div>
        ))}

      <div className="flex flex-col gap-2 border-t pt-4">
        <p className="text-muted-foreground">Can't find it?</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setTyping(true)}>
            <Plus /> Type in a movie by hand
          </Button>
          {onCancel && (
            <Button variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

function MovieRow(p: {
  title: string;
  poster: string | null;
  detail: string;
  done: boolean;
  busy: boolean;
  disabled: boolean;
  label: string;
  onAdd: () => void;
  /** Its page on TMDB, for a result found there. */
  link?: string;
}) {
  // The row's button, also under the big poster (full width there, closing it first).
  const button = (big: boolean, close?: () => void) =>
    p.done ? (
      <span className={cn('text-muted-foreground flex items-center gap-1 px-2 text-sm', big && 'min-h-11 justify-center')}>
        <Check className="size-4" /> On this couch
      </span>
    ) : (
      <Button
        variant={big ? 'default' : 'outline'}
        className={cn(big && 'w-full')}
        onClick={() => {
          close?.();
          p.onAdd();
        }}
        disabled={p.disabled}
        aria-label={p.label}
      >
        {p.busy ? <LoaderCircle className="animate-spin" /> : <Plus />} Add
      </Button>
    );
  return (
    <li className="flex items-center gap-3 rounded-lg border p-2">
      <PosterZoom
        src={moviePoster(p.poster)}
        large={largeMoviePoster(p.poster)}
        title={p.title}
        detail={p.detail}
        link={p.link ? { href: p.link, label: 'See it on TMDB' } : undefined}
        action={(close) => button(true, close)}
      />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-semibold break-words">{p.title}</p>
        <p className="text-muted-foreground text-sm tabular-nums">{p.detail || ' '}</p>
      </div>
      {button(false)}
    </li>
  );
}

/** Movies found on TMDB for a name, each with an Add button, and the credit TMDB asks for. */
function WebMovies({ query, busy, onCouch, onPick }: { query: string; busy: number | null; onCouch: Set<string>; onPick: (m: WebMovie) => void }) {
  const [movies, setMovies] = useState<WebMovie[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setMovies(null);
    setErr(null);
    api<{ movies: WebMovie[] }>(`/api/web/movies?q=${encodeURIComponent(query)}`)
      .then((r) => live && setMovies(r.movies))
      .catch((e: Error) => live && setErr(e.message));
    return () => {
      live = false;
    };
  }, [query]);

  return (
    <div aria-live="polite" className="flex flex-col gap-2">
      {err ? (
        <Alert variant="destructive">
          <AlertDescription>{err}</AlertDescription>
        </Alert>
      ) : movies === null ? (
        <p className="text-muted-foreground flex items-center gap-2 py-2">
          <LoaderCircle className="size-5 animate-spin" /> Looking on TMDB…
        </p>
      ) : movies.length === 0 ? (
        <p className="text-muted-foreground py-2">TMDB doesn't have a movie called “{query}”. Check the spelling, or type it in.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {movies.map((m) => (
            <MovieRow
              key={m.tmdbId}
              title={m.title}
              poster={m.poster}
              detail={[m.year, m.movieId ? 'In the catalog' : null].filter(Boolean).join(' · ')}
              done={!!m.movieId && onCouch.has(m.movieId)}
              busy={busy === m.tmdbId}
              disabled={busy !== null}
              label={`Add ${m.title}${m.year ? ` (${m.year})` : ''}`}
              onAdd={() => onPick(m)}
              link={m.url}
            />
          ))}
        </ul>
      )}
      <a href={TMDB_URL} target="_blank" rel="noopener noreferrer" className="text-muted-foreground inline-flex min-h-11 items-center gap-1 self-start text-sm underline underline-offset-4">
        Movie info from TMDB <ExternalLink className="size-3.5" aria-hidden />
      </a>
    </div>
  );
}

/** A movie TMDB doesn't have (or when lookups aren't set up): its name, and its year if you know it. */
function TypeMovie({ initialTitle, onCancel, onPick }: { initialTitle: string; onCancel: () => void; onPick: (m: Movie) => void }) {
  const [title, setTitle] = useState(initialTitle);
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [existing, setExisting] = useState<Movie | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setExisting(null);
    setBusy(true);
    try {
      const { movie } = await api<{ movie: Movie }>('/api/movies', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), year: year.trim() ? Number(year) : null, runtime: null, poster: null }),
      });
      onPick(movie);
    } catch (e) {
      setErr((e as Error).message);
      if (e instanceof ApiError && e.body.existing) setExisting(e.body.existing as Movie);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="cl-card bg-card shadow-card flex flex-col gap-4 rounded-xl border p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold">Type in a movie</h2>
        <p className="text-muted-foreground">It goes in the catalog everyone shares, so others can add it too.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="mt">Name</Label>
        <Input id="mt" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={LIMITS.title} autoComplete="off" autoFocus />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="my">Year (if you know it)</Label>
        <Input id="my" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="e.g. 1987" className="w-32" autoComplete="off" />
      </div>
      {err && (
        <Alert variant="destructive">
          <AlertDescription>{err}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !title.trim()}>
          {busy && <LoaderCircle className="animate-spin" />} Add it
        </Button>
        {existing && (
          <Button type="button" variant="outline" onClick={() => onPick(existing)}>
            Add {existing.title}
            {existing.year ? ` (${existing.year})` : ''} instead
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
