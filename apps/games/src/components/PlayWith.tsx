/**
 * "Play with someone you know": find people by name (the SDK's `usePeopleSearch()`, which
 * finds people in your groups and anyone else who can open Games), pick them, and start a
 * game with them at once. They move first, it shows in their Your games, and they get a
 * notification (worker/invite.ts, worker/turns.ts). Signed out, it shows nothing.
 */
import { useState } from 'react';
import type { WebeckePerson } from '@webecke/sdk';
import { usePeopleSearch, useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Avatar, Button, Input, Label } from '@webecke/ui';
import { LoaderCircle, Play, X } from 'lucide-react';
import { useAskForTurns } from './TurnPings';

/** Who the Worker seats: an id, the name and the goat search showed. */
export interface Invitee {
  id: string;
  name: string;
  picture: string | null;
}

export function PlayWith({ max, onStart, id = 'play-with' }: { max: number; onStart: (people: Invitee[]) => Promise<void>; id?: string }) {
  const { user } = useUser();
  const askForTurns = useAskForTurns();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Invitee[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const search = usePeopleSearch(query);
  if (!user) return null;

  const pick = (p: WebeckePerson) => {
    const person = { id: p.id, name: p.name, picture: p.picture };
    // A game for two: picking someone else swaps them in.
    setPicked((now) => (max === 1 ? [person] : now.some((x) => x.id === p.id) || now.length >= max ? now : [...now, person]));
    setQuery('');
  };
  async function start() {
    askForTurns();
    setBusy(true);
    setError(null);
    try {
      await onStart(picked);
    } catch (e) {
      setError((e as Error).message || 'Couldn’t start the game. Try again.');
      setBusy(false);
    }
  }

  const results = search.people.filter((p) => !picked.some((x) => x.id === p.id));
  const first = picked[0]?.name.split(' ')[0];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{max === 1 ? 'Who do you want to play?' : `Who do you want to play? (up to ${max})`}</Label>
        <Input id={id} type="search" autoComplete="off" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {query.trim().length >= 2 && (
        <div aria-live="polite">
          {search.loading ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <LoaderCircle className="size-4 animate-spin" aria-hidden /> Looking…
            </p>
          ) : search.error ? (
            <p className="text-destructive text-sm">Couldn’t search just now. Try again in a moment.</p>
          ) : results.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nobody by that name.</p>
          ) : (
            <ul className="bg-card flex flex-col overflow-hidden rounded-lg border">
              {results.map((p) => (
                <li key={p.id} className="border-b last:border-b-0">
                  <button
                    type="button"
                    onClick={() => pick(p)}
                    className="hover:bg-muted focus-visible:bg-muted flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left focus-visible:outline-none"
                  >
                    <Avatar name={p.name} src={p.picture} className="size-8" />
                    <span className="font-medium">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Playing with">
          {picked.map((p) => (
            <li key={p.id} className="bg-muted flex items-center gap-2 rounded-full py-1 pr-1 pl-1.5">
              <Avatar name={p.name} src={p.picture} className="size-7" />
              <span className="text-sm font-semibold">{p.name}</span>
              <button
                type="button"
                onClick={() => setPicked((now) => now.filter((x) => x.id !== p.id))}
                aria-label={`Remove ${p.name}`}
                className="hover:bg-background focus-visible:ring-ring flex size-9 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button className="sm:self-start" onClick={() => void start()} disabled={busy || picked.length === 0}>
        {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Play aria-hidden />}
        {picked.length === 1 ? `Start a game with ${first}` : 'Start the game'}
      </Button>
      {picked.length > 0 && <p className="text-muted-foreground text-sm">{first} goes first, and finds the game in Your games.</p>}
    </div>
  );
}
