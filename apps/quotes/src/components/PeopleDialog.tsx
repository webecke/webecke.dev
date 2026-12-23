/**
 * The names on the shared list that have no account. Whoever added one (or an admin)
 * can rename it, link it to an account, or remove it once it has no quotes.
 */
import { Alert, Avatar, Button, Dialog, Input, Label } from '@webecke/ui';
import { LoaderCircle, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { MAX_NAME_LENGTH } from '../../shared/quotes';
import type { NamedPerson, Picked } from '../people';
import { PersonSearch } from './PeoplePicker';

export type Change = (method: string, path: string, body?: object) => Promise<void>;

const countLabel = (n: number) => (n === 1 ? '1 quote' : `${n} quotes`);

export function PeopleDialog({ open, onClose, people, change }: { open: boolean; onClose: () => void; people: NamedPerson[]; change: Change }) {
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => setEditing(null), [open]);
  const names = people.filter((p) => p.userId === null);

  return (
    <Dialog open={open} onClose={onClose} title="People without accounts" description="Everyone on the board can pick these names. You can change the ones you added. To add one, type their name when you pin a quote.">
      {names.length === 0 ? (
        <p className="text-muted-foreground">No names yet.</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {names.map((p) => (
            <li key={p.id} className="flex flex-col gap-4 p-3">
              <div className="flex min-h-11 items-center gap-3">
                <Avatar name={p.label} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.label}</p>
                  <p className="text-muted-foreground text-sm">{countLabel(p.quotes)}</p>
                </div>
                {p.canManage && (
                  <Button variant="ghost" size="icon" aria-label={`Change ${p.label}`} aria-expanded={editing === p.id} onClick={() => setEditing(editing === p.id ? null : p.id)}>
                    <Pencil />
                  </Button>
                )}
              </div>
              {editing === p.id && <EditPerson person={p} people={people} change={change} onDone={() => setEditing(null)} />}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

function EditPerson({ person, people, change, onDone }: { person: NamedPerson; people: NamedPerson[]; change: Change; onDone: () => void }) {
  const id = useId();
  const [name, setName] = useState(person.label);
  const [account, setAccount] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(method: string, path: string, body?: object) {
    setBusy(true);
    setError(null);
    try {
      await change(method, `/api/people/${person.id}${path}`, body);
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function link() {
    const picked = account!.speaker;
    const userId = 'userId' in picked ? picked.userId : 'id' in picked ? people.find((p) => p.id === picked.id)?.userId : null;
    void run('POST', '/link', { userId });
  }

  return (
    <div className="flex flex-col gap-5">
      <form
        className="flex flex-col gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void run('PATCH', '', { name });
        }}
      >
        <Label htmlFor={id}>Name</Label>
        <div className="flex gap-2">
          <Input id={id} value={name} maxLength={MAX_NAME_LENGTH} required autoComplete="off" onChange={(e) => setName(e.target.value)} />
          <Button type="submit" variant="outline" disabled={busy || !name.trim() || name.trim() === person.label}>
            Rename
          </Button>
        </div>
      </form>
      {account ? (
        <div className="flex flex-col gap-3">
          <p>
            Move {countLabel(person.quotes)} from “{person.label}” to {account.label}’s account? You can’t undo this.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={link}>
              {busy && <LoaderCircle className="animate-spin" />} Link them
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setAccount(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <PersonSearch label="Do they have an account now? Link it" people={people} exclude={new Set()} accountsOnly onPick={setAccount} />
      )}
      {person.quotes === 0 && (
        <Button variant="outline" className="text-destructive self-start" disabled={busy} onClick={() => run('DELETE', '')}>
          <Trash2 /> Remove from the list
        </Button>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
    </div>
  );
}
