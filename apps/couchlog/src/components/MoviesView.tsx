/**
 * A movie's viewings (MoviePanel, on its page: log one on any day, change the day or take
 * one back) and the small helpers for movie dates and details used across the app.
 */
import { Button, Input, Label } from '@webecke/ui';
import { Check, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatRuntime } from '../../shared/tmdb';
import type { CouchMovie, Movie, MovieWatch } from '../../shared/types';
import type { Actions } from '../lib/useCouchLog';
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
