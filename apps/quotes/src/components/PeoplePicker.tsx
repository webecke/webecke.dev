/**
 * Pick people by name: from the shared list, from accounts (the SDK's people search), or
 * by adding a new name. PersonSearch is the search box and its results; PeoplePicker
 * adds the chips of who's picked.
 */
import { PeopleError } from '@webecke/sdk/react';
import { Avatar, Button, Input, Label } from '@webecke/ui';
import { LoaderCircle, Plus, Search, X } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { MAX_NAME_LENGTH, MAX_SPEAKERS } from '../../shared/quotes';
import { fold, pickNewName, useMatches, type NamedPerson, type Picked } from '../people';

export function PersonSearch({ label, people, exclude, accountsOnly = false, onPick }: { label: string; people: NamedPerson[]; exclude: ReadonlySet<string>; accountsOnly?: boolean; onPick: (p: Picked) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const { matches, newName, loading, error } = useMatches(text, accountsOnly ? people.filter((p) => p.userId) : people);
  const options = matches.filter((m) => !exclude.has(m.key));
  const adding = newName !== null && !accountsOnly && !exclude.has(pickNewName(newName).key) ? pickNewName(newName) : null;
  const typed = fold(text) !== '';

  function pick(p: Picked) {
    onPick(p);
    setText('');
    input.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Enter' || !typed || e.nativeEvent.isComposing) return;
    e.preventDefault(); // pick someone, rather than send the form
    const first = options[0] ?? (loading ? null : adding);
    if (first) pick(first);
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" aria-hidden />
        <Input
          ref={input}
          id={id}
          value={text}
          maxLength={MAX_NAME_LENGTH}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={accountsOnly ? 'Their name or email' : 'Type a name'}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          className="pl-10"
        />
      </div>
      {!typed && options.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {options.map((p) => (
            <Button key={p.key} type="button" variant="outline" className="max-w-full gap-1.5 rounded-full px-3" aria-label={`Pick ${p.label}`} onClick={() => pick(p)}>
              <Plus /> <span className="truncate">{p.label}</span>
            </Button>
          ))}
        </div>
      )}
      <div aria-live="polite" className="flex flex-col gap-2">
        {typed && (options.length > 0 || (adding && !loading)) && (
          <ul className="flex flex-col divide-y rounded-lg border">
            {options.map((p) => (
              <li key={p.key}>
                <button type="button" className="hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring/60 flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-left outline-none focus-visible:ring-[3px]" onClick={() => pick(p)}>
                  <Avatar name={p.label} src={p.picture} className="size-8" />
                  <span className="min-w-0 truncate font-medium">{p.label}</span>
                </button>
              </li>
            ))}
            {adding && !loading && (
              <li>
                <button type="button" className="hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring/60 flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-left outline-none focus-visible:ring-[3px]" onClick={() => pick(adding)}>
                  <Plus className="m-1.5 size-5 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">
                    Add “{adding.label}” <span className="text-muted-foreground text-sm">(no account needed)</span>
                  </span>
                </button>
              </li>
            )}
          </ul>
        )}
        {loading && (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <LoaderCircle className="size-4 animate-spin" /> Looking…
          </p>
        )}
        {error && (
          <p className="text-destructive text-sm">
            {error instanceof PeopleError && error.code === 'rate_limited' ? 'Searching a little fast. Try again in a moment.' : 'Couldn’t search accounts just now.'}
          </p>
        )}
        {typed && !loading && !error && options.length === 0 && !adding && <p className="text-muted-foreground text-sm">No one else found.</p>}
      </div>
    </div>
  );
}

export function PeoplePicker({ people, picked, onChange }: { people: NamedPerson[]; picked: Picked[]; onChange: (picked: Picked[]) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {picked.length < MAX_SPEAKERS ? (
        <PersonSearch label="Who said it" people={people} exclude={new Set(picked.map((p) => p.key))} onPick={(p) => onChange([...picked, p])} />
      ) : (
        <p className="text-sm">That’s the most people a quote can have.</p>
      )}
      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="People who said it">
          {picked.map((p) => (
            <li key={p.key} className="bg-secondary text-secondary-foreground flex max-w-full items-center gap-2 rounded-full pl-1.5">
              <Avatar name={p.label} src={p.picture} className="size-8" />
              <span className="min-w-0 truncate font-medium">{p.label}</span>
              <button
                type="button"
                aria-label={`Take off ${p.label}`}
                className="focus-visible:ring-ring/60 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full outline-none hover:bg-black/10 focus-visible:ring-[3px] dark:hover:bg-white/10"
                onClick={() => onChange(picked.filter((x) => x.key !== p.key))}
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
