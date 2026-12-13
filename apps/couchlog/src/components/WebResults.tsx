/**
 * Shows found on TVmaze for a name, each with one button. Add a show uses it to add a
 * show in one tap; the show editor uses it to fill in episode titles. TVmaze's license
 * asks for credit, so the list links back to it.
 */
import { Alert, AlertDescription, Button } from '@webecke/ui';
import { Check, ExternalLink, LoaderCircle } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { TVMAZE_CREDIT, TVMAZE_URL, type WebShow } from '../../shared/tvmaze';
import { api } from '../api';

export function WebResults({
  query,
  busy,
  done,
  action,
  onPick,
}: {
  /** The show name to look up. */
  query: string;
  /** The TVmaze id being worked on, if any. */
  busy: number | null;
  /** Shows that need no button (already on the couch), with what to say instead. */
  done?: (s: WebShow) => ReactNode | null;
  /** The button's text, e.g. "Add". */
  action: string;
  onPick: (s: WebShow) => void;
}) {
  const [shows, setShows] = useState<WebShow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setShows(null);
    setErr(null);
    api<{ shows: WebShow[] }>(`/api/web/shows?q=${encodeURIComponent(query)}`)
      .then((r) => live && setShows(r.shows))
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
      ) : shows === null ? (
        <p className="text-muted-foreground flex items-center gap-2 py-2">
          <LoaderCircle className="size-5 animate-spin" /> Looking on TVmaze…
        </p>
      ) : shows.length === 0 ? (
        <p className="text-muted-foreground py-2">TVmaze doesn't have a show called “{query}”. Check the spelling, or add it by hand.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shows.map((s) => {
            const note = done?.(s);
            return (
              <li key={s.tvmazeId} className="flex items-center gap-3 rounded-lg border py-2 pr-2 pl-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {s.title}
                    {s.year && <span className="text-muted-foreground font-normal"> ({s.year})</span>}
                  </p>
                  <p className="text-muted-foreground truncate text-sm">
                    {[s.network, s.showId ? 'In the catalog' : null].filter(Boolean).join(' · ') || ' '}
                  </p>
                </div>
                {note ? (
                  <span className="text-muted-foreground flex items-center gap-1 px-2 text-sm">
                    <Check className="size-4" /> {note}
                  </span>
                ) : (
                  <Button type="button" variant="outline" onClick={() => onPick(s)} disabled={busy !== null} aria-label={`${action} ${s.title}${s.year ? ` (${s.year})` : ''}`}>
                    {busy === s.tvmazeId && <LoaderCircle className="animate-spin" />} {action}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <a href={TVMAZE_URL} target="_blank" rel="noopener noreferrer" className="text-muted-foreground inline-flex min-h-11 items-center gap-1 self-start text-sm underline underline-offset-4">
        {TVMAZE_CREDIT} <ExternalLink className="size-3.5" aria-hidden />
      </a>
    </div>
  );
}
