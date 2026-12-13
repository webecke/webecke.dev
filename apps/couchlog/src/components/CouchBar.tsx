/** Which couch you're on, who's on it, and the panel for changing it. */
import type { WebeckeUser } from '@webecke/sdk';
import { Alert, AlertDescription, Avatar, Button, Dialog, Input, Label, NativeSelect } from '@webecke/ui';
import { LoaderCircle, Mail, Plus, Settings2, Sofa, UserMinus, Users, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { LIMITS, type Couch, type CouchSummary } from '../../shared/types';
import type { Actions, SyncState } from '../lib/useCouchLog';
import { useMembers } from '../lib/useMembers';
import { AddPerson } from './AddPerson';
import { JoinRequests, VisibilityPicker } from './Sharing';
import { TapAgain } from './TapAgain';

const NO_ONE: Couch['members'] = [];
const SYNC_TEXT: Record<SyncState, string> = { loading: 'Loading…', synced: 'Synced', saving: 'Saving…', offline: 'Not synced' };

export function CouchBar({
  couches,
  couch,
  sync,
  onOpen,
  onPick,
  newCouches,
  onFind,
}: {
  couches: CouchSummary[];
  couch: Couch | null;
  sync: SyncState;
  onOpen: () => void;
  onPick: (id: string) => void;
  /** Couches in your groups you haven't seen yet. */
  newCouches: number;
  onFind: () => void;
}) {
  const current = couches.find((c) => c.id === couch?.id);
  const people = useMembers(couch?.members ?? NO_ONE);
  // People asking to join your couches: the open couch's own list is the freshest.
  const asking = (c: CouchSummary) => (c.id === couch?.id ? couch.requests.length : c.requests);
  const waiting = couches.reduce((n, c) => n + asking(c), 0);
  return (
    <div className="flex items-start gap-2">
      {/* items-start: the buttons line up with the couch picker, not with it plus the sync line. */}
      <div className="min-w-0 flex-1">
        {couches.length > 1 ? (
          <NativeSelect aria-label="Couch" value={couch?.id ?? ''} onChange={(e) => onPick(e.target.value)} className="font-heading w-full max-w-full truncate text-lg font-bold sm:w-auto">
            {couches.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {asking(c) > 0 && ` · ${asking(c)} asking to join`}
              </option>
            ))}
          </NativeSelect>
        ) : (
          <p className="font-heading truncate text-xl font-bold">{current?.name ?? couch?.name ?? ''}</p>
        )}
        <p className="text-muted-foreground mt-0.5 flex items-center gap-1.5 text-xs">
          <i aria-hidden className={`inline-block size-2 rounded-full ${sync === 'synced' ? 'bg-green-500' : sync === 'offline' ? 'bg-red-500' : 'bg-muted-foreground'}`} />
          {SYNC_TEXT[sync]}
        </p>
      </div>
      <Button
        variant="outline"
        onClick={onFind}
        aria-haspopup="dialog"
        aria-label={newCouches ? `Couches in your groups: ${newCouches} new` : 'Couches in your groups'}
        className="relative shrink-0 px-2.5"
      >
        {newCouches > 0 && (
          <span aria-hidden className="bg-highlight text-highlight-foreground ring-card absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full text-xs font-bold ring-2">
            {newCouches > 9 ? '9+' : newCouches}
          </span>
        )}
        <Sofa />
        <span className="hidden sm:inline">Find couches</span>
      </Button>
      <Button
        variant="outline"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-label={waiting ? `People and couches: ${waiting} asking to join` : 'People and couches'}
        className="relative shrink-0 px-2.5"
      >
        {waiting > 0 && (
          <span aria-hidden className="bg-destructive ring-card absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full text-xs font-bold text-white ring-2">
            {waiting > 9 ? '9+' : waiting}
          </span>
        )}
        {people.length > 1 ? (
          <span className="flex -space-x-2">
            {people.slice(0, 2).map((m) => (
              <Avatar key={m.userId} name={m.name} src={m.picture} className="ring-card size-7 ring-2" />
            ))}
          </span>
        ) : (
          <Users />
        )}
        <Settings2 className="size-4" />
      </Button>
    </div>
  );
}

