/**
 * Who can find a couch, for its owner: private, invite or open to people in a group with
 * them. Also the people asking to join, with yes and no.
 */
import { usePeople } from '@webecke/sdk/react';
import { Avatar, Button } from '@webecke/ui';
import { Check, Globe, LoaderCircle, Lock, Mail, X } from 'lucide-react';
import { useState } from 'react';
import type { Couch, Visibility } from '../../shared/types';
import type { Actions } from '../lib/useCouchLog';

const CHOICES: { id: Visibility; name: string; blurb: string; Icon: typeof Lock }[] = [
  { id: 'private', name: 'Private', blurb: 'Only people you add.', Icon: Lock },
  { id: 'invite', name: 'Invite (default)', blurb: 'People in your groups can see it and ask to join. You say yes or no.', Icon: Mail },
  { id: 'open', name: 'Open', blurb: 'People in your groups can see it and join.', Icon: Globe },
];

export function VisibilityPicker({ couch, actions, toast }: { couch: Couch; actions: Actions; toast: (m: string) => void }) {
  const [saving, setSaving] = useState<Visibility | null>(null);

  async function pick(v: Visibility) {
    if (v === couch.visibility || saving) return;
    setSaving(v);
    const ok = await actions.setVisibility(v);
    setSaving(null);
    if (ok) toast(v === 'private' ? `${couch.name} is private` : v === 'invite' ? 'People in your groups can ask to join' : 'People in your groups can join');
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-lg font-bold">Who can find this couch</legend>
      <div className="grid gap-2">
        {CHOICES.map(({ id, name, blurb, Icon }) => (
          <label
            key={id}
            className="has-[:focus-visible]:ring-ring/60 has-[:checked]:border-foreground has-[:checked]:bg-accent flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border-2 px-3 py-2.5 has-[:focus-visible]:ring-[3px]"
          >
            <input type="radio" name="visibility" value={id} checked={couch.visibility === id} onChange={() => pick(id)} className="sr-only" />
            <Icon className="text-muted-foreground size-5 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{name}</span>
              <span className="text-muted-foreground block text-sm">{blurb}</span>
            </span>
            {saving === id ? <LoaderCircle className="size-5 shrink-0 animate-spin" aria-label="Saving" /> : couch.visibility === id && <Check className="size-5 shrink-0" strokeWidth={3} aria-hidden />}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** People asking to join the couch (owner only): let them in, or not. */
export function JoinRequests({ couch, actions, toast }: { couch: Couch; actions: Actions; toast: (m: string) => void }) {
  const { people } = usePeople(couch.requests);
  const [busy, setBusy] = useState<string | null>(null);
  if (!couch.requests.length) return null;

  async function answer(userId: string, name: string, yes: boolean) {
    setBusy(userId);
    const ok = await actions.answerRequest(userId, yes);
    setBusy(null);
    if (ok) toast(yes ? `${name} is on ${couch.name} now` : `Said no to ${name}`);
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-lg font-bold">Asking to join</h3>
      <ul className="flex flex-col divide-y rounded-lg border">
        {couch.requests.map((id) => {
          const p = people[id];
          const name = p?.name ?? 'Someone';
          return (
            <li key={id} className="flex min-h-14 items-center gap-2 py-1.5 pr-1.5 pl-3">
              <Avatar name={name} src={p?.picture ?? null} className="size-9" />
              <p className="min-w-0 flex-1 truncate font-semibold">{name}</p>
              <Button variant="outline" disabled={busy !== null} onClick={() => answer(id, name, true)} aria-label={`Let ${name} join`}>
                {busy === id ? <LoaderCircle className="animate-spin" /> : <Check />} Let in
              </Button>
              <Button variant="ghost" size="icon" disabled={busy !== null} onClick={() => answer(id, name, false)} aria-label={`Say no to ${name}`}>
                <X />
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
