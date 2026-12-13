/**
 * The owner adds someone to the couch: search for them by name or email with the SDK's
 * people search, then tap Add. They're on the couch at once. Someone without a
 * webecke.dev account yet can still be added by email; they join when they sign in.
 */
import type { WebeckePerson } from '@webecke/sdk';
import { isPeopleQuery, PeopleError, usePeopleSearch } from '@webecke/sdk/react';
import { Avatar, Button, Input, Label } from '@webecke/ui';
import { Check, LoaderCircle, Mail, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import type { Couch } from '../../shared/types';
import type { Actions } from '../lib/useCouchLog';

const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

export function AddPerson({ couch, actions, toast }: { couch: Couch; actions: Actions; toast: (m: string) => void }) {
  const [q, setQ] = useState('');
  const query = q.trim();
  const { people, loading, error } = usePeopleSearch(query);
  const [busy, setBusy] = useState<string | null>(null);
  const onCouch = new Set(couch.members.map((m) => m.userId));
  const email = looksLikeEmail(query) ? query.toLowerCase() : null;
  const invited = !!email && couch.invites.includes(email);
  const searched = isPeopleQuery(query) && !loading && !error;

  async function add(p: WebeckePerson) {
    setBusy(p.id);
    const ok = await actions.addMember(p);
    setBusy(null);
    if (ok) {
      toast(`${p.name} is on ${couch.name} now`);
      setQ('');
    }
  }

  async function addByEmail(address: string) {
    setBusy('email');
    const ok = await actions.invite(address);
    setBusy(null);
    if (ok) {
      toast(`Added ${address}. They'll join when they sign in.`);
      setQ('');
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="c-person">Add someone</Label>
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" aria-hidden />
        <Input
          id="c-person"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Their name or email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          className="pl-10"
        />
      </div>

      <div aria-live="polite" className="flex flex-col gap-2">
        {loading && (
          <p className="text-muted-foreground flex items-center gap-2 py-1 text-sm">
            <LoaderCircle className="size-4 animate-spin" /> Looking…
          </p>
        )}
        {error && (
          <p className="text-destructive py-1 text-sm">
            {error instanceof PeopleError && error.code === 'rate_limited' ? 'Searching a little fast. Try again in a moment.' : "Couldn't search for people just now. Try again in a minute."}
          </p>
        )}
        {!loading && people.length > 0 && (
          <ul className="flex flex-col divide-y rounded-lg border">
            {people.map((p) => (
              <li key={p.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-3">
                <Avatar name={p.name} src={p.picture} className="size-9" />
                <p className="min-w-0 flex-1 truncate font-semibold">{p.name}</p>
                {onCouch.has(p.id) ? (
                  <span className="text-muted-foreground flex items-center gap-1 px-2 text-sm">
                    <Check className="size-4" /> On this couch
                  </span>
                ) : (
                  <Button variant="outline" disabled={busy !== null} onClick={() => add(p)} aria-label={`Add ${p.name}`}>
                    {busy === p.id ? <LoaderCircle className="animate-spin" /> : <Plus />} Add
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {searched && people.length === 0 &&
          (email ? (
            invited ? (
              <p className="text-muted-foreground py-1 text-sm">{email} is already added. They'll join when they sign in.</p>
            ) : (
              <div className="flex flex-col items-start gap-2">
                <p className="text-muted-foreground text-sm">No one has signed in with that email yet. Add it anyway, and they'll join this couch when they do.</p>
                <Button variant="outline" disabled={busy !== null} onClick={() => addByEmail(email)}>
                  {busy === 'email' ? <LoaderCircle className="animate-spin" /> : <Mail />} Add {email}
                </Button>
              </div>
            )
          ) : (
            <p className="text-muted-foreground py-1 text-sm">No one by that name. Try their email instead.</p>
          ))}
      </div>
      <p className="text-muted-foreground text-sm">Nothing is sent. They'll see this couch the next time they open Couch Log.</p>
    </div>
  );
}
