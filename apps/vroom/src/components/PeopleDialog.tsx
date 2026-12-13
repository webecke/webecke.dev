/**
 * Who a car is shared with. The owner adds people by searching their name or typing
 * their exact email (the SDK's people search), and can remove them; anyone else can
 * leave. Only ids are stored; names and goats are looked up when shown.
 */
import type { WebeckePerson } from '@webecke/sdk';
import { PeopleError, isPeopleQuery, usePeople, usePeopleSearch } from '@webecke/sdk/react';
import { Avatar, Button, Dialog, Input, Label } from '@webecke/ui';
import { Check, LoaderCircle, LogOut, Plus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Car } from '../../shared/types';
import { MAX_PEOPLE_PER_CAR } from '../../shared/validate';
import type { Vroom } from '../lib/useVroom';

const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

export function PeopleDialog({ vroom, car, open, onClose, onLeft }: { vroom: Vroom; car: Car; open: boolean; onClose: () => void; onLeft: () => void }) {
  const owner = car.role === 'owner';
  const { people: byId } = usePeople(open ? car.members.map((m) => m.userId) : []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [open]);

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={`Who drives ${car.name}`} description={owner ? 'Everyone here can log fill-ups and maintenance, and see the history.' : 'Everyone here can log fill-ups and maintenance. Only the owner can add or remove people.'}>
      <div className="flex flex-col gap-5">
        <ul className="flex flex-col divide-y rounded-lg border">
          {car.members.map((m) => {
            const isMe = m.userId === vroom.me?.id;
            const person = byId[m.userId];
            const name = isMe ? `${vroom.me!.name} (you)` : (person?.name ?? 'Someone');
            return (
              <li key={m.userId} className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-3">
                <Avatar name={name} src={isMe ? vroom.me!.picture : person?.picture} className="size-9" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name}</p>
                  {m.role === 'owner' && <p className="text-muted-foreground text-sm">Owner</p>}
                </div>
                {owner && m.role !== 'owner' && (
                  <Button variant="ghost" size="icon" aria-label={`Remove ${name}`} disabled={busy !== null} onClick={() => run(m.userId, () => vroom.removeMember(car.id, m.userId))}>
                    {busy === m.userId ? <LoaderCircle className="animate-spin" /> : <X />}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>

        {owner && car.members.length < MAX_PEOPLE_PER_CAR && <AddPerson car={car} disabled={busy !== null} onAdd={(p) => run(p.id, () => vroom.addMember(car.id, p.id))} busyId={busy} />}

        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}

        {!owner && (
          <Button
            variant="outline"
            className="text-destructive self-start"
            disabled={busy !== null}
            onClick={() =>
              run('leave', async () => {
                await vroom.removeMember(car.id, vroom.me!.id);
                onLeft();
              })
            }
          >
            {busy === 'leave' ? <LoaderCircle className="animate-spin" /> : <LogOut />} Leave this car
          </Button>
        )}
      </div>
    </Dialog>
  );
}

function AddPerson({ car, disabled, busyId, onAdd }: { car: Car; disabled: boolean; busyId: string | null; onAdd: (p: WebeckePerson) => void }) {
  const [q, setQ] = useState('');
  const query = q.trim();
  const { people, loading, error } = usePeopleSearch(query);
  const onCar = new Set(car.members.map((m) => m.userId));
  const searched = isPeopleQuery(query) && !loading && !error;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="p-search">Share with someone</Label>
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" aria-hidden />
        <Input id="p-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Their name or email" autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" className="pl-10" />
      </div>
      <div aria-live="polite" className="flex flex-col gap-2">
        {loading && (
          <p className="text-muted-foreground flex items-center gap-2 py-1 text-sm">
            <LoaderCircle className="size-4 animate-spin" /> Looking…
          </p>
        )}
        {error && (
          <p className="text-destructive py-1 text-sm">
            {error instanceof PeopleError && error.code === 'rate_limited' ? 'Searching a little fast. Try again in a moment.' : 'Couldn’t search for people just now. Are you online?'}
          </p>
        )}
        {!loading && people.length > 0 && (
          <ul className="flex flex-col divide-y rounded-lg border">
            {people.map((p) => (
              <li key={p.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-3">
                <Avatar name={p.name} src={p.picture} className="size-9" />
                <p className="min-w-0 flex-1 truncate font-semibold">{p.name}</p>
                {onCar.has(p.id) ? (
                  <span className="text-muted-foreground flex items-center gap-1 px-2 text-sm">
                    <Check className="size-4" /> Added
                  </span>
                ) : (
                  <Button
                    variant="outline"
                    disabled={disabled}
                    aria-label={`Add ${p.name}`}
                    onClick={() => {
                      onAdd(p);
                      setQ('');
                    }}
                  >
                    {busyId === p.id ? <LoaderCircle className="animate-spin" /> : <Plus />} Add
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {searched && people.length === 0 && (
          <p className="text-muted-foreground py-1 text-sm">
            {looksLikeEmail(query) ? 'No one has signed in to webecke.dev with that email yet. Ask them to open vroom.webecke.dev once, then add them.' : 'No one by that name. Try their email instead.'}
          </p>
        )}
      </div>
    </div>
  );
}
