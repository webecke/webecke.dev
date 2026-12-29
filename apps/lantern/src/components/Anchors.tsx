/** Anchors: a few short passages to read out loud each day. The list, the form, and the reading. */
import { Alert, Badge, Button, cn, Container, Dialog, Input, Label, Textarea } from '@webecke/ui';
import { ArrowDown, ArrowUp, Check, LoaderCircle, Pencil, Plus, X } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { passageToday, readToday, todaysPassages } from '../../shared/anchors';
import { MAX, type Anchor, type Journal, type Passage } from '../../shared/types';
import { useSave, type Change } from '../journal';
import { Patch, Scene } from './Scene';

const ACCENT = 'bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90';
/** A quiet button on the dusk background. */
const ON_DUSK = 'text-current hover:bg-white/15 hover:text-current';

/** The way into today's reading. Nothing at all without anchors; after reading, it steps back. */
export function ReadButton({ journal, today, onRead, className }: { journal: Journal; today: string; onRead: () => void; className?: string }) {
  if (!journal.anchors.some((a) => !a.aside)) return null;
  return readToday(journal.anchorReads, today) ? (
    <p className={cn('flex flex-wrap items-center gap-x-1', className)}>
      <Check className="size-5" aria-hidden /> Anchors read today
      <Button variant="ghost" className={cn('px-2 underline underline-offset-4', ON_DUSK)} onClick={onRead}>Read again</Button>
    </p>
  ) : (
    <Button className={cn(ACCENT, className)} onClick={onRead}>Read your anchors</Button>
  );
}