/** Who's on the couch, adding people, renaming, more couches, and leaving or deleting: a modal over the page. */
export function CouchDialog({ open, onClose, ...rest }: { open: boolean; onClose: () => void; user: WebeckeUser; couch: Couch; actions: Actions; toast: (m: string) => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={rest.couch.name}
      description="Everyone on a couch shares its shows and progress, and anyone on it can mark episodes and pick what's next."
    >
      {/* Keyed by couch: switching couches (say, after starting a new one) starts the fields fresh. */}
      <CouchPanel key={rest.couch.id} onClose={onClose} {...rest} />
    </Dialog>
  );
}

function CouchPanel({ user, couch, actions, onClose, toast }: { user: WebeckeUser; couch: Couch; actions: Actions; onClose: () => void; toast: (m: string) => void }) {
  const owner = couch.role === 'owner';
  const [name, setName] = useState(couch.name);
  const members = useMembers(couch.members);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setErr(null);
    try {
      return await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const rename = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && name.trim() !== couch.name) run('rename', async () => (await actions.rename(name)) && toast('Couch renamed'));
  };
  const create = (e: FormEvent) => {
    e.preventDefault();
    if (newName.trim()) run('create', async () => {
      const c = await actions.createCouch(newName);
      toast(`${c.name} is ready. Add people to it here.`);
      setNewName('');
    });
  };

  return (
    <>
      {err && (
        <Alert variant="destructive">
          <AlertDescription>{err}</AlertDescription>
        </Alert>
      )}

      {owner && (
        <form onSubmit={rename} className="flex flex-col gap-2">
          <Label htmlFor="c-name">Couch name</Label>
          <div className="flex gap-2">
            <Input id="c-name" value={name} maxLength={LIMITS.couchName} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            <Button type="submit" variant="outline" disabled={busy === 'rename' || !name.trim() || name.trim() === couch.name}>
              Save
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-lg font-bold">On this couch</h3>
        <ul className="flex flex-col divide-y rounded-lg border">
          {members.map((m) => (
            <li key={m.userId} className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-3">
              <Avatar name={m.name} src={m.picture} className="size-9" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {m.name}
                  {m.userId === user.id && <span className="text-muted-foreground font-normal"> (you)</span>}
                </p>
                <p className="text-muted-foreground text-sm">{m.role === 'owner' ? 'Owner' : 'Member'}</p>
              </div>
              {owner && m.role !== 'owner' && (
                <Button variant="ghost" size="icon" aria-label={`Remove ${m.name}`} disabled={busy !== null} onClick={() => run('rm' + m.userId, () => actions.removeMember(m.userId))}>
                  <UserMinus />
                </Button>
              )}
            </li>
          ))}
          {couch.invites.map((e) => (
            <li key={e} className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-3">
              <span className="bg-muted grid size-9 shrink-0 place-items-center rounded-full">
                <Mail className="text-muted-foreground size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{e}</p>
                <p className="text-muted-foreground text-sm">Joins when they sign in</p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Take back the invite for ${e}`} disabled={busy !== null} onClick={() => run('un' + e, () => actions.uninvite(e))}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      </div>

      {owner && <JoinRequests couch={couch} actions={actions} toast={toast} />}

      {owner && <AddPerson couch={couch} actions={actions} toast={toast} />}

      {owner && <VisibilityPicker couch={couch} actions={actions} toast={toast} />}

      <div className="flex flex-col gap-2 border-t pt-4">
        <form onSubmit={create} className="flex flex-col gap-2">
          <Label htmlFor="c-new">Start another couch</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="c-new" placeholder="e.g. Date night" maxLength={LIMITS.couchName} value={newName} onChange={(e) => setNewName(e.target.value)} autoComplete="off" />
            <Button type="submit" variant="outline" disabled={busy === 'create' || !newName.trim()} className="shrink-0">
              {busy === 'create' ? <LoaderCircle className="animate-spin" /> : <Plus />} New couch
            </Button>
          </div>
        </form>
        <TapAgain
          className="self-start"
          label={owner ? 'Delete this couch' : 'Leave this couch'}
          armedLabel={owner ? `Tap again to delete ${couch.name} and its progress` : `Tap again to leave ${couch.name}`}
          onConfirm={() => run('leave', async () => {
            if (await actions.leaveOrDelete(user.id, owner)) {
              toast(owner ? `${couch.name} deleted` : `You left ${couch.name}`);
              onClose();
            }
          })}
        />
      </div>
    </>
  );
}
