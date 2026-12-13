/**
 * Couches you could join: ones whose owner shares a webecke.dev group with you and set
 * them to invite (ask to join) or open (join now). Private couches never show here.
 */
import { usePeople } from '@webecke/sdk/react';
import { Avatar, Button } from '@webecke/ui';
import { Hourglass, LoaderCircle, LogIn, Mail, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FoundCouch } from '../../shared/types';
import { api } from '../api';
import type { Actions } from '../lib/useCouchLog';

export function FindCouches({ actions, toast, onJoined }: { actions: Actions; toast: (m: string) => void; onJoined: () => void }) {
  const [couches, setCouches] = useState<FoundCouch[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { people } = usePeople(couches?.map((c) => c.ownerId) ?? []);

  useEffect(() => {
    let live = true;
    api<{ couches: FoundCouch[] }>('/api/discover')
      .then((r) => live && setCouches(r.couches))
      .catch((e: Error) => live && setErr(e.message));
    return () => {
      live = false;
    };
  }, []);

  const mark = (id: string, requested: boolean) => setCouches((list) => list?.map((c) => (c.id === id ? { ...c, requested } : c)) ?? null);

  async function join(c: FoundCouch) {
    setBusy(c.id);
    setErr(null);
    try {
      if (await actions.joinCouch(c.id)) {
        toast(`You're on ${c.name}`);
        onJoined();
      } else {
        mark(c.id, true);
        toast(`Asked to join ${c.name}. It shows up here once they say yes.`);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function takeBack(c: FoundCouch) {
    setBusy(c.id);
    setErr(null);
    try {
      await actions.cancelRequest(c.id);
      mark(c.id, false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-lg font-bold">Join a couch</h3>
      {err && <p className="text-destructive text-sm">{err}</p>}
      {!couches ? (
        !err && (
          <p className="text-muted-foreground flex items-center gap-2 py-1 text-sm">
            <LoaderCircle className="size-4 animate-spin" /> Looking for couches…
          </p>
        )
      ) : couches.length === 0 ? (
        <p className="text-muted-foreground text-sm">No couches to join yet. When someone in your groups opens a couch to the group, it shows up here.</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {couches.map((c) => {
            const owner = people[c.ownerId];
            const ownerName = owner?.name ?? 'Someone';
            return (
              <li key={c.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-3">
                <Avatar name={ownerName} src={owner?.picture ?? null} className="size-9" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 font-semibold break-words">{c.name}</p>
                  <p className="text-muted-foreground flex items-center gap-1 truncate text-sm">
                    {c.requested ? (
                      <>
                        <Hourglass className="size-3.5 shrink-0" aria-hidden /> Asked
                      </>
                    ) : (
                      <>
                        {ownerName}'s · {c.people} {c.people === 1 ? 'person' : 'people'}
                      </>
                    )}
                  </p>
                </div>
                {c.visibility === 'open' ? (
                  <Button variant="outline" disabled={busy !== null} onClick={() => join(c)} aria-label={`Join ${c.name}`} className="shrink-0">
                    {busy === c.id ? <LoaderCircle className="animate-spin" /> : <LogIn />} Join
                  </Button>
                ) : c.requested ? (
                  <Button variant="ghost" disabled={busy !== null} onClick={() => takeBack(c)} aria-label={`Take back asking to join ${c.name}`} className="shrink-0">
                    {busy === c.id ? <LoaderCircle className="animate-spin" /> : <Undo2 />} Take back
                  </Button>
                ) : (
                  <Button variant="outline" disabled={busy !== null} onClick={() => join(c)} aria-label={`Ask to join ${c.name}`} className="shrink-0">
                    {busy === c.id ? <LoaderCircle className="animate-spin" /> : <Mail />} Ask
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