/** Today's anchors, one at a time and large. Getting to the end marks the day. */
export function ReadAnchors({ journal, today, change, onClose }: { journal: Journal; today: string; change: Change; onClose: () => void }) {
  // Held from the start, so a reload or midnight can't swap the words mid-reading.
  const [passages] = useState(() => todaysPassages(journal, today));
  const [at, setAt] = useState(0);
  const { saving, error, save } = useSave();
  const passage = passages[at];
  const last = at === passages.length - 1;
  const go = (to: number) => {
    setAt(to);
    window.scrollTo(0, 0);
  };

  if (!passage) {
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-6 py-10 text-center">
        <p role="status" className="font-heading text-3xl font-bold text-balance sm:text-4xl">Carry them with you today.</p>
        <Button className={ACCENT} autoFocus onClick={onClose}>Done</Button>
      </Container>
    );
  }
  return (
    <Container className="flex flex-1 flex-col">
      <div className="flex items-center justify-between pt-4">
        <p className="opacity-85">{at + 1} of {passages.length}</p>
        <Button variant="ghost" size="icon" className={cn('-mr-2', ON_DUSK)} aria-label="Stop reading" onClick={onClose}><X /></Button>
      </div>
      <div aria-live="polite" className="flex flex-1 flex-col justify-center gap-5 py-8">
        <p className={cn('font-heading leading-snug whitespace-pre-line break-words', passage.text.length > 280 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl')}>{passage.text}</p>
        {passage.source && <p className="text-lg break-words opacity-85">{passage.source}</p>}
      </div>
      {error && <Alert variant="destructive" className="mb-3">{error}</Alert>}
      {/* In reach however long the passage is. */}
      <div className="bg-header sticky bottom-0 flex justify-between gap-2 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button variant="ghost" className={cn(ON_DUSK, at === 0 && 'invisible')} onClick={() => go(at - 1)}>Back</Button>
        <Button
          autoFocus
          className={cn('min-w-32', ACCENT)}
          disabled={saving}
          onClick={async () => {
            if (!last || (await save(() => change('PUT', '/api/anchors/read', {})))) go(at + 1);
          }}
        >
          {saving && <LoaderCircle className="animate-spin" />}
          {last ? 'Finish' : 'Next'}
        </Button>
      </div>
    </Container>
  );
}

function Words({ passage, small }: { passage: Passage; small?: boolean }) {
  return (
    <>
      <p className={cn('font-heading whitespace-pre-line break-words', small ? 'text-lg' : 'text-xl')}>{passage.text}</p>
      {passage.source && <p className="text-muted-foreground mt-1 break-words">{passage.source}</p>}
    </>
  );
}

export function AnchorsPage({ journal, today, change, onRead }: { journal: Journal; today: string; change: Change; onRead: () => void }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Anchor | null>(null);
  const { saving, error, save } = useSave();
  const active = journal.anchors.filter((a) => !a.aside);
  const aside = journal.anchors.filter((a) => a.aside);
  const full = active.length >= MAX.anchors;

  const move = (from: number, to: number) => {
    const ids = active.map((a) => a.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    void save(() => change('PUT', '/api/anchors/order', { ids }));
  };

  return (
    <>
      <Scene today={today} wide>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-4xl font-bold sm:text-5xl">Anchors</h2>
          {!full && (
            <Button variant="ghost" className={cn('border border-current/40', ON_DUSK)} onClick={() => setAdding(true)}>
              <Plus /> New anchor
            </Button>
          )}
        </div>
        <ReadButton journal={journal} today={today} onRead={onRead} className="mt-4" />
      </Scene>
      <Container wide className="relative -mt-6 flex flex-col gap-8 pb-8 sm:-mt-10">
        <Patch className="flex flex-col gap-6">
          {active.length === 0 ? (
            <>
              <p className="max-w-2xl text-lg">Anchors are a few short scriptures or quotes to read out loud each day. Some can stay the same, and some can take turns.</p>
              <Button className="self-start" onClick={() => setAdding(true)}>Add your first</Button>
            </>
          ) : (
            <ol className="flex flex-col gap-6">
              {active.map((a, i) => {
                const name = `anchor ${i + 1}`;
                const now = passageToday(a.passages, journal.anchorReads, today);
                return (
                  <li key={a.id} className="flex flex-col gap-2 border-t pt-5 first:border-t-0 first:pt-0 md:flex-row md:items-start md:justify-between md:gap-8">
                    <div className="min-w-0 max-w-2xl flex-1">
                      {a.passages.length === 1 ? (
                        <Words passage={now} />
                      ) : (
                        <>
                          <p className="text-muted-foreground text-sm">These take turns</p>
                          <ul className="mt-2 flex flex-col gap-4">
                            {a.passages.map((p, n) => (
                              <li key={n} className="border-l-2 pl-4">
                                {p === now && <Badge variant="secondary" className="mb-1">Today</Badge>}
                                <Words passage={p} small />
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>
                    <div className="-ml-3 flex shrink-0 md:ml-0">
                      <Button variant="ghost" size="icon" aria-label={`Move ${name} up`} disabled={saving || i === 0} onClick={() => move(i, i - 1)}><ArrowUp /></Button>
                      <Button variant="ghost" size="icon" aria-label={`Move ${name} down`} disabled={saving || i === active.length - 1} onClick={() => move(i, i + 1)}><ArrowDown /></Button>
                      <Button variant="ghost" size="icon" aria-label={`Change ${name}`} onClick={() => setEditing(a)}><Pencil /></Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {error && <Alert variant="destructive">{error}</Alert>}
          {full && <p className="text-muted-foreground">That’s {MAX.anchors}, as many as one reading holds. Set one aside to add another.</p>}
        </Patch>

        {aside.length > 0 && (
          <section className="flex flex-col gap-4 px-2 sm:px-10">
            <h3 className="text-xl font-semibold">Set aside</h3>
            <ul className="grid gap-x-10 gap-y-6 md:grid-cols-2">
              {aside.map((a) => (
                <li key={a.id} className="min-w-0 border-t pt-3">
                  <Words passage={a.passages[0]!} small />
                  {a.passages.length > 1 && <p className="text-muted-foreground mt-1 text-sm">and {a.passages.length - 1} more that take turns</p>}
                  <div className="-ml-3 mt-1 flex flex-wrap">
                    <Button variant="ghost" disabled={saving || full} onClick={() => void save(() => change('PUT', `/api/anchors/${a.id}/aside`, { aside: false }))}>Bring back</Button>
                    <Button variant="ghost" onClick={() => setEditing(a)}>Change</Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Container>

      <Dialog open={adding} onClose={() => setAdding(false)} title="New anchor">
        {adding && <AnchorForm change={change} onClose={() => setAdding(false)} />}
      </Dialog>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title="Change this anchor">
        {editing && <EditAnchor key={editing.id} anchor={editing} change={change} onClose={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}

const BLANK: Passage = { text: '', source: '' };

function AnchorForm({ anchor, change, onClose }: { anchor?: Anchor; change: Change; onClose: () => void }) {
  const id = useId();
  const [passages, setPassages] = useState<Passage[]>(anchor?.passages ?? [BLANK]);
  const { saving, error, save } = useSave();
  const set = (i: number, part: Partial<Passage>) => setPassages(passages.map((p, n) => (n === i ? { ...p, ...part } : p)));
  const several = passages.length > 1;
  // One left completely empty is dropped; a source without words isn't thrown away quietly.
  const filled = passages.filter((p) => p.text.trim() || p.source.trim());
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await save(() => change(anchor ? 'PUT' : 'POST', anchor ? `/api/anchors/${anchor.id}` : '/api/anchors', { passages: filled }))) onClose();
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {passages.map((p, i) => (
        <fieldset key={i} className={cn('flex min-w-0 flex-col gap-3', i > 0 && 'border-t pt-4')}>
          {several && (
            <legend className="sr-only">Passage {i + 1}</legend>
          )}
          <div className="flex flex-col gap-2">
            <div className="flex min-h-11 items-center justify-between">
              <Label htmlFor={`${id}-text-${i}`}>{several ? `Words, passage ${i + 1}` : 'Words'}</Label>
              {several && (
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove passage ${i + 1}`} onClick={() => setPassages(passages.filter((_, n) => n !== i))}><X /></Button>
              )}
            </div>
            <Textarea id={`${id}-text-${i}`} rows={3} value={p.text} maxLength={MAX.passage} placeholder={i === 0 ? 'Be still, and know that I am God.' : ''} onChange={(e) => set(i, { text: e.target.value })} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-source-${i}`}>Where it’s from (optional)</Label>
            <Input id={`${id}-source-${i}`} value={p.source} maxLength={MAX.source} autoComplete="off" placeholder={i === 0 ? 'Psalm 46:10' : ''} onChange={(e) => set(i, { source: e.target.value })} />
          </div>
        </fieldset>
      ))}
      <div className="flex flex-col gap-2 border-t pt-4">
        <p className="text-muted-foreground text-sm">{several ? 'These take turns, one each day you read.' : 'You’ll read this every day. Add another passage and they’ll take turns.'}</p>
        {passages.length < MAX.passages && (
          <Button type="button" variant="outline" className="self-start" onClick={() => setPassages([...passages, BLANK])}><Plus /> Add a passage</Button>
        )}
      </div>
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving || !filled.length}>
          {saving && <LoaderCircle className="animate-spin" />}
          {anchor ? 'Save changes' : 'Add anchor'}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}

/** The form, plus setting it aside and deleting it. */
function EditAnchor({ anchor, change, onClose }: { anchor: Anchor; change: Change; onClose: () => void }) {
  const [sure, setSure] = useState(false);
  const { saving, error, save } = useSave();
  const run = async (...args: Parameters<Change>) => {
    if (await save(() => change(...args))) onClose();
  };
  return (
    <div className="flex flex-col gap-6">
      <AnchorForm anchor={anchor} change={change} onClose={onClose} />
      <div className="flex flex-col gap-3 border-t pt-4">
        {sure ? (
          <>
            <p>Delete this anchor{anchor.passages.length > 1 ? ' and all its passages' : ''}?</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={saving} onClick={() => void run('DELETE', `/api/anchors/${anchor.id}`)}>Delete anchor</Button>
              <Button variant="ghost" onClick={() => setSure(false)}>Keep it</Button>
            </div>
          </>
        ) : (
          <div className="-ml-3 flex flex-wrap">
            {!anchor.aside && <Button variant="ghost" disabled={saving} onClick={() => void run('PUT', `/api/anchors/${anchor.id}/aside`, { aside: true })}>Set aside for now</Button>}
            <Button variant="ghost" className="text-destructive" onClick={() => setSure(true)}>Delete this anchor</Button>
          </div>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
      </div>
    </div>
  );
}
